import crypto from 'node:crypto';
import type { ProtectedRouteRule, TrustedGeoProvider } from '@23pass/node';

export const DEFAULT_DEMO_HOSTNAME = 'demo.23pass.com.au';
export const DEFAULT_AUTH_ORIGIN = 'https://auth.23pass.com';
export const DEFAULT_IDENTITY_ORIGIN = 'https://app.23pass.com.au';
export const DEFAULT_VERIFY_ORIGIN = 'https://www.23verify.com.au';
export const DEFAULT_VAULT_ORIGIN = 'https://www.23vault.com.au';
export const DEFAULT_AUTHD_DEMO_ORIGIN = 'https://demo-authd.23pass.com.au';
export const DEFAULT_CLOUDFLARE_DEMO_ORIGIN = 'https://demo-cloudflare.23pass.com.au';
export const DEFAULT_SSO_DEMO_ORIGIN = 'https://demo-enterprise-sso.23pass.com.au';
export const DEFAULT_LOGIN_DEMO_ORIGIN = 'https://demo-login.23pass.com.au';
export const DEFAULT_PLAYGROUND_OIDC_ORIGIN = 'https://playground-oidc.23pass.com.au';

export interface EmailFilterBlueprint {
  mode: 'off' | 'trusted_domains' | 'work_only';
  allowed_domains: string[];
  allowed_emails: string[];
  max_age_days: number | null;
}

export interface DemoProtectedRouteBlueprint extends ProtectedRouteRule {
  email_filter?: EmailFilterBlueprint;
}

export interface DemoPortalConfig {
  port: number;
  hostname: string;
  authOrigin: string;
  identityOrigin: string;
  verifyOrigin: string;
  vaultOrigin: string;
  authdDemoOrigin: string;
  cloudflareDemoOrigin: string;
  ssoDemoOrigin: string;
  loginDemoOrigin: string;
  playgroundOidcOrigin: string;
  siteKey: string;
  secretKey: string;
  identityApiKey: string;
  verifyApiKey: string;
  vaultApiKey: string;
  cookieSecret?: string;
  trustedGeoProvider: TrustedGeoProvider;
  trustForwardedHost: boolean;
  allowInsecureLocalCookie: boolean;
  policySyncIntervalMs: number;
  isConfigured: boolean;
  identityConfigured: boolean;
  verifyConfigured: boolean;
  vaultConfigured: boolean;
  enforceOriginSecret?: boolean;
  originSharedSecret?: string;
  runtime: {
    serviceName: string;
    revision: string;
    region: string;
    startedAtIso: string;
    scaleToZero: boolean;
  };
  fetchImpl?: typeof fetch;
}

/**
 * Computes the non-PII SHA-256 policy digest (`ef1_...`) matching 23Pass edge Email Filter cookies.
 */
export function computeEmailFilterPolicyDigest(
  policy?: EmailFilterBlueprint | null,
): string | null {
  if (!policy || policy.mode === 'off') return null;
  const allowedDomains = Array.from(
    new Set(policy.allowed_domains.map((d) => d.trim().toLowerCase()).filter(Boolean)),
  ).sort();
  const allowedEmails = Array.from(
    new Set(policy.allowed_emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
  ).sort();
  const canonical = JSON.stringify({
    v: 1,
    m: policy.mode,
    d: allowedDomains,
    e: allowedEmails,
    a: policy.max_age_days ?? null,
  });
  const hash = crypto.createHash('sha256').update(canonical, 'utf8').digest('base64url');
  return `ef1_${hash.slice(0, 24)}`;
}

/**
 * Canonical Route Guard policy recommended for `demo.23pass.com.au` in app.23pass.com.au.
 * Showcases every Route Guard capability side-by-side:
 * - `foreign_only` domestic AU fast-path (`redirect` + `json_401`) for Client Matters & Trust Ledgers
 * - `all_traffic` assurance gates across `lite`, `standard`, and `strong` tiers
 * - `biometric_only` (All Passports, AU SMS/Bank off) for FIRB / overseas property buyers
 * - `biometric + standard` hybrid onboarding for cross-border buyers & expats
 * - `@23pass.com.au` Email Domain Lock for practitioners & partners
 * - Method-scoped API gates (`GET` vs `POST`) and `block_403` audit export lock
 */
export const RECOMMENDED_PORTAL_ROUTES: readonly DemoProtectedRouteBlueprint[] = [
  {
    pattern: '/banking/*',
    methods: ['GET'],
    gate_policy: 'foreign_only',
    unauth_action: 'redirect',
  },
  {
    pattern: '/statements/*',
    methods: ['GET'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'lite',
    unauth_action: 'redirect',
  },
  {
    pattern: '/transfers/*',
    methods: ['GET', 'POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'auto',
  },
  {
    pattern: '/vault/*',
    methods: [],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'auto',
  },
  {
    pattern: '/biometric/*',
    methods: ['GET'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    allow_id_only_hardened: true,
    allow_biometric: true,
    biometric_only: true,
    allowed_countries: ['*'],
    unauth_action: 'redirect',
  },
  {
    pattern: '/biometric-standard/*',
    methods: ['GET'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    allow_id_only_hardened: true,
    allow_biometric: true,
    biometric_only: false,
    allowed_countries: ['*'],
    unauth_action: 'redirect',
  },
  {
    pattern: '/email-locked/*',
    methods: ['GET'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    email_filter: {
      mode: 'trusted_domains',
      allowed_domains: ['23pass.com.au', '*.23pass.com.au'],
      allowed_emails: [],
      max_age_days: 30,
    },
    unauth_action: 'redirect',
  },
  {
    pattern: '/api/banking/accounts',
    methods: ['GET'],
    gate_policy: 'foreign_only',
    unauth_action: 'json_401',
  },
  {
    pattern: '/api/banking/wires',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'json_401',
  },
  {
    pattern: '/api/banking/compliance-export',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'block_403',
  },
  {
    pattern: '/api/banking/*',
    methods: [],
    gate_policy: 'foreign_only',
    unauth_action: 'json_401',
  },
];

export const RECOMMENDED_BYPASS_PATHS: readonly string[] = [
  '/health',
  '/api/health',
  '/api/banking/webhooks/*',
  '/api/demo/reset-session',
];

const VALID_GEO_PROVIDERS = new Set<TrustedGeoProvider>([
  'auto',
  'edge',
  'cloudflare',
  'vercel',
  'cloudfront',
  'gcp',
  'none',
]);

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const norm = raw.trim().toLowerCase();
  if (norm === 'true' || norm === '1' || norm === 'yes') return true;
  if (norm === 'false' || norm === '0' || norm === 'no') return false;
  return fallback;
}

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  const val = (raw ?? '').trim().replace(/\/+$/, '');
  return val || fallback;
}

export function deriveIdentityOrigin(
  authOrigin: string,
  fallback = DEFAULT_IDENTITY_ORIGIN,
): string {
  try {
    const parsed = new URL(authOrigin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return authOrigin.replace(/\/+$/, '');
    }
    if (host === 'auth.23pass.com' || host === 'auth.23pass.com.au') {
      return `${parsed.protocol}//app.23pass.com.au${parsed.port ? `:${parsed.port}` : ''}`;
    }
    if (host.startsWith('auth.')) {
      const root = host.slice('auth.'.length);
      return `${parsed.protocol}//app.${root}${parsed.port ? `:${parsed.port}` : ''}`;
    }
  } catch {
    // Fall through to default origin
  }
  return fallback;
}

export function deriveCompanionOrigin(
  authOrigin: string,
  subdomain: 'verify' | 'vault',
  fallback: string,
): string {
  try {
    const parsed = new URL(authOrigin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return authOrigin.replace(/\/+$/, '');
    }
    if (host === 'auth.23pass.com' || host === 'auth.23pass.com.au') {
      const standaloneDomain = subdomain === 'verify' ? 'www.23verify.com.au' : 'www.23vault.com.au';
      return `${parsed.protocol}//${standaloneDomain}${parsed.port ? `:${parsed.port}` : ''}`;
    }
    if (host.startsWith('auth.')) {
      const root = host.slice('auth.'.length);
      return `${parsed.protocol}//${subdomain}.${root}${parsed.port ? `:${parsed.port}` : ''}`;
    }
  } catch {
    // Fall through to default origin
  }
  return fallback;
}

export function loadDemoPortalConfig(
  env: Record<string, string | undefined> = process.env,
  startedAtIso = new Date().toISOString(),
): DemoPortalConfig {
  const portRaw = Number.parseInt(env.PORT ?? '8080', 10);
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 8080;

  const isCloudOrProd = env.NODE_ENV === 'production' || Boolean(env.K_SERVICE);
  const hostname = (env.PASS23_DEMO_HOSTNAME ?? DEFAULT_DEMO_HOSTNAME)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  const authOrigin = normalizeOrigin(env.PASS23_AUTH_ORIGIN, DEFAULT_AUTH_ORIGIN);
  const identityOrigin = normalizeOrigin(
    env.PASS23_IDENTITY_ORIGIN ?? env.PASS23_APP_ORIGIN,
    deriveIdentityOrigin(authOrigin, DEFAULT_IDENTITY_ORIGIN),
  );
  const verifyOrigin = normalizeOrigin(
    env.PASS23_VERIFY_ORIGIN,
    deriveCompanionOrigin(authOrigin, 'verify', DEFAULT_VERIFY_ORIGIN),
  );
  const vaultOrigin = normalizeOrigin(
    env.PASS23_VAULT_ORIGIN,
    deriveCompanionOrigin(authOrigin, 'vault', DEFAULT_VAULT_ORIGIN),
  );
  const authdDemoOrigin = normalizeOrigin(
    env.PASS23_AUTHD_DEMO_ORIGIN,
    DEFAULT_AUTHD_DEMO_ORIGIN,
  );
  const cloudflareDemoOrigin = normalizeOrigin(
    env.PASS23_CLOUDFLARE_DEMO_ORIGIN,
    DEFAULT_CLOUDFLARE_DEMO_ORIGIN,
  );
  const ssoDemoOrigin = normalizeOrigin(
    env.PASS23_SSO_DEMO_ORIGIN,
    DEFAULT_SSO_DEMO_ORIGIN,
  );
  const loginDemoOrigin = normalizeOrigin(
    env.PASS23_LOGIN_DEMO_ORIGIN,
    DEFAULT_LOGIN_DEMO_ORIGIN,
  );
  const playgroundOidcOrigin = normalizeOrigin(
    env.PASS23_PLAYGROUND_OIDC_ORIGIN,
    DEFAULT_PLAYGROUND_OIDC_ORIGIN,
  );

  const siteKey = (env.PASS23_SITE_KEY ?? '').trim();
  const secretKey = (env.PASS23_SECRET_KEY ?? '').trim();
  const identityApiKey = (env.PASS23_IDENTITY_API_KEY ?? '').trim() || secretKey;
  const verifyApiKey = (env.PASS23_VERIFY_API_KEY ?? '').trim();
  const vaultApiKey = (env.PASS23_VAULT_API_KEY ?? '').trim();
  const cookieSecret = (env.PASS23_COOKIE_SECRET ?? '').trim() || undefined;

  const rawGeoProvider = (env.PASS23_TRUSTED_GEO_PROVIDER ?? 'auto').trim().toLowerCase();
  const trustedGeoProvider: TrustedGeoProvider = VALID_GEO_PROVIDERS.has(
    rawGeoProvider as TrustedGeoProvider,
  )
    ? (rawGeoProvider as TrustedGeoProvider)
    : 'auto';

  const trustForwardedHost = parseBool(env.PASS23_TRUST_FORWARDED_HOST, false);
  const allowInsecureLocalCookie = parseBool(
    env.PASS23_ALLOW_INSECURE_LOCAL_COOKIE ?? env.ALLOW_INSECURE_LOCAL_COOKIE,
    !isCloudOrProd,
  );

  const syncMsRaw = Number.parseInt(env.PASS23_POLICY_SYNC_INTERVAL_MS ?? '60000', 10);
  const policySyncIntervalMs =
    Number.isInteger(syncMsRaw) && syncMsRaw >= 5000 ? syncMsRaw : 60_000;

  return {
    port,
    hostname: hostname || DEFAULT_DEMO_HOSTNAME,
    authOrigin,
    identityOrigin,
    verifyOrigin,
    vaultOrigin,
    authdDemoOrigin,
    cloudflareDemoOrigin,
    ssoDemoOrigin,
    loginDemoOrigin,
    playgroundOidcOrigin,
    siteKey,
    secretKey,
    identityApiKey,
    verifyApiKey,
    vaultApiKey,
    cookieSecret,
    trustedGeoProvider,
    trustForwardedHost,
    allowInsecureLocalCookie,
    policySyncIntervalMs,
    isConfigured: Boolean(siteKey && secretKey),
    identityConfigured: Boolean(identityApiKey),
    verifyConfigured: Boolean(verifyApiKey),
    vaultConfigured: Boolean(vaultApiKey),
    ...(env.PASS23_ENFORCE_ORIGIN_SECRET !== undefined
      ? { enforceOriginSecret: parseBool(env.PASS23_ENFORCE_ORIGIN_SECRET, false) }
      : {}),
    ...(env.PASS23_ORIGIN_SHARED_SECRET?.trim()
      ? { originSharedSecret: env.PASS23_ORIGIN_SHARED_SECRET.trim() }
      : {}),
    runtime: {
      serviceName: env.K_SERVICE?.trim() || 'demo-conveyancing-local',
      revision: env.K_REVISION?.trim() || 'local-dev',
      region: env.CLOUD_RUN_REGION?.trim() || 'australia-southeast1',
      startedAtIso,
      scaleToZero: true,
    },
  };
}
