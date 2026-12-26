import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import {
  resolvePlaygroundPublicOrigin,
  type OidcResponseMode,
  type OidcResponseType,
  type OidcTokenAuthMethod,
  type PlaygroundOidcConfig,
} from './config.js';
import { CookieSealer } from './cookie-seal.js';
import {
  buildOidcAuthorizationPlan,
  callUserInfoEndpoint,
  exchangeAuthorizationCode,
  fetchLiveOidcDiscovery,
  normalizeIssuerOrigin,
  sanitizeOidcFlowParams,
  verifyAndInspectIdToken,
  type LiveDiscoveryInspection,
  type VerificationCheck,
} from './oidc-inspector.js';
import { PLAYGROUND_CLIENT_JS } from './views/client-script.js';
import {
  renderPlaygroundPage,
  type FlowTraceSnapshot,
} from './views/page.js';
import { PLAYGROUND_CSS } from './views/styles.js';

const PROD_TX_COOKIE = '__Host-p23_oidc_tx';
const DEV_TX_COOKIE = 'p23_oidc_tx';
const PROD_SID_COOKIE = '__Host-p23_oidc_sid';
const DEV_SID_COOKIE = 'p23_oidc_sid';
const PROD_RES_COOKIE = '__Host-p23_oidc_res';
const DEV_RES_COOKIE = 'p23_oidc_res';

const MAX_BODY_BYTES = 32 * 1024; // 32 KB cap
const MAX_SESSIONS = 400;
const MAX_SPENT_STATES = 2000;
const TX_TTL_SECONDS = 600; // 10 minutes
const SESSION_TTL_SECONDS = 3600; // 1 hour
const DISCOVERY_CACHE_TTL_MS = 30_000;
const DISCOVERY_REFRESH_COOLDOWN_MS = 15_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_PER_IP = 60;
const RATE_LIMIT_GLOBAL = 300;

const NOTICE_CATALOG: ReadonlyMap<string, { tone: 'warn' | 'info' | 'error' | 'success'; text: string }> = new Map([
  [
    'missing_transaction',
    {
      tone: 'warn',
      text: 'No active pending OIDC transaction cookie matched this callback. Launch a fresh flow from the playground (transactions expire after 10 minutes and are single-use).',
    },
  ],
  [
    'state_mismatch',
    {
      tone: 'error',
      text: 'Callback rejected (state_mismatch): CSRF state did not match the sealed AES-256-GCM transaction cookie. Token exchange was aborted.',
    },
  ],
  [
    'replay_blocked',
    {
      tone: 'error',
      text: 'Callback rejected (replay_blocked): this OIDC transaction state was already consumed. Start a new flow.',
    },
  ],
  [
    'protocol_mismatch',
    {
      tone: 'error',
      text: 'Callback rejected (protocol_mismatch): callback HTTP method, issuer, or response type did not match the initiated OIDC transaction.',
    },
  ],
  [
    'origin_rejected',
    {
      tone: 'error',
      text: 'Callback rejected: POST /callback Origin header did not match the configured 23Pass authorization server.',
    },
  ],
  [
    'rate_limited',
    {
      tone: 'warn',
      text: 'Too many OIDC callback requests. Please wait a moment and try again.',
    },
  ],
]);

interface PendingOidcTransaction {
  sid: string;
  state: string;
  nonce: string;
  codeVerifier: string | null;
  clientMode: 'default' | 'custom';
  clientId: string;
  tokenAuthMethod: OidcTokenAuthMethod;
  responseType: OidcResponseType;
  responseMode: OidcResponseMode;
  scope: string;
  acrValues: string;
  prompt: string;
  maxAge: string;
  usePkce: boolean;
  presetId?: string;
  redirectUri: string;
  authorizeUrl: string;
  startedAtSec: number;
}

interface CompactResultCookie {
  traceId: string;
  completedAtIso: string;
  callbackMethod: 'GET' | 'POST';
  clientMode: 'default' | 'custom';
  clientId: string;
  presetId?: string;
  responseType: OidcResponseType;
  responseMode: OidcResponseMode;
  scope: string;
  acrValues: string;
  prompt: string;
  maxAge: string;
  usePkce: boolean;
  redirectUri: string;
  expectedNonce: string;
  startedAtSec: number;
  idToken?: string;
  callbackError?: { error: string; errorDescription: string };
}

interface SessionBucket {
  latestTrace: FlowTraceSnapshot | null;
  accessToken: string | null;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && !(name in out)) {
      out[name] = val;
    }
  }
  return out;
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

function resolveClientIp(c: Context, trustedGeoProvider: string): string {
  if (trustedGeoProvider === 'cloudflare') {
    const cfIp = (c.req.header('CF-Connecting-IP') ?? '').trim();
    if (cfIp) return cfIp;
  }
  const xff = (c.req.header('X-Forwarded-For') ?? '').trim();
  if (xff) {
    const last = xff.split(',').pop()?.trim();
    if (last) return last;
  }
  return 'local';
}

function rememberBounded<T>(map: Map<string, T>, key: string, value: T, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

async function parseBoundedBody(
  c: Context,
  options: { maxBytes?: number; requireJson?: boolean } = {},
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: 400 | 413 | 415; error: string }
> {
  const maxBytes = options.maxBytes ?? MAX_BODY_BYTES;
  const ct = (c.req.header('Content-Type') ?? '').toLowerCase();
  if (options.requireJson && !ct.includes('application/json')) {
    return { ok: false, status: 415, error: 'Content-Type must be application/json.' };
  }
  const contentLength = Number.parseInt(c.req.header('Content-Length') ?? '', 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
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
        return { ok: false, status: 413, error: 'Request payload too large.' };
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
  if (!options.requireJson && ct.includes('application/x-www-form-urlencoded')) {
    const form = new URLSearchParams(rawText);
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const [k, v] of form.entries()) {
      out[k] = v;
    }
    return { ok: true, body: out };
  }
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, body: parsed as Record<string, unknown> };
    }
    return { ok: false, status: 400, error: 'Expected JSON object payload.' };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}

function sanitizeCallbackErrorCode(raw: string): string {
  const cleaned = raw.trim().slice(0, 64);
  return /^[A-Za-z0-9_.-]{1,64}$/.test(cleaned) ? cleaned : 'oidc_error';
}

function sanitizeCallbackErrorDescription(raw: string): string {
  return raw.replace(/[\r\n\x00-\x1f\x7f]/g, ' ').trim().slice(0, 240);
}

export interface PlaygroundOidcAppInstance {
  app: Hono;
}

export function createPlaygroundOidcApp(config: PlaygroundOidcConfig): PlaygroundOidcAppInstance {
  const app = new Hono();
  const fetchImpl = config.fetchImpl ?? fetch;

  if (config.isProduction && (!config.cookieSecret || config.cookieSecret.length < 32)) {
    throw new Error(
      'PASS23_COOKIE_SECRET (>= 32 chars) is required in production for @23pass/playground-oidc.',
    );
  }
  const secretMaterial = config.cookieSecret || crypto.randomBytes(32).toString('hex');
  const txSealer = new CookieSealer(secretMaterial, 'tx');
  const sidSealer = new CookieSealer(secretMaterial, 'sid');
  const resSealer = new CookieSealer(secretMaterial, 'res');

  const sessions = new Map<string, SessionBucket>();
  const spentStates = new Map<string, number>();
  const ipRateBuckets = new Map<string, { count: number; resetAt: number }>();
  let globalRateBucket = { count: 0, resetAt: 0 };

  let cachedDiscovery: { data: LiveDiscoveryInspection; expiresAt: number; fetchedAt: number } | null = null;

  const publicOrigin = resolvePlaygroundPublicOrigin(
    config.hostname,
    config.allowInsecureLocalCookie,
  );
  const redirectUri = `${publicOrigin}/callback`;
  const expectedIssuerOrigin = normalizeIssuerOrigin(config.authOrigin);
  const authCspOrigin = safeCspOrigin(config.authOrigin);
  const cspHeader = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    `form-action 'self'${authCspOrigin ? ` ${authCspOrigin}` : ''}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; ');

  function applySecurityHeaders(c: Context): void {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Content-Security-Policy', cspHeader);
    if (isHttpsContext(c)) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  }

  function isStateAlreadySpent(state: string): boolean {
    const now = Date.now();
    const exp = spentStates.get(state);
    if (exp === undefined) return false;
    if (exp <= now) {
      spentStates.delete(state);
      return false;
    }
    return true;
  }

  function markStateSpent(state: string): void {
    const now = Date.now();
    if (spentStates.size >= MAX_SPENT_STATES) {
      for (const [k, exp] of spentStates) {
        if (exp <= now) spentStates.delete(k);
        if (spentStates.size < MAX_SPENT_STATES) break;
      }
    }
    rememberBounded(spentStates, state, now + TX_TTL_SECONDS * 1000, MAX_SPENT_STATES);
  }

  function checkRateLimit(c: Context): boolean {
    const now = Date.now();
    if (now >= globalRateBucket.resetAt) {
      globalRateBucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    }
    globalRateBucket.count += 1;
    if (globalRateBucket.count > RATE_LIMIT_GLOBAL) return false;

    const ip = resolveClientIp(c, config.trustedGeoProvider);
    const entry = ipRateBuckets.get(ip);
    if (!entry || now >= entry.resetAt) {
      rememberBounded(ipRateBuckets, ip, { count: 1, resetAt: now + RATE_WINDOW_MS }, 2048);
      return true;
    }
    entry.count += 1;
    return entry.count <= RATE_LIMIT_PER_IP;
  }

  function isSameOriginMutationAllowed(c: Context): boolean {
    const origin = (c.req.header('Origin') ?? '').trim();
    const secFetchSite = (c.req.header('Sec-Fetch-Site') ?? '').trim().toLowerCase();
    const allowedOrigins = new Set<string>([publicOrigin]);
    if (config.allowInsecureLocalCookie) {
      try {
        const parsed = new URL(c.req.url);
        if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
          allowedOrigins.add(parsed.origin);
        }
      } catch {
        // ignore
      }
    }
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      return false;
    }
    if (origin) {
      return allowedOrigins.has(origin);
    }
    if (secFetchSite === 'same-origin') {
      return true;
    }
    return false;
  }

  function isAllowedFormPostCallbackOrigin(c: Context): boolean {
    const origin = (c.req.header('Origin') ?? '').trim();
    if (!origin) return true;
    if (origin === 'null') return false;
    const allowed = new Set<string>([expectedIssuerOrigin, publicOrigin]);
    return allowed.has(origin);
  }

  function useSecureCookies(c: Context): boolean {
    return isHttpsContext(c) || !config.allowInsecureLocalCookie;
  }

  function appendCookie(
    c: Context,
    name: string,
    value: string,
    opts: { maxAge: number; secure: boolean; sameSite: 'Lax' | 'None' },
  ) {
    const attrs = [
      `Path=/`,
      `Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`,
      `HttpOnly`,
      `SameSite=${opts.sameSite}`,
    ];
    if (opts.secure || opts.sameSite === 'None') {
      attrs.push('Secure');
    }
    c.header('Set-Cookie', `${name}=${value}; ${attrs.join('; ')}`, { append: true });
  }

  function readOrCreateSid(c: Context, createIfMissing: boolean): string | null {
    const cookies = parseCookies(c.req.header('Cookie'));
    const raw =
      cookies[PROD_SID_COOKIE] ??
      (config.allowInsecureLocalCookie ? cookies[DEV_SID_COOKIE] : undefined);
    const existing = sidSealer.unseal<{ sid: string }>(raw);
    if (existing?.sid && /^[a-f0-9]{32}$/.test(existing.sid)) {
      return existing.sid;
    }
    if (!createIfMissing) return null;
    const newSid = crypto.randomBytes(16).toString('hex');
    const secure = useSecureCookies(c);
    appendCookie(c, secure ? PROD_SID_COOKIE : DEV_SID_COOKIE, sidSealer.seal({ sid: newSid }, SESSION_TTL_SECONDS), {
      maxAge: SESSION_TTL_SECONDS,
      secure,
      sameSite: 'Lax',
    });
    return newSid;
  }

  function getOrCreateSessionBucket(sid: string): SessionBucket {
    const existing = sessions.get(sid);
    if (existing) {
      sessions.delete(sid);
      sessions.set(sid, existing);
      return existing;
    }
    const created: SessionBucket = { latestTrace: null, accessToken: null };
    rememberBounded(sessions, sid, created, MAX_SESSIONS);
    return created;
  }

  function readPendingTx(c: Context): PendingOidcTransaction | null {
    const cookies = parseCookies(c.req.header('Cookie'));
    const raw =
      cookies[PROD_TX_COOKIE] ??
      (config.allowInsecureLocalCookie ? cookies[DEV_TX_COOKIE] : undefined);
    return txSealer.unseal<PendingOidcTransaction>(raw);
  }

  function clearPendingTxCookie(c: Context) {
    const secure = useSecureCookies(c);
    appendCookie(c, secure ? PROD_TX_COOKIE : DEV_TX_COOKIE, '', {
      maxAge: 0,
      secure,
      sameSite: secure ? 'None' : 'Lax',
    });
  }

  function writeCompactResultCookie(c: Context, data: CompactResultCookie) {
    const sealed = resSealer.seal(data, SESSION_TTL_SECONDS);
    // Stay safely below 4 KB browser cookie budget
    if (sealed.length > 3800) {
      const trimmed: CompactResultCookie = { ...data, idToken: undefined };
      const smaller = resSealer.seal(trimmed, SESSION_TTL_SECONDS);
      if (smaller.length > 3800) return;
      const secure = useSecureCookies(c);
      appendCookie(c, secure ? PROD_RES_COOKIE : DEV_RES_COOKIE, smaller, {
        maxAge: SESSION_TTL_SECONDS,
        secure,
        sameSite: 'Lax',
      });
      return;
    }
    const secure = useSecureCookies(c);
    appendCookie(c, secure ? PROD_RES_COOKIE : DEV_RES_COOKIE, sealed, {
      maxAge: SESSION_TTL_SECONDS,
      secure,
      sameSite: 'Lax',
    });
  }

  async function hydrateTraceFromCookie(c: Context): Promise<FlowTraceSnapshot | null> {
    const cookies = parseCookies(c.req.header('Cookie'));
    const raw =
      cookies[PROD_RES_COOKIE] ??
      (config.allowInsecureLocalCookie ? cookies[DEV_RES_COOKIE] : undefined);
    const compact = resSealer.unseal<CompactResultCookie>(raw);
    if (!compact) return null;

    const idTokenInspection = compact.idToken
      ? await verifyAndInspectIdToken({
          idToken: compact.idToken,
          authOrigin: config.authOrigin,
          clientId: compact.clientId,
          expectedNonce: compact.expectedNonce,
          requestedAcr: compact.acrValues,
          requestedMaxAge: compact.maxAge,
          authStartedAtSec: compact.startedAtSec,
          fetchImpl,
        })
      : null;

    return {
      traceId: compact.traceId,
      completedAtIso: compact.completedAtIso,
      callbackMethod: compact.callbackMethod,
      clientMode: compact.clientMode,
      clientId: compact.clientId,
      presetId: compact.presetId,
      responseType: compact.responseType,
      responseMode: compact.responseMode,
      scope: compact.scope,
      acrValues: compact.acrValues,
      prompt: compact.prompt,
      maxAge: compact.maxAge,
      usePkce: compact.usePkce,
      authorizeUrl: `${config.authOrigin}/oidc/authorize`,
      redirectUri: compact.redirectUri,
      stateCheck: {
        id: 'state_csrf',
        label: 'Anti-CSRF State verified',
        status: 'pass',
        detail: 'State matched sealed AES-256-GCM transaction cookie (re-hydrated from session cookie).',
      },
      pkceCheck: compact.usePkce
        ? {
            id: 'pkce_s256',
            label: 'PKCE S256 Exchange',
            status: compact.callbackError ? 'warn' : 'pass',
            detail: 'Authorization code exchanged with SHA-256 PKCE code_verifier.',
          }
        : null,
      callbackError: compact.callbackError ?? null,
      codeReceived: compact.responseType === 'code' && !compact.callbackError,
      codePreview: null,
      tokenExchange: null,
      idTokenInspection,
      userInfo: null,
      hasAccessToken: false,
    };
  }

  async function processCallbackCompletion(
    c: Context,
    input: {
      callbackMethod: 'GET' | 'POST';
      code: string;
      idToken: string;
      state: string;
      iss: string;
      error: string;
      errorDescription: string;
    },
  ): Promise<{ ok: true; trace: FlowTraceSnapshot } | { ok: false; notice: string }> {
    const tx = readPendingTx(c);

    // Never allocate a session bucket or persist untrusted error text without a valid sealed transaction.
    if (!tx) {
      clearPendingTxCookie(c);
      return { ok: false, notice: 'missing_transaction' };
    }

    // Validate anti-CSRF state STRICTLY BEFORE inspecting input.error or clearing an active transaction!
    // Prevents cross-site login-DoS and unauthenticated error-banner injection.
    const stateMatches =
      Boolean(input.state) &&
      input.state.length === tx.state.length &&
      timingSafeSecretEqual(tx.state, input.state);

    if (!stateMatches) {
      return { ok: false, notice: 'state_mismatch' };
    }

    // Prevent transaction cookie replay by tracking consumed state tokens server-side
    if (isStateAlreadySpent(tx.state)) {
      clearPendingTxCookie(c);
      return { ok: false, notice: 'replay_blocked' };
    }
    markStateSpent(tx.state);
    clearPendingTxCookie(c);

    // Enforce RFC 9207 issuer check when `iss` is returned on callback
    if (input.iss && normalizeIssuerOrigin(input.iss) !== expectedIssuerOrigin) {
      return { ok: false, notice: 'protocol_mismatch' };
    }

    // Enforce callback HTTP method matches the initiated response_mode
    const expectedMethod: 'GET' | 'POST' = tx.responseMode === 'form_post' ? 'POST' : 'GET';
    if (input.callbackMethod !== expectedMethod) {
      return { ok: false, notice: 'protocol_mismatch' };
    }

    const bucket = getOrCreateSessionBucket(tx.sid);
    const traceId = `tr_${crypto.randomBytes(8).toString('hex')}`;
    const completedAtIso = new Date().toISOString();

    const stateCheck: VerificationCheck = {
      id: 'state_csrf',
      label: 'Anti-CSRF State verification',
      status: 'pass',
      detail: `Callback state (${input.state.slice(0, 12)}…) matched single-use sealed AES-256-GCM transaction cookie.`,
    };

    if (input.error) {
      const sanitizedError = {
        error: sanitizeCallbackErrorCode(input.error),
        errorDescription: sanitizeCallbackErrorDescription(input.errorDescription),
      };
      const trace: FlowTraceSnapshot = {
        traceId,
        completedAtIso,
        callbackMethod: input.callbackMethod,
        clientMode: tx.clientMode,
        clientId: tx.clientId,
        presetId: tx.presetId,
        responseType: tx.responseType,
        responseMode: tx.responseMode,
        scope: tx.scope,
        acrValues: tx.acrValues,
        prompt: tx.prompt,
        maxAge: tx.maxAge,
        usePkce: tx.usePkce,
        authorizeUrl: tx.authorizeUrl,
        redirectUri: tx.redirectUri,
        stateCheck,
        pkceCheck: null,
        callbackError: sanitizedError,
        codeReceived: false,
        codePreview: null,
        tokenExchange: null,
        idTokenInspection: null,
        userInfo: null,
        hasAccessToken: false,
      };
      bucket.latestTrace = trace;
      bucket.accessToken = null;
      writeCompactResultCookie(c, {
        traceId,
        completedAtIso,
        callbackMethod: input.callbackMethod,
        clientMode: tx.clientMode,
        clientId: tx.clientId,
        presetId: tx.presetId,
        responseType: tx.responseType,
        responseMode: tx.responseMode,
        scope: tx.scope,
        acrValues: tx.acrValues,
        prompt: tx.prompt,
        maxAge: tx.maxAge,
        usePkce: tx.usePkce,
        redirectUri: tx.redirectUri,
        expectedNonce: tx.nonce,
        startedAtSec: tx.startedAtSec,
        callbackError: sanitizedError,
      });
      return { ok: true, trace };
    }

    // Strictly enforce response_type separation (prevent front-channel id_token injection on code flows)
    if (tx.responseType === 'code' && input.idToken && !input.code) {
      return { ok: false, notice: 'protocol_mismatch' };
    }
    if (tx.responseType === 'id_token' && input.code) {
      return { ok: false, notice: 'protocol_mismatch' };
    }

    let rawIdToken = tx.responseType === 'id_token' ? input.idToken : '';
    let accessToken: string | null = null;
    let tokenExchange: FlowTraceSnapshot['tokenExchange'] = null;
    let pkceCheck: VerificationCheck | null = null;

    if (tx.responseType === 'code' && input.code) {
      const effectiveSecret =
        tx.clientMode === 'default' ? config.defaultClientSecret : undefined;
      const exchangeResult = await exchangeAuthorizationCode({
        authOrigin: config.authOrigin,
        clientId: tx.clientId,
        clientSecret: effectiveSecret,
        tokenAuthMethod: tx.tokenAuthMethod,
        code: input.code,
        redirectUri: tx.redirectUri,
        codeVerifier: tx.codeVerifier,
        fetchImpl,
      });
      tokenExchange = exchangeResult.trace;

      pkceCheck = tx.codeVerifier
        ? {
            id: 'pkce_s256',
            label: 'PKCE S256 Code Exchange',
            status: tokenExchange.ok ? 'pass' : 'fail',
            detail: tokenExchange.ok
              ? `POST /oidc/token accepted SHA-256 code_verifier (${tokenExchange.latencyMs} ms, auth=${tx.tokenAuthMethod}).`
              : `POST /oidc/token rejected exchange: ${tokenExchange.errorCode} (${tokenExchange.errorDescription ?? 'error'})`,
          }
        : {
            id: 'pkce_s256',
            label: 'PKCE S256 Code Exchange',
            status: 'warn',
            detail: 'PKCE was disabled for this test run.',
          };

      if (tokenExchange.ok) {
        if (exchangeResult.rawIdToken) {
          rawIdToken = exchangeResult.rawIdToken;
        }
        if (exchangeResult.rawAccessToken) {
          accessToken = exchangeResult.rawAccessToken;
        }
      }
    }

    const idTokenInspection = rawIdToken
      ? await verifyAndInspectIdToken({
          idToken: rawIdToken,
          authOrigin: config.authOrigin,
          clientId: tx.clientId,
          expectedNonce: tx.nonce,
          requestedAcr: tx.acrValues,
          requestedMaxAge: tx.maxAge,
          authStartedAtSec: tx.startedAtSec,
          fetchImpl,
        })
      : null;

    const userInfo = accessToken
      ? await callUserInfoEndpoint({
          authOrigin: config.authOrigin,
          accessToken,
          method: 'GET',
          fetchImpl,
        })
      : null;

    // OIDC Core §5.3.4: verify userinfo.sub strictly matches id_token.sub
    let callbackError: { error: string; errorDescription: string } | null = null;
    if (
      userInfo?.ok &&
      userInfo.responseBody &&
      typeof userInfo.responseBody.sub === 'string' &&
      idTokenInspection?.claims &&
      typeof idTokenInspection.claims.sub === 'string' &&
      userInfo.responseBody.sub !== idTokenInspection.claims.sub
    ) {
      userInfo.ok = false;
      userInfo.error = 'OIDC §5.3.4 subject mismatch between /oidc/userinfo and id_token.';
      callbackError = {
        error: 'userinfo_sub_mismatch',
        errorDescription: 'UserInfo subject (sub) did not match verified ID Token subject.',
      };
    } else if (!rawIdToken && !tokenExchange?.ok && !input.code) {
      callbackError = {
        error: 'missing_authorization_response',
        errorDescription: 'Callback did not receive a code or id_token.',
      };
    }

    const trace: FlowTraceSnapshot = {
      traceId,
      completedAtIso,
      callbackMethod: input.callbackMethod,
      clientMode: tx.clientMode,
      clientId: tx.clientId,
      presetId: tx.presetId,
      responseType: tx.responseType,
      responseMode: tx.responseMode,
      scope: tx.scope,
      acrValues: tx.acrValues,
      prompt: tx.prompt,
      maxAge: tx.maxAge,
      usePkce: tx.usePkce,
      authorizeUrl: tx.authorizeUrl,
      redirectUri: tx.redirectUri,
      stateCheck,
      pkceCheck,
      callbackError,
      codeReceived: Boolean(input.code),
      codePreview: input.code ? `${input.code.slice(0, 14)}…` : null,
      tokenExchange,
      idTokenInspection,
      userInfo,
      hasAccessToken: Boolean(accessToken),
    };

    bucket.latestTrace = trace;
    bucket.accessToken = accessToken;

    // Never persist raw Bearer access_token in the 1-hour cookie; keep it ephemeral in server memory only.
    writeCompactResultCookie(c, {
      traceId,
      completedAtIso,
      callbackMethod: input.callbackMethod,
      clientMode: tx.clientMode,
      clientId: tx.clientId,
      presetId: tx.presetId,
      responseType: tx.responseType,
      responseMode: tx.responseMode,
      scope: tx.scope,
      acrValues: tx.acrValues,
      prompt: tx.prompt,
      maxAge: tx.maxAge,
      usePkce: tx.usePkce,
      redirectUri: tx.redirectUri,
      expectedNonce: tx.nonce,
      startedAtSec: tx.startedAtSec,
      ...(rawIdToken ? { idToken: rawIdToken } : {}),
      ...(callbackError ? { callbackError } : {}),
    });

    return { ok: true, trace };
  }

  // Global security headers + optional Cloudflare origin shared secret check
  app.use('*', async (c, next) => {
    const pathname = c.req.path;
    const isHealth = pathname === '/health' || pathname === '/api/health';

    if (config.enforceOriginSecret && !isHealth) {
      const expectedSecret = (config.originSharedSecret ?? '').trim();
      if (!expectedSecret) {
        applySecurityHeaders(c);
        c.header('Cache-Control', 'no-store');
        return c.json(
          { error: 'origin_auth_misconfigured', message: 'Origin authentication misconfigured.' },
          503,
        );
      }
      const providedSecret = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
      if (!providedSecret || !timingSafeSecretEqual(expectedSecret, providedSecret)) {
        applySecurityHeaders(c);
        c.header('Cache-Control', 'no-store');
        return c.json(
          { error: 'direct_origin_blocked', message: 'Direct Cloud Run access is disabled.' },
          403,
        );
      }
    }

    await next();
    applySecurityHeaders(c);
  });

  // Health endpoints (trimmed public metadata; no internal revision or timestamps)
  const healthHandler = (c: Context) => {
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      service: 'playground-oidc',
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      redirect_uri: redirectUri,
      default_client_configured: config.isDefaultClientConfigured,
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.get('/robots.txt', (c) => {
    c.header('Content-Type', 'text/plain; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body('User-agent: *\nAllow: /$\nDisallow: /callback\nDisallow: /api/\n');
  });
  app.get('/favicon.ico', (c) => c.body(null, 204));

  // Static CSP-clean assets
  app.get('/assets/playground.css', (c) => {
    c.header('Content-Type', 'text/css; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=300');
    return c.body(PLAYGROUND_CSS);
  });
  app.get('/assets/playground.js', (c) => {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=300');
    return c.body(PLAYGROUND_CLIENT_JS);
  });

  // Main Playground UI
  app.get('/', async (c) => {
    c.header('Cache-Control', 'no-store');
    const sid = readOrCreateSid(c, false);
    let latestTrace = sid ? sessions.get(sid)?.latestTrace ?? null : null;
    if (!latestTrace) {
      const reqCookies = parseCookies(c.req.header('Cookie'));
      const hasResCookie = Boolean(
        reqCookies[PROD_RES_COOKIE] ??
        (config.allowInsecureLocalCookie ? reqCookies[DEV_RES_COOKIE] : undefined),
      );
      if (hasResCookie && checkRateLimit(c)) {
        const hydrated = await hydrateTraceFromCookie(c);
        if (hydrated) {
          latestTrace = hydrated;
          if (sid) {
            const bucket = getOrCreateSessionBucket(sid);
            bucket.latestTrace = hydrated;
          }
        }
      }
    }

    const reqTab = (c.req.query('tab') ?? '').trim().toLowerCase();
    const initialTab: 'trace' | 'discovery' | 'jwt' | 'snippets' =
      reqTab === 'discovery' || reqTab === 'jwt' || reqTab === 'snippets' || reqTab === 'trace'
        ? reqTab
        : 'trace';

    const noticeKey = (c.req.query('notice') ?? '').trim().toLowerCase();
    const noticeBanner = NOTICE_CATALOG.get(noticeKey) ?? null;
    if (noticeBanner) {
      c.header('X-Robots-Tag', 'noindex, nofollow');
    }

    const previewClientId = config.defaultClientId || 'p23oidc_your_client_id';
    const initialPlan = await buildOidcAuthorizationPlan(
      {
        clientMode: config.isDefaultClientConfigured ? 'default' : 'custom',
        clientId: previewClientId,
        tokenAuthMethod: config.defaultPublicClient ? 'none' : 'client_secret_basic',
        responseType: 'code',
        responseMode: 'query',
        scope: 'openid profile pass23:assurance',
        acrValues: 'urn:23pass:strength:lite',
        prompt: '',
        maxAge: '',
        usePkce: true,
        presetId: 'login_lite',
      },
      {
        authOrigin: config.authOrigin,
        redirectUri,
      },
    );

    return c.html(
      renderPlaygroundPage({
        config,
        publicOrigin,
        redirectUri,
        initialPlan,
        latestTrace,
        initialTab,
        noticeBanner,
      }),
    );
  });

  // Live Discovery + RS256 JWKS Inspector
  app.get('/api/discovery', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many requests. Please wait a moment.' }, 429);
    }
    const force = c.req.query('refresh') === '1';
    const now = Date.now();
    if (
      cachedDiscovery &&
      (cachedDiscovery.expiresAt > now &&
        (!force || now - cachedDiscovery.fetchedAt < DISCOVERY_REFRESH_COOLDOWN_MS))
    ) {
      return c.json(cachedDiscovery.data);
    }
    const data = await fetchLiveOidcDiscovery(config.authOrigin, fetchImpl);
    cachedDiscovery = { data, expiresAt: now + DISCOVERY_CACHE_TTL_MS, fetchedAt: now };
    return c.json(data);
  });

  // Pure Authorize URL & Snippet Preview Builder
  app.post('/api/oidc/build', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutationAllowed(c)) {
      return c.json({ error: 'Cross-origin request blocked.' }, 403);
    }
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many preview requests. Please wait a moment.' }, 429);
    }
    const parsed = await parseBoundedBody(c, { requireJson: true });
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);

    const effectiveRaw = { ...parsed.body };
    if (
      !config.defaultClientId &&
      typeof effectiveRaw.client_id !== 'string'
    ) {
      effectiveRaw.client_mode = 'custom';
      effectiveRaw.client_id = 'p23oidc_your_client_id';
    } else if (
      effectiveRaw.client_mode === 'custom' &&
      typeof effectiveRaw.client_id === 'string' &&
      !effectiveRaw.client_id.trim()
    ) {
      effectiveRaw.client_id = 'p23oidc_your_client_id';
    }

    const sanitized = sanitizeOidcFlowParams(effectiveRaw, {
      defaultClientId: config.defaultClientId,
      defaultPublicClient: config.defaultPublicClient,
    });
    if (!sanitized.ok) {
      return c.json({ error: sanitized.error }, 400);
    }

    const plan = await buildOidcAuthorizationPlan(sanitized.value, {
      authOrigin: config.authOrigin,
      redirectUri,
    });
    return c.json(plan);
  });

  // Start Live OIDC Transaction (seals PKCE + state + nonce in AES-256-GCM cookie)
  app.post('/api/oidc/start', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutationAllowed(c)) {
      return c.json({ error: 'Cross-origin request blocked.' }, 403);
    }
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many OIDC start requests. Please retry shortly.' }, 429);
    }
    const parsed = await parseBoundedBody(c, { requireJson: true });
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);

    const sanitized = sanitizeOidcFlowParams(parsed.body, {
      defaultClientId: config.defaultClientId,
      defaultPublicClient: config.defaultPublicClient,
    });
    if (!sanitized.ok) {
      return c.json({ error: sanitized.error }, 400);
    }

    const plan = await buildOidcAuthorizationPlan(sanitized.value, {
      authOrigin: config.authOrigin,
      redirectUri,
    });

    const sid = readOrCreateSid(c, true)!;
    const tx: PendingOidcTransaction = {
      sid,
      state: plan.state,
      nonce: plan.nonce,
      codeVerifier: plan.codeVerifier,
      clientMode: sanitized.value.clientMode,
      clientId: sanitized.value.clientId,
      tokenAuthMethod: sanitized.value.tokenAuthMethod,
      responseType: sanitized.value.responseType,
      responseMode: sanitized.value.responseMode,
      scope: sanitized.value.scope,
      acrValues: sanitized.value.acrValues,
      prompt: sanitized.value.prompt,
      maxAge: sanitized.value.maxAge,
      usePkce: plan.usePkce,
      ...(sanitized.value.presetId ? { presetId: sanitized.value.presetId } : {}),
      redirectUri,
      authorizeUrl: plan.authorizeUrl,
      startedAtSec: Math.floor(Date.now() / 1000),
    };

    const secure = useSecureCookies(c);
    appendCookie(
      c,
      secure ? PROD_TX_COOKIE : DEV_TX_COOKIE,
      txSealer.seal(tx, TX_TTL_SECONDS),
      {
        maxAge: TX_TTL_SECONDS,
        secure,
        // SameSite=None; Secure on HTTPS only when response_mode=form_post needs cross-site POST delivery.
        sameSite: secure && sanitized.value.responseMode === 'form_post' ? 'None' : 'Lax',
      },
    );

    return c.json({
      authorizeUrl: plan.authorizeUrl,
      redirectUri,
      state: plan.state,
      nonce: plan.nonce,
      codeChallenge: plan.codeChallenge,
    });
  });

  // OIDC Redirect Callback (GET: response_mode=query only)
  app.get('/callback', async (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    if (!checkRateLimit(c)) {
      return c.redirect('/?tab=trace&notice=rate_limited', 302);
    }
    const code = (c.req.query('code') ?? '').trim();
    const idToken = (c.req.query('id_token') ?? '').trim();
    const state = (c.req.query('state') ?? '').trim();
    const iss = (c.req.query('iss') ?? '').trim();
    const error = (c.req.query('error') ?? '').trim();
    const errorDescription = (c.req.query('error_description') ?? '').trim();

    if (!code && !idToken && !error && !state) {
      return c.redirect('/?tab=trace&notice=missing_transaction', 302);
    }

    const result = await processCallbackCompletion(c, {
      callbackMethod: 'GET',
      code,
      idToken,
      state,
      iss,
      error,
      errorDescription,
    });
    if (!result.ok) {
      return c.redirect(`/?tab=trace&notice=${encodeURIComponent(result.notice)}`, 302);
    }
    return c.redirect('/?tab=trace', 302);
  });

  // OIDC Form Post Callback (POST: response_mode=form_post from auth.23pass.com)
  app.post('/callback', async (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    if (!checkRateLimit(c)) {
      return c.redirect('/?tab=trace&notice=rate_limited', 303);
    }
    if (!isAllowedFormPostCallbackOrigin(c)) {
      return c.redirect('/?tab=trace&notice=origin_rejected', 303);
    }
    const parsed = await parseBoundedBody(c);
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);

    const body = parsed.body;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const idToken = typeof body.id_token === 'string' ? body.id_token.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const iss = typeof body.iss === 'string' ? body.iss.trim() : '';
    const error = typeof body.error === 'string' ? body.error.trim() : '';
    const errorDescription =
      typeof body.error_description === 'string' ? body.error_description.trim() : '';

    const result = await processCallbackCompletion(c, {
      callbackMethod: 'POST',
      code,
      idToken,
      state,
      iss,
      error,
      errorDescription,
    });
    if (!result.ok) {
      return c.redirect(`/?tab=trace&notice=${encodeURIComponent(result.notice)}`, 303);
    }
    return c.redirect('/?tab=trace', 303);
  });

  // Live /oidc/userinfo re-fetch using active ephemeral server-side session access_token
  app.post('/api/oidc/userinfo', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutationAllowed(c)) {
      return c.json({ error: 'Cross-origin request blocked.' }, 403);
    }
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many requests. Please retry shortly.' }, 429);
    }
    const parsed = await parseBoundedBody(c, { requireJson: true });
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);
    const method: 'GET' | 'POST' = parsed.body.method === 'POST' ? 'POST' : 'GET';

    const sid = readOrCreateSid(c, false);
    const accessToken = sid ? sessions.get(sid)?.accessToken ?? null : null;
    if (!accessToken) {
      return c.json(
        { error: 'No active access_token in session. Complete an Authorization Code OIDC flow first.' },
        400,
      );
    }

    const result = await callUserInfoEndpoint({
      authOrigin: config.authOrigin,
      accessToken,
      method,
      fetchImpl,
    });
    const bucket = sid ? sessions.get(sid) : undefined;
    const expectedSub =
      typeof bucket?.latestTrace?.idTokenInspection?.claims?.sub === 'string'
        ? bucket.latestTrace.idTokenInspection.claims.sub
        : null;
    if (
      result.ok &&
      expectedSub &&
      result.responseBody &&
      typeof result.responseBody.sub === 'string' &&
      result.responseBody.sub !== expectedSub
    ) {
      result.ok = false;
      result.error = 'OIDC §5.3.4 subject mismatch between /oidc/userinfo and id_token.';
    }
    if (bucket?.latestTrace) {
      bucket.latestTrace.userInfo = result;
    }
    return c.json(result);
  });

  // Standalone RS256 ID Token Debugger
  app.post('/api/oidc/verify-jwt', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutationAllowed(c)) {
      return c.json({ error: 'Cross-origin request blocked.' }, 403);
    }
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many verification requests. Please retry shortly.' }, 429);
    }
    const parsed = await parseBoundedBody(c, { requireJson: true });
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);

    const idToken = typeof parsed.body.id_token === 'string' ? parsed.body.id_token.trim() : '';
    if (!idToken) {
      return c.json({ error: 'Paste a 23Pass RS256 id_token JWT to verify.' }, 400);
    }
    if (idToken.length > 8192) {
      return c.json({ error: 'JWT exceeds 8 KB maximum length.' }, 400);
    }
    const clientId =
      typeof parsed.body.client_id === 'string' ? parsed.body.client_id.trim().slice(0, 140) : '';
    const expectedNonce =
      typeof parsed.body.expected_nonce === 'string' && parsed.body.expected_nonce.trim()
        ? parsed.body.expected_nonce.trim().slice(0, 200)
        : undefined;
    const requestedAcr =
      typeof parsed.body.requested_acr === 'string'
        ? parsed.body.requested_acr.trim().slice(0, 200)
        : '';

    const inspection = await verifyAndInspectIdToken({
      idToken,
      authOrigin: config.authOrigin,
      ...(clientId ? { clientId } : {}),
      ...(expectedNonce !== undefined ? { expectedNonce } : {}),
      ...(requestedAcr ? { requestedAcr } : {}),
      fetchImpl,
    });
    return c.json(inspection);
  });

  // Reset playground session
  app.post('/api/oidc/reset', (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutationAllowed(c)) {
      return c.json({ error: 'Cross-origin request blocked.' }, 403);
    }
    if (!checkRateLimit(c)) {
      return c.json({ error: 'Too many requests. Please retry shortly.' }, 429);
    }
    const sid = readOrCreateSid(c, false);
    if (sid) {
      sessions.delete(sid);
    }
    const secure = useSecureCookies(c);
    appendCookie(c, secure ? PROD_TX_COOKIE : DEV_TX_COOKIE, '', {
      maxAge: 0,
      secure,
      sameSite: secure ? 'None' : 'Lax',
    });
    appendCookie(c, secure ? PROD_SID_COOKIE : DEV_SID_COOKIE, '', {
      maxAge: 0,
      secure,
      sameSite: 'Lax',
    });
    appendCookie(c, secure ? PROD_RES_COOKIE : DEV_RES_COOKIE, '', {
      maxAge: 0,
      secure,
      sameSite: 'Lax',
    });
    return c.json({ ok: true });
  });

  return { app };
}
