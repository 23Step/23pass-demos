import crypto from 'node:crypto';
import {
  createPass23LoginRequest,
  exchangePass23LoginCode,
  fetchPass23LoginUserInfo,
  verifyPass23LoginIdToken,
  type KycStrength,
  type Pass23LoginClaims,
  type Pass23LoginUserInfo,
} from '@23pass/node';

export interface OidcDiscoverySnapshot {
  fetchedAtIso: string;
  ok: boolean;
  issuer: string;
  discoveryUrl: string;
  jwksUrl: string;
  authorizationEndpoint: string | null;
  tokenEndpoint: string | null;
  userinfoEndpoint: string | null;
  acrValuesSupported: string[];
  claimsSupported: string[];
  responseTypesSupported: string[];
  responseModesSupported: string[];
  jwksKeyCount: number;
  jwksKeyIds: string[];
  jwksAlgorithms: string[];
  latencyMs: number;
  error?: string;
}

export interface DecodedJwtPreview {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
}

export interface VerifiedSsoClaims extends Pass23LoginClaims {
  hardware_key_verified: boolean;
}

export interface StartOidcFlowOptions {
  clientId: string;
  redirectUri: string;
  authOrigin: string;
  minStrength: KycStrength;
  requireHardwareKey?: boolean;
  prompt?: string;
  maxAge?: number;
  responseMode?: 'query' | 'form_post';
  scope?: string;
}

export interface StartedOidcFlow {
  authorizeUrl: string;
  issuer: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  acrValues: string;
  responseType: 'code' | 'id_token';
  responseMode: 'query' | 'form_post';
}

const STRENGTH_RANK: Record<KycStrength, number> = {
  lite: 1,
  standard: 2,
  strong: 3,
};

export function satisfiesStrengthTier(
  actual: KycStrength | 'none' | null | undefined,
  required: KycStrength,
): boolean {
  if (!actual || actual === 'none') return false;
  return (STRENGTH_RANK[actual] ?? 0) >= (STRENGTH_RANK[required] ?? 1);
}

export function buildAcrValue(
  minStrength: KycStrength | 'none',
  requireHardwareKey = false,
): string {
  return requireHardwareKey
    ? `urn:23pass:strength:${minStrength}:hwk`
    : `urn:23pass:strength:${minStrength}`;
}

export function decodeJwtPreview(token: string): DecodedJwtPreview | null {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const headerJson = Buffer.from(parts[0]!, 'base64url').toString('utf8');
    const payloadJson = Buffer.from(parts[1]!, 'base64url').toString('utf8');
    const header = JSON.parse(headerJson) as unknown;
    const payload = JSON.parse(payloadJson) as unknown;
    if (
      !header ||
      typeof header !== 'object' ||
      Array.isArray(header) ||
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload)
    ) {
      return null;
    }
    return {
      header: header as Record<string, unknown>,
      payload: payload as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

export function detectHardwareKeyVerified(
  claims: Pass23LoginClaims,
  rawPayload?: Record<string, unknown>,
): boolean {
  if (rawPayload?.hardware_key_verified === true) return true;
  if (claims.amr.includes('hwk')) return true;
  if (claims.verified_factors.includes('hardware_key')) return true;
  if (typeof claims.acr === 'string' && claims.acr.endsWith(':hwk')) return true;
  return false;
}

/**
 * Starts a standard Authorization Code + PKCE S256 flow using `@23pass/node`
 * (`createPass23LoginRequest`), optionally adding `:hwk` hardware-key ACR,
 * `max_age`, and `response_mode=form_post`.
 */
export async function startPass23OidcCodeFlow(
  options: StartOidcFlowOptions,
): Promise<StartedOidcFlow> {
  const req = await createPass23LoginRequest({
    clientId: options.clientId,
    redirectUri: options.redirectUri,
    authOrigin: options.authOrigin,
    minStrength: options.minStrength,
    prompt: options.prompt,
    scope: options.scope ?? 'openid profile pass23:assurance',
  });

  const url = new URL(req.authorizeUrl);
  const acrValues = buildAcrValue(options.minStrength, Boolean(options.requireHardwareKey));
  url.searchParams.set('acr_values', acrValues);
  if (options.maxAge !== undefined && Number.isFinite(options.maxAge) && options.maxAge >= 0) {
    url.searchParams.set('max_age', String(Math.floor(options.maxAge)));
  }
  const responseMode = options.responseMode ?? 'query';
  if (responseMode === 'form_post') {
    url.searchParams.set('response_mode', 'form_post');
  }

  return {
    authorizeUrl: url.toString(),
    issuer: req.issuer,
    state: req.state,
    nonce: req.nonce,
    codeVerifier: req.codeVerifier,
    codeChallenge: req.codeChallenge,
    codeChallengeMethod: req.codeChallengeMethod,
    acrValues,
    responseType: 'code',
    responseMode,
  };
}

/**
 * Starts a Microsoft Entra ID External Authentication Method (EAM)-style
 * `response_type=id_token` + `response_mode=form_post` authorization request.
 */
function stripTrailingSlashes(raw: string): string {
  let out = raw.trim();
  while (out.endsWith('/')) {
    out = out.slice(0, -1);
  }
  return out;
}

export function startPass23EntraEamFlow(options: {
  clientId: string;
  redirectUri: string;
  authOrigin: string;
  minStrength: KycStrength;
  requireHardwareKey?: boolean;
  prompt?: string;
}): StartedOidcFlow {
  const issuer = stripTrailingSlashes(options.authOrigin);
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  const acrValues = buildAcrValue(options.minStrength, Boolean(options.requireHardwareKey));

  const url = new URL(`${issuer}/oidc/authorize`);
  url.searchParams.set('response_type', 'id_token');
  url.searchParams.set('response_mode', 'form_post');
  url.searchParams.set('client_id', options.clientId.trim());
  url.searchParams.set('redirect_uri', options.redirectUri.trim());
  url.searchParams.set('scope', 'openid profile pass23:assurance');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('acr_values', acrValues);
  if (options.prompt?.trim()) {
    url.searchParams.set('prompt', options.prompt.trim());
  }

  return {
    authorizeUrl: url.toString(),
    issuer,
    state,
    nonce,
    codeVerifier: '',
    codeChallenge: '',
    codeChallengeMethod: 'S256',
    acrValues,
    responseType: 'id_token',
    responseMode: 'form_post',
  };
}

export async function completePass23OidcCodeFlow(options: {
  clientId: string;
  clientSecret?: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  expectedNonce: string;
  minStrength?: KycStrength;
  requireHardwareKey?: boolean;
  authOrigin: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  idToken: string;
  scope: string;
  claims: VerifiedSsoClaims;
  decoded: DecodedJwtPreview | null;
}> {
  const result = await exchangePass23LoginCode({
    clientId: options.clientId,
    clientSecret: options.clientSecret || undefined,
    code: options.code,
    redirectUri: options.redirectUri,
    codeVerifier: options.codeVerifier,
    expectedNonce: options.expectedNonce,
    minStrength: options.minStrength,
    authOrigin: options.authOrigin,
    fetchImpl: options.fetchImpl,
  });

  const decoded = decodeJwtPreview(result.idToken);
  const hardwareKeyVerified = detectHardwareKeyVerified(result.claims, decoded?.payload);
  if (options.requireHardwareKey && !hardwareKeyVerified) {
    throw new Error(
      '23Pass OIDC id_token does not satisfy required FIDO2/hardware security key assurance (hwk).',
    );
  }

  return {
    ...result,
    claims: {
      ...result.claims,
      hardware_key_verified: hardwareKeyVerified,
    },
    decoded,
  };
}

export async function completePass23EntraEamIdToken(options: {
  idToken: string;
  clientId: string;
  expectedNonce: string;
  minStrength?: KycStrength;
  requireHardwareKey?: boolean;
  authOrigin: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  idToken: string;
  claims: VerifiedSsoClaims;
  decoded: DecodedJwtPreview | null;
}> {
  const claims = await verifyPass23LoginIdToken(options.idToken, {
    clientId: options.clientId,
    authOrigin: options.authOrigin,
    expectedNonce: options.expectedNonce,
    minStrength: options.minStrength,
    fetchImpl: options.fetchImpl,
  });

  const decoded = decodeJwtPreview(options.idToken);
  const hardwareKeyVerified = detectHardwareKeyVerified(claims, decoded?.payload);
  if (options.requireHardwareKey && !hardwareKeyVerified) {
    throw new Error(
      '23Pass EAM id_token does not satisfy required FIDO2/hardware security key assurance (hwk).',
    );
  }

  return {
    idToken: options.idToken,
    claims: {
      ...claims,
      hardware_key_verified: hardwareKeyVerified,
    },
    decoded,
  };
}

export async function verifySubmittedIdToken(options: {
  idToken: string;
  clientId: string;
  authOrigin: string;
  minStrength?: KycStrength;
  fetchImpl?: typeof fetch;
}): Promise<{
  claims: VerifiedSsoClaims;
  decoded: DecodedJwtPreview | null;
}> {
  const claims = await verifyPass23LoginIdToken(options.idToken, {
    clientId: options.clientId,
    authOrigin: options.authOrigin,
    minStrength: options.minStrength,
    fetchImpl: options.fetchImpl,
  });
  const decoded = decodeJwtPreview(options.idToken);
  return {
    claims: {
      ...claims,
      hardware_key_verified: detectHardwareKeyVerified(claims, decoded?.payload),
    },
    decoded,
  };
}

export async function callPass23UserInfo(options: {
  accessToken: string;
  authOrigin: string;
  fetchImpl?: typeof fetch;
}): Promise<{ userInfo: Pass23LoginUserInfo; latencyMs: number }> {
  const started = Date.now();
  const userInfo = await fetchPass23LoginUserInfo({
    accessToken: options.accessToken,
    authOrigin: options.authOrigin,
    fetchImpl: options.fetchImpl,
  });
  return {
    userInfo,
    latencyMs: Math.max(1, Date.now() - started),
  };
}

const MAX_UPSTREAM_JSON_BYTES = 64 * 1024;

async function readBoundedUpstreamJson(res: Response): Promise<unknown> {
  const cl = res.headers.get('Content-Length');
  if (cl && Number(cl) > MAX_UPSTREAM_JSON_BYTES) {
    throw new Error('Upstream metadata response exceeded size limit');
  }
  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_UPSTREAM_JSON_BYTES) {
      throw new Error('Upstream metadata response exceeded size limit');
    }
    return JSON.parse(text);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_UPSTREAM_JSON_BYTES) {
        await reader.cancel();
        throw new Error('Upstream metadata response exceeded size limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const text = Buffer.concat(
    chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
  ).toString('utf8');
  return JSON.parse(text);
}

function isSameOriginUrl(candidate: string, baseOrigin: string): boolean {
  try {
    const parsedCandidate = new URL(candidate);
    const parsedBase = new URL(baseOrigin);
    return (
      parsedCandidate.protocol === parsedBase.protocol &&
      parsedCandidate.origin === parsedBase.origin
    );
  } catch {
    return false;
  }
}

export async function fetchLiveOidcDiscovery(
  authOrigin: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OidcDiscoverySnapshot> {
  const issuer = stripTrailingSlashes(authOrigin);
  const discoveryUrl = `${issuer}/.well-known/openid-configuration`;
  const defaultJwksUrl = `${issuer}/.well-known/oidc-jwks.json`;
  const started = Date.now();

  try {
    const discRes = await fetchImpl(discoveryUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    if (!discRes.ok) {
      return {
        fetchedAtIso: new Date().toISOString(),
        ok: false,
        issuer,
        discoveryUrl,
        jwksUrl: defaultJwksUrl,
        authorizationEndpoint: null,
        tokenEndpoint: null,
        userinfoEndpoint: null,
        acrValuesSupported: [],
        claimsSupported: [],
        responseTypesSupported: [],
        responseModesSupported: [],
        jwksKeyCount: 0,
        jwksKeyIds: [],
        jwksAlgorithms: [],
        latencyMs: Math.max(1, Date.now() - started),
        error: `Discovery HTTP ${discRes.status}`,
      };
    }

    const discRaw = await readBoundedUpstreamJson(discRes);
    const disc =
      discRaw && typeof discRaw === 'object' && !Array.isArray(discRaw)
        ? (discRaw as Record<string, unknown>)
        : {};
    const jwksUrl =
      typeof disc.jwks_uri === 'string' && isSameOriginUrl(disc.jwks_uri, issuer)
        ? disc.jwks_uri
        : defaultJwksUrl;

    let jwksKeyCount = 0;
    let jwksKeyIds: string[] = [];
    let jwksAlgorithms: string[] = [];
    try {
      const jwksRes = await fetchImpl(jwksUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      if (jwksRes.ok) {
        const jwks = (await readBoundedUpstreamJson(jwksRes)) as {
          keys?: Array<Record<string, unknown>>;
        };
        const keys = Array.isArray(jwks?.keys) ? jwks.keys : [];
        jwksKeyCount = keys.length;
        jwksKeyIds = keys
          .map((k) => (typeof k.kid === 'string' ? k.kid : ''))
          .filter(Boolean);
        jwksAlgorithms = Array.from(
          new Set(
            keys
              .map((k) => (typeof k.alg === 'string' ? k.alg : typeof k.kty === 'string' ? k.kty : ''))
              .filter(Boolean),
          ),
        );
      }
    } catch {
      // Non-fatal: still return discovery metadata
    }

    const readStringArray = (val: unknown): string[] =>
      Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string') : [];

    return {
      fetchedAtIso: new Date().toISOString(),
      ok: true,
      issuer: typeof disc.issuer === 'string' ? disc.issuer : issuer,
      discoveryUrl,
      jwksUrl,
      authorizationEndpoint:
        typeof disc.authorization_endpoint === 'string' ? disc.authorization_endpoint : null,
      tokenEndpoint: typeof disc.token_endpoint === 'string' ? disc.token_endpoint : null,
      userinfoEndpoint: typeof disc.userinfo_endpoint === 'string' ? disc.userinfo_endpoint : null,
      acrValuesSupported: readStringArray(disc.acr_values_supported),
      claimsSupported: readStringArray(disc.claims_supported),
      responseTypesSupported: readStringArray(disc.response_types_supported),
      responseModesSupported: readStringArray(disc.response_modes_supported),
      jwksKeyCount,
      jwksKeyIds,
      jwksAlgorithms,
      latencyMs: Math.max(1, Date.now() - started),
    };
  } catch {
    return {
      fetchedAtIso: new Date().toISOString(),
      ok: false,
      issuer,
      discoveryUrl,
      jwksUrl: defaultJwksUrl,
      authorizationEndpoint: null,
      tokenEndpoint: null,
      userinfoEndpoint: null,
      acrValuesSupported: [],
      claimsSupported: [],
      responseTypesSupported: [],
      responseModesSupported: [],
      jwksKeyCount: 0,
      jwksKeyIds: [],
      jwksAlgorithms: [],
      latencyMs: Math.max(1, Date.now() - started),
      error: 'Discovery fetch failed',
    };
  }
}
