import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function assertMatchObject(actual: unknown, expected: Record<string, unknown>): void {
  assert.ok(actual && typeof actual === "object");
  for (const [k, v] of Object.entries(expected)) {
    assert.deepEqual((actual as Record<string, unknown>)[k], v);
  }
}


function assertContains(actual: unknown, expected: unknown): void {
  assert.equal(String(actual ?? '').includes(String(expected)), true);
}
import type { SdkPolicySnapshot } from '@23pass/node';
import { createDemoCloudflareWorker, type DemoCloudflareWorkerEnv } from './index.js';

const DEMO_HOST = 'cloudflare.try23pass.com.au';
const ORIGIN_URL = 'https://origin.example.com';
const ORIGIN_SECRET = 'cf-e2e-origin-shared-secret-value-1234567890';
const SITE_KEY = 'pk_test_demo_cloudflare_site';
const SECRET_KEY = 'sk_test_demo_cloudflare_secret_0123456789abcdef';

const TEST_CLOUDFLARE_ROUTES: SdkPolicySnapshot['protected_routes'] = [
  { pattern: '/shop/*', methods: ['GET'], gate_policy: 'foreign_only', unauth_action: 'redirect' },
  { pattern: '/api/shop/*', methods: ['GET'], gate_policy: 'foreign_only', unauth_action: 'json_401' },
  { pattern: '/drops/*', methods: ['GET'], gate_policy: 'all_traffic', min_identity_strength: 'lite', unauth_action: 'redirect' },
  { pattern: '/api/drops/*', methods: ['POST'], gate_policy: 'all_traffic', min_identity_strength: 'lite', unauth_action: 'json_401' },
  { pattern: '/checkout/*', methods: ['GET'], gate_policy: 'all_traffic', min_identity_strength: 'standard', unauth_action: 'redirect' },
  { pattern: '/api/checkout/*', methods: ['POST'], gate_policy: 'all_traffic', min_identity_strength: 'standard', unauth_action: 'json_401' },
  { pattern: '/merchant-admin/*', methods: ['GET'], gate_policy: 'all_traffic', min_identity_strength: 'strong', unauth_action: 'redirect' },
  { pattern: '/api/merchant/*', methods: ['POST'], gate_policy: 'all_traffic', min_identity_strength: 'strong', unauth_action: 'block_403' },
  { pattern: '/api/admin/*', methods: ['POST'], gate_policy: 'all_traffic', min_identity_strength: 'strong', unauth_action: 'block_403' },
];

const TEST_CLOUDFLARE_BYPASS_PATHS = ['/api/webhooks/*', '/api/health', '/health', '/api/demo/reset-session'];

/**
 * Lightweight zero-SDK mock origin simulating the fail-closed Outback Supply Co. origin
 * (`../cloudflare-edge-origin`) so this Worker package stays 100% standalone.
 */
function createMockZeroSdkOrigin(expectedSecret: string): typeof fetch {
  return async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const providedSecret = (req.headers.get('X-23Pass-Origin-Secret') ?? '').trim();
    if (providedSecret !== expectedSecret) {
      return Response.json({ ok: false, error: 'direct_origin_blocked' }, { status: 403 });
    }

    const decision = req.headers.get('X-23Pass-Decision') ?? 'unconfigured';
    const verified = req.headers.get('X-23Pass-Verified') === '1';
    const userId = req.headers.get('X-23Pass-User-Id') ?? '—';
    const strength = req.headers.get('X-23Pass-Strength') ?? '';
    const hardwareKey = req.headers.get('X-23Pass-Hardware-Key') === 'true';
    const colo = req.headers.get('X-CF-Edge-Colo') ?? 'LOCAL';
    const edgeConfigured = req.headers.get('X-CF-Edge-Configured') === '1';
    const spoofCount = Number.parseInt(req.headers.get('X-CF-Edge-Spoof-Stripped') ?? '0', 10) || 0;

    if (url.pathname === '/api/inspector/echo') {
      return Response.json({
        ok: true,
        edge_configured: edgeConfigured,
        spoof_headers_stripped_by_worker: spoofCount,
        verified_identity: { verified, decision, user_id: userId },
        cloudflare_edge_signals: { colo },
      });
    }
    if (url.pathname === '/shop/cart') {
      return new Response(`<html><body>decision:${decision} · CF Edge PoP: ${colo}</body></html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (url.pathname === '/api/webhooks/shipping') {
      return Response.json({ ok: true, bypassed: true });
    }
    if (url.pathname === '/api/admin/export-customers') {
      return Response.json({
        ok: true,
        authorized_by_edge: {
          verified,
          strength,
          hardware_key: hardwareKey,
          cf_colo: colo,
          user_id: userId,
        },
      });
    }
    return new Response('ok', { status: 200 });
  };
}

function createCfRequest(
  url: string,
  init: RequestInit = {},
  cf: Record<string, unknown> = {},
): Request {
  const req = new Request(url, init);
  Object.defineProperty(req, 'cf', {
    value: {
      colo: 'SYD',
      country: 'AU',
      city: 'Sydney',
      region: 'New South Wales',
      asn: 1221,
      asOrganization: 'Telstra Limited',
      tlsVersion: 'TLSv1.3',
      httpProtocol: 'HTTP/2',
      ...cf,
    },
    configurable: true,
  });
  return req;
}

function createMockCtx(): { ctx: ExecutionContext; pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
    passThroughOnException() {
      // intentionally unused
    },
    props: {},
  } as unknown as ExecutionContext;
  return { ctx, pending };
}

async function createSignedPolicyFixture() {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  const pubJwk = await exportJWK(publicKey);
  pubJwk.kid = 'cf-demo-test-kid';
  pubJwk.alg = 'EdDSA';
  pubJwk.use = 'sig';

  const policy: SdkPolicySnapshot = {
    version: 1,
    site_key: SITE_KEY,
    hostname: DEMO_HOST,
    display_name: 'Outback Supply Co. (Test)',
    status: 'active',
    mode: 'enforce',
    route_strategy: 'protect_listed',
    protected_routes: TEST_CLOUDFLARE_ROUTES,
    gate_policy: 'foreign_only',
    min_identity_strength: 'standard',
    session_ttl_days: 30,
    block_au_vpns: true,
    allow_verified_bots: true,
    fail_open: false,
    allowed_bot_categories: ['Search Engine Crawler'],
    bypass_paths: [...TEST_CLOUDFLARE_BYPASS_PATHS],
    ip_allowlist: [],
    auth_origin: 'https://auth.23pass.com',
    jwks: { keys: [pubJwk as Record<string, unknown>] },
    au_vpn_asns: [212238],
    updated_at: new Date().toISOString(),
  };

  async function mintCallbackToken(opts: {
    strength: 'lite' | 'standard' | 'strong';
    lane: 'lite_sms' | 'default_id_sms' | 'strong_id_sms_bank';
    country?: string;
    hwk?: boolean;
  }): Promise<string> {
    return new SignJWT({
      kyc_verified: true,
      kyc_lane: opts.lane,
      kyc_strength: opts.strength,
      country: opts.country ?? 'AU',
      ...(opts.hwk ? { hwk: true } : {}),
      token_use: 'callback',
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'cf-demo-test-kid' })
      .setIssuer('https://auth.23pass.com')
      .setAudience(DEMO_HOST)
      .setSubject('usr_au_cf_edge_test_12345')
      .setJti(`jti_${Math.random().toString(36).slice(2)}`)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }

  return { policy, mintCallbackToken };
}

describe('@23pass/demo-cloudflare-worker E2E with zero-SDK origin', () => {
  it('serves /__edge-health directly at Cloudflare edge without invoking the origin', async () => {
    let originCalls = 0;
    const worker = createDemoCloudflareWorker({
      upstreamFetch: async () => {
        originCalls++;
        return new Response('should not be called');
      },
    });
    const env: DemoCloudflareWorkerEnv = {
      DEMO_HOSTNAME: DEMO_HOST,
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_SITE_KEY: SITE_KEY,
      PASS23_SECRET_KEY: SECRET_KEY,
      UPSTREAM_ORIGIN: ORIGIN_URL,
      ORIGIN_SHARED_SECRET: ORIGIN_SECRET,
    };
    const { ctx } = createMockCtx();

    const res = await worker.fetch(
      createCfRequest(`https://${DEMO_HOST}/__edge-health`, {}, { colo: 'MEL', country: 'AU' }),
      env,
      ctx,
    );
    assert.equal(res.status, 200);
    assert.equal(originCalls, 0);
    assert.equal(res.headers.get('X-23Pass-Edge-Worker'), 'pass23-demo-cloudflare');
    assert.equal(res.headers.get('X-CF-Edge-Colo'), 'MEL');
    const json = (await res.json()) as Record<string, unknown>;
    assertMatchObject(json, {
      ok: true,
      worker: 'pass23-demo-cloudflare',
      colo: 'MEL',
      guard_configured: true,
      upstream_configured: true,
      origin_secret_configured: true,
    });
  });

  it('strips forged X-23Pass-* headers and injects X-23Pass-Origin-Secret even before tenant keys are configured', async () => {
    const worker = createDemoCloudflareWorker({
      upstreamFetch: createMockZeroSdkOrigin(ORIGIN_SECRET),
    });
    const env: DemoCloudflareWorkerEnv = {
      DEMO_HOSTNAME: DEMO_HOST,
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_SITE_KEY: '',
      UPSTREAM_ORIGIN: ORIGIN_URL,
      ORIGIN_SHARED_SECRET: ORIGIN_SECRET,
    };
    const { ctx } = createMockCtx();

    const res = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/api/inspector/echo`,
        {
          method: 'POST',
          headers: {
            Origin: `https://${DEMO_HOST}`,
            'X-23Pass-Verified': '1',
            'X-23Pass-Strength': 'strong',
            'X-23Pass-User-Id': 'usr_spoofed_attacker',
            'X-CF-Edge-Colo': 'FAKE',
          },
        },
        { colo: 'BNE', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-CF-Edge-Colo'), 'BNE');
    const body = (await res.json()) as {
      edge_configured: boolean;
      spoof_headers_stripped_by_worker: number;
      verified_identity: { verified: boolean; decision: string; user_id: string };
      cloudflare_edge_signals: { colo: string };
    };
    assert.equal(body.edge_configured, false);
    assert.equal(body.spoof_headers_stripped_by_worker, 4);
    assert.equal(body.verified_identity.verified, false);
    assert.equal(body.verified_identity.decision, 'unconfigured');
    assert.equal(body.verified_identity.user_id, '—');
    assert.equal(body.cloudflare_edge_signals.colo, 'BNE');
  });

  it('enforces foreign_only, AU-VPN, verified bots, lite 401, strong 403, bypass_paths, spoof stripping, and real sealed cookies end-to-end', async () => {
    const { policy, mintCallbackToken } = await createSignedPolicyFixture();
    const mockOrigin = createMockZeroSdkOrigin(ORIGIN_SECRET);

    let originHits = 0;
    const worker = createDemoCloudflareWorker({
      fallbackPolicy: policy,
      localOnly: true,
      upstreamFetch: async (input, init) => {
        originHits++;
        return mockOrigin(input, init);
      },
    });

    const env: DemoCloudflareWorkerEnv = {
      DEMO_HOSTNAME: DEMO_HOST,
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_SITE_KEY: SITE_KEY,
      PASS23_SECRET_KEY: SECRET_KEY,
      UPSTREAM_ORIGIN: ORIGIN_URL,
      ORIGIN_SHARED_SECRET: ORIGIN_SECRET,
    };
    const { ctx } = createMockCtx();

    // 1. Clean AU visitor passes GET /shop/cart via native request.cf domestic_fastpath
    const auShopRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/shop/cart`,
        { headers: { 'CF-Connecting-IP': '1.128.0.5' } },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(auShopRes.status, 200);
    assert.equal(auShopRes.headers.get('X-23Pass-Edge-Enforced'), '0');
    assertContains(auShopRes.headers.get('Server-Timing'), 'pass23-edge;dur=');
    const auShopHtml = await auShopRes.text();
    assertContains(auShopHtml, 'domestic_fastpath');
    assertContains(auShopHtml, 'CF Edge PoP: SYD');
    assert.equal(originHits, 1);

    // 2. Offshore visitor hitting GET /shop/cart is redirected at Cloudflare edge WITHOUT waking origin
    const usShopRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/shop/cart`,
        { headers: { 'CF-Connecting-IP': '8.8.8.8', Accept: 'text/html' } },
        { colo: 'SJC', country: 'US', asn: 15169 },
      ),
      env,
      ctx,
    );
    assert.equal(usShopRes.status, 302);
    assertContains(usShopRes.headers.get('Location'), 'https://auth.23pass.com/verify');
    assert.equal(usShopRes.headers.get('X-23Pass-Edge-Enforced'), '1');
    assert.equal(originHits, 1);

    // 3. AU Commercial VPN ASN (212238) hitting GET /shop/cart is intercepted at edge
    const vpnRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/shop/cart`,
        { headers: { 'CF-Connecting-IP': '103.10.10.10', Accept: 'text/html' } },
        { colo: 'SYD', country: 'AU', asn: 212238 },
      ),
      env,
      ctx,
    );
    assert.equal(vpnRes.status, 302);
    assert.equal(vpnRes.headers.get('X-23Pass-Edge-Enforced'), '1');
    assert.equal(originHits, 1);

    // 4. Verified Search Engine Crawler passes GET /shop/cart even from US
    const botRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/shop/cart`,
        { headers: { 'CF-Connecting-IP': '66.249.66.1' } },
        { colo: 'SJC', country: 'US', asn: 15169, verifiedBotCategory: 'Search Engine Crawler' },
      ),
      env,
      ctx,
    );
    assert.equal(botRes.status, 200);
    assert.equal(originHits, 2);

    // 5. Unverified AU POST /api/drops/reserve gets 401 JSON right at Cloudflare edge
    const unauthDrop = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/api/drops/reserve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.128.0.5' },
          body: JSON.stringify({ drop_id: 'drop-uluru-swag' }),
        },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(unauthDrop.status, 401);
    assert.equal(unauthDrop.headers.get('X-23Pass-Edge-Enforced'), '1');
    assert.equal(originHits, 2);

    // 6. Unverified POST /api/admin/export-customers gets hard 403 block right at Cloudflare edge
    const blockedExport = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/api/admin/export-customers`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.128.0.5' },
          body: JSON.stringify({ format: 'json' }),
        },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(blockedExport.status, 403);
    assert.equal(blockedExport.headers.get('X-23Pass-Edge-Enforced'), '1');
    assert.equal(originHits, 2);

    // 7. Carrier webhook bypass path passes from US directly to origin
    const webhookRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/api/webhooks/shipping`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.8.8' },
          body: JSON.stringify({ consignment_id: 'AUS-EDGE-1', carrier: 'AusPost' }),
        },
        { colo: 'LAX', country: 'US', asn: 15169 },
      ),
      env,
      ctx,
    );
    assert.equal(webhookRes.status, 200);
    assert.equal(originHits, 3);

    // 8. Complete real /__23pass/callback handoff for Strong 3FA -> access /merchant-admin & export-customers
    const adminGateRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/merchant-admin/console`,
        { headers: { Accept: 'text/html', 'CF-Connecting-IP': '1.128.0.5' } },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(adminGateRes.status, 302);
    const adminStateCookie = adminGateRes.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-23pass_cb_state='))
      ?.split(';')[0]!;
    assertContains(adminStateCookie, '__Host-23pass_cb_state=');

    const strongToken = await mintCallbackToken({
      strength: 'strong',
      lane: 'strong_id_sms_bank',
      country: 'AU',
      hwk: true,
    });
    const cbRes = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/__23pass/callback?pass_token=${encodeURIComponent(strongToken)}&next=%2Fmerchant-admin%2Fconsole`,
        { headers: { 'CF-Connecting-IP': '1.128.0.5', Cookie: adminStateCookie } },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(cbRes.status, 302);
    assert.equal(cbRes.headers.get('Location'), '/merchant-admin/console');
    const sealedCookie = (cbRes.headers.get('Set-Cookie') ?? '').split(';')[0] ?? '';
    assertContains(sealedCookie, '__Host-23pass_session=v2pqc.');

    // Access Strong 3FA export endpoint with the sealed edge cookie
    const exportOk = await worker.fetch(
      createCfRequest(
        `https://${DEMO_HOST}/api/admin/export-customers`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: `https://${DEMO_HOST}`,
            Cookie: sealedCookie,
            'CF-Connecting-IP': '1.128.0.5',
            'X-23Pass-User-Id': 'usr_spoofed_override',
          },
          body: JSON.stringify({ format: 'json' }),
        },
        { colo: 'SYD', country: 'AU', asn: 1221 },
      ),
      env,
      ctx,
    );
    assert.equal(exportOk.status, 200);
    assert.equal(originHits, 4);
    const exportJson = (await exportOk.json()) as {
      ok: boolean;
      authorized_by_edge: { verified: boolean; strength: string; hardware_key: boolean; cf_colo: string; user_id: string };
    };
    assert.equal(exportJson.ok, true);
    assertMatchObject(exportJson.authorized_by_edge, {
      verified: true,
      strength: 'strong',
      hardware_key: true,
      cf_colo: 'SYD',
      user_id: 'usr_au_cf_edge_test_12345',
    });
  });

  it('returns structured 502 JSON when upstream origin is unreachable', async () => {
    const worker = createDemoCloudflareWorker({
      upstreamFetch: async () => {
        throw new Error('connect ECONNREFUSED');
      },
    });
    const env: DemoCloudflareWorkerEnv = {
      DEMO_HOSTNAME: DEMO_HOST,
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_SITE_KEY: '',
      UPSTREAM_ORIGIN: ORIGIN_URL,
      ORIGIN_SHARED_SECRET: ORIGIN_SECRET,
    };
    const { ctx } = createMockCtx();

    const res = await worker.fetch(createCfRequest(`https://${DEMO_HOST}/`), env, ctx);
    assert.equal(res.status, 502);
    assert.equal(res.headers.get('X-23Pass-Edge-Worker'), 'pass23-demo-cloudflare');
    const json = (await res.json()) as Record<string, unknown>;
    assert.equal(json.error, 'upstream_unavailable');
  });

  it('fails closed (503) on protected routes when edge policy is unconfigured and strips 23pass session cookies from upstream requests', async () => {
    let forwardedCookie: string | null = null;
    let originHits = 0;
    const worker = createDemoCloudflareWorker({
      upstreamFetch: async (input, init) => {
        originHits++;
        const req = new Request(input, init);
        forwardedCookie = req.headers.get('Cookie');
        return new Response('ok', { status: 200 });
      },
    });
    const env: DemoCloudflareWorkerEnv = {
      DEMO_HOSTNAME: DEMO_HOST,
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_SITE_KEY: '',
      UPSTREAM_ORIGIN: ORIGIN_URL,
      ORIGIN_SHARED_SECRET: ORIGIN_SECRET,
    };
    const { ctx } = createMockCtx();

    for (const protectedPath of [
      '/merchant-admin',
      '/public/../merchant-admin',
      '/public/..;x=1/merchant-admin',
      '/%2e%2e/api/admin/export-customers',
      '/api/admin/export-customers',
      '/api/merchant/refund',
      '/api/drops/reserve',
      '/shop/cart',
    ]) {
      const blocked = await worker.fetch(
        createCfRequest(`https://${DEMO_HOST}${protectedPath}`, { method: protectedPath.startsWith('/api/') ? 'POST' : 'GET' }),
        env,
        ctx,
      );
      assert.equal(blocked.status, 503);
      assert.equal(blocked.headers.get('X-Content-Type-Options'), 'nosniff');
    }
    assert.equal(originHits, 0);

    const pub = await worker.fetch(
      createCfRequest(`https://${DEMO_HOST}/`, {
        headers: {
          Cookie: '__Host-23pass_session=secret-token; __Host-cf_demo_sid=demo-sid-123; 23pass_session=legacy-token',
        },
      }),
      env,
      ctx,
    );
    assert.equal(pub.status, 200);
    assert.equal(originHits, 1);
    assert.equal(forwardedCookie, '__Host-cf_demo_sid=demo-sid-123');
  });

  it('returns 301 permanent redirect from legacy demo-cloudflare.23pass.com.au to cloudflare.try23pass.com.au preserving path and query', async () => {
    let originCalls = 0;
    const worker = createDemoCloudflareWorker({
      upstreamFetch: async () => {
        originCalls++;
        return new Response('should not reach origin');
      },
    });
    const { ctx } = createMockCtx();

    // Production legacy hostname with explicit DEMO_HOSTNAME
    const prodRes = await worker.fetch(
      createCfRequest(
        'https://demo-cloudflare.23pass.com.au/checkout?item=1',
        {},
        { colo: 'SYD', country: 'AU' },
      ),
      {
        DEMO_HOSTNAME: 'cloudflare.try23pass.com.au',
        PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
        UPSTREAM_ORIGIN: ORIGIN_URL,
      },
      ctx,
    );
    assert.equal(prodRes.status, 301);
    assert.equal(prodRes.headers.get('Location'), 'https://cloudflare.try23pass.com.au/checkout?item=1');
    assert.equal(prodRes.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(prodRes.headers.get('Cache-Control'), 'public, max-age=300');
    assertContains(prodRes.headers.get('Strict-Transport-Security'), 'max-age=31536000');
    assert.equal(originCalls, 0);

    // Defaults to cloudflare.try23pass.com.au when DEMO_HOSTNAME is unset
    const defaultRes = await worker.fetch(
      createCfRequest('https://demo-cloudflare.23pass.com.au/checkout?item=1'),
      {
        PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
        UPSTREAM_ORIGIN: ORIGIN_URL,
      },
      ctx,
    );
    assert.equal(defaultRes.status, 301);
    assert.equal(defaultRes.headers.get('Location'), 'https://cloudflare.try23pass.com.au/checkout?item=1');
    assert.equal(originCalls, 0);

    // Dev legacy hostname redirects to configured dev canonical hostname
    const devRes = await worker.fetch(
      createCfRequest('https://dev-demo-cloudflare.23pass.com.au/shop/cart?ref=legacy'),
      {
        DEMO_HOSTNAME: 'dev-cloudflare.try23pass.com.au',
        PASS23_AUTH_ORIGIN: 'https://dev-auth.23pass.com',
        UPSTREAM_ORIGIN: ORIGIN_URL,
      },
      ctx,
    );
    assert.equal(devRes.status, 301);
    assert.equal(devRes.headers.get('Location'), 'https://dev-cloudflare.try23pass.com.au/shop/cart?ref=legacy');
    assert.equal(originCalls, 0);

    // HTTP legacy request upgrades to HTTPS and omits HSTS header
    const httpRes = await worker.fetch(
      createCfRequest('http://demo-cloudflare.23pass.com.au/checkout?item=1'),
      {
        DEMO_HOSTNAME: 'cloudflare.try23pass.com.au',
        UPSTREAM_ORIGIN: ORIGIN_URL,
      },
      ctx,
    );
    assert.equal(httpRes.status, 301);
    assert.equal(httpRes.headers.get('Location'), 'https://cloudflare.try23pass.com.au/checkout?item=1');
    assert.equal(httpRes.headers.get('Strict-Transport-Security'), null);
    assert.equal(originCalls, 0);
  });
});
