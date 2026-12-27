export const DEFAULT_DEMO_AUTHD_HOSTNAME = 'authd.try23pass.com.au';
export const DEFAULT_AUTH_ORIGIN = 'https://auth.23pass.com';
export const DEFAULT_APP_ORIGIN = 'https://app.23pass.com.au';
export const DEFAULT_SDK_DEMO_ORIGIN = 'https://try23pass.com.au';
export const DEFAULT_CLOUDFLARE_DEMO_ORIGIN = 'https://cloudflare.try23pass.com.au';
export const DEFAULT_SSO_DEMO_ORIGIN = 'https://sso.try23pass.com.au';
export const DEFAULT_LOGIN_DEMO_ORIGIN = 'https://login.try23pass.com.au';
export const DEFAULT_PLAYGROUND_OIDC_ORIGIN = 'https://oidc.try23pass.com.au';
export const DEFAULT_DOCS_ORIGIN = 'https://23pass.com.au';
export const DEFAULT_SIDECAR_URL = 'http://127.0.0.1:2323';

export interface DemoAuthdRouteRule {
  pattern: string;
  methods: string[];
  gate_policy: 'foreign_only' | 'all_traffic';
  min_identity_strength?: 'lite' | 'standard' | 'strong';
  unauth_action: 'redirect' | 'json_401' | 'block_403' | 'auto';
  toolLabel: string;
  description: string;
}

/**
 * Canonical Route Guard policy for `authd.try23pass.com.au` enforced externally
 * by NGINX `auth_request` + `23pass-authd` sidecar (zero SDK code in this upstream app).
 */
export const RECOMMENDED_AUTHD_ROUTES: readonly DemoAuthdRouteRule[] = [
  {
    pattern: '/grafana/*',
    methods: ['GET'],
    gate_policy: 'foreign_only',
    unauth_action: 'redirect',
    toolLabel: 'Grafana Telemetry',
    description: 'Clean AU engineers pass via <0.3 ms loopback fast-path; offshore/AU-VPN traffic redirects via NGINX.',
  },
  {
    pattern: '/jenkins/*',
    methods: ['GET', 'POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'lite',
    unauth_action: 'redirect',
    toolLabel: 'Jenkins CI/CD',
    description: 'Requires Lite AU verification (SMS or 1-Tap Passkey) for all traffic, including inside Australia.',
  },
  {
    pattern: '/pgadmin/*',
    methods: ['GET', 'POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'auto',
    toolLabel: 'pgAdmin SQL Console',
    description: 'Requires Standard AU identity (Photo ID, AU bank, or returning Passkey) for browser & API requests.',
  },
  {
    pattern: '/bastion/*',
    methods: [],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'auto',
    toolLabel: 'SSH Bastion & Vault',
    description: 'Requires Strong 3-Factor (Photo ID + AU Bank + Passkey/SMS) or an Admin Break-Glass pass.',
  },
  {
    pattern: '/api/grafana/*',
    methods: ['GET'],
    gate_policy: 'foreign_only',
    unauth_action: 'json_401',
    toolLabel: 'Grafana JSON API',
    description: 'Machine-readable 401 JSON when offshore/VPN; accepts X-23Pass-Token or Bearer v2pqc.*.',
  },
  {
    pattern: '/api/jenkins/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'json_401',
    toolLabel: 'Jenkins Trigger API',
    description: 'Blocks unverified CI triggers with 401 JSON at NGINX before the request reaches upstream.',
  },
  {
    pattern: '/api/pgadmin/sql-export',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'block_403',
    toolLabel: 'pgAdmin Bulk Export',
    description: 'Hard 403 Forbidden directly at NGINX error_page 403 — upstream never even receives the payload.',
  },
  {
    pattern: '/api/pgadmin/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'json_401',
    toolLabel: 'pgAdmin Query API',
    description: 'Protected SQL query endpoint verified via session cookie or X-23Pass-Token header.',
  },
  {
    pattern: '/api/bastion/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'json_401',
    toolLabel: 'Bastion Cert API',
    description: 'Strong 3FA required at reverse proxy to mint short-lived SSH certificates.',
  },
];

export const RECOMMENDED_AUTHD_BYPASS_PATHS: readonly string[] = [
  '/health',
  '/api/health',
  '/api/grafana/webhooks/*',
  '/api/ops/sidecar-status',
  '/api/demo/reset-session',
];

export interface ProxyIdentityContext {
  verified: boolean;
  decision: string;
  userId: string;
  lane: string;
  strength: string;
  hardwareKey: boolean;
  country: string;
  route: string;
  breakGlassCode: string;
  monitorWouldGate: boolean;
  failOpen: string;
  failOpenReason: string;
  proxyEngine: string;
  rawHeaders: Record<string, string>;
}

export const PROXY_IDENTITY_HEADER_NAMES = [
  'X-23Pass-Verified',
  'X-23Pass-Decision',
  'X-23Pass-User-Id',
  'X-23Pass-Lane',
  'X-23Pass-Strength',
  'X-23Pass-Hardware-Key',
  'X-23Pass-Country',
  'X-23Pass-Route',
  'X-23Pass-Break-Glass',
  'X-23Pass-Monitor-Would-Gate',
  'X-23Pass-Fail-Open',
  'X-23Pass-Fail-Open-Reason',
  'X-23Pass-Proxy-Engine',
] as const;

export function parseProxyIdentityHeaders(headers: Headers): ProxyIdentityContext {
  const read = (name: string): string => (headers.get(name) ?? '').trim();
  const rawHeaders: Record<string, string> = {};
  for (const name of PROXY_IDENTITY_HEADER_NAMES) {
    rawHeaders[name] = read(name);
  }
  return {
    verified: read('X-23Pass-Verified') === '1',
    decision: read('X-23Pass-Decision') || 'direct_unproxied',
    userId: read('X-23Pass-User-Id'),
    lane: read('X-23Pass-Lane'),
    strength: read('X-23Pass-Strength'),
    hardwareKey: read('X-23Pass-Hardware-Key') === '1',
    country: read('X-23Pass-Country') || 'XX',
    route: read('X-23Pass-Route') || 'public',
    breakGlassCode: read('X-23Pass-Break-Glass'),
    monitorWouldGate: read('X-23Pass-Monitor-Would-Gate') === '1',
    failOpen: read('X-23Pass-Fail-Open'),
    failOpenReason: read('X-23Pass-Fail-Open-Reason'),
    proxyEngine: read('X-23Pass-Proxy-Engine') || 'nginx+23pass-authd',
    rawHeaders,
  };
}

export interface DemoAuthdConfig {
  port: number;
  host: string;
  hostname: string;
  authOrigin: string;
  appOrigin: string;
  sdkDemoOrigin: string;
  cloudflareDemoOrigin: string;
  ssoDemoOrigin: string;
  loginDemoOrigin: string;
  playgroundOidcOrigin: string;
  docsOrigin: string;
  sidecarUrl: string;
  sidecarStandby: boolean;
  proxyEngineLabel: string;
  allowInsecureLocalCookie: boolean;
  isProduction: boolean;
  enforceOriginSecret: boolean;
  originSharedSecret: string;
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

function deriveAppOrigin(authOrigin: string, fallback = DEFAULT_APP_ORIGIN): string {
  try {
    const parsed = new URL(authOrigin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return parsed.origin;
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

function deriveSiblingDemoOrigin(
  hostname: string,
  prodSubdomain: string,
  devSubdomain: string,
  fallback: string,
): string {
  const lower = hostname.trim().toLowerCase();
  if (lower.startsWith('dev-authd.')) {
    const root = lower.slice('dev-authd.'.length);
    return devSubdomain ? `https://${devSubdomain}.${root}` : `https://${root}`;
  }
  if (lower.startsWith('authd.')) {
    const root = lower.slice('authd.'.length);
    return prodSubdomain ? `https://${prodSubdomain}.${root}` : `https://${root}`;
  }
  return fallback;
}

export function loadDemoAuthdConfig(
  env: Record<string, string | undefined> = process.env,
  startedAtIso = new Date().toISOString(),
): DemoAuthdConfig {
  const portRaw = Number.parseInt(env.UPSTREAM_PORT ?? env.PORT ?? '8081', 10);
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 8081;
  const host = (env.UPSTREAM_HOST ?? env.HOST ?? '127.0.0.1').trim() || '127.0.0.1';
  const isCloudOrProd = env.NODE_ENV === 'production' || Boolean(env.K_SERVICE);

  const hostname = (env.PASS23_DEMO_AUTHD_HOSTNAME ?? DEFAULT_DEMO_AUTHD_HOSTNAME)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  const effectiveHostname = hostname || DEFAULT_DEMO_AUTHD_HOSTNAME;

  const authOrigin = normalizeOrigin(env.PASS23_AUTH_ORIGIN, DEFAULT_AUTH_ORIGIN);
  const appOrigin = normalizeOrigin(env.PASS23_APP_ORIGIN, deriveAppOrigin(authOrigin));
  const sdkDemoOrigin = normalizeOrigin(
    env.PASS23_SDK_DEMO_ORIGIN,
    deriveSiblingDemoOrigin(effectiveHostname, '', 'dev', DEFAULT_SDK_DEMO_ORIGIN),
  );
  const cloudflareDemoOrigin = normalizeOrigin(
    env.PASS23_CLOUDFLARE_DEMO_ORIGIN,
    deriveSiblingDemoOrigin(
      effectiveHostname,
      'cloudflare',
      'dev-cloudflare',
      DEFAULT_CLOUDFLARE_DEMO_ORIGIN,
    ),
  );
  const ssoDemoOrigin = normalizeOrigin(
    env.PASS23_SSO_DEMO_ORIGIN,
    deriveSiblingDemoOrigin(
      effectiveHostname,
      'sso',
      'dev-sso',
      DEFAULT_SSO_DEMO_ORIGIN,
    ),
  );
  const loginDemoOrigin = normalizeOrigin(
    env.PASS23_LOGIN_DEMO_ORIGIN,
    deriveSiblingDemoOrigin(effectiveHostname, 'login', 'dev-login', DEFAULT_LOGIN_DEMO_ORIGIN),
  );
  const playgroundOidcOrigin = normalizeOrigin(
    env.PASS23_PLAYGROUND_OIDC_ORIGIN,
    deriveSiblingDemoOrigin(
      effectiveHostname,
      'oidc',
      'dev-oidc',
      DEFAULT_PLAYGROUND_OIDC_ORIGIN,
    ),
  );
  const docsOrigin = normalizeOrigin(env.PASS23_DOCS_ORIGIN, DEFAULT_DOCS_ORIGIN);
  const sidecarUrl = normalizeOrigin(env.PASS23_SIDECAR_URL, DEFAULT_SIDECAR_URL);
  const sidecarStandby = parseBool(env.PASS23_SIDECAR_STANDBY, false);
  const proxyEngineLabel =
    (env.PASS23_PROXY_ENGINE_LABEL ?? '').trim() ||
    (sidecarStandby ? 'nginx-standby' : 'nginx+23pass-authd');

  const allowInsecureLocalCookie = parseBool(
    env.PASS23_ALLOW_INSECURE_LOCAL_COOKIE ?? env.ALLOW_INSECURE_LOCAL_COOKIE,
    !isCloudOrProd,
  );
  // In container mode, entrypoint.sh unsets PASS23_ORIGIN_SHARED_SECRET and PASS23_ENFORCE_ORIGIN_SECRET
  // so the zero-SDK upstream holds zero secrets while NGINX enforces edge origin authentication.
  // When deployed standalone with PASS23_ENFORCE_ORIGIN_SECRET / PASS23_ORIGIN_SHARED_SECRET, app.ts
  // enforces constant-time SHA-256 timingSafeEqual verification directly.
  const originSharedSecret = (env.PASS23_ORIGIN_SHARED_SECRET ?? '').trim();
  const enforceOriginSecret = parseBool(
    env.PASS23_ENFORCE_ORIGIN_SECRET,
    originSharedSecret.length > 0,
  );

  return {
    port,
    host,
    hostname: effectiveHostname,
    authOrigin,
    appOrigin,
    sdkDemoOrigin,
    cloudflareDemoOrigin,
    ssoDemoOrigin,
    loginDemoOrigin,
    playgroundOidcOrigin,
    docsOrigin,
    sidecarUrl,
    sidecarStandby,
    proxyEngineLabel,
    allowInsecureLocalCookie,
    isProduction: isCloudOrProd,
    enforceOriginSecret,
    originSharedSecret,
    runtime: {
      serviceName: env.K_SERVICE?.trim() || 'pass23-demo-authd-local',
      revision: env.K_REVISION?.trim() || 'local-dev',
      region: env.CLOUD_RUN_REGION?.trim() || 'australia-southeast1',
      startedAtIso,
      scaleToZero: true,
    },
  };
}
