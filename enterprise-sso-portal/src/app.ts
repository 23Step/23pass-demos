import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import type { KycStrength } from '@23pass/node';
import {
  EAM_CALLBACK_PATH,
  OIDC_CALLBACK_PATH,
  type DemoEnterpriseSsoConfig,
} from './config.js';
import {
  findIdpPresetById,
  findPersonaById,
  findWorkspaceActionById,
} from './enterprise-data.js';
import {
  buildAcrValue,
  callPass23UserInfo,
  completePass23EntraEamIdToken,
  completePass23OidcCodeFlow,
  decodeJwtPreview,
  fetchLiveOidcDiscovery,
  satisfiesStrengthTier,
  startPass23EntraEamFlow,
  startPass23OidcCodeFlow,
  verifySubmittedIdToken,
  type OidcDiscoverySnapshot,
} from './oidc-client.js';
import type {
  DemoSsoSessionState,
  PendingOidcTransaction,
  SsoAuditEvent,
} from './types.js';
import { DEMO_SSO_CLIENT_JS } from './views/client-script.js';
import { renderLayout } from './views/layout.js';
import {
  renderHomePage,
  renderIdp3faPage,
  renderInspectorPage,
  renderLoginPage,
  renderSetupPage,
  renderWorkspacePage,
} from './views/pages.js';

type DemoSsoVariables = {
  demoSid?: string;
  demoSession?: DemoSsoSessionState;
};

const PROD_SID_COOKIE = '__Host-demo_sso_sid';
const DEV_SID_COOKIE = 'demo_sso_sid';
const PROD_TX_COOKIE = '__Host-demo_sso_tx';
const DEV_TX_COOKIE = 'demo_sso_tx';
const LOCAL_HARNESS_SID = '__local_sso_harness__';

const MAX_DEMO_SESSIONS = 500;
const MAX_PENDING_TX_PER_SESSION = 10;
const MAX_GLOBAL_FORM_POST_TX = 1000;
const PENDING_TX_TTL_MS = 10 * 60 * 1000;
const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const AUTH_TIME_SKEW_SECONDS = 60;
const MAX_AUDIT_EVENTS = 40;
const MAX_APPROVALS = 25;
const MAX_BODY_BYTES = 64 * 1024;
const DISCOVERY_CACHE_TTL_MS = 60_000;
const DISCOVERY_REFRESH_COOLDOWN_MS = 10_000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_PER_IP_MAX = 60;
const RATE_GLOBAL_MAX = 300;

const ALLOWLISTED_QUERY_ERRORS: Record<
  string,
  { tone: 'red' | 'amber' | 'blue'; title: string; message: string }
> = {
  missing_state: {
    tone: 'red',
    title: 'OIDC callback rejected (missing state)',
    message: 'Anti-CSRF state parameter was absent from the callback.',
  },
  invalid_state: {
    tone: 'red',
    title: 'OIDC state expired or mismatched',
    message:
      'The single-use OIDC transaction could not be matched to your browser session. Please retry sign-in.',
  },
  invalid_eam_state: {
    tone: 'red',
    title: 'Entra EAM state expired or mismatched',
    message: 'Could not verify single-use Entra EAM transaction binding. Please retry.',
  },
  auth_start_failed: {
    tone: 'red',
    title: 'Could not start OIDC authorization request',
    message: 'Unable to construct the authorization request. Please try again.',
  },
};

const VALID_STRENGTHS = new Set<KycStrength>(['lite', 'standard', 'strong']);
const ALLOWED_RETURN_PATHS = new Set<string>([
  '/',
  '/login',
  '/idp-3fa',
  '/workspace',
  '/inspector',
  '/setup',
]);

function rememberBounded<T>(map: Map<string, T>, key: string, value: T, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function timingSafeSecretEqual(expected: string, provided: string): boolean {
  const a = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const b = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function isHttpsContext(c: Context): boolean {
  const proto = (c.req.header('X-Forwarded-Proto') ?? '').split(',').pop()?.trim().toLowerCase();
  if (proto === 'https') return true;
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function safeCspOrigin(rawOrigin: string): string {
  try {
    const u = new URL(rawOrigin);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin;
  } catch {
    // ignore
  }
  return '';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out = Object.create(null) as Record<string, string>;
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && !Object.prototype.hasOwnProperty.call(out, name)) {
      out[name] = val;
    }
  }
  return out;
}

function sanitizeClientErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const cleaned = err.message.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 180);
}

function sanitizeReturnTo(raw: string | undefined | null, fallback = '/workspace'): string {
  const val = (raw ?? '').trim();
  if (!val || !val.startsWith('/') || val.startsWith('//') || val.startsWith('/\\')) {
    return fallback;
  }
  const basePath = val.split('?')[0]?.split('#')[0] ?? '';
  if (!ALLOWED_RETURN_PATHS.has(basePath)) {
    return fallback;
  }
  return basePath;
}

function normalizeStrength(raw: string | undefined | null, fallback: KycStrength = 'standard'): KycStrength {
  const norm = (raw ?? '').trim().toLowerCase();
  return VALID_STRENGTHS.has(norm as KycStrength) ? (norm as KycStrength) : fallback;
}

function readStr(obj: Record<string, unknown>, key: string, maxLen = 200): string {
  const raw = obj[key];
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function readBool(obj: Record<string, unknown>, key: string): boolean {
  const raw = obj[key];
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase();
    return norm === '1' || norm === 'true' || norm === 'yes' || norm === 'on';
  }
  return false;
}

function resolveClientIp(c: Context, trustedGeoProvider: 'cloudflare' | 'auto'): string {
  if (trustedGeoProvider === 'cloudflare') {
    const cfIp = (c.req.header('CF-Connecting-IP') ?? '').trim();
    if (cfIp) return cfIp;
  }
  const xff = (c.req.header('X-Forwarded-For') ?? '').trim();
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return 'local';
}

async function readBoundedBody(
  c: Context,
  maxBytes = MAX_BODY_BYTES,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 413 }> {
  const clHeader = c.req.header('Content-Length');
  if (clHeader && Number(clHeader) > maxBytes) {
    return { ok: false, status: 413 };
  }
  const reader = c.req.raw.body?.getReader();
  if (!reader) return { ok: true, body: {} };
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) return { ok: true, body: {} };
  const rawText = Buffer.concat(
    chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
  ).toString('utf8');
  const ct = (c.req.header('Content-Type') ?? '').toLowerCase();
  if (ct.includes('application/json')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      return {
        ok: true,
        body:
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {},
      };
    } catch {
      return { ok: true, body: {} };
    }
  }
  const form = new URLSearchParams(rawText);
  const out = Object.create(null) as Record<string, unknown>;
  for (const [k, v] of form.entries()) {
    out[k] = v;
  }
  return { ok: true, body: out };
}

function wantsJsonResponse(c: Context): boolean {
  const accept = (c.req.header('Accept') ?? '').toLowerCase();
  const ct = (c.req.header('Content-Type') ?? '').toLowerCase();
  return accept.includes('application/json') || ct.includes('application/json');
}

export interface DemoEnterpriseSsoAppInstance {
  app: Hono<{ Variables: DemoSsoVariables }>;
  warmDiscovery: () => Promise<OidcDiscoverySnapshot>;
}

export function createDemoEnterpriseSsoApp(
  config: DemoEnterpriseSsoConfig,
): DemoEnterpriseSsoAppInstance {
  if (config.isProduction) {
    if (!config.cookieSecret || config.cookieSecret.length < 32) {
      throw new Error(
        'PASS23_COOKIE_SECRET must be set (>= 32 characters) when running demo-enterprise-sso in production.',
      );
    }
  }

  const app = new Hono<{ Variables: DemoSsoVariables }>();

  const sessionSecretMaterial =
    config.cookieSecret && config.cookieSecret.length >= 16
      ? config.cookieSecret
      : crypto.randomBytes(32).toString('hex');
  const hmacKey = crypto
    .createHmac('sha256', sessionSecretMaterial)
    .update('demo-enterprise-sso-sid-v1')
    .digest();

  const demoSessions = new Map<string, DemoSsoSessionState>();
  const formPostTransactions = new Map<string, PendingOidcTransaction>();
  const perIpRates = new Map<string, number[]>();
  const globalRates = new Map<string, number[]>();

  let cachedDiscovery: { snapshot: OidcDiscoverySnapshot; fetchedAtMs: number } | null = null;
  let lastForcedRefreshAtMs = 0;

  function signToken(prefix: string, id: string): string {
    const mac = crypto
      .createHmac('sha256', hmacKey)
      .update(`${prefix}:${id}`)
      .digest('base64url');
    return `${id}.${mac}`;
  }

  function verifySignedToken(prefix: string, raw: string | undefined): string | null {
    if (!raw) return null;
    const dot = raw.indexOf('.');
    if (dot <= 0 || dot >= raw.length - 1) return null;
    const id = raw.slice(0, dot);
    const mac = raw.slice(dot + 1);
    if (!/^[a-f0-9]{32}$/.test(id) || !/^[A-Za-z0-9_-]{32,64}$/.test(mac)) return null;
    const expected = crypto
      .createHmac('sha256', hmacKey)
      .update(`${prefix}:${id}`)
      .digest('base64url');
    const a = Buffer.from(mac, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.byteLength !== b.byteLength || !crypto.timingSafeEqual(a, b)) return null;
    return id;
  }

  function createEmptySession(): DemoSsoSessionState {
    return {
      auth: null,
      boundPersonaId: null,
      pendingTransactions: new Map<string, PendingOidcTransaction>(),
      auditTrail: [],
      approvals: [],
      lastNotice: null,
    };
  }

  function enforceAuthExpiry(session: DemoSsoSessionState): void {
    if (!session.auth) return;
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const authedAtMs = Date.parse(session.auth.authenticatedAtIso);
    const exp = session.auth.claims.exp;
    const expiredByJwt = typeof exp === 'number' && exp < nowSec - AUTH_TIME_SKEW_SECONDS;
    const expiredByTtl = Number.isFinite(authedAtMs) && nowMs - authedAtMs > SESSION_MAX_AGE_MS;
    if (expiredByJwt || expiredByTtl) {
      session.auth = null;
    }
  }

  function setSessionCookie(c: Context, sid: string): void {
    const signed = signToken('sso_sid', sid);
    const isHttps = isHttpsContext(c);
    const useSecureCookie = isHttps || !config.allowInsecureLocalCookie;
    const cookieName = useSecureCookie ? PROD_SID_COOKIE : DEV_SID_COOKIE;
    const cookieAttrs = useSecureCookie
      ? 'Path=/; HttpOnly; SameSite=Lax; Secure'
      : 'Path=/; HttpOnly; SameSite=Lax';
    c.header('Set-Cookie', `${cookieName}=${signed}; ${cookieAttrs}`, { append: true });
  }

  function readVerifiedSidCookie(c: Context): { rawCookie: string | undefined; verifiedSid: string | null } {
    const cookies = parseCookies(c.req.header('Cookie'));
    const useSecure = isHttpsContext(c) || !config.allowInsecureLocalCookie;
    const rawCookie = useSecure
      ? cookies[PROD_SID_COOKIE]
      : cookies[PROD_SID_COOKIE] ?? cookies[DEV_SID_COOKIE];
    return { rawCookie, verifiedSid: verifySignedToken('sso_sid', rawCookie) };
  }

  function isLocalTestHarnessAllowed(c: Context, rawCookie: string | undefined): boolean {
    if (!config.allowInsecureLocalCookie || process.env.NODE_ENV !== 'test') return false;
    if (rawCookie !== undefined) return false;
    return !Boolean(
      c.req.header('Origin') ||
        c.req.header('Referer') ||
        c.req.header('Sec-Fetch-Site') ||
        c.req.header('Sec-Fetch-Mode') ||
        c.req.header('User-Agent') ||
        c.req.header('CF-Connecting-IP') ||
        c.req.header('X-Forwarded-For'),
    );
  }

  function getOrCreateSessionBucket(sid: string): DemoSsoSessionState {
    const existing = demoSessions.get(sid);
    if (existing) {
      demoSessions.delete(sid);
      demoSessions.set(sid, existing);
      enforceAuthExpiry(existing);
      return existing;
    }
    const created = createEmptySession();
    rememberBounded(demoSessions, sid, created, MAX_DEMO_SESSIONS);
    return created;
  }

  /** Read-only session lookup: never allocates a bucket or sets a cookie for anonymous GETs. */
  function getExistingSession(c: Context<{ Variables: DemoSsoVariables }>): {
    sid: string;
    session: DemoSsoSessionState;
  } | null {
    const cachedSid = c.get('demoSid');
    const cachedSession = c.get('demoSession');
    if (cachedSid && cachedSession) {
      enforceAuthExpiry(cachedSession);
      return { sid: cachedSid, session: cachedSession };
    }

    const { rawCookie, verifiedSid } = readVerifiedSidCookie(c);
    if (verifiedSid) {
      const existing = demoSessions.get(verifiedSid);
      if (existing) {
        demoSessions.delete(verifiedSid);
        demoSessions.set(verifiedSid, existing);
        enforceAuthExpiry(existing);
        c.set('demoSid', verifiedSid);
        c.set('demoSession', existing);
        return { sid: verifiedSid, session: existing };
      }
      return null;
    }

    if (isLocalTestHarnessAllowed(c, rawCookie)) {
      const harness = demoSessions.get(LOCAL_HARNESS_SID);
      if (harness) {
        enforceAuthExpiry(harness);
        return { sid: LOCAL_HARNESS_SID, session: harness };
      }
    }
    return null;
  }

  function getSession(c: Context<{ Variables: DemoSsoVariables }>): {
    sid: string;
    session: DemoSsoSessionState;
  } {
    const existing = getExistingSession(c);
    if (existing) return existing;

    const { rawCookie, verifiedSid } = readVerifiedSidCookie(c);
    if (verifiedSid) {
      const session = getOrCreateSessionBucket(verifiedSid);
      c.set('demoSid', verifiedSid);
      c.set('demoSession', session);
      return { sid: verifiedSid, session };
    }

    const newSid = crypto.randomBytes(16).toString('hex');
    setSessionCookie(c, newSid);

    const bucketKey = isLocalTestHarnessAllowed(c, rawCookie) ? LOCAL_HARNESS_SID : newSid;
    const session = getOrCreateSessionBucket(bucketKey);
    c.set('demoSid', bucketKey);
    c.set('demoSession', session);
    return { sid: bucketKey, session };
  }

  function rotateSessionId(
    c: Context<{ Variables: DemoSsoVariables }>,
    oldSid: string,
    session: DemoSsoSessionState,
  ): string {
    if (oldSid === LOCAL_HARNESS_SID && process.env.NODE_ENV === 'test') {
      rememberBounded(demoSessions, LOCAL_HARNESS_SID, session, MAX_DEMO_SESSIONS);
      c.set('demoSid', LOCAL_HARNESS_SID);
      c.set('demoSession', session);
      return LOCAL_HARNESS_SID;
    }
    const newSid = crypto.randomBytes(16).toString('hex');
    demoSessions.delete(oldSid);
    for (const tx of session.pendingTransactions.values()) {
      tx.sessionSid = newSid;
    }
    rememberBounded(demoSessions, newSid, session, MAX_DEMO_SESSIONS);
    setSessionCookie(c, newSid);
    c.set('demoSid', newSid);
    c.set('demoSession', session);
    return newSid;
  }

  function readPageSessionWithQueryNotice(c: Context<{ Variables: DemoSsoVariables }>): {
    session: DemoSsoSessionState;
    persisted: boolean;
  } {
    const existing = getExistingSession(c);
    const errKey = (c.req.query('err') ?? '').trim();
    const queryNotice =
      errKey && Object.prototype.hasOwnProperty.call(ALLOWLISTED_QUERY_ERRORS, errKey)
        ? ALLOWLISTED_QUERY_ERRORS[errKey]!
        : null;
    if (existing) {
      if (!existing.session.lastNotice && queryNotice) {
        return {
          session: { ...existing.session, lastNotice: queryNotice },
          persisted: true,
        };
      }
      return { session: existing.session, persisted: true };
    }
    const ephemeral = createEmptySession();
    ephemeral.lastNotice = queryNotice;
    return { session: ephemeral, persisted: false };
  }

  function pushAudit(
    session: DemoSsoSessionState,
    kind: SsoAuditEvent['kind'],
    summary: string,
    detail?: string,
  ): void {
    session.auditTrail.unshift({
      id: crypto.randomBytes(6).toString('hex'),
      atIso: new Date().toISOString(),
      kind,
      summary,
      ...(detail ? { detail } : {}),
    });
    if (session.auditTrail.length > MAX_AUDIT_EVENTS) {
      session.auditTrail.length = MAX_AUDIT_EVENTS;
    }
  }

  function pruneExpiredPendingTransactions(session: DemoSsoSessionState): void {
    const now = Date.now();
    for (const [k, tx] of session.pendingTransactions.entries()) {
      if (now - tx.createdAtMs > PENDING_TX_TTL_MS) {
        session.pendingTransactions.delete(k);
      }
    }
    for (const [k, tx] of formPostTransactions.entries()) {
      if (now - tx.createdAtMs > PENDING_TX_TTL_MS) {
        formPostTransactions.delete(k);
      }
    }
  }

  function checkRateLimit(c: Context, scope: string): boolean {
    const now = Date.now();
    const g = (globalRates.get(scope) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (g.length >= RATE_GLOBAL_MAX) {
      globalRates.set(scope, g);
      return false;
    }
    const ipKey = `${scope}:${resolveClientIp(c, config.trustedGeoProvider)}`;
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

  async function readDiscovery(forceRefresh = false): Promise<OidcDiscoverySnapshot> {
    const now = Date.now();
    if (
      cachedDiscovery &&
      !forceRefresh &&
      now - cachedDiscovery.fetchedAtMs < DISCOVERY_CACHE_TTL_MS
    ) {
      return cachedDiscovery.snapshot;
    }
    if (
      forceRefresh &&
      cachedDiscovery &&
      now - lastForcedRefreshAtMs < DISCOVERY_REFRESH_COOLDOWN_MS
    ) {
      return cachedDiscovery.snapshot;
    }
    if (forceRefresh) {
      lastForcedRefreshAtMs = now;
    }
    const snapshot = await fetchLiveOidcDiscovery(config.authOrigin, config.fetchImpl ?? fetch);
    cachedDiscovery = { snapshot, fetchedAtMs: Date.now() };
    return snapshot;
  }

  function resolveCallbackOrigin(c: Context): string {
    const fwdHost = (c.req.header('X-Forwarded-Host') ?? '').split(',')[0]?.trim().toLowerCase();
    const expectedHost = config.hostname.toLowerCase();
    if (fwdHost && fwdHost === expectedHost) {
      const proto = isHttpsContext(c) ? 'https' : 'http';
      return `${proto}://${fwdHost}`;
    }
    return config.publicOrigin;
  }

  function isSameOriginMutation(c: Context): boolean {
    const secFetchSite = (c.req.header('Sec-Fetch-Site') ?? '').trim().toLowerCase();
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      return false;
    }

    const expectedOrigins = new Set<string>();
    const pubOrigin = safeCspOrigin(config.publicOrigin);
    if (pubOrigin) expectedOrigins.add(pubOrigin.toLowerCase());
    if (!config.isProduction) {
      try {
        expectedOrigins.add(new URL(c.req.url).origin.toLowerCase());
      } catch {
        // ignore
      }
    }

    const originHeader = (c.req.header('Origin') ?? '').trim();
    if (originHeader) {
      if (originHeader === 'null') return false;
      try {
        return expectedOrigins.has(new URL(originHeader).origin.toLowerCase());
      } catch {
        return false;
      }
    }
    const referer = (c.req.header('Referer') ?? '').trim();
    if (referer) {
      try {
        return expectedOrigins.has(new URL(referer).origin.toLowerCase());
      } catch {
        return false;
      }
    }
    return false;
  }

  function isAllowedFormPostCallbackOrigin(c: Context): boolean {
    const originHeader = (c.req.header('Origin') ?? '').trim();
    if (!originHeader || originHeader === 'null') return false;
    const allowed = new Set<string>();
    const authOrig = safeCspOrigin(config.authOrigin);
    const pubOrig = safeCspOrigin(config.publicOrigin);
    if (authOrig) allowed.add(authOrig.toLowerCase());
    if (pubOrig) allowed.add(pubOrig.toLowerCase());
    if (!config.isProduction) {
      try {
        allowed.add(new URL(c.req.url).origin.toLowerCase());
      } catch {
        // ignore
      }
    }
    try {
      return allowed.has(new URL(originHeader).origin.toLowerCase());
    } catch {
      return false;
    }
  }

  const cspAuthOrigin = safeCspOrigin(config.authOrigin);
  const defaultCsp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    `form-action 'self'${cspAuthOrigin ? ` ${cspAuthOrigin}` : ''}`,
  ].join('; ');

  function applySecurityHeaders(c: Context, pathname: string): void {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Content-Security-Policy', defaultCsp);
    if (isHttpsContext(c)) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (pathname.startsWith('/auth/')) {
      c.header('X-Robots-Tag', 'noindex, nofollow');
    }
    if (pathname !== '/robots.txt' && pathname !== '/assets/demo-sso.js') {
      c.header('Cache-Control', 'no-store');
    }
  }

  // Baseline security headers, Origin Secret Enforcement, and Same-Origin CSRF protection
  app.use('*', async (c, next) => {
    const pathname = new URL(c.req.url).pathname;

    if (pathname !== '/health') {
      const enforceOrigin =
        config.enforceOriginSecret ?? process.env.PASS23_ENFORCE_ORIGIN_SECRET === 'true';
      const expectedSecret = (
        config.originSharedSecret ??
        process.env.PASS23_ORIGIN_SHARED_SECRET ??
        ''
      ).trim();
      if (enforceOrigin) {
        if (!expectedSecret) {
          applySecurityHeaders(c, pathname);
          return c.json(
            { ok: false, error: 'origin_auth_misconfigured', message: 'Origin authentication misconfigured.' },
            503,
          );
        }
        const provided = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
        if (!provided || !timingSafeSecretEqual(expectedSecret, provided)) {
          applySecurityHeaders(c, pathname);
          return c.json(
            { ok: false, error: 'origin_auth_required', message: 'Direct origin access is forbidden.' },
            403,
          );
        }
      }
    }

    const method = c.req.method.toUpperCase();
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      pathname !== OIDC_CALLBACK_PATH &&
      pathname !== EAM_CALLBACK_PATH &&
      !isSameOriginMutation(c)
    ) {
      applySecurityHeaders(c, pathname);
      return c.json(
        { ok: false, error: 'csrf_origin_mismatch', message: 'Cross-origin mutation rejected.' },
        403,
      );
    }

    await next();
    applySecurityHeaders(c, pathname);
  });

  // Static client-side script (zero unsafe-inline scripts)
  app.get('/assets/demo-sso.js', (c) => {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=300');
    return c.body(DEMO_SSO_CLIENT_JS, 200);
  });

  // Health & Robots
  const healthHandler = (c: Context) =>
    c.json({
      ok: true,
      service: config.runtime.serviceName,
      app: 'meridian-australia-enterprise-sso-demo',
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      oidc_configured: config.isConfigured,
      eam_configured: config.eamConfigured,
      region: config.runtime.region,
      scale_to_zero: config.runtime.scaleToZero,
    });
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text('User-agent: *\nDisallow: /auth/\nDisallow: /api/\n', 200);
  });
  app.get('/favicon.ico', (c) => c.body(null, 204));

  // Pages (read-only: never allocate session buckets for anonymous GETs)
  app.get('/', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: 'Overview',
      activeNav: 'home',
      config,
      session,
      discovery,
      bodyHtml: renderHomePage(config, session, discovery),
      includeClientScript: true,
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  app.get('/login', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: '23Pass Login',
      activeNav: 'login',
      config,
      session,
      discovery,
      bodyHtml: renderLoginPage(config, session),
      includeClientScript: true,
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  app.get('/idp-3fa', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: 'Enterprise IdP 3FA',
      activeNav: 'idp-3fa',
      config,
      session,
      discovery,
      bodyHtml: renderIdp3faPage(config, session),
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  app.get('/workspace', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: 'Gated Workspace',
      activeNav: 'workspace',
      config,
      session,
      discovery,
      bodyHtml: renderWorkspacePage(config, session),
      includeClientScript: true,
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  app.get('/inspector', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: 'OIDC Inspector',
      activeNav: 'inspector',
      config,
      session,
      discovery,
      bodyHtml: renderInspectorPage(config, session, discovery),
      includeClientScript: true,
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  app.get('/setup', async (c) => {
    const { session, persisted } = readPageSessionWithQueryNotice(c);
    const discovery = await readDiscovery(false);
    const html = renderLayout({
      title: 'Architecture & Setup',
      activeNav: 'setup',
      config,
      session,
      discovery,
      bodyHtml: renderSetupPage(config, discovery),
    });
    if (persisted) session.lastNotice = null;
    return c.html(html);
  });

  function setFormPostBindingCookie(c: Context, sid: string): void {
    const isHttps = isHttpsContext(c);
    const useSecure = isHttps || !config.allowInsecureLocalCookie;
    const name = useSecure ? PROD_TX_COOKIE : DEV_TX_COOKIE;
    const signed = signToken('sso_tx', sid);
    const attrs = useSecure
      ? 'Path=/; HttpOnly; SameSite=None; Secure; Max-Age=600'
      : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=600';
    c.header('Set-Cookie', `${name}=${signed}; ${attrs}`, { append: true });
  }

  function clearFormPostBindingCookie(c: Context): void {
    const isHttps = isHttpsContext(c);
    const useSecure = isHttps || !config.allowInsecureLocalCookie;
    const name = useSecure ? PROD_TX_COOKIE : DEV_TX_COOKIE;
    const attrs = useSecure
      ? 'Path=/; HttpOnly; SameSite=None; Secure; Max-Age=0'
      : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
    c.header('Set-Cookie', `${name}=; ${attrs}`, { append: true });
  }

  function assertCallbackFreshnessAndExpiry(
    tx: PendingOidcTransaction,
    claims: { auth_time?: number; exp?: number },
  ): void {
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof claims.exp === 'number' && claims.exp < nowSec - AUTH_TIME_SKEW_SECONDS) {
      throw new Error('OIDC id_token has expired.');
    }
    if (tx.promptLogin || tx.requestedMaxAge !== undefined) {
      if (typeof claims.auth_time !== 'number') {
        throw new Error('OIDC id_token is missing auth_time required for fresh authentication.');
      }
      const maxAgeSec = tx.requestedMaxAge ?? 0;
      const minAuthTime = Math.floor(tx.createdAtMs / 1000) - maxAgeSec - AUTH_TIME_SKEW_SECONDS;
      if (claims.auth_time < minAuthTime) {
        throw new Error('OIDC auth_time does not satisfy the requested fresh authentication window.');
      }
    }
  }

  // OIDC Start: Standard Authorization Code + PKCE S256
  app.post('/auth/login', async (c) => {
    if (!checkRateLimit(c, 'auth_start')) {
      return c.json({ ok: false, error: 'rate_limited', message: 'Too many sign-in attempts.' }, 429);
    }

    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);
    const body = parsed.body;

    if (!config.isConfigured) {
      const existing = getExistingSession(c);
      const unconfiguredMsg = `Register ${config.publicOrigin}${OIDC_CALLBACK_PATH} in ${config.appOrigin}/admin/login to activate live redirects to ${config.authOrigin}.`;
      if (existing) {
        existing.session.lastNotice = {
          tone: 'amber',
          title: 'Live OIDC Client ID not configured yet',
          message: unconfiguredMsg,
        };
        pushAudit(existing.session, 'error', 'OIDC login skipped (client_id not configured)', config.authOrigin);
      }
      if (wantsJsonResponse(c)) {
        return c.json(
          {
            ok: false,
            error: 'oidc_not_configured',
            message: unconfiguredMsg,
            setup_url: '/setup',
          },
          503,
        );
      }
      return c.redirect('/setup', 303);
    }

    const { sid, session } = getSession(c);
    pruneExpiredPendingTransactions(session);

    const minStrength = normalizeStrength(readStr(body, 'min_strength', 20), 'standard');
    const requireHardwareKey = readBool(body, 'require_hwk');
    const prompt = readStr(body, 'prompt', 24) === 'login' ? 'login' : undefined;
    const rawMaxAge = readStr(body, 'max_age', 16);
    const maxAge =
      rawMaxAge && /^\d+$/.test(rawMaxAge)
        ? Math.min(86400, Number(rawMaxAge))
        : prompt === 'login'
          ? 0
          : undefined;
    const responseMode: 'query' | 'form_post' =
      readStr(body, 'response_mode', 20).toLowerCase() === 'form_post' ? 'form_post' : 'query';
    const rawPresetId = readStr(body, 'preset_id', 40);
    const presetMeta = findIdpPresetById(rawPresetId);
    const presetId = presetMeta?.id ?? 'pass23_login';
    const actionMeta = findWorkspaceActionById(readStr(body, 'action_id', 80));
    const scenarioLabel = actionMeta
      ? `Step-Up: ${actionMeta.title}`
      : presetMeta
        ? `${presetMeta.shortName} Step-Up (${minStrength.toUpperCase()}${requireHardwareKey ? '+HWK' : ''})`
        : '23Pass Login (PKCE S256)';
    const personaId = findPersonaById(readStr(body, 'persona_id', 60))?.id ?? null;
    const returnTo = sanitizeReturnTo(readStr(body, 'return_to', 120), '/workspace');

    const redirectUri = `${resolveCallbackOrigin(c)}${OIDC_CALLBACK_PATH}`;
    let started: Awaited<ReturnType<typeof startPass23OidcCodeFlow>>;
    try {
      started = await startPass23OidcCodeFlow({
        clientId: config.oidcClientId,
        redirectUri,
        authOrigin: config.authOrigin,
        minStrength,
        requireHardwareKey,
        prompt,
        maxAge,
        responseMode,
      });
    } catch {
      session.lastNotice = {
        tone: 'red',
        title: 'Could not start OIDC authorization request',
        message: 'Unable to prepare the authorization request. Please try again.',
      };
      pushAudit(session, 'error', 'OIDC authorization request build failed');
      return c.redirect('/login?err=auth_start_failed', 303);
    }

    const tx: PendingOidcTransaction = {
      state: started.state,
      nonce: started.nonce,
      codeVerifier: started.codeVerifier,
      redirectUri,
      minStrength,
      requireHardwareKey,
      flowKind: 'code',
      responseMode,
      requestedMaxAge: maxAge,
      promptLogin: prompt === 'login',
      presetId,
      scenarioLabel,
      personaId,
      returnTo,
      createdAtMs: Date.now(),
      sessionSid: sid,
    };
    rememberBounded(session.pendingTransactions, tx.state, tx, MAX_PENDING_TX_PER_SESSION);
    if (responseMode === 'form_post') {
      rememberBounded(formPostTransactions, tx.state, tx, MAX_GLOBAL_FORM_POST_TX);
      setFormPostBindingCookie(c, sid);
    }

    pushAudit(
      session,
      'authorize_redirect',
      `Redirected to ${config.authOrigin}/oidc/authorize (${scenarioLabel})`,
      `acr=${started.acrValues} · response_mode=${responseMode} · PKCE=S256`,
    );

    return c.redirect(started.authorizeUrl, 303);
  });

  // OIDC Start: Microsoft Entra ID External Authentication Method (id_token + form_post)
  app.post('/auth/eam/start', async (c) => {
    if (!checkRateLimit(c, 'auth_start')) {
      return c.json({ ok: false, error: 'rate_limited', message: 'Too many sign-in attempts.' }, 429);
    }

    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);
    const body = parsed.body;

    const minStrength = normalizeStrength(readStr(body, 'min_strength', 20), 'standard');
    const requireHardwareKey = readBool(body, 'require_hwk');
    const prompt = readStr(body, 'prompt', 24) === 'login' ? 'login' : undefined;
    const returnTo = sanitizeReturnTo(readStr(body, 'return_to', 120), '/inspector');

    if (!config.eamConfigured) {
      if (config.isConfigured) {
        const { sid, session } = getSession(c);
        pruneExpiredPendingTransactions(session);
        // Fallback transparently to PKCE Authorization Code + form_post using primary client
        const redirectUri = `${resolveCallbackOrigin(c)}${OIDC_CALLBACK_PATH}`;
        const maxAge = prompt === 'login' ? 0 : undefined;
        let started: Awaited<ReturnType<typeof startPass23OidcCodeFlow>>;
        try {
          started = await startPass23OidcCodeFlow({
            clientId: config.oidcClientId,
            redirectUri,
            authOrigin: config.authOrigin,
            minStrength,
            requireHardwareKey,
            prompt,
            maxAge,
            responseMode: 'form_post',
          });
        } catch {
          return c.redirect('/idp-3fa?err=auth_start_failed', 303);
        }
        const tx: PendingOidcTransaction = {
          state: started.state,
          nonce: started.nonce,
          codeVerifier: started.codeVerifier,
          redirectUri,
          minStrength,
          requireHardwareKey,
          flowKind: 'code',
          responseMode: 'form_post',
          requestedMaxAge: maxAge,
          promptLogin: prompt === 'login',
          presetId: 'entra_eam',
          scenarioLabel: 'Entra ID EAM (PKCE form_post)',
          personaId: session.boundPersonaId,
          returnTo,
          createdAtMs: Date.now(),
          sessionSid: sid,
        };
        rememberBounded(session.pendingTransactions, tx.state, tx, MAX_PENDING_TX_PER_SESSION);
        rememberBounded(formPostTransactions, tx.state, tx, MAX_GLOBAL_FORM_POST_TX);
        setFormPostBindingCookie(c, sid);
        pushAudit(
          session,
          'authorize_redirect',
          'Redirected to Entra ID EAM simulation (PKCE form_post)',
          `acr=${started.acrValues}`,
        );
        return c.redirect(started.authorizeUrl, 303);
      }

      return c.redirect('/setup', 303);
    }

    const { sid, session } = getSession(c);
    pruneExpiredPendingTransactions(session);

    const redirectUri = `${resolveCallbackOrigin(c)}${EAM_CALLBACK_PATH}`;
    let started: ReturnType<typeof startPass23EntraEamFlow>;
    try {
      started = startPass23EntraEamFlow({
        clientId: config.eamClientId,
        redirectUri,
        authOrigin: config.authOrigin,
        minStrength,
        requireHardwareKey,
        prompt,
      });
    } catch {
      return c.redirect('/idp-3fa?err=auth_start_failed', 303);
    }

    const tx: PendingOidcTransaction = {
      state: started.state,
      nonce: started.nonce,
      codeVerifier: '',
      redirectUri,
      minStrength,
      requireHardwareKey,
      flowKind: 'eam_id_token',
      responseMode: 'form_post',
      requestedMaxAge: prompt === 'login' ? 0 : undefined,
      promptLogin: prompt === 'login',
      presetId: 'entra_eam',
      scenarioLabel: 'Microsoft Entra ID EAM (id_token form_post)',
      personaId: session.boundPersonaId,
      returnTo,
      createdAtMs: Date.now(),
      sessionSid: sid,
    };
    rememberBounded(session.pendingTransactions, tx.state, tx, MAX_PENDING_TX_PER_SESSION);
    rememberBounded(formPostTransactions, tx.state, tx, MAX_GLOBAL_FORM_POST_TX);
    setFormPostBindingCookie(c, sid);

    pushAudit(
      session,
      'authorize_redirect',
      `Redirected to ${config.authOrigin}/oidc/authorize (Entra ID EAM id_token form_post)`,
      `acr=${started.acrValues} · response_type=id_token`,
    );
    return c.redirect(started.authorizeUrl, 303);
  });

  // Helper to resolve & consume a pending transaction safely for both query and form_post callbacks
  function consumePendingTx(
    c: Context<{ Variables: DemoSsoVariables }>,
    state: string,
    isFormPost: boolean,
  ): { tx: PendingOidcTransaction; targetSid: string; targetSession: DemoSsoSessionState } | null {
    const cookies = parseCookies(c.req.header('Cookie'));
    const useSecure = isHttpsContext(c) || !config.allowInsecureLocalCookie;
    const sidCookieRaw = useSecure
      ? cookies[PROD_SID_COOKIE]
      : cookies[PROD_SID_COOKIE] ?? cookies[DEV_SID_COOKIE];
    const verifiedSid = verifySignedToken('sso_sid', sidCookieRaw);

    if (!isFormPost) {
      const existing = getExistingSession(c);
      if (!existing) return null;
      pruneExpiredPendingTransactions(existing.session);
      const tx = existing.session.pendingTransactions.get(state);
      if (!tx || tx.responseMode !== 'query') return null;
      existing.session.pendingTransactions.delete(state);
      formPostTransactions.delete(state);
      if (Date.now() - tx.createdAtMs > PENDING_TX_TTL_MS) return null;
      return { tx, targetSid: existing.sid, targetSession: existing.session };
    }

    // form_post cross-site POST: validate short-lived SameSite=None binding cookie OR verified sid cookie
    const txCookieRaw = useSecure
      ? cookies[PROD_TX_COOKIE]
      : cookies[PROD_TX_COOKIE] ?? cookies[DEV_TX_COOKIE];
    const verifiedTxSid = verifySignedToken('sso_tx', txCookieRaw);
    const callerSid =
      verifiedTxSid ||
      verifiedSid ||
      (config.allowInsecureLocalCookie && process.env.NODE_ENV === 'test'
        ? LOCAL_HARNESS_SID
        : null);

    const tx = formPostTransactions.get(state);
    if (!tx || tx.responseMode !== 'form_post') return null;
    if (!callerSid || !timingSafeSecretEqual(tx.sessionSid, callerSid)) {
      return null;
    }
    formPostTransactions.delete(state);
    const targetSession = demoSessions.get(tx.sessionSid);
    if (!targetSession) return null;
    targetSession.pendingTransactions.delete(state);
    if (Date.now() - tx.createdAtMs > PENDING_TX_TTL_MS) return null;
    return { tx, targetSid: tx.sessionSid, targetSession };
  }

  // OIDC Authorization Code Callback (supports both query GET and form_post POST)
  const handleCodeCallback = async (c: Context<{ Variables: DemoSsoVariables }>, isFormPost: boolean) => {
    if (!checkRateLimit(c, 'auth_callback')) {
      return c.json({ ok: false, error: 'rate_limited', message: 'Too many callback attempts.' }, 429);
    }
    if (isFormPost && !isAllowedFormPostCallbackOrigin(c)) {
      return c.json(
        { ok: false, error: 'invalid_callback_origin', message: 'Unexpected OIDC callback Origin.' },
        403,
      );
    }

    const params = Object.create(null) as Record<string, string>;
    if (isFormPost) {
      const parsed = await readBoundedBody(c);
      if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);
      for (const [k, v] of Object.entries(parsed.body)) {
        if (typeof v === 'string') params[k] = v;
      }
    } else {
      const url = new URL(c.req.url);
      for (const [k, v] of url.searchParams.entries()) {
        params[k] = v;
      }
    }

    const state = (params.state ?? '').trim();
    const errorCode = (params.error ?? '').trim().slice(0, 64);
    const errorDesc = (params.error_description ?? '').trim().slice(0, 240);
    const code = (params.code ?? '').trim();

    if (!state) {
      return c.redirect('/login?err=missing_state', 303);
    }

    const matched = consumePendingTx(c, state, isFormPost);
    if (!matched || matched.tx.flowKind !== 'code') {
      // Never allocate or clobber browser session cookies on invalid/unmatched callbacks
      return c.redirect('/login?err=invalid_state', 303);
    }
    if (isFormPost) {
      clearFormPostBindingCookie(c);
    }

    const { tx, targetSid, targetSession } = matched;

    if (errorCode) {
      targetSession.lastNotice = {
        tone: 'amber',
        title: `23Pass returned OIDC error: ${errorCode}`,
        message: errorDesc || 'Authentication was cancelled or denied by policy.',
      };
      pushAudit(targetSession, 'error', `OIDC authorization error (${errorCode})`, errorDesc || undefined);
      return c.redirect('/login', 303);
    }

    if (!code) {
      targetSession.lastNotice = {
        tone: 'red',
        title: 'Missing authorization code',
        message: '23Pass callback did not include an authorization code.',
      };
      pushAudit(targetSession, 'error', 'OIDC callback missing code');
      return c.redirect('/login', 303);
    }

    try {
      const completed = await completePass23OidcCodeFlow({
        clientId: config.oidcClientId,
        clientSecret: config.oidcClientSecret || undefined,
        code,
        redirectUri: tx.redirectUri,
        codeVerifier: tx.codeVerifier,
        expectedNonce: tx.nonce,
        minStrength: tx.minStrength,
        requireHardwareKey: tx.requireHardwareKey,
        authOrigin: config.authOrigin,
        fetchImpl: config.fetchImpl,
      });

      assertCallbackFreshnessAndExpiry(tx, completed.claims);

      targetSession.auth = {
        authenticatedAtIso: new Date().toISOString(),
        flowKind: 'code',
        presetId: tx.presetId,
        scenarioLabel: tx.scenarioLabel,
        claims: completed.claims,
        idToken: completed.idToken,
        decodedIdToken: completed.decoded,
        accessToken: completed.accessToken,
        scope: completed.scope,
        lastUserInfo: null,
        lastUserInfoAtIso: null,
        lastUserInfoLatencyMs: null,
      };
      if (tx.personaId) {
        targetSession.boundPersonaId = tx.personaId;
      }
      targetSession.lastNotice = {
        tone: 'green',
        title: `23Pass RS256 OIDC Verified (${completed.claims.kyc_strength.toUpperCase()}${completed.claims.hardware_key_verified ? ' + HWK' : ''})`,
        message: `Completed ${tx.scenarioLabel} with PKCE S256 & JWKS verification for pairwise sub ${completed.claims.sub}.`,
      };
      pushAudit(
        targetSession,
        'oidc_verified',
        `Verified RS256 id_token (${completed.claims.kyc_strength.toUpperCase()})`,
        `sub=${completed.claims.sub} · acr=${completed.claims.acr ?? '—'} · amr=[${completed.claims.amr.join(',')}]`,
      );
      rotateSessionId(c, targetSid, targetSession);
      return c.redirect(tx.returnTo, 303);
    } catch (err) {
      const msg = sanitizeClientErrorMessage(err, 'OIDC token exchange failed');
      targetSession.lastNotice = {
        tone: 'red',
        title: 'OIDC token verification failed',
        message: msg,
      };
      pushAudit(targetSession, 'error', 'OIDC token exchange/verification failed', msg);
      return c.redirect('/login', 303);
    }
  };

  app.get(OIDC_CALLBACK_PATH, (c) => handleCodeCallback(c, false));
  app.post(OIDC_CALLBACK_PATH, (c) => handleCodeCallback(c, true));

  // Microsoft Entra ID EAM Callback (`POST /auth/eam/callback` with `id_token` + `state`)
  app.post(EAM_CALLBACK_PATH, async (c) => {
    if (!checkRateLimit(c, 'auth_callback')) {
      return c.json({ ok: false, error: 'rate_limited', message: 'Too many callback attempts.' }, 429);
    }
    if (!isAllowedFormPostCallbackOrigin(c)) {
      return c.json(
        { ok: false, error: 'invalid_callback_origin', message: 'Unexpected EAM callback Origin.' },
        403,
      );
    }
    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);

    const state = readStr(parsed.body, 'state', 200);
    const idToken = readStr(parsed.body, 'id_token', 8192);
    const errorCode = readStr(parsed.body, 'error', 64);
    const errorDesc = readStr(parsed.body, 'error_description', 240);

    const matched = state ? consumePendingTx(c, state, true) : null;
    if (!matched || matched.tx.flowKind !== 'eam_id_token') {
      // Never allocate or clobber browser session cookies on invalid/unmatched callbacks
      return c.redirect('/idp-3fa?err=invalid_eam_state', 303);
    }
    clearFormPostBindingCookie(c);

    const { tx, targetSid, targetSession } = matched;

    if (errorCode) {
      targetSession.lastNotice = {
        tone: 'amber',
        title: `Entra EAM returned error: ${errorCode}`,
        message: errorDesc || 'External authentication method was not completed.',
      };
      pushAudit(targetSession, 'error', `Entra EAM error (${errorCode})`, errorDesc || undefined);
      return c.redirect('/idp-3fa', 303);
    }

    if (!idToken) {
      targetSession.lastNotice = {
        tone: 'red',
        title: 'Missing EAM id_token',
        message: 'form_post callback did not contain an id_token.',
      };
      pushAudit(targetSession, 'error', 'Entra EAM callback missing id_token');
      return c.redirect('/idp-3fa', 303);
    }

    try {
      const completed = await completePass23EntraEamIdToken({
        idToken,
        clientId: config.eamClientId,
        expectedNonce: tx.nonce,
        minStrength: tx.minStrength,
        requireHardwareKey: tx.requireHardwareKey,
        authOrigin: config.authOrigin,
        fetchImpl: config.fetchImpl,
      });

      assertCallbackFreshnessAndExpiry(tx, completed.claims);

      targetSession.auth = {
        authenticatedAtIso: new Date().toISOString(),
        flowKind: 'eam_id_token',
        presetId: 'entra_eam',
        scenarioLabel: tx.scenarioLabel,
        claims: completed.claims,
        idToken: completed.idToken,
        decodedIdToken: completed.decoded,
        accessToken: null,
        scope: 'openid profile pass23:assurance',
        lastUserInfo: null,
        lastUserInfoAtIso: null,
        lastUserInfoLatencyMs: null,
      };
      targetSession.lastNotice = {
        tone: 'green',
        title: `Entra ID EAM RS256 id_token Verified (${completed.claims.kyc_strength.toUpperCase()})`,
        message: `Verified form_post id_token signature, nonce, and claims for pairwise sub ${completed.claims.sub}.`,
      };
      pushAudit(
        targetSession,
        'eam_verified',
        `Verified Entra EAM form_post id_token (${completed.claims.kyc_strength.toUpperCase()})`,
        `sub=${completed.claims.sub} · acr=${completed.claims.acr ?? '—'}`,
      );
      rotateSessionId(c, targetSid, targetSession);
      return c.redirect(tx.returnTo, 303);
    } catch (err) {
      const msg = sanitizeClientErrorMessage(err, 'EAM id_token verification failed');
      targetSession.lastNotice = {
        tone: 'red',
        title: 'Entra EAM id_token verification failed',
        message: msg,
      };
      pushAudit(targetSession, 'error', 'Entra EAM id_token verification failed', msg);
      return c.redirect('/idp-3fa', 303);
    }
  });

  // Sign out (rotates session ID, clears auth session, keeps audit trail)
  app.post('/auth/logout', (c) => {
    const existing = getExistingSession(c);
    if (existing) {
      existing.session.auth = null;
      existing.session.lastNotice = {
        tone: 'blue',
        title: 'Signed out of Meridian Enterprise Portal',
        message: 'Your local enterprise OIDC session has been cleared. Sign in again anytime via 23Pass Login.',
      };
      pushAudit(existing.session, 'logout', 'Signed out of local enterprise OIDC session');
      rotateSessionId(c, existing.sid, existing.session);
    }
    if (wantsJsonResponse(c)) {
      return c.json({ ok: true, signed_out: true });
    }
    return c.redirect('/', 303);
  });

  // Full Demo Reset (rotates session ID and clears all local demo state)
  app.post('/api/demo/reset-session', (c) => {
    const existing = getExistingSession(c);
    if (existing) {
      const fresh = createEmptySession();
      fresh.lastNotice = {
        tone: 'blue',
        title: 'Demo session reset',
        message: 'Cleared verified claims, bound profile, workspace approvals, and audit timeline for this browser.',
      };
      rotateSessionId(c, existing.sid, fresh);
    }
    if (wantsJsonResponse(c)) {
      return c.json({ ok: true, reset: true });
    }
    return c.redirect('/', 303);
  });

  // Bind a demo staff persona to the visitor's session
  app.post('/api/sso/bind-persona', async (c) => {
    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);
    const persona = findPersonaById(readStr(parsed.body, 'persona_id', 60));
    if (!persona) {
      return c.json({ ok: false, error: 'invalid_persona', message: 'Unknown staff profile.' }, 400);
    }
    const { session } = getSession(c);
    session.boundPersonaId = persona.id;
    session.lastNotice = {
      tone: 'blue',
      title: `Bound staff profile: ${persona.email}`,
      message: session.auth
        ? `Linked verified pairwise sub ${session.auth.claims.sub} to ${persona.name} (${persona.title}).`
        : `Selected ${persona.name} (${persona.title}) for your next 23Pass Login sign-in.`,
    };
    pushAudit(
      session,
      'persona_bound',
      `Bound corporate profile ${persona.email}`,
      session.auth ? `sub=${session.auth.claims.sub}` : 'Pending next login',
    );
    if (wantsJsonResponse(c)) {
      return c.json({ ok: true, persona });
    }
    return c.redirect('/login', 303);
  });

  // API: Live Session Status (read-only: never allocates session buckets or exposes access_token)
  app.get('/api/sso/status', async (c) => {
    const existing = getExistingSession(c);
    const session = existing?.session ?? createEmptySession();
    const discovery = await readDiscovery(false);
    return c.json({
      ok: true,
      authenticated: Boolean(session.auth),
      oidc_configured: config.isConfigured,
      eam_configured: config.eamConfigured,
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      bound_persona: findPersonaById(session.boundPersonaId) ?? null,
      session: session.auth
        ? {
            authenticated_at: session.auth.authenticatedAtIso,
            flow_kind: session.auth.flowKind,
            preset_id: session.auth.presetId,
            scenario: session.auth.scenarioLabel,
            scope: session.auth.scope,
            has_access_token: Boolean(session.auth.accessToken),
            claims: session.auth.claims,
          }
        : null,
      approvals_count: session.approvals.length,
      audit_count: session.auditTrail.length,
      discovery_ok: discovery.ok,
    });
  });

  // API: Live Discovery & RS256 JWKS inspection (GET is strictly read-only cached)
  app.get('/api/sso/discovery', async (c) => {
    if (!checkRateLimit(c, 'discovery')) {
      return c.json({ ok: false, error: 'rate_limited' }, 429);
    }
    const discovery = await readDiscovery(false);
    return c.json(discovery, discovery.ok ? 200 : 502);
  });

  // API: CSRF-protected discovery cache refresh
  app.post('/api/sso/discovery/refresh', async (c) => {
    if (!checkRateLimit(c, 'discovery')) {
      return c.json({ ok: false, error: 'rate_limited' }, 429);
    }
    const discovery = await readDiscovery(true);
    return c.json(discovery, discovery.ok ? 200 : 502);
  });

  // API: Server-side `/oidc/userinfo` call using session's Bearer access_token
  app.post('/api/sso/userinfo', async (c) => {
    if (!checkRateLimit(c, 'userinfo')) {
      return c.json({ ok: false, error: 'rate_limited' }, 429);
    }
    const existing = getExistingSession(c);
    const session = existing?.session;
    if (!session?.auth?.accessToken) {
      return c.json(
        {
          ok: false,
          error: 'no_access_token',
          message: 'Complete a 23Pass Authorization Code + PKCE sign-in first to obtain a Bearer access_token.',
        },
        401,
      );
    }

    try {
      const { userInfo, latencyMs } = await callPass23UserInfo({
        accessToken: session.auth.accessToken,
        authOrigin: config.authOrigin,
        fetchImpl: config.fetchImpl,
      });
      if (userInfo.sub !== session.auth.claims.sub) {
        throw new Error('UserInfo subject mismatch.');
      }
      session.auth.lastUserInfo = userInfo;
      session.auth.lastUserInfoAtIso = new Date().toISOString();
      session.auth.lastUserInfoLatencyMs = latencyMs;
      pushAudit(
        session,
        'userinfo_fetched',
        `Fetched live /oidc/userinfo (${latencyMs} ms)`,
        `sub=${userInfo.sub} · strength=${userInfo.kyc_strength}`,
      );
      return c.json({ ok: true, latency_ms: latencyMs, userinfo: userInfo });
    } catch (err) {
      const msg = sanitizeClientErrorMessage(err, 'UserInfo call failed');
      pushAudit(session, 'error', 'Live /oidc/userinfo call failed', msg);
      return c.json({ ok: false, error: 'userinfo_failed', message: msg }, 502);
    }
  });

  // API: Verify an RS256 id_token against /.well-known/oidc-jwks.json
  app.post('/api/sso/verify-token', async (c) => {
    if (!checkRateLimit(c, 'verify_token')) {
      return c.json({ ok: false, error: 'rate_limited' }, 429);
    }
    const existing = getExistingSession(c);
    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);

    const rawToken = readStr(parsed.body, 'id_token', 8192);
    if (!rawToken) {
      return c.json({ ok: false, error: 'missing_token', message: 'Provide an id_token to verify.' }, 400);
    }

    const configuredClientIds = Array.from(
      new Set([config.oidcClientId, config.eamClientId].filter(Boolean)),
    );
    if (configuredClientIds.length === 0) {
      return c.json(
        {
          ok: false,
          error: 'oidc_not_configured',
          message: 'No OIDC Client ID is configured on this instance yet.',
        },
        503,
      );
    }

    const preview = decodeJwtPreview(rawToken);
    const previewAud = preview?.payload?.aud;
    const matchedConfiguredClientId = configuredClientIds.find((cid) =>
      Array.isArray(previewAud) ? previewAud.includes(cid) : previewAud === cid,
    );
    const clientIdToCheck =
      matchedConfiguredClientId ??
      (existing?.session.auth?.flowKind === 'eam_id_token'
        ? config.eamClientId || config.oidcClientId
        : config.oidcClientId || config.eamClientId);

    try {
      const verified = await verifySubmittedIdToken({
        idToken: rawToken,
        clientId: clientIdToCheck,
        authOrigin: config.authOrigin,
        fetchImpl: config.fetchImpl,
      });
      if (existing) {
        pushAudit(
          existing.session,
          'token_verified',
          'Verified RS256 id_token signature locally via JWKS',
          `sub=${verified.claims.sub} · aud=${verified.claims.aud}`,
        );
      }
      return c.json({
        ok: true,
        verified: true,
        header: verified.decoded?.header ?? null,
        claims: verified.claims,
      });
    } catch (err) {
      const msg = sanitizeClientErrorMessage(err, 'Token verification failed');
      if (existing) {
        pushAudit(existing.session, 'error', 'Local RS256 id_token verification rejected', msg);
      }
      return c.json({ ok: false, verified: false, error: 'invalid_id_token', message: msg }, 401);
    }
  });

  // API: Execute Assurance-Gated Workspace Action (server-enforced strength, HWK, and auth_time freshness)
  app.post('/api/workspace/action', async (c) => {
    if (!checkRateLimit(c, 'workspace_action')) {
      return c.json({ ok: false, error: 'rate_limited' }, 429);
    }
    const parsed = await readBoundedBody(c);
    if (!parsed.ok) return c.json({ ok: false, error: 'payload_too_large' }, 413);

    const action = findWorkspaceActionById(readStr(parsed.body, 'action_id', 80));
    if (!action) {
      return c.json({ ok: false, error: 'unknown_action', message: 'Unknown workspace action.' }, 400);
    }

    const requiredAcr = buildAcrValue(action.requiredStrength, action.requireHardwareKey);
    const existing = getExistingSession(c);
    const session = existing?.session;
    const auth = session?.auth ?? null;
    if (!session || !auth) {
      if (session) {
        pushAudit(
          session,
          'workspace_action_stepup',
          `Blocked unauthenticated attempt: ${action.title}`,
          `required_acr=${requiredAcr}`,
        );
      }
      return c.json(
        {
          ok: false,
          error: 'authentication_required',
          step_up_required: true,
          required_strength: action.requiredStrength,
          require_hardware_key: action.requireHardwareKey,
          required_acr: requiredAcr,
          message: `Sign in with 23Pass (${action.requiredStrength.toUpperCase()}${action.requireHardwareKey ? ' + Hardware Key' : ''}) to execute "${action.title}".`,
        },
        401,
      );
    }

    if (!satisfiesStrengthTier(auth.claims.kyc_strength, action.requiredStrength)) {
      pushAudit(
        session,
        'workspace_action_stepup',
        `Step-up required for ${action.title}`,
        `actual=${auth.claims.kyc_strength} < required=${action.requiredStrength}`,
      );
      return c.json(
        {
          ok: false,
          error: 'insufficient_assurance_strength',
          step_up_required: true,
          current_strength: auth.claims.kyc_strength,
          required_strength: action.requiredStrength,
          required_acr: requiredAcr,
          message: `Session assurance "${auth.claims.kyc_strength}" is below required "${action.requiredStrength}". Complete 23Pass step-up to continue.`,
        },
        403,
      );
    }

    if (action.requireHardwareKey && !auth.claims.hardware_key_verified) {
      pushAudit(
        session,
        'workspace_action_stepup',
        `Hardware key AAL3 required for ${action.title}`,
        `acr=${auth.claims.acr ?? '—'}`,
      );
      return c.json(
        {
          ok: false,
          error: 'hardware_key_required',
          step_up_required: true,
          required_strength: action.requiredStrength,
          require_hardware_key: true,
          required_acr: requiredAcr,
          message: 'This operation requires a phishing-resistant FIDO2/YubiKey hardware security key (amr includes hwk).',
        },
        403,
      );
    }

    if (action.requireFreshAuthSeconds !== null) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (typeof auth.claims.auth_time !== 'number') {
        pushAudit(
          session,
          'workspace_action_stepup',
          `Fresh re-authentication required for ${action.title}`,
          'auth_time claim absent',
        );
        return c.json(
          {
            ok: false,
            error: 'fresh_auth_required',
            step_up_required: true,
            max_age_seconds: action.requireFreshAuthSeconds,
            required_acr: requiredAcr,
            message: `This privileged operation requires fresh 23Pass authentication with a verified auth_time claim within ${action.requireFreshAuthSeconds}s.`,
          },
          403,
        );
      }
      const ageSec = Math.max(0, nowSec - auth.claims.auth_time);
      if (ageSec > action.requireFreshAuthSeconds) {
        pushAudit(
          session,
          'workspace_action_stepup',
          `Fresh re-authentication required for ${action.title}`,
          `auth_age=${ageSec}s > max=${action.requireFreshAuthSeconds}s`,
        );
        return c.json(
          {
            ok: false,
            error: 'fresh_auth_required',
            step_up_required: true,
            auth_age_seconds: ageSec,
            max_age_seconds: action.requireFreshAuthSeconds,
            required_acr: requiredAcr,
            message: `This privileged operation requires fresh 23Pass authentication within ${action.requireFreshAuthSeconds}s (current age: ${ageSec}s).`,
          },
          403,
        );
      }
    }

    const persona = findPersonaById(session.boundPersonaId);
    const approval = {
      id: crypto.randomBytes(6).toString('hex'),
      actionId: action.id,
      actionTitle: action.title,
      approvedAtIso: new Date().toISOString(),
      sub: auth.claims.sub,
      personaEmail: persona?.email ?? null,
      strength: auth.claims.kyc_strength,
      hardwareKeyVerified: auth.claims.hardware_key_verified,
      acr: auth.claims.acr ?? buildAcrValue(auth.claims.kyc_strength, auth.claims.hardware_key_verified),
    };
    session.approvals.unshift(approval);
    if (session.approvals.length > MAX_APPROVALS) {
      session.approvals.length = MAX_APPROVALS;
    }

    pushAudit(
      session,
      'workspace_action_allowed',
      `Approved: ${action.title}`,
      `sub=${auth.claims.sub} · acr=${approval.acr}`,
    );

    return c.json({
      ok: true,
      approved: true,
      message: `${action.title} authorized under ${approval.acr}.`,
      approval,
    });
  });

  return {
    app,
    warmDiscovery: () => readDiscovery(true),
  };
}
