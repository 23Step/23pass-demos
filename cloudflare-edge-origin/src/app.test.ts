import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function assertMatchObject(actual: unknown, expected: Record<string, unknown>): void {
  assert.ok(actual && typeof actual === "object");
  for (const [k, v] of Object.entries(expected)) {
    assert.deepEqual((actual as Record<string, unknown>)[k], v);
  }
}


function assertContains(actual: unknown, expected: unknown, message?: string): void {
  const found = Array.isArray(actual)
    ? actual.includes(expected)
    : String(actual ?? '').includes(String(expected));
  assert.equal(found, true, message);
}

function assertNotContains(actual: unknown, expected: unknown, message?: string): void {
  const found = Array.isArray(actual)
    ? actual.includes(expected)
    : String(actual ?? '').includes(String(expected));
  assert.equal(found, false, message);
}
import { createDemoCloudflareOriginApp } from './app.js';
import { loadOriginConfig } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHARED_SECRET = 'test-origin-shared-secret-32-chars-minimum';

function buildApp(overrides: Record<string, string | undefined> = {}) {
  const config = loadOriginConfig({
    PASS23_DEMO_CLOUDFLARE_HOSTNAME: 'demo-cloudflare.23pass.com.au',
    PASS23_ENFORCE_ORIGIN_SECRET: 'true',
    PASS23_ORIGIN_SHARED_SECRET: SHARED_SECRET,
    CLOUD_RUN_REGION: 'australia-southeast1',
    ...overrides,
  });
  return createDemoCloudflareOriginApp(config);
}

describe('@23pass/demo-cloudflare-origin (Outback Supply Co. zero-SDK origin)', () => {
  it('installs zero @23pass/* dependencies in package.json', () => {
    const pkgPath = path.resolve(__dirname, '../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = {
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    };
    const pass23Deps = Object.keys(allDeps).filter((k) => k.startsWith('@23pass/'));
    assert.deepEqual(pass23Deps, []);
  });

  it('blocks direct origin requests missing or mismatching X-23Pass-Origin-Secret while allowing /health', async () => {
    const app = buildApp();

    const health = await app.fetch(new Request('https://demo-cloudflare.23pass.com.au/health'));
    assert.equal(health.status, 200);
    const healthJson = (await health.json()) as Record<string, unknown>;
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.sdk_packages_installed, 0);
    assert.equal(healthJson.origin_secret_enforced, true);

    const missing = await app.fetch(new Request('https://demo-cloudflare.23pass.com.au/'));
    assert.equal(missing.status, 403);
    assertMatchObject((await missing.json()) as Record<string, unknown>, {
      ok: false,
      error: 'direct_origin_blocked',
    });

    const wrong = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/', {
        headers: { 'X-23Pass-Origin-Secret': 'wrong-secret' },
      }),
    );
    assert.equal(wrong.status, 403);

    const allowed = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/', {
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
          'X-CF-Edge-Colo': 'SYD',
          'X-CF-Edge-Configured': '1',
        },
      }),
    );
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(allowed.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(allowed.headers.get('X-23Pass-Origin-SDK'), 'none');
    assertContains(allowed.headers.get('Content-Security-Policy'), "script-src 'self'");
    assertContains(allowed.headers.get('Content-Security-Policy'), "frame-ancestors 'none'");
    const html = await allowed.text();
    assertContains(html, 'Outback Supply Co.');
    assertContains(html, 'CF Edge PoP: SYD');
  });

  it('renders every storefront, inspector, API lab, and setup page cleanly', async () => {
    const app = buildApp({ PASS23_ENFORCE_ORIGIN_SECRET: 'false' });
    const paths = [
      '/',
      '/catalog',
      '/shop/cart',
      '/drops/limited',
      '/checkout/review',
      '/merchant-admin/console',
      '/inspector',
      '/api-lab',
      '/setup',
      '/assets/demo-cf.js',
      '/robots.txt',
    ];

    for (const p of paths) {
      const res = await app.fetch(
        new Request(`https://demo-cloudflare.23pass.com.au${p}`, {
          headers: {
            'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
            'X-CF-Edge-Configured': '1',
            'X-CF-Edge-Colo': 'MEL',
            'X-23Pass-Verified': '1',
            'X-23Pass-Decision': 'verified_cookie',
            'X-23Pass-Strength': 'strong',
            'X-23Pass-Country': 'AU',
          },
        }),
      );
      assert.equal(res.status, 200, `Expected 200 on ${p}`);
    }
  });

  it('supports isolated session cart, drop reservations, orders, refunds, and session cookie reset', async () => {
    const app = buildApp();
    const baseHeaders = {
      'X-23Pass-Origin-Secret': SHARED_SECRET,
      Origin: 'https://demo-cloudflare.23pass.com.au',
      'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
      'X-CF-Edge-Colo': 'SYD',
      'X-CF-Edge-Configured': '1',
      'X-23Pass-Verified': '1',
      'X-23Pass-Decision': 'verified_cookie',
      'X-23Pass-Strength': 'strong',
      'X-23Pass-Lane': 'strong_id_sms_bank',
      'X-23Pass-User-Id': 'usr_au_9876543210abcdef',
    };

    // 1. Add item to cart and capture demo session cookie
    const addRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/cart/items', {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sku: 'OSC-MRN-320' }),
      }),
    );
    assert.equal(addRes.status, 200);
    const setCookie = addRes.headers.get('Set-Cookie') ?? '';
    assertContains(setCookie, '__Host-cf_demo_sid=');
    const sidCookie = setCookie.split(';')[0] ?? '';

    // 2. Reserve AU drop (and verify 409 duplicate protection)
    const dropRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/drops/reserve', {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': 'application/json', Cookie: sidCookie },
        body: JSON.stringify({ drop_id: 'drop-uluru-swag' }),
      }),
    );
    assert.equal(dropRes.status, 201);
    const dupRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/drops/reserve', {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': 'application/json', Cookie: sidCookie },
        body: JSON.stringify({ drop_id: 'drop-uluru-swag' }),
      }),
    );
    assert.equal(dupRes.status, 409);

    // 3. Submit checkout order
    const orderRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/checkout/orders', {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': 'application/json', Cookie: sidCookie },
        body: JSON.stringify({ shipping_region: 'Perth, WA 6000' }),
      }),
    );
    assert.equal(orderRes.status, 201);
    const orderJson = (await orderRes.json()) as { ok: boolean; order: { orderId: string } };
    assert.equal(orderJson.ok, true);

    // 4. Refund that order via Merchant Admin API
    const refundRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/merchant/refund', {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': 'application/json', Cookie: sidCookie },
        body: JSON.stringify({ order_id: orderJson.order.orderId }),
      }),
    );
    assert.equal(refundRes.status, 200);
    assertMatchObject((await refundRes.json()) as Record<string, unknown>, {
      ok: true,
      status: 'Refunded',
    });

    // 5. Reset session expires both prod and dev 23Pass cookies
    const resetRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/demo/reset-session', {
        method: 'POST',
        headers: { ...baseHeaders, Cookie: sidCookie },
      }),
    );
    assert.equal(resetRes.status, 200);
    const resetCookies = resetRes.headers.getSetCookie().join('\n');
    assertContains(resetCookies, '__Host-23pass_session=;');
    assertContains(resetCookies, '23pass_session=;');
  });

  it('rejects cross-origin browser CSRF mutations while allowing carrier webhooks and never echoing origin secret', async () => {
    const app = buildApp();

    const csrfBlocked = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/checkout/orders', {
        method: 'POST',
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          Origin: 'https://evil.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ shipping_region: 'Sydney, NSW 2000' }),
      }),
    );
    assert.equal(csrfBlocked.status, 403);

    const webhookOk = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/webhooks/shipping', {
        method: 'POST',
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          Origin: 'https://carrier.auspost.example',
          'Content-Type': 'application/json',
          'X-Carrier-Event': 'parcel.dispatched',
        },
        body: JSON.stringify({ consignment_id: 'AUS-123', carrier: 'AusPost' }),
      }),
    );
    assert.equal(webhookOk.status, 200);

    const echoRes = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/inspector/echo', {
        method: 'POST',
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          Origin: 'https://demo-cloudflare.23pass.com.au',
          'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
          'X-CF-Edge-Spoof-Stripped': '3',
          'X-CF-Edge-Spoof-Names': 'X-23Pass-Verified,X-23Pass-Strength,X-23Pass-User-Id',
        },
      }),
    );
    assert.equal(echoRes.status, 200);
    const echoText = await echoRes.text();
    assertNotContains(echoText, SHARED_SECRET);
    const echoJson = JSON.parse(echoText) as Record<string, unknown>;
    assert.equal(echoJson.spoof_headers_stripped_by_worker, 3);
  });

  it('fails closed (503) when enforceOriginSecret is enabled without a secret, enforces Strong 3FA on merchant refunds, and renders all 6 demo cross-links', async () => {
    const misconfigured = buildApp({
      PASS23_ENFORCE_ORIGIN_SECRET: 'true',
      PASS23_ORIGIN_SHARED_SECRET: '',
    });
    const blocked = await misconfigured.fetch(new Request('https://demo-cloudflare.23pass.com.au/'));
    assert.equal(blocked.status, 503);
    assert.equal(blocked.headers.get('X-Content-Type-Options'), 'nosniff');

    const app = buildApp();
    // Unverified refund request is blocked with 403 at origin defense-in-depth
    const unverifiedRefund = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/merchant/refund', {
        method: 'POST',
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          Origin: 'https://demo-cloudflare.23pass.com.au',
          'Content-Type': 'application/json',
          'X-23Pass-Verified': '0',
        },
        body: JSON.stringify({ order_id: 'OSC-2026-1001' }),
      }),
    );
    assert.equal(unverifiedRefund.status, 403);

    // Home HTML renders cross-links to all 6 live demo sites
    const home = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/', {
        headers: { 'X-23Pass-Origin-Secret': SHARED_SECRET },
      }),
    );
    const html = await home.text();
    assertContains(html, 'https://demo.23pass.com.au');
    assertContains(html, 'https://demo-authd.23pass.com.au');
    assertContains(html, 'https://demo-enterprise-sso.23pass.com.au');
    assertContains(html, 'https://demo-login.23pass.com.au');
    assertContains(html, 'https://playground-oidc.23pass.com.au');
    assertContains(html, 'https://23pass.com.au/identity#live-demo');
    assertContains(html, 'https://23pass.com.au/pricing');
    assertContains(html, 'https://app.23pass.com.au/admin');

    // 18+ Age-Gated Checkout stamps age:18+ with zero DOB stored
    const ageCheckout = await app.fetch(
      new Request('https://demo-cloudflare.23pass.com.au/api/checkout/orders', {
        method: 'POST',
        headers: {
          'X-23Pass-Origin-Secret': SHARED_SECRET,
          Origin: 'https://demo-cloudflare.23pass.com.au',
          'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
          'X-23Pass-Verified': '1',
          'X-23Pass-Strength': 'standard',
          'X-23Pass-Lane': 'passkey_1tap',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          shipping_region: 'Sydney, NSW 2000',
          age_restricted_18_plus: true,
        }),
      }),
    );
    assert.equal(ageCheckout.status, 201);
    const ageBody = (await ageCheckout.json()) as {
      ok: boolean;
      age_gate: { min_age: number; age_require_id: boolean; claim: string; dob_stored_bytes: number };
      order: { verifiedTier: string; totalAud: number };
    };
    assert.equal(ageBody.ok, true);
    assert.deepEqual(ageBody.age_gate, {
      min_age: 18,
      age_require_id: true,
      claim: 'age:18+',
      dob_stored_bytes: 0,
    });
    assertContains(ageBody.order.verifiedTier, 'age:18+ (0 B DOB)');
    assert.equal(ageBody.order.totalAud, 479 + 89);

    // Origin defense-in-depth blocks 18+ age-restricted checkout for unverified or lite-only requests
    for (const badHeaders of [
      { 'X-23Pass-Verified': '0', 'X-23Pass-Strength': '' },
      { 'X-23Pass-Verified': '1', 'X-23Pass-Strength': 'lite' },
    ]) {
      const blockedAge = await app.fetch(
        new Request('https://demo-cloudflare.23pass.com.au/api/checkout/orders', {
          method: 'POST',
          headers: {
            'X-23Pass-Origin-Secret': SHARED_SECRET,
            Origin: 'https://demo-cloudflare.23pass.com.au',
            'X-CF-Edge-Worker': 'pass23-demo-cloudflare',
            'Content-Type': 'application/json',
            ...badHeaders,
          },
          body: JSON.stringify({
            shipping_region: 'Sydney, NSW 2000',
            age_restricted_18_plus: true,
          }),
        }),
      );
      assert.equal(blockedAge.status, 403);
      assert.equal(((await blockedAge.json()) as { error: string }).error, 'age_verification_required');
    }

    // Config rejects javascript:/data: origins and strips credentials
    const safeCfg = loadOriginConfig({
      PASS23_DOCS_ORIGIN: 'javascript:alert(1)',
      PASS23_APP_ORIGIN: 'https://user:pass@evil.example',
    });
    assert.equal(safeCfg.docsOrigin, 'https://23pass.com.au');
    assert.equal(safeCfg.appOrigin, 'https://app.23pass.com.au');
  });

  it('defaults enforceOriginSecret to fail-closed (true) in production when both env vars are unset (MED-14)', async () => {
    const prodNodeEnvCfg = loadOriginConfig({ NODE_ENV: 'production' });
    assert.equal(prodNodeEnvCfg.isProduction, true);
    assert.equal(prodNodeEnvCfg.enforceOriginSecret, true);
    assert.equal(prodNodeEnvCfg.originSharedSecret, '');

    const prodCloudRunCfg = loadOriginConfig({ K_SERVICE: 'pass23-demo-cloudflare-origin' });
    assert.equal(prodCloudRunCfg.isProduction, true);
    assert.equal(prodCloudRunCfg.enforceOriginSecret, true);

    const prodApp = createDemoCloudflareOriginApp(prodNodeEnvCfg);
    const blockedRes = await prodApp.fetch(new Request('https://demo-cloudflare.23pass.com.au/'));
    assert.equal(blockedRes.status, 503);
    const healthRes = await prodApp.fetch(new Request('https://demo-cloudflare.23pass.com.au/health'));
    assert.equal(healthRes.status, 200);

    // Local dev without secret still defaults to false
    const localCfg = loadOriginConfig({});
    assert.equal(localCfg.isProduction, false);
    assert.equal(localCfg.enforceOriginSecret, false);
  });
});
