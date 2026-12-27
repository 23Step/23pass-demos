export const DEFAULT_DEMO_SSO_HOSTNAME = 'sso.try23pass.com.au';
export const DEFAULT_AUTH_ORIGIN = 'https://auth.23pass.com';
export const DEFAULT_APP_ORIGIN = 'https://app.23pass.com.au';
export const DEFAULT_SITE_ORIGIN = 'https://23pass.com.au';
export const DEFAULT_BANK_DEMO_ORIGIN = 'https://try23pass.com.au';
export const DEFAULT_AUTHD_DEMO_ORIGIN = 'https://authd.try23pass.com.au';
export const DEFAULT_CLOUDFLARE_DEMO_ORIGIN = 'https://cloudflare.try23pass.com.au';
export const DEFAULT_LOGIN_DEMO_ORIGIN = 'https://login.try23pass.com.au';
export const DEFAULT_PLAYGROUND_OIDC_ORIGIN = 'https://oidc.try23pass.com.au';

export const OIDC_CALLBACK_PATH = '/auth/callback';
export const EAM_CALLBACK_PATH = '/auth/eam/callback';

export interface DemoEnterpriseSsoConfig {
  port: number;
  hostname: string;
  publicOrigin: string;
  authOrigin: string;
  appOrigin: string;
  siteOrigin: string;
  bankDemoOrigin: string;
  authdDemoOrigin: string;
  cloudflareDemoOrigin: string;
  loginDemoOrigin: string;
  playgroundOidcOrigin: string;
  /** True when running in production / Cloud Run */
  isProduction: boolean;
  /** Primary OIDC Authorization Code + PKCE S256 client ID (`p23oidc_...`) */
  oidcClientId: string;
  /** Optional confidential OIDC client secret (omit for public PKCE clients) */
  oidcClientSecret: string;
  /** Optional dedicated Microsoft Entra ID EAM (`id_token` + `form_post`) client ID */
  eamClientId: string;
  /** HMAC key material for signing per-browser session cookies (required >= 32 chars in production) */
  cookieSecret?: string;
  /** Allow insecure HTTP cookies in local development (`http://localhost`) */
  allowInsecureLocalCookie: boolean;
  /** Trusted geo / client IP header source (`cloudflare` in prod behind apps/domain-proxy) */
  trustedGeoProvider: 'cloudflare' | 'auto';
  /** Enforce Cloudflare Worker -> Cloud Run shared secret header (`X-23Pass-Origin-Secret`) */
  enforceOriginSecret?: boolean;
  originSharedSecret?: string;
  /** True when `oidcClientId` is configured for live Authorization Code + PKCE flows */
  isConfigured: boolean;
  /** True when a dedicated Entra EAM `id_token` + `form_post` client is configured */
  eamConfigured: boolean;
  runtime: {
    serviceName: string;
    revision: string;
    region: string;
    startedAtIso: string;
    scaleToZero: boolean;
  };
  fetchImpl?: typeof fetch;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const norm = raw.trim().toLowerCase();
  if (norm === 'true' || norm === '1' || norm === 'yes') return true;
  if (norm === 'false' || norm === '0' || norm === 'no') return false;
  return fallback;
}

function stripTrailingSlashes(raw: string): string {
  let out = raw.trim();
  while (out.endsWith('/')) {
    out = out.slice(0, -1);
  }
  return out;
}

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  const val = stripTrailingSlashes(raw ?? '');
  if (!val) return fallback;
  try {
    const parsed = new URL(val);
    if (parsed.username || parsed.password) return fallback;
    const host = parsed.hostname.toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLoopback)) {
      return parsed.origin;
    }
  } catch {
    // Reject invalid / non-URL origins (e.g. javascript:, data:)
  }
  return fallback;
}

export function deriveAppOriginFromAuth(authOrigin: string, fallback = DEFAULT_APP_ORIGIN): string {
  try {
    const parsed = new URL(authOrigin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return stripTrailingSlashes(authOrigin);
    }
    if (host.startsWith('dev-auth.')) {
      const root = host.slice('dev-auth.'.length);
      const targetRoot = root === '23pass.com' ? '23pass.com.au' : root;
      return `${parsed.protocol}//dev-app.${targetRoot}${parsed.port ? `:${parsed.port}` : ''}`;
    }
    if (host.startsWith('auth.')) {
      const root = host.slice('auth.'.length);
      const targetRoot = root === '23pass.com' ? '23pass.com.au' : root;
      return `${parsed.protocol}//app.${targetRoot}${parsed.port ? `:${parsed.port}` : ''}`;
    }
  } catch {
    // fall through
  }
  return fallback;
}

export function deriveSiblingDemoOriginFromHost(
  hostname: string,
  prodSubdomain: string,
  devSubdomain: string,
  fallback: string,
): string {
  const lower = hostname.trim().toLowerCase();
  if (lower.startsWith('dev-sso.')) {
    const root = lower.slice('dev-sso.'.length);
    return devSubdomain ? `https://${devSubdomain}.${root}` : `https://${root}`;
  }
  if (lower.startsWith('sso.')) {
    const root = lower.slice('sso.'.length);
    return prodSubdomain ? `https://${prodSubdomain}.${root}` : `https://${root}`;
  }
  return fallback;
}

export function deriveBankDemoOriginFromHost(
  hostname: string,
  fallback = DEFAULT_BANK_DEMO_ORIGIN,
): string {
  return deriveSiblingDemoOriginFromHost(hostname, '', 'dev', fallback);
}

export function resolvePublicOrigin(hostname: string, allowInsecureLocalCookie: boolean): string {
  let trimmed = hostname.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    trimmed = trimmed.slice(trimmed.indexOf('://') + 3);
  }
  trimmed = stripTrailingSlashes(trimmed);
  const isLocal =
    trimmed.startsWith('localhost') ||
    trimmed.startsWith('127.0.0.1') ||
    trimmed.startsWith('[::1]');
  const scheme = isLocal && allowInsecureLocalCookie ? 'http' : 'https';
  return `${scheme}://${trimmed}`;
}

export function loadDemoEnterpriseSsoConfig(
  env: NodeJS.ProcessEnv = process.env,
): DemoEnterpriseSsoConfig {
  const rawPort = Number(env.PORT ?? 8080);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? Math.floor(rawPort) : 8080;

  const hostname = (
    env.PASS23_DEMO_SSO_HOSTNAME ??
    env.PASS23_DEMO_HOSTNAME ??
    DEFAULT_DEMO_SSO_HOSTNAME
  )
    .trim()
    .toLowerCase();

  const authOrigin = normalizeOrigin(env.PASS23_AUTH_ORIGIN, DEFAULT_AUTH_ORIGIN);
  const appOrigin = normalizeOrigin(
    env.PASS23_APP_ORIGIN,
    deriveAppOriginFromAuth(authOrigin, DEFAULT_APP_ORIGIN),
  );
  const siteOrigin = normalizeOrigin(env.PASS23_SITE_ORIGIN, DEFAULT_SITE_ORIGIN);
  const bankDemoOrigin = normalizeOrigin(
    env.PASS23_BANK_DEMO_ORIGIN,
    deriveBankDemoOriginFromHost(hostname, DEFAULT_BANK_DEMO_ORIGIN),
  );
  const authdDemoOrigin = normalizeOrigin(
    env.PASS23_AUTHD_DEMO_ORIGIN,
    deriveSiblingDemoOriginFromHost(hostname, 'authd', 'dev-authd', DEFAULT_AUTHD_DEMO_ORIGIN),
  );
  const cloudflareDemoOrigin = normalizeOrigin(
    env.PASS23_CLOUDFLARE_DEMO_ORIGIN,
    deriveSiblingDemoOriginFromHost(
      hostname,
      'cloudflare',
      'dev-cloudflare',
      DEFAULT_CLOUDFLARE_DEMO_ORIGIN,
    ),
  );
  const loginDemoOrigin = normalizeOrigin(
    env.PASS23_LOGIN_DEMO_ORIGIN,
    deriveSiblingDemoOriginFromHost(hostname, 'login', 'dev-login', DEFAULT_LOGIN_DEMO_ORIGIN),
  );
  const playgroundOidcOrigin = normalizeOrigin(
    env.PASS23_PLAYGROUND_OIDC_ORIGIN,
    deriveSiblingDemoOriginFromHost(
      hostname,
      'oidc',
      'dev-oidc',
      DEFAULT_PLAYGROUND_OIDC_ORIGIN,
    ),
  );
  const isProduction = env.NODE_ENV === 'production' || Boolean(env.K_SERVICE?.trim());

  const oidcClientId = (
    env.PASS23_OIDC_CLIENT_ID ??
    env.PASS23_DEMO_SSO_CLIENT_ID ??
    ''
  ).trim();
  const oidcClientSecret = (
    env.PASS23_OIDC_CLIENT_SECRET ??
    env.PASS23_DEMO_SSO_CLIENT_SECRET ??
    ''
  ).trim();
  const eamClientId = (
    env.PASS23_OIDC_EAM_CLIENT_ID ??
    env.PASS23_DEMO_SSO_EAM_CLIENT_ID ??
    ''
  ).trim();

  const isLocalHost =
    hostname === 'localhost' ||
    hostname.startsWith('localhost:') ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('127.0.0.1:');
  const allowInsecureLocalCookie = parseBool(
    env.PASS23_ALLOW_INSECURE_LOCAL_COOKIE ?? env.ALLOW_INSECURE_LOCAL_COOKIE,
    isLocalHost,
  );

  const publicOrigin = normalizeOrigin(
    env.PASS23_DEMO_SSO_ORIGIN,
    resolvePublicOrigin(hostname, allowInsecureLocalCookie),
  );

  const rawGeo = (env.PASS23_TRUSTED_GEO_PROVIDER ?? (isLocalHost ? 'auto' : 'cloudflare'))
    .trim()
    .toLowerCase();
  const trustedGeoProvider = rawGeo === 'cloudflare' ? 'cloudflare' : 'auto';

  const enforceOriginSecret =
    env.PASS23_ENFORCE_ORIGIN_SECRET !== undefined
      ? parseBool(env.PASS23_ENFORCE_ORIGIN_SECRET, false)
      : undefined;
  const originSharedSecret = env.PASS23_ORIGIN_SHARED_SECRET?.trim() || undefined;

  return {
    port,
    hostname,
    publicOrigin,
    authOrigin,
    appOrigin,
    siteOrigin,
    bankDemoOrigin,
    authdDemoOrigin,
    cloudflareDemoOrigin,
    loginDemoOrigin,
    playgroundOidcOrigin,
    isProduction,
    oidcClientId,
    oidcClientSecret,
    eamClientId,
    cookieSecret: env.PASS23_COOKIE_SECRET?.trim() || undefined,
    allowInsecureLocalCookie,
    trustedGeoProvider,
    enforceOriginSecret,
    originSharedSecret,
    isConfigured: Boolean(oidcClientId),
    eamConfigured: Boolean(eamClientId),
    runtime: {
      serviceName: env.K_SERVICE?.trim() || 'pass23-demo-sso',
      revision: env.K_REVISION?.trim() || 'local-dev',
      region: env.CLOUD_RUN_REGION?.trim() || 'australia-southeast1',
      startedAtIso: new Date().toISOString(),
      scaleToZero: true,
    },
  };
}
