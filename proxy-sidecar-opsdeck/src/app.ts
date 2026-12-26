import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import {
  parseProxyIdentityHeaders,
  RECOMMENDED_AUTHD_BYPASS_PATHS,
  RECOMMENDED_AUTHD_ROUTES,
  type DemoAuthdConfig,
  type ProxyIdentityContext,
} from './config.js';
import {
  BASTION_TARGETS,
  GRAFANA_ALERTS,
  GRAFANA_NODES,
  INITIAL_JENKINS_JOBS,
  PGADMIN_PRESET_QUERIES,
  type JenkinsJob,
} from './devops-data.js';
import {
  maskBreakGlassCode,
  maskUserId,
  renderLayout,
  type SidecarHealthSummary,
} from './views/layout.js';
import {
  renderApiLabPage,
  renderApiLabScript,
  renderBastionPage,
  renderBastionScript,
  renderGrafanaPage,
  renderHomePage,
  renderInspectorPage,
  renderInspectorScript,
  renderJenkinsPage,
  renderJenkinsScript,
  renderPgAdminPage,
  renderPgAdminScript,
  renderSetupPage,
  renderSetupScript,
  type BastionCertEntry,
} from './views/pages.js';

interface DemoOpsSessionState {
  jobs: JenkinsJob[];
  certs: BastionCertEntry[];
}

type DemoAuthdVariables = {
  proxyIdentity: ProxyIdentityContext;
  cspNonce?: string;
};

const MAX_DEMO_SESSIONS = 500;
const MAX_CERTS_PER_SESSION = 15;
const MAX_JSON_BODY_BYTES = 32 * 1024;
const SIDECAR_HEALTH_CACHE_MS = 2_000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_PER_IP_MAX = 60;
const RATE_GLOBAL_MAX = 300;
const PROD_DEMO_SID_COOKIE = '__Host-authd_demo_sid';
const DEV_DEMO_SID_COOKIE = 'authd_demo_sid';
const PROD_23PASS_COOKIE = '__Host-23pass_session';
const DEV_23PASS_COOKIE = '23pass_session';

export function verifyOriginSecretConstantTime(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  const matched = crypto.timingSafeEqual(a, b);
  return provided.length > 0 && expected.length > 0 && matched;
}

function parseCookieHeader(headerVal: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!headerVal) return out;
  for (const part of headerVal.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && !out.has(name)) out.set(name, val);
  }
  return out;
}

function isRequestHttps(c: Context): boolean {
  const proto = (c.req.header('X-Forwarded-Proto') ?? '').split(',').pop()?.trim().toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveClientIp(c: Context): string {
  const cfIp = (c.req.header('CF-Connecting-IP') ?? '').trim();
  if (cfIp) return cfIp;
  const xff = (c.req.header('X-Forwarded-For') ?? '').trim();
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  const realIp = (c.req.header('X-Real-IP') ?? '').trim();
  if (realIp) return realIp;
  return 'local';
}

function isSameOriginBrowserMutation(c: Context, config: DemoAuthdConfig): boolean {
  // Non-browser header-token API clients are not vulnerable to ambient-cookie CSRF
  if (
    (c.req.header('X-23Pass-Token') ?? '').trim() ||
    /^Bearer\s+/i.test((c.req.header('Authorization') ?? '').trim())
  ) {
    return true;
  }
  const secFetchSite = (c.req.header('Sec-Fetch-Site') ?? '').trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  const allowedOrigins = new Set<string>([`https://${config.hostname.toLowerCase()}`]);
  if (config.allowInsecureLocalCookie) {
    allowedOrigins.add(`http://${config.hostname.toLowerCase()}`);
    try {
      allowedOrigins.add(new URL(c.req.url).origin.toLowerCase());
    } catch {
      // ignore
    }
  }
  const origin = (c.req.header('Origin') ?? '').trim();
  if (origin) {
    if (origin === 'null') return false;
    try {
      return allowedOrigins.has(new URL(origin).origin.toLowerCase());
    } catch {
      return false;
    }
  }
  const referer = (c.req.header('Referer') ?? '').trim();
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin.toLowerCase());
    } catch {
      return false;
    }
  }
  if (c.req.header('Cookie') && /^mozilla\//i.test(c.req.header('User-Agent') ?? '')) {
    return false;
  }
  return !config.isProduction || Boolean(!c.req.header('Cookie'));
}

async function readJsonBody(
  c: Context,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: 400 | 413; error: string }> {
  const lenHeader = Number.parseInt(c.req.header('Content-Length') ?? '', 10);
  if (Number.isFinite(lenHeader) && lenHeader > MAX_JSON_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }
  const reader = c.req.raw.body?.getReader();
  if (!reader) {
    return { ok: true, data: {} };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413, error: 'Request payload too large.' };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) {
    return { ok: true, data: {} };
  }
  const raw = Buffer.concat(
    chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
  ).toString('utf8');
  if (!raw.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'JSON object body required.' };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON body.' };
  }
}

export function createDemoAuthdApp(config: DemoAuthdConfig) {
  const app = new Hono<{ Variables: DemoAuthdVariables }>();
  const sessions = new Map<string, DemoOpsSessionState>();
  const perIpRates = new Map<string, number[]>();
  const globalRates = new Map<string, number[]>();
  const fetchImpl: typeof fetch = config.fetchImpl ?? fetch;
  // Ephemeral per-container HMAC key for in-memory demo session cookies (zero shared secrets in upstream)
  const sessionHmacKey = crypto.randomBytes(32);

  let cachedSidecarHealth: { value: SidecarHealthSummary; expiresAtMs: number } | null = null;

  function signSid(sid: string): string {
    const mac = crypto
      .createHmac('sha256', sessionHmacKey)
      .update(`authd_demo_sid:${sid}`)
      .digest('base64url');
    return `${sid}.${mac}`;
  }

  function verifySid(raw: string | undefined): string | null {
    if (!raw) return null;
    const dot = raw.indexOf('.');
    if (dot <= 0 || dot >= raw.length - 1) return null;
    const sid = raw.slice(0, dot);
    const mac = raw.slice(dot + 1);
    if (!/^[a-f0-9]{32}$/.test(sid) || !/^[A-Za-z0-9_-]{32,64}$/.test(mac)) return null;
    const expected = crypto
      .createHmac('sha256', sessionHmacKey)
      .update(`authd_demo_sid:${sid}`)
      .digest('base64url');
    const a = Buffer.from(mac, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.byteLength !== b.byteLength || !crypto.timingSafeEqual(a, b)) return null;
    return sid;
  }

  function createEmptySession(): DemoOpsSessionState {
    return {
      jobs: INITIAL_JENKINS_JOBS.map((j) => ({ ...j })),
      certs: [],
    };
  }

  function readVerifiedCookieSid(c: Context): string | null {
    const https = isRequestHttps(c);
    const cookies = parseCookieHeader(c.req.header('Cookie'));
    const raw =
      !config.allowInsecureLocalCookie || https
        ? cookies.get(PROD_DEMO_SID_COOKIE)
        : cookies.get(PROD_DEMO_SID_COOKIE) ?? cookies.get(DEV_DEMO_SID_COOKIE);
    return verifySid(raw);
  }

  /** Read-only session lookup: never allocates buckets or emits Set-Cookie on anonymous GETs. */
  function getExistingSession(c: Context): DemoOpsSessionState | null {
    const sid = readVerifiedCookieSid(c);
    if (!sid) return null;
    const existing = sessions.get(sid);
    if (!existing) return null;
    sessions.delete(sid);
    sessions.set(sid, existing);
    return existing;
  }

  function getOrCreateSessionForMutation(c: Context): DemoOpsSessionState {
    const verifiedSid = readVerifiedCookieSid(c);
    if (verifiedSid) {
      const existing = sessions.get(verifiedSid);
      if (existing) {
        sessions.delete(verifiedSid);
        sessions.set(verifiedSid, existing);
        return existing;
      }
      const created = createEmptySession();
      sessions.set(verifiedSid, created);
      while (sessions.size > MAX_DEMO_SESSIONS) {
        const oldest = sessions.keys().next().value;
        if (oldest === undefined) break;
        sessions.delete(oldest);
      }
      return created;
    }

    const sid = crypto.randomBytes(16).toString('hex');
    const signed = signSid(sid);
    const https = isRequestHttps(c);
    const cookieName = !config.allowInsecureLocalCookie || https ? PROD_DEMO_SID_COOKIE : DEV_DEMO_SID_COOKIE;
    const secureFlag = cookieName.startsWith('__Host-') || https ? '; Secure' : '';
    c.header(
      'Set-Cookie',
      `${cookieName}=${signed}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secureFlag}`,
      { append: true },
    );
    const created = createEmptySession();
    sessions.set(sid, created);
    while (sessions.size > MAX_DEMO_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (oldest === undefined) break;
      sessions.delete(oldest);
    }
    return created;
  }

  function checkApiRateLimit(c: Context, scope: string): boolean {
    const now = Date.now();
    const g = (globalRates.get(scope) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (g.length >= RATE_GLOBAL_MAX) {
      globalRates.set(scope, g);
      return false;
    }
    const ipKey = `${scope}:${resolveClientIp(c)}`;
    const perIp = (perIpRates.get(ipKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (perIp.length >= RATE_PER_IP_MAX) {
      perIpRates.set(ipKey, perIp);
      return false;
    }
    g.push(now);
    globalRates.set(scope, g);
    perIp.push(now);
    perIpRates.set(ipKey, perIp);
    if (perIpRates.size > 500) {
      const oldest = perIpRates.keys().next().value;
      if (oldest !== undefined) perIpRates.delete(oldest);
    }
    return true;
  }

  async function probeSidecarHealth(force = false): Promise<SidecarHealthSummary> {
    const now = Date.now();
    if (config.sidecarStandby) {
      return {
        reachable: false,
        standby: true,
        policySynced: false,
        loopbackMs: null,
        service: '23pass-authd',
        checkedAtIso: new Date(now).toISOString(),
      };
    }
    if (!force && cachedSidecarHealth && now < cachedSidecarHealth.expiresAtMs) {
      return cachedSidecarHealth.value;
    }

    const started = performance.now();
    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(450)
          : undefined;
      const res = await fetchImpl(`${config.sidecarUrl}/healthz`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(signal ? { signal } : {}),
      });
      const elapsed = Math.max(0.05, Number((performance.now() - started).toFixed(2)));
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; policy_synced?: boolean; service?: string }
        | null;
      const summary: SidecarHealthSummary = {
        reachable: res.ok && body?.ok === true,
        standby: false,
        policySynced: body?.policy_synced === true,
        loopbackMs: elapsed,
        service: typeof body?.service === 'string' ? body.service : '23pass-authd',
        checkedAtIso: new Date().toISOString(),
      };
      cachedSidecarHealth = { value: summary, expiresAtMs: Date.now() + SIDECAR_HEALTH_CACHE_MS };
      return summary;
    } catch {
      const summary: SidecarHealthSummary = {
        reachable: false,
        standby: false,
        policySynced: false,
        loopbackMs: null,
        service: '23pass-authd',
        checkedAtIso: new Date().toISOString(),
      };
      cachedSidecarHealth = { value: summary, expiresAtMs: Date.now() + SIDECAR_HEALTH_CACHE_MS };
      return summary;
    }
  }

  function getOrCreateCspNonce(c: Context<{ Variables: DemoAuthdVariables }>): string {
    const existing = c.get('cspNonce');
    if (existing) return existing;
    const generated = crypto.randomBytes(16).toString('base64url');
    c.set('cspNonce', generated);
    return generated;
  }

  function buildCspHeader(nonce: string): string {
    return [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      `style-src 'self' 'nonce-${nonce}'`,
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'",
    ].join('; ');
  }

  function applySecurityHeaders(
    c: Context<{ Variables: DemoAuthdVariables }>,
    pathname: string,
  ): void {
    const https = isRequestHttps(c);
    const nonce = getOrCreateCspNonce(c);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Content-Security-Policy', buildCspHeader(nonce));
    if (pathname !== '/robots.txt') {
      c.header('Cache-Control', 'no-store');
    }
    c.header('X-23Pass-Upstream-SDK', 'none');
    if (https) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  }

  // Baseline security headers, optional constant-time origin secret check, proxy identity parsing, CSRF check, and API rate limiting
  app.use('*', async (c, next) => {
    const pathname = new URL(c.req.url).pathname;

    if (config.enforceOriginSecret && pathname !== '/health' && pathname !== '/api/health') {
      if (!config.originSharedSecret) {
        applySecurityHeaders(c, pathname);
        return c.json(
          { ok: false, error: 'origin_auth_misconfigured', message: 'Origin authentication misconfigured.' },
          503,
        );
      }
      const providedOriginSecret = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
      if (!verifyOriginSecretConstantTime(providedOriginSecret, config.originSharedSecret)) {
        applySecurityHeaders(c, pathname);
        return c.json(
          { ok: false, error: 'origin_auth_required', message: 'Direct origin access is forbidden.' },
          403,
        );
      }
    }

    const proxyIdentity = parseProxyIdentityHeaders(c.req.raw.headers);
    c.set('proxyIdentity', proxyIdentity);

    const method = c.req.method.toUpperCase();
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      !isSameOriginBrowserMutation(c, config)
    ) {
      applySecurityHeaders(c, pathname);
      return c.json(
        { ok: false, error: 'csrf_origin_mismatch', message: 'Cross-origin mutation rejected.' },
        403,
      );
    }

    if (
      pathname.startsWith('/api/') &&
      pathname !== '/api/health' &&
      !checkApiRateLimit(c, 'demo_authd_api')
    ) {
      applySecurityHeaders(c, pathname);
      return c.json({ ok: false, error: 'rate_limited', message: 'Rate limit exceeded.' }, 429);
    }

    await next();
    applySecurityHeaders(c, pathname);
  });

  app.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text('User-agent: *\nDisallow: /api/\nDisallow: /__23pass/\n', 200);
  });
  app.get('/favicon.ico', (c) => c.body(null, 204));

  // Health endpoints (Cloud Run liveness/readiness — trimmed public metadata)
  const handleHealth = async (c: Context<{ Variables: DemoAuthdVariables }>) => {
    const sidecar = await probeSidecarHealth(false);
    return c.json({
      ok: true,
      service: config.runtime.serviceName,
      region: config.runtime.region,
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      proxy_engine: config.proxyEngineLabel,
      zero_sdk_upstream: true,
      configured: !config.sidecarStandby,
      sidecar,
      scale_to_zero: config.runtime.scaleToZero,
    });
  };
  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);
  app.get('/favicon.ico', (c) => c.body(null, 204));

  // Clear 23Pass session cookies so visitors can re-test NGINX + 23pass-authd gates
  app.post('/api/demo/reset-session', (c) => {
    const existingSid = readVerifiedCookieSid(c);
    if (existingSid) sessions.delete(existingSid);
    const expiredProd = `${PROD_23PASS_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
    const expiredDev = `${DEV_23PASS_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
    c.header('Set-Cookie', expiredProd, { append: true });
    c.header('Set-Cookie', expiredDev, { append: true });
    return c.json({ ok: true, cleared: [PROD_23PASS_COOKIE, DEV_23PASS_COOKIE] });
  });

  // Live sidecar loopback health probe (bypass path — respects 2s cache)
  app.get('/api/ops/sidecar-status', async (c) => {
    const sidecar = await probeSidecarHealth(false);
    return c.json({
      ok: true,
      proxy_engine: config.proxyEngineLabel,
      zero_sdk_upstream: true,
      sidecar,
    });
  });

  // Header & spoof inspection endpoint (runs through NGINX auth_request on unmatched public path)
  app.get('/api/ops/whoami', (c) => {
    const proxyIdentity = c.get('proxyIdentity');
    const maskedHeaders: Record<string, string> = { ...proxyIdentity.rawHeaders };
    if (maskedHeaders['X-23Pass-User-Id']) {
      maskedHeaders['X-23Pass-User-Id'] = maskUserId(maskedHeaders['X-23Pass-User-Id']);
    }
    if (maskedHeaders['X-23Pass-Break-Glass']) {
      maskedHeaders['X-23Pass-Break-Glass'] = maskBreakGlassCode(
        maskedHeaders['X-23Pass-Break-Glass'],
      );
    }
    return c.json({
      ok: true,
      zero_sdk_upstream: true,
      spoof_attempt_header_seen: c.req.header('X-Demo-Spoof-Attempt') === '1',
      proxy_headers: maskedHeaders,
      parsed_identity: {
        verified: proxyIdentity.verified,
        decision: proxyIdentity.decision,
        user_id: proxyIdentity.userId ? maskUserId(proxyIdentity.userId) : null,
        lane: proxyIdentity.lane || null,
        strength: proxyIdentity.strength || null,
        hardware_key: proxyIdentity.hardwareKey,
        country: proxyIdentity.country,
        route: proxyIdentity.route,
        break_glass_code: proxyIdentity.breakGlassCode
          ? maskBreakGlassCode(proxyIdentity.breakGlassCode)
          : null,
      },
    });
  });

  // Bypass path webhook/monitor proof (carved out of protected `/api/grafana/*`)
  app.get('/api/grafana/webhooks/health', (c) => {
    const proxyIdentity = c.get('proxyIdentity');
    return c.json({
      ok: true,
      bypass: true,
      message:
        'Reached upstream via bypass_paths (/api/grafana/webhooks/*) carved out of protected /api/grafana/* without verification.',
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // Grafana metrics API (foreign_only, json_401)
  app.get('/api/grafana/metrics', (c) => {
    const proxyIdentity = c.get('proxyIdentity');
    return c.json({
      ok: true,
      cluster: 'syd-mel-au-prod',
      nodes: GRAFANA_NODES,
      alerts: GRAFANA_ALERTS,
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // Jenkins build trigger API (all_traffic, standard, json_401)
  app.post('/api/jenkins/trigger', async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }
    const jobId = typeof parsed.data.jobId === 'string' ? parsed.data.jobId.trim() : '';
    const session = getOrCreateSessionForMutation(c);
    const proxyIdentity = c.get('proxyIdentity');
    const job = session.jobs.find((j) => j.id === jobId) ?? session.jobs[0]!;
    job.lastBuildNumber += 1;
    job.status = 'SUCCESS';
    job.triggeredBy = proxyIdentity.userId
      ? `${maskUserId(proxyIdentity.userId)} (${proxyIdentity.strength || 'verified'})`
      : proxyIdentity.decision;
    job.updatedAt = 'just now';
    return c.json({
      ok: true,
      build: job,
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // pgAdmin safe preset SQL query API (all_traffic, standard, json_401)
  app.post('/api/pgadmin/query', async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }
    const queryId = typeof parsed.data.queryId === 'string' ? parsed.data.queryId.trim() : '';
    const preset =
      PGADMIN_PRESET_QUERIES.find((q) => q.id === queryId) ?? PGADMIN_PRESET_QUERIES[0]!;
    const proxyIdentity = c.get('proxyIdentity');
    return c.json({
      ok: true,
      query_id: preset.id,
      database: preset.database,
      sql: preset.sql,
      elapsed_ms: 4.2,
      columns: preset.columns,
      rows: preset.rows,
      audited_operator: proxyIdentity.userId || null,
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // pgAdmin bulk SQL export API (all_traffic, standard, block_403 at NGINX!)
  app.post('/api/pgadmin/sql-export', async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }
    const proxyIdentity = c.get('proxyIdentity');
    return c.json({
      ok: true,
      export_id: `exp_${crypto.randomBytes(4).toString('hex')}`,
      message:
        'Bulk SQL export authorized by NGINX + 23pass-authd (unverified callers receive HTTP 403 at NGINX before upstream is contacted).',
      audited_operator: proxyIdentity.userId || null,
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // SSH Bastion ephemeral certificate minter (all_traffic, strong, json_401)
  app.post('/api/bastion/mint-session', async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }
    const targetId = typeof parsed.data.targetId === 'string' ? parsed.data.targetId.trim() : '';
    const target = BASTION_TARGETS.find((t) => t.id === targetId) ?? BASTION_TARGETS[0]!;
    const proxyIdentity = c.get('proxyIdentity');
    const session = getOrCreateSessionForMutation(c);
    const now = Date.now();
    const expires = new Date(now + target.ttlMinutes * 60_000).toISOString().slice(11, 19) + ' UTC';
    const cert: BastionCertEntry = {
      id: `cert_${crypto.randomBytes(4).toString('hex')}`,
      target: target.hostname,
      issuedAt: new Date(now).toISOString(),
      expiresAt: `${target.ttlMinutes}m (${expires})`,
      principal: proxyIdentity.userId || 'unverified-standby',
      strength: proxyIdentity.strength || (config.sidecarStandby ? 'standby' : 'strong'),
      lane: proxyIdentity.lane || 'verified',
      hardwareKey: proxyIdentity.hardwareKey,
      breakGlassCode: proxyIdentity.breakGlassCode,
      fingerprint: `SHA256:${crypto.randomBytes(12).toString('base64url')}`,
    };
    session.certs.unshift(cert);
    if (session.certs.length > MAX_CERTS_PER_SESSION) {
      session.certs.length = MAX_CERTS_PER_SESSION;
    }
    return c.json({
      ok: true,
      certificate: cert,
      proxy_headers: proxyIdentity.rawHeaders,
    });
  });

  // HTML Pages
  app.get('/', async (c) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'Overview',
        activeNav: 'home',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderHomePage({ config, proxyIdentity, sidecarHealth }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  const renderGrafana = async (c: Context<{ Variables: DemoAuthdVariables }>) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'Grafana Telemetry',
        activeNav: 'grafana',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderGrafanaPage({ config, proxyIdentity, sidecarHealth }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  };
  app.get('/grafana', (c) => c.redirect('/grafana/cluster', 302));
  app.get('/grafana/*', renderGrafana);

  const renderJenkins = async (c: Context<{ Variables: DemoAuthdVariables }>) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    const session = getExistingSession(c) ?? createEmptySession();
    return c.html(
      renderLayout({
        title: 'Jenkins CI/CD',
        activeNav: 'jenkins',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderJenkinsPage({ config, proxyIdentity, sidecarHealth }, session.jobs),
        extraScripts: renderJenkinsScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  };
  app.get('/jenkins', (c) => c.redirect('/jenkins/pipelines', 302));
  app.get('/jenkins/*', renderJenkins);

  const renderPgAdmin = async (c: Context<{ Variables: DemoAuthdVariables }>) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'pgAdmin SQL Console',
        activeNav: 'pgadmin',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderPgAdminPage({ config, proxyIdentity, sidecarHealth }),
        extraScripts: renderPgAdminScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  };
  app.get('/pgadmin', (c) => c.redirect('/pgadmin/console', 302));
  app.get('/pgadmin/*', renderPgAdmin);

  const renderBastion = async (c: Context<{ Variables: DemoAuthdVariables }>) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    const session = getExistingSession(c) ?? createEmptySession();
    return c.html(
      renderLayout({
        title: 'SSH Bastion & Vault',
        activeNav: 'bastion',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderBastionPage({ config, proxyIdentity, sidecarHealth }, session.certs),
        extraScripts: renderBastionScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  };
  app.get('/bastion', (c) => c.redirect('/bastion/access', 302));
  app.get('/bastion/*', renderBastion);

  app.get('/inspector', async (c) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'Header & Spoof Inspector',
        activeNav: 'inspector',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderInspectorPage({ config, proxyIdentity, sidecarHealth }),
        extraScripts: renderInspectorScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/api-lab', async (c) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'API & Token Lab',
        activeNav: 'api-lab',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderApiLabPage({ config, proxyIdentity, sidecarHealth }),
        extraScripts: renderApiLabScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/setup', async (c) => {
    const sidecarHealth = await probeSidecarHealth(false);
    const proxyIdentity = c.get('proxyIdentity');
    return c.html(
      renderLayout({
        title: 'Proxy Configs & Setup',
        activeNav: 'setup',
        config,
        proxyIdentity,
        sidecarHealth,
        bodyHtml: renderSetupPage({ config, proxyIdentity, sidecarHealth }),
        extraScripts: renderSetupScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/api/setup/policy', (c) =>
    c.json({
      hostname: config.hostname,
      route_strategy: 'protect_listed',
      gate_policy: 'foreign_only',
      min_identity_strength: 'standard',
      block_au_vpns: true,
      protected_routes: RECOMMENDED_AUTHD_ROUTES.map(
        ({ pattern, methods, gate_policy, min_identity_strength, unauth_action }) => ({
          pattern,
          methods,
          gate_policy,
          ...(min_identity_strength ? { min_identity_strength } : {}),
          unauth_action,
        }),
      ),
      bypass_paths: [...RECOMMENDED_AUTHD_BYPASS_PATHS],
    }),
  );

  return { app, probeSidecarHealth };
}
