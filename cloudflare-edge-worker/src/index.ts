/**
 * 23Pass Cloudflare Worker Edge Route Guard Proxy (`cloudflare.try23pass.com.au`).
 *
 * Demonstrates a real customer-owned Cloudflare Worker running `@23pass/node`'s
 * `createCloudflareWorkerHandler` directly on a custom domain in front of an
 * unmodified, zero-SDK Google Cloud Run origin (`pass23-demo-cloudflare-origin`):
 * - Pure Web Crypto & Web Fetch (zero `nodejs_compat` flag required)
 * - Reads native `request.cf` (country, ASN, colo, city, region, TLS, verifiedBotCategory)
 * - Uses `ctx.waitUntil()` for non-blocking ETag policy refreshes against `auth.23pass.com`
 * - Enforces 302 redirects, 401 JSON, 403 hard blocks, and `/__23pass/callback` at the edge
 *   without waking the scale-to-zero Cloud Run origin
 * - Strips EVERY incoming client `X-23Pass-*` / `X-CF-Edge-*` header, injects verified
 *   `X-23Pass-*` context + `X-23Pass-Origin-Secret` + edge telemetry, and streams allowed
 *   requests/responses straight through.
 */

import {
  createCloudflareWorkerHandler,
  PASS23_HEADERS,
  type CloudflareExecutionContextLike,
  type CloudflareIncomingRequest,
  type Pass23RequestContext,
  type SdkPolicySnapshot,
} from '@23pass/node';

const WORKER_TAG = 'pass23-demo-cloudflare';
const DEFAULT_DEMO_HOSTNAME = 'cloudflare.try23pass.com.au';
const LEGACY_CLOUDFLARE_DEMO_HOSTNAMES: ReadonlySet<string> = new Set([
  'demo-cloudflare.23pass.com.au',
  'dev-demo-cloudflare.23pass.com.au',
]);
const UPSTREAM_FETCH_TIMEOUT_MS = 25_000;

/** Client-legitimate 23Pass headers evaluated by Pass23Guard (not counted as forged identity headers). */
const CLIENT_LEGIT_23PASS_HEADERS: ReadonlySet<string> = new Set([
  PASS23_HEADERS.TOKEN.toLowerCase(),
  PASS23_HEADERS.TOKEN_MODE.toLowerCase(),
  PASS23_HEADERS.PROBE.toLowerCase(),
  PASS23_HEADERS.SDK_CLIENT.toLowerCase(),
]);

const STRIPPED_ALT_CDN_AND_ROUTING_HEADERS = [
  'X-Vercel-IP-Country',
  'X-Vercel-IP-City',
  'CloudFront-Viewer-Country',
  'CloudFront-Viewer-Address',
  'X-Client-Geo-Country',
  'X-AppEngine-Country',
  'X-Client-ASN',
  'CF-IPCity',
  'Forwarded',
  'X-Original-URL',
  'X-Rewrite-URL',
] as const;

export type DemoCloudflareWorkerEnv = Omit<
  Env,
  'DEMO_HOSTNAME' | 'PASS23_AUTH_ORIGIN' | 'PASS23_SITE_KEY' | 'UPSTREAM_ORIGIN'
> & {
  DEMO_HOSTNAME?: string;
  PASS23_AUTH_ORIGIN?: string;
  PASS23_SITE_KEY?: string;
  PASS23_SECRET_KEY?: string;
  UPSTREAM_ORIGIN?: string;
  ORIGIN_SHARED_SECRET?: string;
  ALLOW_DEV_HEADERS?: string;
};

interface ExtendedCfProperties {
  country?: string;
  asn?: number;
  asOrganization?: string;
  colo?: string;
  city?: string;
  region?: string;
  tlsVersion?: string;
  httpProtocol?: string;
  verifiedBotCategory?: string;
}

export interface DemoCloudflareWorkerOptions {
  /** Custom fetch for upstream Cloud Run calls (handy for unit & E2E tests). */
  upstreamFetch?: typeof fetch;
  /** Custom fetch for Pass23Guard policy / JWKS / geo calls (handy for tests). */
  guardFetch?: typeof fetch;
  /** Optional static fallback policy snapshot (handy for offline tests). */
  fallbackPolicy?: SdkPolicySnapshot;
  /** Skip remote policy sync when testing with fallbackPolicy. */
  localOnly?: boolean;
}

type EdgeRequest = Request | CloudflareIncomingRequest;

function sanitizeHeaderValue(raw: unknown, maxLen = 96): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
}

function resolveCanonicalHostname(raw: string | undefined): string {
  const stripped = (raw ?? '').trim().toLowerCase().replace(/^https?:\/\//, '');
  const slashIdx = stripped.indexOf('/');
  const cleaned = slashIdx >= 0 ? stripped.slice(0, slashIdx) : stripped;
  if (cleaned && /^[a-z0-9.-]+(?::\d{1,5})?$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_DEMO_HOSTNAME;
}

function extractCfProps(request: EdgeRequest): ExtendedCfProperties {
  const cf = (request as { cf?: ExtendedCfProperties }).cf;
  return cf && typeof cf === 'object' ? cf : {};
}

function extractEdgeRequestId(request: EdgeRequest): string {
  const rawCfRay = (request.headers.get('CF-Ray') ?? '').trim();
  if (/^[A-Za-z0-9._:-]{6,80}$/.test(rawCfRay)) {
    return rawCfRay;
  }
  return globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 16) ?? 'cf-edge-req';
}

function detectClientSpoofedHeaders(headers: Headers): string[] {
  const spoofed: string[] = [];
  headers.forEach((_value, key) => {
    const lower = key.toLowerCase();
    if (lower.startsWith('x-23pass-') && !CLIENT_LEGIT_23PASS_HEADERS.has(lower)) {
      spoofed.push(key);
    } else if (lower.startsWith('x-cf-edge-')) {
      spoofed.push(key);
    }
  });
  return spoofed;
}

function createUpstreamSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(UPSTREAM_FETCH_TIMEOUT_MS);
  }
  return undefined;
}

const PROTECTED_PATH_PREFIXES = [
  '/shop',
  '/drops',
  '/checkout',
  '/merchant-admin',
  '/api/shop',
  '/api/drops',
  '/api/checkout',
  '/api/merchant',
  '/api/admin',
] as const;

function isProtectedDemoPath(pathname: string): boolean {
  let decoded = pathname;
  for (let pass = 0; pass < 3; pass++) {
    if (!decoded.includes('%')) break;
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      // Malformed percent-encoding: fail closed as protected.
      return true;
    }
  }
  const rawSegments = decoded.replace(/\\+/g, '/').split('/');
  const resolved: string[] = [];
  for (const rawSegment of rawSegments) {
    if (!rawSegment) continue;
    const semiIdx = rawSegment.indexOf(';');
    const segment = semiIdx >= 0 ? rawSegment.slice(0, semiIdx) : rawSegment;
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      resolved.pop();
    } else {
      resolved.push(segment.toLowerCase());
    }
  }
  const norm = '/' + resolved.join('/');
  return PROTECTED_PATH_PREFIXES.some((prefix) => norm === prefix || norm.startsWith(`${prefix}/`));
}

function strip23PassSessionCookies(rawCookieHeader: string | null): string | null {
  if (!rawCookieHeader) return null;
  const kept = rawCookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const eq = part.indexOf('=');
      const name = (eq >= 0 ? part.slice(0, eq) : part).trim();
      return name !== '__Host-23pass_session' && name !== '23pass_session';
    });
  return kept.length > 0 ? kept.join('; ') : null;
}

function buildEdgeSecurityHeaders(
  isHttps: boolean,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    ...extra,
  };
  if (isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}

function isLocalHttpRequest(url: URL): boolean {
  return (
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  );
}

function decorateEdgeResponse(
  res: Response,
  opts: {
    isHttps: boolean;
    isDevHost: boolean;
    colo: string;
    requestId: string;
    guardMs: string;
    edgeEnforced: boolean;
  },
): Response {
  const headers = new Headers(res.headers);
  headers.set('X-23Pass-Edge-Worker', WORKER_TAG);
  headers.set('X-23Pass-Edge-Enforced', opts.edgeEnforced ? '1' : '0');
  if (opts.colo) headers.set('X-CF-Edge-Colo', opts.colo);
  if (!headers.has('X-23Pass-Request-Id')) {
    headers.set('X-23Pass-Request-Id', opts.requestId);
  }
  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('X-Frame-Options')) {
    headers.set('X-Frame-Options', 'DENY');
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!headers.has('Permissions-Policy')) {
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  }
  if (opts.isHttps && !headers.has('Strict-Transport-Security')) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (opts.isDevHost && !headers.has('X-Robots-Tag')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  const existingTiming = headers.get('Server-Timing');
  const timingToken = `pass23-edge;dur=${opts.guardMs}`;
  headers.set('Server-Timing', existingTiming ? `${existingTiming}, ${timingToken}` : timingToken);

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

async function forwardToCloudRunOrigin(params: {
  request: EdgeRequest;
  env: DemoCloudflareWorkerEnv;
  pass23: Pass23RequestContext | null;
  edgeConfigured: boolean;
  guardMs: string;
  requestId: string;
  upstreamFetch: typeof fetch;
}): Promise<Response> {
  const { request, env, pass23, edgeConfigured, guardMs, requestId, upstreamFetch } = params;
  const incomingUrl = new URL(request.url);
  const isHttps = incomingUrl.protocol === 'https:';
  const isDevHost = incomingUrl.hostname.toLowerCase().startsWith('dev-');
  const cf = extractCfProps(request);
  const colo = sanitizeHeaderValue(cf.colo, 16).toUpperCase();

  let rawUpstreamOrigin = (env.UPSTREAM_ORIGIN ?? '').trim();
  while (rawUpstreamOrigin.endsWith('/')) {
    rawUpstreamOrigin = rawUpstreamOrigin.slice(0, -1);
  }
  if (!rawUpstreamOrigin) {
    console.error(
      JSON.stringify({
        severity: 'ERROR',
        event: 'missing_upstream_origin',
        worker: WORKER_TAG,
        host: incomingUrl.hostname,
        path: incomingUrl.pathname,
        request_id: requestId,
      }),
    );
    return Response.json(
      {
        error: 'upstream_not_configured',
        message: 'UPSTREAM_ORIGIN is not configured on this Cloudflare Worker.',
        request_id: requestId,
      },
      {
        status: 503,
        headers: buildEdgeSecurityHeaders(isHttps, {
          'Cache-Control': 'no-store',
          'X-23Pass-Edge-Worker': WORKER_TAG,
          'X-23Pass-Request-Id': requestId,
        }),
      },
    );
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(rawUpstreamOrigin);
  } catch {
    return Response.json(
      {
        error: 'invalid_upstream_origin',
        message: 'UPSTREAM_ORIGIN must be a valid http(s) URL.',
        request_id: requestId,
      },
      {
        status: 500,
        headers: buildEdgeSecurityHeaders(isHttps, {
          'Cache-Control': 'no-store',
          'X-23Pass-Edge-Worker': WORKER_TAG,
          'X-23Pass-Request-Id': requestId,
        }),
      },
    );
  }
  upstreamUrl.pathname = incomingUrl.pathname;
  upstreamUrl.search = incomingUrl.search;

  // Record any spoofed client headers BEFORE unconditional stripping so `/inspector` can prove it live
  const spoofedHeaders = detectClientSpoofedHeaders(request.headers);

  const upstreamHeaders = new Headers(request.headers);
  // Strip ALL incoming X-23Pass-* and X-CF-Edge-* headers unconditionally
  const keysToStrip: string[] = [];
  upstreamHeaders.forEach((_val, key) => {
    const lower = key.toLowerCase();
    if (lower.startsWith('x-23pass-') || lower.startsWith('x-cf-edge-')) {
      keysToStrip.push(key);
    }
  });
  for (const key of keysToStrip) {
    upstreamHeaders.delete(key);
  }
  for (const headerName of STRIPPED_ALT_CDN_AND_ROUTING_HEADERS) {
    upstreamHeaders.delete(headerName);
  }

  // Strip sealed 23Pass session cookies before forwarding to the zero-SDK origin
  const sanitizedCookieHeader = strip23PassSessionCookies(upstreamHeaders.get('Cookie'));
  if (sanitizedCookieHeader) {
    upstreamHeaders.set('Cookie', sanitizedCookieHeader);
  } else {
    upstreamHeaders.delete('Cookie');
  }

  // Cloud Run requires Host to match its *.run.app origin host
  upstreamHeaders.set('Host', upstreamUrl.host);
  upstreamHeaders.set('X-Forwarded-Host', incomingUrl.host);
  upstreamHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(/:$/, ''));
  const cfConnectingIp = (request.headers.get('CF-Connecting-IP') ?? '').trim();
  upstreamHeaders.delete('X-Real-IP');
  upstreamHeaders.delete('X-Forwarded-For');
  if (cfConnectingIp) {
    upstreamHeaders.set('X-Real-IP', cfConnectingIp);
    upstreamHeaders.set('X-Forwarded-For', cfConnectingIp);
  }

  // Authenticate edge-proxied traffic to the zero-SDK Cloud Run origin
  const originSecret = (env.ORIGIN_SHARED_SECRET ?? '').trim();
  if (originSecret) {
    upstreamHeaders.set('X-23Pass-Origin-Secret', originSecret);
  }
  upstreamHeaders.set(PASS23_HEADERS.REQUEST_ID, requestId);

  // Inject ONLY verified 23Pass identity headers from Pass23Guard
  if (pass23) {
    upstreamHeaders.set(PASS23_HEADERS.VERIFIED, pass23.verified ? '1' : '0');
    upstreamHeaders.set(PASS23_HEADERS.DECISION, pass23.decision);
    upstreamHeaders.set(PASS23_HEADERS.COUNTRY, pass23.country);
    upstreamHeaders.set(PASS23_HEADERS.ROUTE, pass23.route);
    if (pass23.userId) upstreamHeaders.set(PASS23_HEADERS.USER_ID, pass23.userId);
    if (pass23.lane) upstreamHeaders.set(PASS23_HEADERS.LANE, pass23.lane);
    if (pass23.strength) upstreamHeaders.set(PASS23_HEADERS.STRENGTH, pass23.strength);
    if (pass23.hardwareKeyVerified) upstreamHeaders.set(PASS23_HEADERS.HARDWARE_KEY, 'true');
    if (pass23.breakGlassCode) {
      upstreamHeaders.set(PASS23_HEADERS.BREAK_GLASS_CODE, pass23.breakGlassCode);
    }
    if (pass23.decision === 'monitor_would_gate') {
      upstreamHeaders.set(PASS23_HEADERS.MONITOR_WOULD_GATE, '1');
    }
    if (pass23.failOpenState) {
      upstreamHeaders.set(PASS23_HEADERS.FAIL_OPEN, pass23.failOpenState);
    }
    if (pass23.failOpenReason) {
      upstreamHeaders.set(PASS23_HEADERS.FAIL_OPEN_REASON, pass23.failOpenReason);
    }
  } else {
    upstreamHeaders.set(PASS23_HEADERS.VERIFIED, '0');
    upstreamHeaders.set(PASS23_HEADERS.DECISION, 'unconfigured');
    const rawCountry = sanitizeHeaderValue(
      cf.country ?? request.headers.get('CF-IPCountry') ?? '',
      8,
    ).toUpperCase();
    upstreamHeaders.set(
      PASS23_HEADERS.COUNTRY,
      rawCountry === 'T1' ? 'XX' : /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'XX',
    );
    upstreamHeaders.set(PASS23_HEADERS.ROUTE, incomingUrl.pathname || '/');
  }

  // Forward native Cloudflare edge signals so the origin's Edge Inspector can render them live
  upstreamHeaders.set('X-CF-Edge-Worker', WORKER_TAG);
  upstreamHeaders.set('X-CF-Edge-Configured', edgeConfigured ? '1' : '0');
  upstreamHeaders.set('X-CF-Edge-Guard-Ms', guardMs);
  upstreamHeaders.set('X-CF-Edge-Request-Id', requestId);
  if (colo) upstreamHeaders.set('X-CF-Edge-Colo', colo);

  const cfCountryRaw = sanitizeHeaderValue(
    cf.country ?? request.headers.get('CF-IPCountry') ?? '',
    8,
  ).toUpperCase();
  const cfCountry = cfCountryRaw === 'T1' ? 'XX' : cfCountryRaw;
  if (/^[A-Z]{2}$/.test(cfCountry)) upstreamHeaders.set('X-CF-Edge-Country', cfCountry);
  if (typeof cf.asn === 'number' && Number.isFinite(cf.asn)) {
    upstreamHeaders.set('X-CF-Edge-ASN', String(cf.asn));
  }
  const asOrg = sanitizeHeaderValue(cf.asOrganization, 96);
  if (asOrg) upstreamHeaders.set('X-CF-Edge-ASOrg', asOrg);
  const city = sanitizeHeaderValue(cf.city, 64);
  if (city) upstreamHeaders.set('X-CF-Edge-City', city);
  const region = sanitizeHeaderValue(cf.region, 64);
  if (region) upstreamHeaders.set('X-CF-Edge-Region', region);
  const tlsVersion = sanitizeHeaderValue(cf.tlsVersion, 24);
  if (tlsVersion) upstreamHeaders.set('X-CF-Edge-TLS', tlsVersion);
  const httpProtocol = sanitizeHeaderValue(cf.httpProtocol, 24);
  if (httpProtocol) upstreamHeaders.set('X-CF-Edge-HTTP', httpProtocol);
  const botCategory = sanitizeHeaderValue(cf.verifiedBotCategory, 64);
  if (botCategory) upstreamHeaders.set('X-CF-Edge-Bot-Category', botCategory);

  if (spoofedHeaders.length > 0) {
    upstreamHeaders.set('X-CF-Edge-Spoof-Stripped', String(spoofedHeaders.length));
    upstreamHeaders.set('X-CF-Edge-Spoof-Names', spoofedHeaders.slice(0, 10).join(','));
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const maxAttempts = hasBody ? 1 : 2;
  let upstreamRes: Response | null = null;
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const signal = createUpstreamSignal();
      const fetchInit: RequestInit & { duplex?: 'half' } = {
        method,
        headers: upstreamHeaders,
        redirect: 'manual',
        ...(hasBody && request.body ? { body: request.body, duplex: 'half' } : {}),
        ...(signal ? { signal } : {}),
      };
      upstreamRes = await upstreamFetch(upstreamUrl.toString(), fetchInit);
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
  }

  if (!upstreamRes) {
    console.error(
      JSON.stringify({
        severity: 'ERROR',
        event: 'demo_cloudflare_origin_fetch_error',
        worker: WORKER_TAG,
        host: incomingUrl.hostname,
        path: incomingUrl.pathname,
        colo: colo || null,
        request_id: requestId,
        message: lastErr instanceof Error ? lastErr.message : String(lastErr),
      }),
    );
    return Response.json(
      {
        error: 'upstream_unavailable',
        message: 'Unable to reach Outback Supply Co. Sydney Cloud Run origin. Please retry shortly.',
        request_id: requestId,
      },
      {
        status: 502,
        headers: buildEdgeSecurityHeaders(isHttps, {
          'Cache-Control': 'no-store',
          'X-23Pass-Edge-Worker': WORKER_TAG,
          'X-23Pass-Request-Id': requestId,
          ...(colo ? { 'X-CF-Edge-Colo': colo } : {}),
        }),
      },
    );
  }

  const body = method === 'HEAD' ? null : upstreamRes.body;
  return decorateEdgeResponse(
    new Response(body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: upstreamRes.headers,
    }),
    {
      isHttps,
      isDevHost,
      colo,
      requestId,
      guardMs,
      edgeEnforced: false,
    },
  );
}

export function createDemoCloudflareWorker(options: DemoCloudflareWorkerOptions = {}): {
  fetch(
    request: Request,
    env: DemoCloudflareWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response>;
} {
  const upstreamFetch = options.upstreamFetch ?? fetch;
  // Strictly per-Request WeakMap (zero cross-request leakage, auto-GC'd when Request ends)
  const requestMeta = new WeakMap<
    EdgeRequest,
    { startMs: number; requestId: string; allowed: boolean }
  >();

  const guardedWorker = createCloudflareWorkerHandler<DemoCloudflareWorkerEnv>({
    config: (env, request) => {
      const url = new URL(request.url);
      return {
        siteKey: (env.PASS23_SITE_KEY ?? '').trim(),
        secretKey: (env.PASS23_SECRET_KEY ?? '').trim(),
        authOrigin: (env.PASS23_AUTH_ORIGIN ?? 'https://auth.23pass.com').trim(),
        trustedGeoProvider: 'cloudflare',
        allowInsecureLocalCookie: isLocalHttpRequest(url),
        allowDevHeaders: (env.ALLOW_DEV_HEADERS ?? '').trim().toLowerCase() === 'true',
        ...(options.guardFetch ? { fetchImpl: options.guardFetch } : {}),
        ...(options.fallbackPolicy ? { fallbackPolicy: options.fallbackPolicy } : {}),
        ...(options.localOnly ? { localOnly: true } : {}),
      };
    },
    onAllow: async (request, env, _ctx, pass23) => {
      const meta = requestMeta.get(request);
      if (meta) meta.allowed = true;
      const guardMs = Math.max(
        0.01,
        performance.now() - (meta?.startMs ?? performance.now()),
      ).toFixed(2);
      const requestId = meta?.requestId ?? extractEdgeRequestId(request);
      return forwardToCloudRunOrigin({
        request,
        env,
        pass23,
        edgeConfigured: true,
        guardMs,
        requestId,
        upstreamFetch,
      });
    },
  });

  return {
    async fetch(
      request: Request,
      env: DemoCloudflareWorkerEnv,
      ctx: ExecutionContext,
    ): Promise<Response> {
      const incomingUrl = new URL(request.url);
      const incomingHostname = incomingUrl.hostname.toLowerCase();
      const canonicalHostname = resolveCanonicalHostname(env.DEMO_HOSTNAME);
      const isHttps = incomingUrl.protocol === 'https:';
      const isDevHost = incomingHostname.startsWith('dev-');
      const cf = extractCfProps(request);
      const colo = sanitizeHeaderValue(cf.colo, 16).toUpperCase();
      const requestId = extractEdgeRequestId(request);

      // Permanent 301 redirect from legacy *.23pass.com.au hostnames to canonical try23pass.com.au host
      if (
        LEGACY_CLOUDFLARE_DEMO_HOSTNAMES.has(incomingHostname) &&
        canonicalHostname !== incomingHostname
      ) {
        const redirectLocation = `https://${canonicalHostname}${incomingUrl.pathname}${incomingUrl.search}`;
        return new Response(null, {
          status: 301,
          headers: buildEdgeSecurityHeaders(isHttps, {
            Location: redirectLocation,
            'Cache-Control': 'public, max-age=300',
            'X-23Pass-Edge-Worker': WORKER_TAG,
            'X-23Pass-Request-Id': requestId,
            ...(colo ? { 'X-CF-Edge-Colo': colo } : {}),
          }),
        });
      }

      const siteKey = (env.PASS23_SITE_KEY ?? '').trim();
      const secretKey = (env.PASS23_SECRET_KEY ?? '').trim();
      const isConfigured = Boolean(siteKey && secretKey);

      // Fast edge-only health check (answers directly from Cloudflare PoP without waking Cloud Run)
      if (
        (request.method === 'GET' || request.method === 'HEAD') &&
        incomingUrl.pathname === '/__edge-health'
      ) {
        const payload = {
          ok: true,
          worker: WORKER_TAG,
          hostname: canonicalHostname,
          colo: colo || 'local',
          country: sanitizeHeaderValue(cf.country, 8) || null,
          guard_configured: isConfigured,
          upstream_configured: Boolean((env.UPSTREAM_ORIGIN ?? '').trim()),
          origin_secret_configured: Boolean((env.ORIGIN_SHARED_SECRET ?? '').trim()),
          request_id: requestId,
        };
        return new Response(request.method === 'HEAD' ? null : JSON.stringify(payload), {
          status: 200,
          headers: buildEdgeSecurityHeaders(isHttps, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-23Pass-Edge-Worker': WORKER_TAG,
            'X-23Pass-Request-Id': requestId,
            ...(colo ? { 'X-CF-Edge-Colo': colo } : {}),
          }),
        });
      }

      try {
        if (!isConfigured) {
          if (isProtectedDemoPath(incomingUrl.pathname)) {
            return Response.json(
              {
                error: 'edge_guard_unconfigured',
                message: 'Protected demo route is unavailable while edge Route Guard credentials are not configured.',
                request_id: requestId,
              },
              {
                status: 503,
                headers: buildEdgeSecurityHeaders(isHttps, {
                  'Cache-Control': 'no-store',
                  'X-23Pass-Edge-Worker': WORKER_TAG,
                  'X-23Pass-Edge-Enforced': '1',
                  'X-23Pass-Request-Id': requestId,
                  ...(colo ? { 'X-CF-Edge-Colo': colo } : {}),
                }),
              },
            );
          }
          return await forwardToCloudRunOrigin({
            request,
            env,
            pass23: null,
            edgeConfigured: false,
            guardMs: '0.00',
            requestId,
            upstreamFetch,
          });
        }

        const startMs = performance.now();
        const meta = { startMs, requestId, allowed: false };
        requestMeta.set(request, meta);

        const res = await guardedWorker.fetch(
          request as CloudflareIncomingRequest,
          env,
          ctx as CloudflareExecutionContextLike,
        );

        if (meta.allowed) {
          return res;
        }

        // Request was intercepted right at the Cloudflare Edge (302 / 401 / 403 / callback) — Cloud Run never woke up
        const guardMs = Math.max(0.01, performance.now() - startMs).toFixed(2);
        console.log(
          JSON.stringify({
            severity: 'INFO',
            event: 'demo_cloudflare_edge_intercept',
            worker: WORKER_TAG,
            host: incomingUrl.hostname,
            path: incomingUrl.pathname,
            method: request.method,
            status: res.status,
            colo: colo || null,
            country: sanitizeHeaderValue(cf.country, 8) || null,
            guard_ms: Number(guardMs),
            request_id: requestId,
          }),
        );
        return decorateEdgeResponse(res, {
          isHttps,
          isDevHost,
          colo,
          requestId,
          guardMs,
          edgeEnforced: true,
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            severity: 'ERROR',
            event: 'demo_cloudflare_worker_unhandled_error',
            worker: WORKER_TAG,
            host: incomingUrl.hostname,
            path: incomingUrl.pathname,
            colo: colo || null,
            request_id: requestId,
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return Response.json(
          {
            error: 'edge_proxy_error',
            message: 'Unexpected error in Cloudflare Edge Route Guard proxy.',
            request_id: requestId,
          },
          {
            status: 500,
            headers: buildEdgeSecurityHeaders(isHttps, {
              'Cache-Control': 'no-store',
              'X-23Pass-Edge-Worker': WORKER_TAG,
              'X-23Pass-Request-Id': requestId,
            }),
          },
        );
      }
    },
  };
}

export default createDemoCloudflareWorker() satisfies ExportedHandler<DemoCloudflareWorkerEnv>;
