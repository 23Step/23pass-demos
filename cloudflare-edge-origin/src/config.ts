export const DEFAULT_DEMO_CLOUDFLARE_HOSTNAME = 'demo-cloudflare.23pass.com.au';
export const DEFAULT_AUTH_ORIGIN = 'https://auth.23pass.com';
export const DEFAULT_APP_ORIGIN = 'https://app.23pass.com.au';
export const DEFAULT_SDK_DEMO_ORIGIN = 'https://demo.23pass.com.au';
export const DEFAULT_AUTHD_DEMO_ORIGIN = 'https://demo-authd.23pass.com.au';
export const DEFAULT_SSO_DEMO_ORIGIN = 'https://demo-enterprise-sso.23pass.com.au';
export const DEFAULT_LOGIN_DEMO_ORIGIN = 'https://demo-login.23pass.com.au';
export const DEFAULT_PLAYGROUND_OIDC_ORIGIN = 'https://playground-oidc.23pass.com.au';
export const DEFAULT_DOCS_ORIGIN = 'https://23pass.com.au';

export interface DemoCloudflareRouteRule {
  pattern: string;
  methods: string[];
  gate_policy: 'foreign_only' | 'all_traffic';
  min_identity_strength?: 'lite' | 'standard' | 'strong';
  unauth_action: 'redirect' | 'json_401' | 'block_403' | 'auto';
  areaLabel: string;
  description: string;
}

/**
 * Canonical Route Guard policy for `demo-cloudflare.23pass.com.au` enforced at
 * the Cloudflare Edge by `createCloudflareWorkerHandler` (`apps/demo-cloudflare-worker`)
 * in front of this zero-SDK scale-to-zero Cloud Run origin.
 */
export const RECOMMENDED_CLOUDFLARE_ROUTES: readonly DemoCloudflareRouteRule[] = [
  {
    pattern: '/shop/*',
    methods: ['GET', 'HEAD'],
    gate_policy: 'foreign_only',
    unauth_action: 'redirect',
    areaLabel: 'Member Store & Cart',
    description:
      'Clean AU visitors (native request.cf.country === "AU" & clean ASN) pass at Cloudflare edge in <0.1 ms; offshore & AU-VPN traffic redirects before waking Cloud Run.',
  },
  {
    pattern: '/drops/*',
    methods: ['GET', 'HEAD', 'POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'lite',
    unauth_action: 'redirect',
    areaLabel: 'AU-Only Limited Drops',
    description:
      'Stops scalper bots and offshore resellers at the Cloudflare edge. Requires Lite AU verification (SMS or 1-Tap Passkey) for all traffic.',
  },
  {
    pattern: '/checkout/*',
    methods: ['GET', 'HEAD', 'POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'auto',
    areaLabel: 'Express Checkout',
    description:
      'Protects high-value checkout and card-testing endpoints with Standard AU identity (Photo ID, AU bank, or returning Passkey) at the edge.',
  },
  {
    pattern: '/merchant-admin/*',
    methods: [],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'auto',
    areaLabel: 'Merchant Ops & Refunds',
    description:
      'Requires Strong 3-Factor (Photo ID + AU Bank + Passkey/SMS) or an Admin Break-Glass pass before Cloud Run ever serves merchant controls.',
  },
  {
    pattern: '/api/shop/*',
    methods: ['GET', 'HEAD'],
    gate_policy: 'foreign_only',
    unauth_action: 'json_401',
    areaLabel: 'Regional AUD Pricing API',
    description:
      'Returns machine-readable 401 JSON at the Cloudflare PoP for offshore/VPN callers; accepts X-23Pass-Token or Authorization: Bearer.',
  },
  {
    pattern: '/api/drops/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'lite',
    unauth_action: 'json_401',
    areaLabel: 'Drop Reservation API',
    description:
      'Blocks unverified automated drop scripts at the Cloudflare edge with 401 JSON without incurring Cloud Run invocations.',
  },
  {
    pattern: '/api/checkout/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'standard',
    unauth_action: 'json_401',
    areaLabel: 'Order Submission API',
    description:
      'Enforces Standard AU human verification on order submission POSTs before forwarding to the unmodified Cloud Run origin.',
  },
  {
    pattern: '/api/merchant/*',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'block_403',
    areaLabel: 'Merchant Refund API',
    description:
      'Hard 403 Forbidden at the Cloudflare edge unless Strong 3FA verified — protects merchant refund mutations.',
  },
  {
    pattern: '/api/admin/export-customers',
    methods: ['POST'],
    gate_policy: 'all_traffic',
    min_identity_strength: 'strong',
    unauth_action: 'block_403',
    areaLabel: 'Customer PII Export Lock',
    description:
      'Hard 403 Forbidden at the Cloudflare edge unless Strong 3FA verified — proves non-redirect hard blocking on sensitive exports.',
  },
];

export const RECOMMENDED_CLOUDFLARE_BYPASS_PATHS: readonly string[] = [
  '/health',
  '/api/health',
  '/api/demo/reset-session',
  '/api/webhooks/*',
  '/robots.txt',
  '/sitemap.xml',
];

export interface EdgeIdentityContext {
  viaEdgeWorker: boolean;
  edgeWorkerName: string;
  edgeConfigured: boolean;
  verified: boolean;
  decision: string;
  country: string;
  route: string;
  userId: string;
  lane: string;
  strength: string;
  hardwareKey: boolean;
  breakGlassCode: string;
  monitorWouldGate: boolean;
  failOpen: string;
  failOpenReason: string;
  cfColo: string;
  cfCountry: string;
  cfCity: string;
  cfRegion: string;
  cfAsn: string;
  cfAsOrg: string;
  cfTlsVersion: string;
  cfHttpProtocol: string;
  cfBotCategory: string;
  edgeGuardMs: string;
  edgeRequestId: string;
  spoofStrippedCount: number;
  spoofStrippedNames: string[];
  rawForwardedHeaders: Record<string, string>;
}

export interface DemoCloudflareOriginConfig {
  port: number;
  hostname: string;
  authOrigin: string;
  appOrigin: string;
  sdkDemoOrigin: string;
  authdDemoOrigin: string;
  ssoDemoOrigin: string;
  loginDemoOrigin: string;
  playgroundOidcOrigin: string;
  docsOrigin: string;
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
}

function cleanHeader(val: string | undefined, maxLen = 120): string {
  if (!val) return '';
  return val.replace(/[\r\n\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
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

export function parseEdgeProxyContext(
  getHeader: (name: string) => string | undefined,
): EdgeIdentityContext {
  const edgeWorkerName = cleanHeader(getHeader('X-CF-Edge-Worker'), 64);
  const viaEdgeWorker = Boolean(edgeWorkerName);
  const edgeConfigured = cleanHeader(getHeader('X-CF-Edge-Configured'), 8) === '1';

  const verified = cleanHeader(getHeader('X-23Pass-Verified'), 8) === '1';
  const decision = cleanHeader(getHeader('X-23Pass-Decision'), 48) || (viaEdgeWorker ? 'unmatched_passthrough' : 'direct_origin');
  const country = cleanHeader(getHeader('X-23Pass-Country'), 8) || cleanHeader(getHeader('X-CF-Edge-Country'), 8) || 'XX';
  const route = cleanHeader(getHeader('X-23Pass-Route'), 120) || 'public';
  const userId = cleanHeader(getHeader('X-23Pass-User-Id'), 96);
  const lane = cleanHeader(getHeader('X-23Pass-Lane'), 48);
  const strength = cleanHeader(getHeader('X-23Pass-Strength'), 24);
  const hardwareKey = cleanHeader(getHeader('X-23Pass-Hardware-Key'), 8).toLowerCase() === 'true';
  const breakGlassCode = cleanHeader(getHeader('X-23Pass-Break-Glass'), 48);
  const monitorWouldGate = cleanHeader(getHeader('X-23Pass-Monitor-Would-Gate'), 8) === '1';
  const failOpen = cleanHeader(getHeader('X-23Pass-Fail-Open'), 32);
  const failOpenReason = cleanHeader(getHeader('X-23Pass-Fail-Open-Reason'), 80);

  const cfColo = cleanHeader(getHeader('X-CF-Edge-Colo'), 16);
  const cfCountry = cleanHeader(getHeader('X-CF-Edge-Country'), 8) || country;
  const cfCity = cleanHeader(getHeader('X-CF-Edge-City'), 64);
  const cfRegion = cleanHeader(getHeader('X-CF-Edge-Region'), 64);
  const cfAsn = cleanHeader(getHeader('X-CF-Edge-ASN'), 24);
  const cfAsOrg = cleanHeader(getHeader('X-CF-Edge-ASOrg'), 96);
  const cfTlsVersion = cleanHeader(getHeader('X-CF-Edge-TLS'), 24);
  const cfHttpProtocol = cleanHeader(getHeader('X-CF-Edge-HTTP'), 24);
  const cfBotCategory = cleanHeader(getHeader('X-CF-Edge-Bot-Category'), 64);
  const edgeGuardMs = cleanHeader(getHeader('X-CF-Edge-Guard-Ms'), 24);
  const edgeRequestId =
    cleanHeader(getHeader('X-23Pass-Request-Id'), 80) ||
    cleanHeader(getHeader('X-CF-Edge-Request-Id'), 80);

  const spoofStrippedCountRaw = Number.parseInt(
    cleanHeader(getHeader('X-CF-Edge-Spoof-Stripped'), 8),
    10,
  );
  const spoofStrippedCount =
    Number.isFinite(spoofStrippedCountRaw) && spoofStrippedCountRaw > 0
      ? Math.min(spoofStrippedCountRaw, 50)
      : 0;
  const spoofStrippedNames = cleanHeader(getHeader('X-CF-Edge-Spoof-Names'), 240)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);

  const headerKeys = [
    'X-23Pass-Verified',
    'X-23Pass-Decision',
    'X-23Pass-Country',
    'X-23Pass-Route',
    'X-23Pass-User-Id',
    'X-23Pass-Lane',
    'X-23Pass-Strength',
    'X-23Pass-Hardware-Key',
    'X-23Pass-Break-Glass',
    'X-23Pass-Monitor-Would-Gate',
    'X-23Pass-Fail-Open',
    'X-23Pass-Fail-Open-Reason',
    'X-CF-Edge-Worker',
    'X-CF-Edge-Configured',
    'X-CF-Edge-Colo',
    'X-CF-Edge-Country',
    'X-CF-Edge-City',
    'X-CF-Edge-Region',
    'X-CF-Edge-ASN',
    'X-CF-Edge-ASOrg',
    'X-CF-Edge-TLS',
    'X-CF-Edge-HTTP',
    'X-CF-Edge-Bot-Category',
    'X-CF-Edge-Guard-Ms',
    'X-CF-Edge-Spoof-Stripped',
    'X-CF-Edge-Spoof-Names',
    'X-23Pass-Request-Id',
  ] as const;

  const rawForwardedHeaders: Record<string, string> = {};
  for (const key of headerKeys) {
    const val = cleanHeader(getHeader(key), 180);
    if (val) rawForwardedHeaders[key] = val;
  }

  return {
    viaEdgeWorker,
    edgeWorkerName: edgeWorkerName || 'direct-origin',
    edgeConfigured,
    verified,
    decision,
    country,
    route,
    userId,
    lane,
    strength,
    hardwareKey,
    breakGlassCode,
    monitorWouldGate,
    failOpen,
    failOpenReason,
    cfColo,
    cfCountry,
    cfCity,
    cfRegion,
    cfAsn,
    cfAsOrg,
    cfTlsVersion,
    cfHttpProtocol,
    cfBotCategory,
    edgeGuardMs,
    edgeRequestId,
    spoofStrippedCount,
    spoofStrippedNames,
    rawForwardedHeaders,
  };
}

export function loadOriginConfig(
  env: Record<string, string | undefined> = process.env,
): DemoCloudflareOriginConfig {
  const portRaw = Number.parseInt(env.PORT ?? '8080', 10);
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 8080;
  const hostname =
    (env.PASS23_DEMO_CLOUDFLARE_HOSTNAME ?? DEFAULT_DEMO_CLOUDFLARE_HOSTNAME)
      .trim()
      .toLowerCase() || DEFAULT_DEMO_CLOUDFLARE_HOSTNAME;
  const isProduction = env.NODE_ENV === 'production' || Boolean(env.K_SERVICE);
  const originSharedSecret = (env.PASS23_ORIGIN_SHARED_SECRET ?? '').trim();
  const enforceOriginSecret = parseBool(
    env.PASS23_ENFORCE_ORIGIN_SECRET,
    isProduction || originSharedSecret.length > 0,
  );

  const authOrigin = normalizeOrigin(env.PASS23_AUTH_ORIGIN, DEFAULT_AUTH_ORIGIN);
  return {
    port,
    hostname,
    authOrigin,
    appOrigin: normalizeOrigin(env.PASS23_APP_ORIGIN, deriveAppOrigin(authOrigin)),
    sdkDemoOrigin: normalizeOrigin(env.PASS23_SDK_DEMO_ORIGIN, DEFAULT_SDK_DEMO_ORIGIN),
    authdDemoOrigin: normalizeOrigin(env.PASS23_AUTHD_DEMO_ORIGIN, DEFAULT_AUTHD_DEMO_ORIGIN),
    ssoDemoOrigin: normalizeOrigin(
      env.PASS23_SSO_DEMO_ORIGIN ?? env.PASS23_DEMO_SSO_ORIGIN,
      DEFAULT_SSO_DEMO_ORIGIN,
    ),
    loginDemoOrigin: normalizeOrigin(
      env.PASS23_LOGIN_DEMO_ORIGIN ?? env.PASS23_DEMO_LOGIN_ORIGIN,
      DEFAULT_LOGIN_DEMO_ORIGIN,
    ),
    playgroundOidcOrigin: normalizeOrigin(
      env.PASS23_PLAYGROUND_OIDC_ORIGIN,
      DEFAULT_PLAYGROUND_OIDC_ORIGIN,
    ),
    docsOrigin: normalizeOrigin(env.PASS23_DOCS_ORIGIN, DEFAULT_DOCS_ORIGIN),
    isProduction,
    enforceOriginSecret,
    originSharedSecret,
    runtime: {
      serviceName: (env.K_SERVICE ?? 'pass23-demo-cloudflare-origin').trim(),
      revision: (env.K_REVISION ?? 'local-dev').trim(),
      region: (env.CLOUD_RUN_REGION ?? 'australia-southeast1').trim(),
      startedAtIso: new Date().toISOString(),
      scaleToZero: true,
    },
  };
}
