export const DEFAULT_PLAYGROUND_HOSTNAME = 'playground-oidc.23pass.com.au';
export const DEFAULT_AUTH_ORIGIN = 'https://auth.23pass.com';
export const DEFAULT_APP_ORIGIN = 'https://app.23pass.com.au';
export const DEFAULT_SITE_ORIGIN = 'https://23pass.com.au';
export const DEFAULT_DEMO_ORIGIN = 'https://demo.23pass.com.au';
export const DEFAULT_DEMO_AUTHD_ORIGIN = 'https://demo-authd.23pass.com.au';
export const DEFAULT_DEMO_CLOUDFLARE_ORIGIN = 'https://demo-cloudflare.23pass.com.au';
export const DEFAULT_DEMO_SSO_ORIGIN = 'https://demo-enterprise-sso.23pass.com.au';
export const DEFAULT_DEMO_LOGIN_ORIGIN = 'https://demo-login.23pass.com.au';

export type OidcResponseType = 'code' | 'id_token';
export type OidcResponseMode = 'query' | 'form_post';
export type OidcTokenAuthMethod = 'client_secret_basic' | 'client_secret_post' | 'none';

export interface PlaygroundPreset {
  id: string;
  label: string;
  badge: string;
  summary: string;
  responseType: OidcResponseType;
  responseMode: OidcResponseMode;
  scope: string;
  acrValues: string;
  prompt: string;
  maxAge: string;
  usePkce: boolean;
  note?: string;
}

export const SUPPORTED_ACR_VALUES: ReadonlyArray<{
  value: string;
  label: string;
  description: string;
}> = [
  {
    value: '',
    label: 'Client Default (omit acr_values)',
    description: 'Uses the minimum identity strength configured on your OIDC client in app.23pass.com.au.',
  },
  {
    value: 'urn:23pass:strength:lite',
    label: 'Lite — urn:23pass:strength:lite',
    description: 'Australian mobile SMS OTP or A$0.01 AU bank check (~15s first time, 1-tap Passkey returning).',
  },
  {
    value: 'urn:23pass:strength:standard',
    label: 'Standard — urn:23pass:strength:standard',
    description: 'Ephemeral Australian Photo ID + 3D selfie liveness + AU SMS (zero stored ID documents).',
  },
  {
    value: 'urn:23pass:strength:strong',
    label: 'Strong — urn:23pass:strength:strong',
    description: '3-Factor assurance: AU SMS + APRA Bank CoP + Ephemeral AU Photo ID (Business plan).',
  },
  {
    value: 'urn:23pass:aal:3',
    label: 'AAL3 Hardware Key — urn:23pass:aal:3',
    description: 'Requires a non-exportable FIDO2 USB/NFC Physical Security Key (amr includes hwk).',
  },
  {
    value: 'urn:23pass:strength:lite:hwk',
    label: 'Lite + Hardware Key — urn:23pass:strength:lite:hwk',
    description: 'Lite Australian assurance combined with FIDO2 Physical Security Key.',
  },
  {
    value: 'urn:23pass:strength:standard:hwk',
    label: 'Standard + Hardware Key — urn:23pass:strength:standard:hwk',
    description: 'Standard ID + 3D Selfie assurance combined with FIDO2 Physical Security Key (AAL3).',
  },
  {
    value: 'urn:23pass:strength:strong:hwk',
    label: 'Strong + Hardware Key — urn:23pass:strength:strong:hwk',
    description: 'Maximum 4-Factor assurance: Strong 3FA + FIDO2 Physical Security Key (AAL3).',
  },
];

export const PLAYGROUND_PRESETS: readonly PlaygroundPreset[] = [
  {
    id: 'login_lite',
    label: '23Pass Login (Lite + PKCE)',
    badge: 'Code + S256',
    summary: 'Passwordless "Continue with 23Pass" sign-in with PKCE S256 and pairwise sub.',
    responseType: 'code',
    responseMode: 'query',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:lite',
    prompt: '',
    maxAge: '',
    usePkce: true,
  },
  {
    id: 'standard_3fa',
    label: 'Standard 3FA (+ID & 3D Selfie)',
    badge: 'Standard',
    summary: 'Step-up OIDC authentication requiring ephemeral AU Photo ID + 3D liveness.',
    responseType: 'code',
    responseMode: 'query',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:standard',
    prompt: '',
    maxAge: '',
    usePkce: true,
  },
  {
    id: 'strong_3fa',
    label: 'Strong 3FA (+ID & AU Bank)',
    badge: 'Strong',
    summary: '3-Factor assurance combining AU SMS, APRA Bank check, and ephemeral AU Photo ID.',
    responseType: 'code',
    responseMode: 'query',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:strong',
    prompt: '',
    maxAge: '',
    usePkce: true,
    note: 'Requires an OIDC client whose organization is on the Business plan.',
  },
  {
    id: 'fido2_aal3',
    label: 'FIDO2 Physical Key (AAL3 / 4FA)',
    badge: 'HWK / AAL3',
    summary: 'Enforces a hardware-bound FIDO2 USB/NFC Security Key (hardware_key_verified=true, amr=["hwk"]).',
    responseType: 'code',
    responseMode: 'query',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:standard:hwk',
    prompt: '',
    maxAge: '',
    usePkce: true,
    note: 'Requires Pro/Business plan hardware key entitlement on the OIDC client org.',
  },
  {
    id: 'fresh_stepup',
    label: 'Force Fresh Re-Auth (prompt=login)',
    badge: 'max_age=0',
    summary: 'Bypasses cached auth.23pass.com sessions to test interactive re-verification and auth_time freshness.',
    responseType: 'code',
    responseMode: 'query',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:standard',
    prompt: 'login',
    maxAge: '0',
    usePkce: true,
  },
  {
    id: 'form_post_code',
    label: 'Form Post Callback (POST)',
    badge: 'form_post',
    summary: 'Delivers the authorization code via auto-submitted HTML POST instead of URL query params.',
    responseType: 'code',
    responseMode: 'form_post',
    scope: 'openid profile pass23:assurance',
    acrValues: 'urn:23pass:strength:standard',
    prompt: '',
    maxAge: '',
    usePkce: true,
  },
  {
    id: 'entra_eam_implicit',
    label: 'Entra ID EAM Style (id_token)',
    badge: 'Implicit',
    summary: 'Requests response_type=id_token + response_mode=form_post + nonce (for Entra ID EAM or public non-PKCE clients).',
    responseType: 'id_token',
    responseMode: 'form_post',
    scope: 'openid',
    acrValues: 'urn:23pass:strength:standard',
    prompt: '',
    maxAge: '',
    usePkce: false,
    note: 'Only permitted by 23Pass when the OIDC client uses the entra_eam preset or is a public non-PKCE client.',
  },
];

export interface PlaygroundOidcConfig {
  port: number;
  hostname: string;
  authOrigin: string;
  appOrigin: string;
  siteOrigin: string;
  demoOrigin: string;
  demoAuthdOrigin: string;
  demoCloudflareOrigin: string;
  demoSsoOrigin: string;
  demoLoginOrigin: string;
  defaultClientId: string;
  defaultClientSecret: string;
  defaultPublicClient: boolean;
  cookieSecret?: string;
  trustedGeoProvider: string;
  allowInsecureLocalCookie: boolean;
  isProduction: boolean;
  isDefaultClientConfigured: boolean;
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

export function deriveAppOriginFromAuth(authOrigin: string, fallback: string): string {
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
    // Fall through to default origin
  }
  return fallback;
}

export function resolvePlaygroundPublicOrigin(
  hostname: string,
  allowInsecureLocalCookie: boolean,
): string {
  let cleanHost = hostname.trim().toLowerCase();
  if (cleanHost.startsWith('https://')) {
    cleanHost = cleanHost.slice('https://'.length);
  } else if (cleanHost.startsWith('http://')) {
    cleanHost = cleanHost.slice('http://'.length);
  }
  const slashIdx = cleanHost.indexOf('/');
  if (slashIdx >= 0) {
    cleanHost = cleanHost.slice(0, slashIdx);
  }
  const isLocal =
    cleanHost === 'localhost' ||
    cleanHost.startsWith('localhost:') ||
    cleanHost === '127.0.0.1' ||
    cleanHost.startsWith('127.0.0.1:');
  const scheme = isLocal && allowInsecureLocalCookie ? 'http' : 'https';
  return `${scheme}://${cleanHost || DEFAULT_PLAYGROUND_HOSTNAME}`;
}

export function deriveDemoOriginForEnv(
  hostname: string,
  authOrigin: string,
  subdomain: string,
  fallback: string,
  supportsDevPrefix = true,
): string {
  const isDev =
    hostname.startsWith('dev-') ||
    (() => {
      try {
        return new URL(authOrigin).hostname.toLowerCase().startsWith('dev-auth.');
      } catch {
        return false;
      }
    })();
  if (isDev && supportsDevPrefix) {
    return `https://dev-${subdomain}.23pass.com.au`;
  }
  return fallback;
}

export function loadPlaygroundOidcConfig(
  env: Record<string, string | undefined> = process.env,
  startedAtIso = new Date().toISOString(),
): PlaygroundOidcConfig {
  const portRaw = Number.parseInt(env.PORT ?? '8080', 10);
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 8080;

  const isCloudOrProd = env.NODE_ENV === 'production' || Boolean(env.K_SERVICE);
  const hostname = (
    env.PASS23_PLAYGROUND_HOSTNAME ??
    env.PASS23_DEMO_HOSTNAME ??
    DEFAULT_PLAYGROUND_HOSTNAME
  )
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');

  const authOrigin = normalizeOrigin(env.PASS23_AUTH_ORIGIN, DEFAULT_AUTH_ORIGIN);
  const appOrigin = normalizeOrigin(
    env.PASS23_APP_ORIGIN,
    deriveAppOriginFromAuth(authOrigin, DEFAULT_APP_ORIGIN),
  );
  const siteOrigin = normalizeOrigin(env.PASS23_SITE_ORIGIN, DEFAULT_SITE_ORIGIN);
  const demoOrigin = normalizeOrigin(
    env.PASS23_DEMO_ORIGIN ?? env.PASS23_SDK_DEMO_ORIGIN,
    deriveDemoOriginForEnv(hostname, authOrigin, 'demo', DEFAULT_DEMO_ORIGIN),
  );
  const demoAuthdOrigin = normalizeOrigin(
    env.PASS23_DEMO_AUTHD_ORIGIN ?? env.PASS23_AUTHD_DEMO_ORIGIN,
    deriveDemoOriginForEnv(hostname, authOrigin, 'demo-authd', DEFAULT_DEMO_AUTHD_ORIGIN),
  );
  const demoCloudflareOrigin = normalizeOrigin(
    env.PASS23_DEMO_CLOUDFLARE_ORIGIN ?? env.PASS23_CLOUDFLARE_DEMO_ORIGIN,
    deriveDemoOriginForEnv(hostname, authOrigin, 'demo-cloudflare', DEFAULT_DEMO_CLOUDFLARE_ORIGIN, false),
  );
  const demoSsoOrigin = normalizeOrigin(
    env.PASS23_DEMO_SSO_ORIGIN ?? env.PASS23_SSO_DEMO_ORIGIN,
    deriveDemoOriginForEnv(hostname, authOrigin, 'demo-enterprise-sso', DEFAULT_DEMO_SSO_ORIGIN),
  );
  const demoLoginOrigin = normalizeOrigin(
    env.PASS23_DEMO_LOGIN_ORIGIN ?? env.PASS23_LOGIN_DEMO_ORIGIN,
    deriveDemoOriginForEnv(hostname, authOrigin, 'demo-login', DEFAULT_DEMO_LOGIN_ORIGIN),
  );

  const defaultClientId = (env.PASS23_OIDC_CLIENT_ID ?? '').trim();
  const defaultClientSecret = (env.PASS23_OIDC_CLIENT_SECRET ?? '').trim();
  const defaultPublicClient = parseBool(
    env.PASS23_OIDC_PUBLIC_CLIENT,
    Boolean(defaultClientId && !defaultClientSecret),
  );
  const cookieSecret = (env.PASS23_COOKIE_SECRET ?? '').trim() || undefined;
  const allowInsecureLocalCookie = parseBool(
    env.PASS23_ALLOW_INSECURE_LOCAL_COOKIE ?? env.ALLOW_INSECURE_LOCAL_COOKIE,
    !isCloudOrProd,
  );
  const trustedGeoProvider = (env.PASS23_TRUSTED_GEO_PROVIDER ?? (isCloudOrProd ? 'cloudflare' : 'auto'))
    .trim()
    .toLowerCase();

  return {
    port,
    hostname: hostname || DEFAULT_PLAYGROUND_HOSTNAME,
    authOrigin,
    appOrigin,
    siteOrigin,
    demoOrigin,
    demoAuthdOrigin,
    demoCloudflareOrigin,
    demoSsoOrigin,
    demoLoginOrigin,
    defaultClientId,
    defaultClientSecret,
    defaultPublicClient,
    cookieSecret,
    trustedGeoProvider,
    allowInsecureLocalCookie,
    isProduction: isCloudOrProd,
    isDefaultClientConfigured: Boolean(defaultClientId),
    ...(env.PASS23_ENFORCE_ORIGIN_SECRET !== undefined
      ? { enforceOriginSecret: parseBool(env.PASS23_ENFORCE_ORIGIN_SECRET, false) }
      : {}),
    ...(env.PASS23_ORIGIN_SHARED_SECRET?.trim()
      ? { originSharedSecret: env.PASS23_ORIGIN_SHARED_SECRET.trim() }
      : {}),
    runtime: {
      serviceName: env.K_SERVICE?.trim() || 'pass23-playground-oidc-local',
      revision: env.K_REVISION?.trim() || 'local-dev',
      region: env.CLOUD_RUN_REGION?.trim() || 'australia-southeast1',
      startedAtIso,
      scaleToZero: true,
    },
  };
}
