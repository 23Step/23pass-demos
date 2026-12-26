import crypto from 'node:crypto';
import {
  calculateJwkThumbprint,
  createLocalJWKSet,
  jwtVerify,
  type JSONWebKeySet,
  type JWK,
} from 'jose';
import {
  generatePass23PkcePair,
  satisfiesIdentityStrength,
  verifyPass23LoginIdToken,
  type KycStrength,
} from '@23pass/node';
import type {
  OidcResponseMode,
  OidcResponseType,
  OidcTokenAuthMethod,
} from './config.js';

export type VerificationStatus = 'pass' | 'fail' | 'warn' | 'info';

export interface VerificationCheck {
  id: string;
  label: string;
  status: VerificationStatus;
  detail: string;
}

export interface DecodedJwtParts {
  raw: string;
  segments: [string, string, string] | null;
  header: Record<string, unknown> | null;
  payload: Record<string, unknown> | null;
  parseError: string | null;
}

export interface InspectedJwkSummary {
  kid: string;
  kty: string;
  alg: string;
  use: string;
  rsaBits: number | null;
  thumbprintS256: string | null;
}

export interface LiveDiscoveryInspection {
  issuer: string;
  discoveryUrl: string;
  jwksUrl: string;
  fetchedAtIso: string;
  discoveryStatus: number;
  discoveryLatencyMs: number;
  discoveryError: string | null;
  discovery: Record<string, unknown> | null;
  jwksStatus: number;
  jwksLatencyMs: number;
  jwksError: string | null;
  jwks: JSONWebKeySet | null;
  jwkSummaries: InspectedJwkSummary[];
  checks: VerificationCheck[];
}

export interface OidcFlowParamsInput {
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
}

export interface OidcBuiltAuthorizationPlan {
  issuer: string;
  authorizationEndpoint: string;
  authorizeUrl: string;
  redirectUri: string;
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
  state: string;
  nonce: string;
  codeVerifier: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: 'S256' | null;
  queryParams: Array<{ key: string; value: string; note: string }>;
  warnings: string[];
  snippets: {
    curlToken: string;
    curlUserInfo: string;
    nodeSdk: string;
    nextAuth: string;
  };
}

export interface TokenExchangeTrace {
  endpoint: string;
  method: 'POST';
  authMethod: OidcTokenAuthMethod;
  requestHeaders: Record<string, string>;
  requestBodyRedacted: Record<string, string>;
  status: number;
  ok: boolean;
  latencyMs: number;
  responseBody: Record<string, unknown> | null;
  errorCode: string | null;
  errorDescription: string | null;
}

export interface TokenExchangeResult {
  trace: TokenExchangeTrace;
  rawIdToken: string | null;
  rawAccessToken: string | null;
}

export interface UserInfoTrace {
  endpoint: string;
  method: 'GET' | 'POST';
  status: number;
  ok: boolean;
  latencyMs: number;
  fetchedAtIso: string;
  responseBody: Record<string, unknown> | null;
  error: string | null;
}

export interface IdTokenInspectionResult {
  valid: boolean;
  verifiedViaSdk: boolean;
  sdkError: string | null;
  decoded: DecodedJwtParts;
  matchedJwk: InspectedJwkSummary | null;
  checks: VerificationCheck[];
  claims: Record<string, unknown> | null;
  expiresInSeconds: number | null;
}

const VALID_RESPONSE_TYPES = new Set<OidcResponseType>(['code', 'id_token']);
const VALID_RESPONSE_MODES = new Set<OidcResponseMode>(['query', 'form_post']);
const VALID_TOKEN_AUTH_METHODS = new Set<OidcTokenAuthMethod>([
  'client_secret_basic',
  'client_secret_post',
  'none',
]);
const MAX_UPSTREAM_JSON_BYTES = 64 * 1024;
const JWKS_CACHE_TTL_MS = 5 * 60_000;
const JWKS_REFRESH_COOLDOWN_MS = 60_000;

const jwksCache = new Map<
  string,
  { jwks: JSONWebKeySet; expiresAt: number; lastFetchAt: number }
>();

export function clearPlaygroundJwksCache(): void {
  jwksCache.clear();
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function readBoundedJsonResponse(res: Response, maxBytes = MAX_UPSTREAM_JSON_BYTES): Promise<unknown> {
  const contentLength = Number.parseInt(res.headers.get('Content-Length') ?? '', 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('Upstream response exceeded maximum permitted size.');
  }
  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('Upstream response exceeded maximum permitted size.');
    }
    return text ? (JSON.parse(text) as unknown) : null;
  }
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
        throw new Error('Upstream response exceeded maximum permitted size.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) return null;
  const text = Buffer.concat(
    chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
  ).toString('utf8');
  return JSON.parse(text) as unknown;
}

function isSameOriginUrl(candidate: string, expectedOriginUrl: string): boolean {
  try {
    const a = new URL(candidate);
    const b = new URL(expectedOriginUrl);
    return a.origin === b.origin && (a.protocol === 'https:' || a.protocol === 'http:');
  } catch {
    return false;
  }
}

function redactTokenResponseForDisplay(
  raw: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!raw) return null;
  const out: Record<string, unknown> = { ...raw };
  for (const key of ['access_token', 'refresh_token']) {
    if (typeof out[key] === 'string' && out[key].length > 0) {
      const tok = out[key] as string;
      out[key] = `${tok.slice(0, 8)}…[redacted, ${tok.length} chars]`;
    }
  }
  return out;
}

export function randomUrlToken(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function normalizeIssuerOrigin(raw: string): string {
  let out = raw.trim();
  while (out.endsWith('/')) {
    out = out.slice(0, -1);
  }
  return out;
}

export function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function decodeJwtParts(rawToken: string): DecodedJwtParts {
  const token = rawToken.trim();
  if (!token) {
    return {
      raw: '',
      segments: null,
      header: null,
      payload: null,
      parseError: 'Token is empty.',
    };
  }
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return {
      raw: token,
      segments: null,
      header: null,
      payload: null,
      parseError: `Expected a 3-segment compact JWS (header.payload.signature), got ${parts.length} segment(s).`,
    };
  }
  const header = decodeBase64UrlJson(parts[0]);
  const payload = decodeBase64UrlJson(parts[1]);
  if (!header || !payload) {
    return {
      raw: token,
      segments: [parts[0], parts[1], parts[2]],
      header,
      payload,
      parseError: 'Unable to base64url-decode JWT header or payload JSON.',
    };
  }
  return {
    raw: token,
    segments: [parts[0], parts[1], parts[2]],
    header,
    payload,
    parseError: null,
  };
}

export function parseRequestedAcrRequirements(acrValues: string): {
  minStrength: KycStrength | null;
  requiresHardwareKey: boolean;
} {
  const trimmed = acrValues.trim();
  if (!trimmed) {
    return { minStrength: null, requiresHardwareKey: false };
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  let minStrength: KycStrength | null = null;
  let requiresHardwareKey = false;
  for (const tok of tokens) {
    if (tok === 'urn:23pass:aal:3' || tok.endsWith(':hwk')) {
      requiresHardwareKey = true;
    }
    if (tok.startsWith('urn:23pass:strength:strong')) {
      minStrength = 'strong';
    } else if (tok.startsWith('urn:23pass:strength:standard') && minStrength !== 'strong') {
      minStrength = 'standard';
    } else if (tok.startsWith('urn:23pass:strength:lite') && !minStrength) {
      minStrength = 'lite';
    }
  }
  return { minStrength, requiresHardwareKey };
}

async function summarizeJwk(jwk: JWK): Promise<InspectedJwkSummary> {
  let rsaBits: number | null = null;
  if (jwk.kty === 'RSA' && typeof jwk.n === 'string') {
    try {
      const nBytes = Buffer.from(jwk.n, 'base64url');
      // Strip leading zero padding byte if present
      let start = 0;
      while (start < nBytes.length && nBytes[start] === 0) start += 1;
      const sigBytes = nBytes.length - start;
      if (sigBytes > 0) {
        const firstByte = nBytes[start]!;
        const leadingZeros = Math.clz32(firstByte) - 24;
        rsaBits = sigBytes * 8 - leadingZeros;
      }
    } catch {
      rsaBits = null;
    }
  }
  let thumbprintS256: string | null = null;
  try {
    thumbprintS256 = await calculateJwkThumbprint(jwk, 'sha256');
  } catch {
    thumbprintS256 = null;
  }
  return {
    kid: typeof jwk.kid === 'string' ? jwk.kid : '(none)',
    kty: typeof jwk.kty === 'string' ? jwk.kty : 'unknown',
    alg: typeof jwk.alg === 'string' ? jwk.alg : 'unknown',
    use: typeof jwk.use === 'string' ? jwk.use : 'sig',
    rsaBits,
    thumbprintS256,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetchImpl(url, {
      ...init,
      redirect: 'manual',
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchLiveOidcDiscovery(
  authOrigin: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 6000,
): Promise<LiveDiscoveryInspection> {
  const issuer = normalizeIssuerOrigin(authOrigin);
  const discoveryUrl = `${issuer}/.well-known/openid-configuration`;
  let jwksUrl = `${issuer}/.well-known/oidc-jwks.json`;

  const checks: VerificationCheck[] = [];
  let discoveryStatus = 0;
  let discoveryLatencyMs = 0;
  let discoveryError: string | null = null;
  let discovery: Record<string, unknown> | null = null;

  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(
      discoveryUrl,
      { method: 'GET', headers: { Accept: 'application/json' } },
      timeoutMs,
      fetchImpl,
    );
    discoveryLatencyMs = Date.now() - t0;
    discoveryStatus = res.status;
    if (!res.ok) {
      discoveryError = `HTTP ${res.status}`;
    } else {
      const parsed = await readBoundedJsonResponse(res);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        discovery = parsed as Record<string, unknown>;
        if (typeof discovery.jwks_uri === 'string' && isSameOriginUrl(discovery.jwks_uri, issuer)) {
          jwksUrl = discovery.jwks_uri;
        }
      } else {
        discoveryError = 'Discovery payload is not a JSON object.';
      }
    }
  } catch (err) {
    discoveryLatencyMs = Date.now() - t0;
    discoveryError = err instanceof Error ? err.message : String(err);
  }

  if (discovery) {
    checks.push({
      id: 'discovery_reachable',
      label: 'OIDC Discovery 1.0 reachable',
      status: 'pass',
      detail: `HTTP ${discoveryStatus} in ${discoveryLatencyMs} ms`,
    });
    const issMatch = discovery.issuer === issuer;
    checks.push({
      id: 'issuer_exact',
      label: 'Discovery issuer matches origin',
      status: issMatch ? 'pass' : 'fail',
      detail: issMatch
        ? `issuer = ${String(discovery.issuer)}`
        : `Expected ${issuer}, got ${String(discovery.issuer ?? 'missing')}`,
    });
    const pkceMethods = Array.isArray(discovery.code_challenge_methods_supported)
      ? discovery.code_challenge_methods_supported
      : [];
    checks.push({
      id: 'pkce_s256',
      label: 'PKCE S256 advertised',
      status: pkceMethods.includes('S256') ? 'pass' : 'warn',
      detail: `code_challenge_methods_supported = ${JSON.stringify(pkceMethods)}`,
    });
    const algs = Array.isArray(discovery.id_token_signing_alg_values_supported)
      ? discovery.id_token_signing_alg_values_supported
      : [];
    checks.push({
      id: 'rs256_alg',
      label: 'Classical RS256 signing advertised',
      status: algs.includes('RS256') ? 'pass' : 'warn',
      detail: `id_token_signing_alg_values_supported = ${JSON.stringify(algs)}`,
    });
  } else {
    checks.push({
      id: 'discovery_reachable',
      label: 'OIDC Discovery 1.0 reachable',
      status: 'fail',
      detail: discoveryError ?? 'Discovery fetch failed',
    });
  }

  let jwksStatus = 0;
  let jwksLatencyMs = 0;
  let jwksError: string | null = null;
  let jwks: JSONWebKeySet | null = null;
  const jwkSummaries: InspectedJwkSummary[] = [];

  const t1 = Date.now();
  try {
    const res = await fetchWithTimeout(
      jwksUrl,
      { method: 'GET', headers: { Accept: 'application/json' } },
      timeoutMs,
      fetchImpl,
    );
    jwksLatencyMs = Date.now() - t1;
    jwksStatus = res.status;
    if (!res.ok) {
      jwksError = `HTTP ${res.status}`;
    } else {
      const parsed = (await readBoundedJsonResponse(res)) as JSONWebKeySet | null;
      if (parsed && Array.isArray(parsed.keys)) {
        jwks = parsed;
        for (const k of parsed.keys) {
          jwkSummaries.push(await summarizeJwk(k));
        }
      } else {
        jwksError = 'JWKS payload missing keys array.';
      }
    }
  } catch (err) {
    jwksLatencyMs = Date.now() - t1;
    jwksError = err instanceof Error ? err.message : String(err);
  }

  if (jwks && jwkSummaries.length > 0) {
    const allRsaRs256 = jwkSummaries.every((k) => k.kty === 'RSA' && k.alg === 'RS256');
    const hasPrivateKeyLeak = jwks.keys.some((k) => 'd' in k && Boolean(k.d));
    checks.push({
      id: 'jwks_rs256',
      label: 'Dedicated RS256 OIDC JWKS clean',
      status: allRsaRs256 && !hasPrivateKeyLeak ? 'pass' : 'fail',
      detail: `${jwkSummaries.length} key(s) in ${jwksLatencyMs} ms (${jwkSummaries.map((k) => `${k.kid}:${k.kty}${k.rsaBits ? `-${k.rsaBits}` : ''}`).join(', ')})`,
    });
  } else {
    checks.push({
      id: 'jwks_rs256',
      label: 'Dedicated RS256 OIDC JWKS reachable',
      status: 'fail',
      detail: jwksError ?? 'No public keys returned',
    });
  }

  return {
    issuer,
    discoveryUrl,
    jwksUrl,
    fetchedAtIso: new Date().toISOString(),
    discoveryStatus,
    discoveryLatencyMs,
    discoveryError,
    discovery,
    jwksStatus,
    jwksLatencyMs,
    jwksError,
    jwks,
    jwkSummaries,
    checks,
  };
}

export function sanitizeOidcFlowParams(
  raw: Record<string, unknown>,
  defaults: {
    defaultClientId: string;
    defaultPublicClient: boolean;
  },
): { ok: true; value: OidcFlowParamsInput } | { ok: false; error: string } {
  const clientModeRaw = typeof raw.client_mode === 'string' ? raw.client_mode.trim().toLowerCase() : '';
  const requestedCustomClientId =
    typeof raw.client_id === 'string' ? raw.client_id.trim().slice(0, 140) : '';
  const clientMode: 'default' | 'custom' =
    clientModeRaw === 'custom' || (!defaults.defaultClientId && requestedCustomClientId !== '')
      ? 'custom'
      : 'default';

  const clientId = clientMode === 'custom' ? requestedCustomClientId : defaults.defaultClientId;
  if (!clientId) {
    return {
      ok: false,
      error:
        clientMode === 'custom'
          ? 'Enter a valid 23Pass OIDC Client ID (p23oidc_...) registered in app.23pass.com.au.'
          : 'Switch to "Bring Your Own Client ID" and enter a valid 23Pass OIDC Client ID (p23oidc_...) to run a live flow.',
    };
  }
  if (!/^[A-Za-z0-9._:-]{4,140}$/.test(clientId)) {
    return {
      ok: false,
      error: 'Client ID contains invalid characters (expected p23oidc_... alphanumeric identifier).',
    };
  }

  if (typeof raw.client_secret === 'string' && raw.client_secret.trim().length > 0) {
    return {
      ok: false,
      error:
        'Custom client secrets are disabled on the public playground for your security. Bring-Your-Own clients must be Public PKCE (S256) clients with token_auth_method=none.',
    };
  }

  const rawRespType =
    typeof raw.response_type === 'string' ? raw.response_type.trim() : 'code';
  const responseType: OidcResponseType = VALID_RESPONSE_TYPES.has(rawRespType as OidcResponseType)
    ? (rawRespType as OidcResponseType)
    : 'code';

  const rawRespMode =
    typeof raw.response_mode === 'string' ? raw.response_mode.trim().toLowerCase() : '';
  if (rawRespMode === 'fragment') {
    return {
      ok: false,
      error:
        'response_mode=fragment is disabled on this playground (use query or form_post per OAuth 2.1 best practices).',
    };
  }
  const defaultMode: OidcResponseMode = responseType === 'id_token' ? 'form_post' : 'query';
  const responseMode: OidcResponseMode = VALID_RESPONSE_MODES.has(rawRespMode as OidcResponseMode)
    ? (rawRespMode as OidcResponseMode)
    : defaultMode;

  const rawAuthMethod =
    typeof raw.token_auth_method === 'string' ? raw.token_auth_method.trim().toLowerCase() : '';
  const fallbackAuthMethod: OidcTokenAuthMethod =
    clientMode === 'default'
      ? defaults.defaultPublicClient
        ? 'none'
        : 'client_secret_basic'
      : 'none';
  const tokenAuthMethod: OidcTokenAuthMethod =
    clientMode === 'custom'
      ? 'none'
      : VALID_TOKEN_AUTH_METHODS.has(rawAuthMethod as OidcTokenAuthMethod)
        ? (rawAuthMethod as OidcTokenAuthMethod)
        : fallbackAuthMethod;

  const rawScope =
    typeof raw.scope === 'string' ? raw.scope.trim().slice(0, 240) : 'openid profile pass23:assurance';
  const scopeTokens = rawScope
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => /^[A-Za-z0-9:._-]{1,64}$/.test(t));
  const scope = scopeTokens.length > 0 ? Array.from(new Set(scopeTokens)).join(' ') : 'openid';

  const rawAcr = typeof raw.acr_values === 'string' ? raw.acr_values.trim().slice(0, 200) : '';
  const acrTokens = rawAcr
    .split(/\s+/)
    .filter((t) => /^[A-Za-z0-9:._-]{1,96}$/.test(t));
  const acrValues = acrTokens.join(' ');

  const rawPrompt = typeof raw.prompt === 'string' ? raw.prompt.trim().toLowerCase().slice(0, 40) : '';
  const prompt = rawPrompt === 'login' ? 'login' : '';

  const rawMaxAge = typeof raw.max_age === 'string' ? raw.max_age.trim() : '';
  let maxAge = '';
  if (rawMaxAge !== '') {
    if (!/^\d{1,7}$/.test(rawMaxAge)) {
      return { ok: false, error: 'max_age must be a non-negative integer (in seconds).' };
    }
    maxAge = rawMaxAge;
  }

  let usePkce = responseType === 'code';
  if (typeof raw.use_pkce === 'boolean') {
    usePkce = raw.use_pkce;
  } else if (typeof raw.use_pkce === 'string') {
    const norm = raw.use_pkce.trim().toLowerCase();
    if (norm === 'true' || norm === '1' || norm === 'on') usePkce = true;
    if (norm === 'false' || norm === '0' || norm === 'off') usePkce = false;
  }
  if (responseType === 'id_token') {
    usePkce = false;
  }

  const presetId =
    typeof raw.preset_id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(raw.preset_id.trim())
      ? raw.preset_id.trim()
      : undefined;

  return {
    ok: true,
    value: {
      clientMode,
      clientId,
      tokenAuthMethod,
      responseType,
      responseMode,
      scope,
      acrValues,
      prompt,
      maxAge,
      usePkce,
      ...(presetId ? { presetId } : {}),
    },
  };
}

function escapeSingleQuotedShell(value: string): string {
  return value.replace(/'/g, `'\\''`);
}

export async function buildOidcAuthorizationPlan(
  params: OidcFlowParamsInput,
  options: {
    authOrigin: string;
    redirectUri: string;
    state?: string;
    nonce?: string;
  },
): Promise<OidcBuiltAuthorizationPlan> {
  const issuer = normalizeIssuerOrigin(options.authOrigin);
  const authorizationEndpoint = `${issuer}/oidc/authorize`;
  const state = options.state?.trim() || randomUrlToken(24);
  const nonce = options.nonce?.trim() || randomUrlToken(24);

  let codeVerifier: string | null = null;
  let codeChallenge: string | null = null;
  let codeChallengeMethod: 'S256' | null = null;
  if (params.responseType === 'code' && params.usePkce) {
    const pkce = await generatePass23PkcePair();
    codeVerifier = pkce.codeVerifier;
    codeChallenge = pkce.codeChallenge;
    codeChallengeMethod = 'S256';
  }

  const url = new URL(authorizationEndpoint);
  const queryParams: Array<{ key: string; value: string; note: string }> = [];
  const pushParam = (key: string, value: string, note: string) => {
    url.searchParams.set(key, value);
    queryParams.push({ key, value, note });
  };

  pushParam(
    'response_type',
    params.responseType,
    params.responseType === 'code'
      ? 'Authorization Code flow (recommended)'
      : 'Implicit id_token flow (Entra ID EAM / public non-PKCE clients only)',
  );
  pushParam('client_id', params.clientId, 'Registered 23Pass OIDC Client ID');
  pushParam('redirect_uri', options.redirectUri, 'Exact callback URL registered on the OIDC client');
  pushParam('scope', params.scope, 'Space-delimited OIDC scopes (openid required)');
  pushParam('state', state, 'Cryptographic CSRF state verified against sealed cookie');
  pushParam('nonce', nonce, 'Replay-protection nonce verified inside signed RS256 id_token');

  if (params.responseMode !== 'query' || params.responseType === 'id_token') {
    pushParam(
      'response_mode',
      params.responseMode,
      params.responseMode === 'form_post'
        ? 'HTML auto-POST back to /callback (keeps code/id_token out of URL & logs)'
        : 'Standard query string delivery',
    );
  }
  if (codeChallenge && codeChallengeMethod) {
    pushParam('code_challenge', codeChallenge, 'Base64url(SHA-256(code_verifier))');
    pushParam('code_challenge_method', codeChallengeMethod, 'RFC 7636 PKCE SHA-256');
  }
  if (params.acrValues) {
    pushParam('acr_values', params.acrValues, 'Requested 23Pass assurance tier / AAL3 hardware key');
  }
  if (params.prompt) {
    pushParam('prompt', params.prompt, 'Forces fresh interactive verification on auth.23pass.com');
  }
  if (params.maxAge !== '') {
    pushParam('max_age', params.maxAge, 'Maximum allowed auth_time age in seconds');
  }

  const warnings: string[] = [];
  if (!params.scope.split(/\s+/).includes('openid')) {
    warnings.push('Scope does not include "openid" — 23Pass /oidc/authorize will return invalid_scope (useful for testing error handling).');
  }
  if (params.responseType === 'code' && !params.usePkce) {
    warnings.push('PKCE is disabled — clients with require_pkce=true will reject this request with invalid_request.');
  }
  if (params.responseType === 'id_token') {
    warnings.push('Implicit response_type=id_token is only allowed by 23Pass for entra_eam or public non-PKCE clients.');
  }
  if (params.responseType === 'id_token' && params.responseMode === 'query') {
    warnings.push('OIDC prohibits delivering id_token in query strings; 23Pass defaults to fragment or form_post.');
  }

  const reqAcr = parseRequestedAcrRequirements(params.acrValues);
  const authHeaderLine =
    params.tokenAuthMethod === 'client_secret_basic'
      ? `  -u '${escapeSingleQuotedShell(params.clientId)}:<YOUR_CLIENT_SECRET>' \\\n`
      : '';
  const postSecretLine =
    params.tokenAuthMethod === 'client_secret_post'
      ? `  -d 'client_secret=<YOUR_CLIENT_SECRET>' \\\n`
      : '';
  const pkceVerifierLine = codeVerifier
    ? `  -d 'code_verifier=${escapeSingleQuotedShell(codeVerifier)}' \\\n`
    : '';

  const curlToken = `curl -sS -X POST '${issuer}/oidc/token' \\\n${authHeaderLine}  -H 'Content-Type: application/x-www-form-urlencoded' \\\n  -d 'grant_type=authorization_code' \\\n  -d 'client_id=${escapeSingleQuotedShell(params.clientId)}' \\\n${postSecretLine}  -d 'redirect_uri=${escapeSingleQuotedShell(options.redirectUri)}' \\\n${pkceVerifierLine}  -d 'code=<AUTHORIZATION_CODE>'`;

  const curlUserInfo = `curl -sS '${issuer}/oidc/userinfo' \\\n  -H 'Authorization: Bearer <ACCESS_TOKEN>'`;

  const nodeSdk = `import { createPass23LoginRequest, exchangePass23LoginCode, fetchPass23LoginUserInfo } from '@23pass/node';

// 1. Start OIDC login + PKCE S256
const login = await createPass23LoginRequest({
  clientId: '${params.clientId}',
  redirectUri: '${options.redirectUri}',
  authOrigin: '${issuer}',
  scope: '${params.scope}',${reqAcr.minStrength ? `\n  minStrength: '${reqAcr.minStrength}',` : ''}${params.prompt ? `\n  prompt: '${params.prompt}',` : ''}
});
// Store login.state, login.nonce & login.codeVerifier in an HttpOnly cookie, then redirect to login.authorizeUrl

// 2. Callback: exchange code & verify RS256 id_token against /.well-known/oidc-jwks.json
const result = await exchangePass23LoginCode({
  clientId: '${params.clientId}',${params.tokenAuthMethod !== 'none' ? `\n  clientSecret: process.env.PASS23_OIDC_CLIENT_SECRET,` : ''}
  authOrigin: '${issuer}',
  code: query.code,
  redirectUri: '${options.redirectUri}',
  codeVerifier: saved.codeVerifier,
  expectedNonce: saved.nonce,${reqAcr.minStrength ? `\n  minStrength: '${reqAcr.minStrength}',` : ''}
});

// 3. Optional: fetch fresh claims from /oidc/userinfo
const userInfo = await fetchPass23LoginUserInfo({
  accessToken: result.accessToken,
  authOrigin: '${issuer}',
});`;

  const nextAuth = `// Auth.js / NextAuth v5 provider configuration
{
  id: '23pass',
  name: '23Pass',
  type: 'oidc',
  issuer: '${issuer}',
  clientId: process.env.PASS23_OIDC_CLIENT_ID ?? '${params.clientId}',${params.tokenAuthMethod !== 'none' ? `\n  clientSecret: process.env.PASS23_OIDC_CLIENT_SECRET,` : ''}
  authorization: {
    params: {
      scope: '${params.scope}',${params.acrValues ? `\n      acr_values: '${params.acrValues}',` : ''}${params.prompt ? `\n      prompt: '${params.prompt}',` : ''}${params.maxAge !== '' ? `\n      max_age: '${params.maxAge}',` : ''}
    },
  },
  checks: ['pkce', 'state', 'nonce'],
}`;

  return {
    issuer,
    authorizationEndpoint,
    authorizeUrl: url.toString(),
    redirectUri: options.redirectUri,
    clientMode: params.clientMode,
    clientId: params.clientId,
    tokenAuthMethod: params.tokenAuthMethod,
    responseType: params.responseType,
    responseMode: params.responseMode,
    scope: params.scope,
    acrValues: params.acrValues,
    prompt: params.prompt,
    maxAge: params.maxAge,
    usePkce: Boolean(codeVerifier),
    state,
    nonce,
    codeVerifier,
    codeChallenge,
    codeChallengeMethod,
    queryParams,
    warnings,
    snippets: {
      curlToken,
      curlUserInfo,
      nodeSdk,
      nextAuth,
    },
  };
}

export async function exchangeAuthorizationCode(options: {
  authOrigin: string;
  clientId: string;
  clientSecret?: string;
  tokenAuthMethod: OidcTokenAuthMethod;
  code: string;
  redirectUri: string;
  codeVerifier: string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<TokenExchangeResult> {
  const issuer = normalizeIssuerOrigin(options.authOrigin);
  const endpoint = `${issuer}/oidc/token`;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;

  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', options.code);
  form.set('redirect_uri', options.redirectUri);
  form.set('client_id', options.clientId);
  if (options.codeVerifier) {
    form.set('code_verifier', options.codeVerifier);
  }

  const requestBodyRedacted: Record<string, string> = {
    grant_type: 'authorization_code',
    code: `${options.code.slice(0, 10)}… (single-use)`,
    redirect_uri: options.redirectUri,
    client_id: options.clientId,
    ...(options.codeVerifier ? { code_verifier: `${options.codeVerifier.slice(0, 10)}… (PKCE S256)` } : {}),
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Accept: 'application/json',
  };
  const requestHeaders: Record<string, string> = { ...headers };

  const secret = options.clientSecret?.trim() || '';
  if (options.tokenAuthMethod === 'client_secret_basic' && secret) {
    const basic = Buffer.from(`${options.clientId}:${secret}`, 'utf8').toString('base64');
    headers.Authorization = `Basic ${basic}`;
    requestHeaders.Authorization = `Basic ${Buffer.from(`${options.clientId}:••••••••`, 'utf8').toString('base64')} (redacted)`;
  } else if (options.tokenAuthMethod === 'client_secret_post' && secret) {
    form.set('client_secret', secret);
    requestBodyRedacted.client_secret = '•••••••• (redacted)';
  }

  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: form.toString(),
      },
      timeoutMs,
      fetchImpl,
    );
    const latencyMs = Date.now() - t0;
    const rawParsed = await readBoundedJsonResponse(res).catch(() => null);
    const json =
      rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)
        ? (rawParsed as Record<string, unknown>)
        : null;
    const redactedResponse = redactTokenResponseForDisplay(json);
    if (!res.ok) {
      return {
        trace: {
          endpoint,
          method: 'POST',
          authMethod: options.tokenAuthMethod,
          requestHeaders,
          requestBodyRedacted,
          status: res.status,
          ok: false,
          latencyMs,
          responseBody: redactedResponse,
          errorCode: typeof json?.error === 'string' ? json.error : `http_${res.status}`,
          errorDescription:
            typeof json?.error_description === 'string'
              ? json.error_description
              : `Token endpoint returned HTTP ${res.status}`,
        },
        rawIdToken: null,
        rawAccessToken: null,
      };
    }
    return {
      trace: {
        endpoint,
        method: 'POST',
        authMethod: options.tokenAuthMethod,
        requestHeaders,
        requestBodyRedacted,
        status: res.status,
        ok: true,
        latencyMs,
        responseBody: redactedResponse,
        errorCode: null,
        errorDescription: null,
      },
      rawIdToken: typeof json?.id_token === 'string' ? json.id_token : null,
      rawAccessToken: typeof json?.access_token === 'string' ? json.access_token : null,
    };
  } catch (err) {
    return {
      trace: {
        endpoint,
        method: 'POST',
        authMethod: options.tokenAuthMethod,
        requestHeaders,
        requestBodyRedacted,
        status: 0,
        ok: false,
        latencyMs: Date.now() - t0,
        responseBody: null,
        errorCode: 'network_error',
        errorDescription: err instanceof Error ? err.message : 'Upstream token exchange failed',
      },
      rawIdToken: null,
      rawAccessToken: null,
    };
  }
}

export async function callUserInfoEndpoint(options: {
  authOrigin: string;
  accessToken: string;
  method?: 'GET' | 'POST';
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UserInfoTrace> {
  const issuer = normalizeIssuerOrigin(options.authOrigin);
  const endpoint = `${issuer}/oidc/userinfo`;
  const method = options.method ?? 'GET';
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 6000;

  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method,
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          Accept: 'application/json',
        },
      },
      timeoutMs,
      fetchImpl,
    );
    const latencyMs = Date.now() - t0;
    const rawParsed = await readBoundedJsonResponse(res).catch(() => null);
    const json =
      rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)
        ? (rawParsed as Record<string, unknown>)
        : null;
    return {
      endpoint,
      method,
      status: res.status,
      ok: res.ok && Boolean(json && typeof json.sub === 'string'),
      latencyMs,
      fetchedAtIso: new Date().toISOString(),
      responseBody: json,
      error: res.ok
        ? null
        : typeof json?.error_description === 'string'
          ? json.error_description
          : typeof json?.error === 'string'
            ? json.error
            : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      endpoint,
      method,
      status: 0,
      ok: false,
      latencyMs: Date.now() - t0,
      fetchedAtIso: new Date().toISOString(),
      responseBody: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function verifyAndInspectIdToken(options: {
  idToken: string;
  authOrigin: string;
  clientId?: string;
  expectedNonce?: string;
  requestedAcr?: string;
  requestedMaxAge?: string;
  authStartedAtSec?: number;
  jwks?: JSONWebKeySet | null;
  fetchImpl?: typeof fetch;
  currentDate?: Date;
}): Promise<IdTokenInspectionResult> {
  const issuer = normalizeIssuerOrigin(options.authOrigin);
  const decoded = decodeJwtParts(options.idToken);
  const checks: VerificationCheck[] = [];

  if (!decoded.segments || !decoded.header || !decoded.payload) {
    checks.push({
      id: 'jwt_format',
      label: 'JWT compact serialization',
      status: 'fail',
      detail: decoded.parseError ?? 'Invalid JWT structure.',
    });
    return {
      valid: false,
      verifiedViaSdk: false,
      sdkError: decoded.parseError ?? 'Invalid JWT',
      decoded,
      matchedJwk: null,
      checks,
      claims: null,
      expiresInSeconds: null,
    };
  }

  const alg = typeof decoded.header.alg === 'string' ? decoded.header.alg : '(missing)';
  const kid = typeof decoded.header.kid === 'string' ? decoded.header.kid : '(missing)';
  checks.push({
    id: 'jwt_format',
    label: 'JWS Header (RS256 + kid)',
    status: alg === 'RS256' ? 'pass' : 'fail',
    detail: `alg=${alg}, typ=${String(decoded.header.typ ?? 'JWT')}, kid=${kid}`,
  });

  // Fetch JWKS if not pre-supplied (with 5-min TTL cache + 60s refresh cooldown on unknown kid)
  let jwks = options.jwks ?? null;
  const hasExplicitKid = typeof decoded.header.kid === 'string' && decoded.header.kid.trim().length > 0;
  if (!jwks) {
    const nowMs = Date.now();
    const useCache = !options.fetchImpl || options.fetchImpl === fetch;
    const cached = useCache ? jwksCache.get(issuer) : undefined;
    const cachedMatchesKid =
      cached &&
      cached.expiresAt > nowMs &&
      (!hasExplicitKid || cached.jwks.keys.some((k) => k.kid === kid));
    const inRefreshCooldown = cached && nowMs - cached.lastFetchAt < JWKS_REFRESH_COOLDOWN_MS;

    if (cachedMatchesKid && cached) {
      jwks = cached.jwks;
    } else if (cached && inRefreshCooldown) {
      jwks = cached.jwks;
    } else {
      try {
        const res = await fetchWithTimeout(
          `${issuer}/.well-known/oidc-jwks.json`,
          { method: 'GET', headers: { Accept: 'application/json' } },
          6000,
          options.fetchImpl ?? fetch,
        );
        if (res.ok) {
          const parsed = (await readBoundedJsonResponse(res)) as JSONWebKeySet | null;
          if (parsed && Array.isArray(parsed.keys)) {
            jwks = parsed;
            if (useCache) {
              if (jwksCache.size >= 16) {
                const oldest = jwksCache.keys().next().value;
                if (oldest) jwksCache.delete(oldest);
              }
              jwksCache.set(issuer, {
                jwks: parsed,
                expiresAt: nowMs + JWKS_CACHE_TTL_MS,
                lastFetchAt: nowMs,
              });
            }
          }
        }
      } catch {
        jwks = cached?.jwks ?? null;
      }
    }
  }

  let matchedJwk: InspectedJwkSummary | null = null;
  if (jwks && Array.isArray(jwks.keys)) {
    const found = hasExplicitKid
      ? jwks.keys.find((k) => k.kid === kid)
      : jwks.keys.length === 1
        ? jwks.keys[0]
        : undefined;
    if (found) {
      matchedJwk = await summarizeJwk(found);
      checks.push({
        id: 'jwks_match',
        label: 'JWKS key lookup (/.well-known/oidc-jwks.json)',
        status: 'pass',
        detail: `Matched kid=${matchedJwk.kid} (${matchedJwk.kty}${matchedJwk.rsaBits ? ` ${matchedJwk.rsaBits}-bit` : ''}, S256 thumbprint ${matchedJwk.thumbprintS256?.slice(0, 14) ?? '—'}…)`,
      });
    } else {
      checks.push({
        id: 'jwks_match',
        label: 'JWKS key lookup (/.well-known/oidc-jwks.json)',
        status: 'fail',
        detail: `No JWK with kid="${kid}" found among ${jwks.keys.length} published key(s).`,
      });
    }
  } else {
    checks.push({
      id: 'jwks_match',
      label: 'JWKS key lookup (/.well-known/oidc-jwks.json)',
      status: 'fail',
      detail: `Could not fetch ${issuer}/.well-known/oidc-jwks.json.`,
    });
  }

  // Cryptographic RS256 signature verification
  let sigOk = false;
  let sigError: string | null = null;
  const nowSec = Math.floor((options.currentDate ?? new Date()).getTime() / 1000);
  if (jwks) {
    try {
      const resolver = createLocalJWKSet(jwks);
      await jwtVerify(decoded.raw, resolver, {
        algorithms: ['RS256'],
        ...(options.currentDate ? { currentDate: options.currentDate } : {}),
      });
      sigOk = true;
    } catch (err) {
      sigError = err instanceof Error ? err.message : String(err);
    }
  } else {
    sigError = 'JWKS unavailable for cryptographic verification.';
  }

  checks.push({
    id: 'signature',
    label: 'RS256 cryptographic signature',
    status: sigOk ? 'pass' : 'fail',
    detail: sigOk
      ? 'Signature cryptographically verified against 23Pass RS256 public key.'
      : sigError ?? 'Signature verification failed.',
  });

  // Claim-level inspection
  const payload = decoded.payload;
  const actualIss = typeof payload.iss === 'string' ? payload.iss : '';
  const issOk = actualIss === issuer;
  checks.push({
    id: 'issuer',
    label: 'Issuer (iss)',
    status: issOk ? 'pass' : 'fail',
    detail: issOk ? `Matches ${issuer}` : `Expected "${issuer}", got "${actualIss || '(missing)'}"`,
  });

  const expectedClientId = options.clientId?.trim() || '';
  const rawAud = payload.aud;
  const audList = Array.isArray(rawAud)
    ? rawAud.map(String)
    : typeof rawAud === 'string'
      ? [rawAud]
      : [];
  const azp = typeof payload.azp === 'string' ? payload.azp : undefined;
  let audOk = true;
  if (expectedClientId) {
    const azpValid = audList.length > 1 ? azp === expectedClientId : !azp || azp === expectedClientId;
    audOk = audList.includes(expectedClientId) && azpValid;
    checks.push({
      id: 'audience',
      label: 'Audience (aud / azp)',
      status: audOk ? 'pass' : 'fail',
      detail: audOk
        ? `Matches client_id "${expectedClientId}"`
        : `Expected "${expectedClientId}", got aud=${JSON.stringify(rawAud)}${azp ? ` azp=${azp}` : ''}`,
    });
  } else {
    checks.push({
      id: 'audience',
      label: 'Audience (aud)',
      status: audList.length > 0 ? 'info' : 'fail',
      detail: audList.length > 0 ? `aud = ${audList.join(', ')} (provide client_id to enforce match)` : 'Missing aud claim',
    });
    if (audList.length === 0) audOk = false;
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  const iat = typeof payload.iat === 'number' ? payload.iat : null;
  const expiresInSeconds = exp !== null ? exp - nowSec : null;
  const timeOk = exp !== null && exp > nowSec;
  checks.push({
    id: 'timestamps',
    label: 'Token lifetime (iat / exp)',
    status: timeOk ? 'pass' : 'fail',
    detail:
      exp !== null
        ? timeOk
          ? `Valid — expires in ${expiresInSeconds}s (iat=${iat ?? '—'}, exp=${exp})`
          : `Expired ${Math.abs(expiresInSeconds ?? 0)}s ago (exp=${exp})`
        : 'Missing numeric exp claim.',
  });

  let nonceOk = true;
  if (options.expectedNonce !== undefined) {
    const actualNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
    nonceOk =
      Boolean(actualNonce) &&
      actualNonce.length === options.expectedNonce.length &&
      timingSafeStringEqual(actualNonce, options.expectedNonce);
    checks.push({
      id: 'nonce',
      label: 'Replay Nonce (nonce)',
      status: nonceOk ? 'pass' : 'fail',
      detail: nonceOk
        ? `Matches transaction nonce (${actualNonce.slice(0, 12)}…)`
        : `Nonce mismatch (expected "${options.expectedNonce.slice(0, 12)}…", got "${actualNonce ? `${actualNonce.slice(0, 12)}…` : '(missing)'}")`,
    });
  } else if (typeof payload.nonce === 'string' && payload.nonce) {
    checks.push({
      id: 'nonce',
      label: 'Replay Nonce (nonce)',
      status: 'info',
      detail: `Present (${payload.nonce.slice(0, 16)}…) — supply expected nonce to enforce match.`,
    });
  }

  const kycVerified = payload.kyc_verified === true;
  checks.push({
    id: 'kyc_verified',
    label: '23Pass Verified Human (kyc_verified)',
    status: kycVerified ? 'pass' : 'fail',
    detail: kycVerified
      ? `kyc_verified=true · country=${String(payload.country ?? 'AU')} · lane=${String(payload.kyc_lane ?? '—')}`
      : `kyc_verified is ${String(payload.kyc_verified)}`,
  });

  const actualStrength =
    payload.kyc_strength === 'lite' ||
    payload.kyc_strength === 'standard' ||
    payload.kyc_strength === 'strong'
      ? (payload.kyc_strength as KycStrength)
      : null;
  const actualHwk = payload.hardware_key_verified === true;
  const amr = Array.isArray(payload.amr)
    ? payload.amr.filter((x): x is string => typeof x === 'string')
    : [];
  const acr = typeof payload.acr === 'string' ? payload.acr : '';
  const reqAcr = parseRequestedAcrRequirements(options.requestedAcr ?? '');

  let acrOk = true;
  if (reqAcr.minStrength) {
    if (!actualStrength || !satisfiesIdentityStrength(actualStrength, reqAcr.minStrength)) {
      acrOk = false;
    }
  }
  if (reqAcr.requiresHardwareKey && (!actualHwk || !amr.includes('hwk'))) {
    acrOk = false;
  }
  checks.push({
    id: 'acr_strength',
    label: 'Assurance & ACR / AMR policy',
    status: acrOk ? 'pass' : 'fail',
    detail: `strength=${actualStrength ?? 'unknown'}, acr=${acr || '(none)'}, hwk=${String(actualHwk)}, amr=[${amr.join(', ')}]${options.requestedAcr ? ` (requested: ${options.requestedAcr})` : ''}`,
  });

  let maxAgeOk = true;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : null;
  if (options.requestedMaxAge !== undefined && options.requestedMaxAge !== '') {
    const maxAgeNum = Number.parseInt(options.requestedMaxAge, 10);
    if (authTime === null) {
      maxAgeOk = false;
      checks.push({
        id: 'max_age',
        label: `Session freshness (max_age=${maxAgeNum})`,
        status: 'fail',
        detail: 'id_token is missing auth_time claim.',
      });
    } else {
      const refSec = options.authStartedAtSec ?? nowSec;
      const ageAtFinish = Math.max(0, nowSec - authTime);
      // For max_age=0, check auth_time is recent (within flow window)
      maxAgeOk =
        maxAgeNum === 0
          ? authTime >= refSec - 5
          : ageAtFinish <= maxAgeNum + 30;
      checks.push({
        id: 'max_age',
        label: `Session freshness (max_age=${maxAgeNum}s)`,
        status: maxAgeOk ? 'pass' : 'warn',
        detail: `auth_time=${authTime} (${ageAtFinish}s old)`,
      });
    }
  }

  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const pairwiseOk = sub.startsWith('p23_') && sub.length >= 16;
  checks.push({
    id: 'pairwise_sub',
    label: 'Privacy-preserving pairwise subject (sub)',
    status: pairwiseOk ? 'pass' : sub ? 'info' : 'fail',
    detail: sub
      ? `sub=${sub} (scoped per 23Pass organization, zero PII embedded)`
      : 'Missing sub claim',
  });

  // Run @23pass/node's official verifyPass23LoginIdToken ONLY when clientId is explicitly pinned
  let verifiedViaSdk = false;
  let sdkError: string | null = null;
  if (expectedClientId && jwks) {
    try {
      await verifyPass23LoginIdToken(decoded.raw, {
        clientId: expectedClientId,
        authOrigin: issuer,
        ...(options.expectedNonce !== undefined ? { expectedNonce: options.expectedNonce } : {}),
        ...(reqAcr.minStrength ? { minStrength: reqAcr.minStrength } : {}),
        jwks,
        fetchImpl: options.fetchImpl,
        ...(options.currentDate ? { currentDate: options.currentDate } : {}),
      });
      verifiedViaSdk = true;
    } catch (err) {
      sdkError = err instanceof Error ? err.message : String(err);
    }
  } else if (!expectedClientId) {
    sdkError = 'Provide expected client_id (aud) to run full @23pass/node audience-pinned verification.';
  }

  const valid =
    sigOk &&
    issOk &&
    audOk &&
    timeOk &&
    nonceOk &&
    kycVerified &&
    acrOk &&
    maxAgeOk &&
    Boolean(sub) &&
    (expectedClientId ? verifiedViaSdk : true);

  return {
    valid,
    verifiedViaSdk,
    sdkError,
    decoded,
    matchedJwk,
    checks,
    claims: payload,
    expiresInSeconds,
  };
}
