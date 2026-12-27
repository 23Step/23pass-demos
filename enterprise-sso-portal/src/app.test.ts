import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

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
import { createDemoEnterpriseSsoApp } from './app.js';
import {
  deriveAppOriginFromAuth,
  deriveBankDemoOriginFromHost,
  loadDemoEnterpriseSsoConfig,
} from './config.js';
import { buildAcrValue, satisfiesStrengthTier } from './oidc-client.js';

function createStubDiscoveryFetch(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/.well-known/openid-configuration')) {
      return Response.json({
        issuer: 'https://auth.23pass.com',
        authorization_endpoint: 'https://auth.23pass.com/oidc/authorize',
        token_endpoint: 'https://auth.23pass.com/oidc/token',
        userinfo_endpoint: 'https://auth.23pass.com/oidc/userinfo',
        jwks_uri: 'https://auth.23pass.com/.well-known/oidc-jwks.json',
        acr_values_supported: [
          'urn:23pass:strength:lite',
          'urn:23pass:strength:standard',
          'urn:23pass:strength:strong',
          'urn:23pass:strength:strong:hwk',
        ],
        claims_supported: ['sub', 'acr', 'amr', 'kyc_strength', 'country'],
        response_types_supported: ['code', 'id_token'],
        response_modes_supported: ['query', 'form_post'],
      });
    }
    if (url.endsWith('/.well-known/oidc-jwks.json')) {
      return Response.json({
        keys: [{ kty: 'RSA', alg: 'RS256', kid: 'test-rs256-kid', use: 'sig', n: 'AQAB', e: 'AQAB' }],
      });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

describe('@23pass/demo-enterprise-sso unit tests', () => {
  const DEMO_ORIGIN = 'https://sso.try23pass.com.au';

  it('loads production and dev scale-to-zero Cloud Run defaults cleanly', () => {
    const prod = loadDemoEnterpriseSsoConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'pass23-demo-sso',
      CLOUD_RUN_REGION: 'australia-southeast1',
    });
    assert.equal(prod.port, 8080);
    assert.equal(prod.hostname, 'sso.try23pass.com.au');
    assert.equal(prod.publicOrigin, 'https://sso.try23pass.com.au');
    assert.equal(prod.authOrigin, 'https://auth.23pass.com');
    assert.equal(prod.appOrigin, 'https://app.23pass.com.au');
    assert.equal(prod.bankDemoOrigin, 'https://try23pass.com.au');
    assert.equal(prod.allowInsecureLocalCookie, false);
    assert.equal(prod.isConfigured, false);
    assert.equal(prod.runtime.scaleToZero, true);

    assert.equal(deriveAppOriginFromAuth('https://dev-auth.23pass.com'), 'https://dev-app.23pass.com.au');
    assert.equal(deriveBankDemoOriginFromHost('dev-sso.try23pass.com.au'), 'https://dev.try23pass.com.au');
    const dev = loadDemoEnterpriseSsoConfig({
      PASS23_DEMO_SSO_HOSTNAME: 'dev-sso.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://dev-auth.23pass.com',
    });
    assert.equal(dev.bankDemoOrigin, 'https://dev.try23pass.com.au');
    assert.equal(dev.authdDemoOrigin, 'https://dev-authd.try23pass.com.au');
    assert.equal(dev.cloudflareDemoOrigin, 'https://dev-cloudflare.try23pass.com.au');
    assert.equal(dev.loginDemoOrigin, 'https://dev-login.try23pass.com.au');
    assert.equal(dev.playgroundOidcOrigin, 'https://dev-oidc.try23pass.com.au');
    assert.equal(buildAcrValue('strong', true), 'urn:23pass:strength:strong:hwk');
    assert.equal(satisfiesStrengthTier('standard', 'lite'), true);
    assert.equal(satisfiesStrengthTier('lite', 'standard'), false);
  });

  it('serves /health, /robots.txt, all HTML pages, and discovery JSON when unconfigured', async () => {
    const config = loadDemoEnterpriseSsoConfig({
      PASS23_DEMO_SSO_HOSTNAME: 'sso.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      ALLOW_INSECURE_LOCAL_COOKIE: 'false',
    });
    config.fetchImpl = createStubDiscoveryFetch();
    const { app } = createDemoEnterpriseSsoApp(config);

    const health = await app.request(`${DEMO_ORIGIN}/health`);
    assert.equal(health.status, 200);
    const healthJson = (await health.json()) as Record<string, unknown>;
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.hostname, 'sso.try23pass.com.au');
    assert.equal(healthJson.oidc_configured, false);

    const robots = await app.request(`${DEMO_ORIGIN}/robots.txt`);
    assert.equal(robots.status, 200);
    assertContains(await robots.text(), 'Disallow: /auth/');

    for (const path of ['/', '/login', '/idp-3fa', '/workspace', '/inspector', '/setup']) {
      const res = await app.request(`${DEMO_ORIGIN}${path}`);
      assert.equal(res.status, 200, `GET ${path}`);
      assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
      assertContains(res.headers.get('Strict-Transport-Security'), 'max-age=31536000');
      assertContains(await res.text(), 'Meridian Australia');
    }

    const discRes = await app.request(`${DEMO_ORIGIN}/api/sso/discovery`);
    assert.equal(discRes.status, 200);
    const disc = (await discRes.json()) as { ok: boolean; jwksKeyCount: number };
    assert.equal(disc.ok, true);
    assert.equal(disc.jwksKeyCount, 1);

    const loginAttempt = await app.request(`${DEMO_ORIGIN}/auth/login`, {
      method: 'POST',
      headers: { Origin: DEMO_ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'min_strength=standard',
    });
    assert.equal(loginAttempt.status, 303);
    assert.equal(loginAttempt.headers.get('Location'), '/setup');
  });

  it('enforces Origin-Secret, same-origin CSRF, open-redirect blocking, and cross-browser state isolation', async () => {
    const config = loadDemoEnterpriseSsoConfig({
      PASS23_DEMO_SSO_HOSTNAME: 'sso.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_OIDC_CLIENT_ID: 'p23oidc_unit_test_client',
      PASS23_COOKIE_SECRET: 'unit-test-cookie-secret-32-bytes-minimum',
      PASS23_ENFORCE_ORIGIN_SECRET: 'true',
      PASS23_ORIGIN_SHARED_SECRET: 'top-secret-edge-token-2026',
      ALLOW_INSECURE_LOCAL_COOKIE: 'false',
    });
    config.fetchImpl = createStubDiscoveryFetch();
    const { app } = createDemoEnterpriseSsoApp(config);

    assert.equal((await app.request(`${DEMO_ORIGIN}/health`)).status, 200);
    assert.equal((await app.request(`${DEMO_ORIGIN}/`)).status, 403);
    assert.equal((await app.request(`${DEMO_ORIGIN}/`, { headers: { 'X-23Pass-Origin-Secret': 'wrong' } })).status, 403);
    assert.equal((
        await app.request(`${DEMO_ORIGIN}/`, {
          headers: { 'X-23Pass-Origin-Secret': 'top-secret-edge-token-2026' },
        })
      ).status, 200);

    const csrfRes = await app.request(`${DEMO_ORIGIN}/auth/login`, {
      method: 'POST',
      headers: {
        'X-23Pass-Origin-Secret': 'top-secret-edge-token-2026',
        Origin: 'https://evil.example.com',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'min_strength=lite',
    });
    assert.equal(csrfRes.status, 403);
    assert.equal(((await csrfRes.json()) as { error: string }).error, 'csrf_origin_mismatch');

    const startRes = await app.request(`${DEMO_ORIGIN}/auth/login`, {
      method: 'POST',
      headers: {
        'X-23Pass-Origin-Secret': 'top-secret-edge-token-2026',
        Origin: DEMO_ORIGIN,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        min_strength: 'lite',
        return_to: 'https://evil.example.com/phish',
      }).toString(),
    });
    assert.equal(startRes.status, 303);
    const state = new URL(startRes.headers.get('Location')!).searchParams.get('state');
    assert.ok(state);

    const otherBrowserRes = await app.request(
      `${DEMO_ORIGIN}/auth/callback?code=fake&state=${state}`,
      {
        headers: {
          'X-23Pass-Origin-Secret': 'top-secret-edge-token-2026',
          'User-Agent': 'OtherBrowser/1.0',
        },
      },
    );
    assert.equal(otherBrowserRes.status, 303);
    assert.equal(otherBrowserRes.headers.get('Location'), '/login?err=invalid_state');
    // Must not mint a session cookie on failed callback
    assert.equal(otherBrowserRes.headers.get('Set-Cookie'), null);
  });

  it('enforces fail-closed prod cookie secret, strict CSP, Origin: null rejection, no GET session allocation, and 6-demo cross-links', async () => {
    const insecureProdConfig = loadDemoEnterpriseSsoConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'pass23-demo-sso',
      PASS23_COOKIE_SECRET: 'too-short',
    });
    assert.throws(() => createDemoEnterpriseSsoApp(insecureProdConfig), /PASS23_COOKIE_SECRET/);

    const config = loadDemoEnterpriseSsoConfig({
      PASS23_DEMO_SSO_HOSTNAME: 'sso.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://auth.23pass.com',
      PASS23_OIDC_CLIENT_ID: 'p23oidc_unit_test_client',
      PASS23_COOKIE_SECRET: 'unit-test-cookie-secret-32-bytes-minimum',
      ALLOW_INSECURE_LOCAL_COOKIE: 'false',
    });
    // Also verify prefix-spoofed jwks_uri is rejected in discovery
    const fetchedUrls: string[] = [];
    config.fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      fetchedUrls.push(url);
      if (url.endsWith('/.well-known/openid-configuration')) {
        return Response.json({
          issuer: 'https://auth.23pass.com',
          jwks_uri: 'https://auth.23pass.com.evil.example/jwks.json',
        });
      }
      if (url === 'https://auth.23pass.com/.well-known/oidc-jwks.json') {
        return Response.json({ keys: [] });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const { app } = createDemoEnterpriseSsoApp(config);

    // Anonymous GET should not emit Set-Cookie and must enforce strict CSP + render all 6 demo links
    const homeRes = await app.request(`${DEMO_ORIGIN}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('Set-Cookie'), null);
    const csp = homeRes.headers.get('Content-Security-Policy') ?? '';
    assertContains(csp, "script-src 'self'");
    assertNotContains(csp, "script-src 'self' 'unsafe-inline'");
    assertContains(csp, "img-src 'self' data:");
    assert.equal(homeRes.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
    const html = await homeRes.text();
    assertContains(html, 'aria-label="23Pass live demos"');
    assertContains(html, 'https://try23pass.com.au');
    assertContains(html, 'https://authd.try23pass.com.au');
    assertContains(html, 'https://cloudflare.try23pass.com.au');
    assertContains(html, 'https://login.try23pass.com.au');
    assertContains(html, 'https://oidc.try23pass.com.au');
    assertContains(html, 'https://23pass.com.au/identity#live-demo');
    assertContains(html, 'https://23pass.com.au/pricing');
    assertContains(html, 'Start Free Sandbox');
    assertContains(html, 'Custom Client Trust Branding Preview');
    assertContains(html, 'Essential Eight &amp; Cyber Insurance Evidence Pack');
    assertContains(html, 'au.23pass.essential_eight.v1');
    assertNotContains(html, '48 612 309 841');
    assert.equal(fetchedUrls.some((u) => u.includes('evil.example')), false);

    // Config rejects unsafe javascript:/data: PASS23_SITE_ORIGIN
    const safeCfg = loadDemoEnterpriseSsoConfig({
      PASS23_SITE_ORIGIN: 'javascript:alert(1)',
      PASS23_APP_ORIGIN: 'data:text/html,xss',
    });
    assert.equal(safeCfg.siteOrigin, 'https://23pass.com.au');
    assert.equal(safeCfg.appOrigin, 'https://app.23pass.com.au');

    // External JS bundle served cleanly
    const jsRes = await app.request(`${DEMO_ORIGIN}/assets/demo-sso.js`);
    assert.equal(jsRes.status, 200);
    assertContains(jsRes.headers.get('Content-Type'), 'application/javascript');

    // POST without Origin or Referer fails closed (403)
    const missingOriginRes = await app.request(`${DEMO_ORIGIN}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'min_strength=lite',
    });
    assert.equal(missingOriginRes.status, 403);

    // form_post callback rejects Origin: null
    const nullOriginCb = await app.request(`${DEMO_ORIGIN}/auth/callback`, {
      method: 'POST',
      headers: { Origin: 'null', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'state=fake&code=fake',
    });
    assert.equal(nullOriginCb.status, 403);
    assert.equal(nullOriginCb.headers.get('Set-Cookie'), null);

    // POST /api/sso/discovery/refresh requires same-origin CSRF
    const badRefresh = await app.request(`${DEMO_ORIGIN}/api/sso/discovery/refresh`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(badRefresh.status, 403);
    const okRefresh = await app.request(`${DEMO_ORIGIN}/api/sso/discovery/refresh`, {
      method: 'POST',
      headers: { Origin: DEMO_ORIGIN },
    });
    assert.equal(okRefresh.status, 200);
  });
});
