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
import { createPlaygroundOidcApp } from './app.js';
import { loadPlaygroundOidcConfig, resolvePlaygroundPublicOrigin } from './config.js';
import { CookieSealer } from './cookie-seal.js';

describe('@23pass/playground-oidc unit tests', () => {
  it('loads canonical defaults for oidc.try23pass.com.au and derives dev companion origins', () => {
    const prod = loadPlaygroundOidcConfig({ NODE_ENV: 'production' });
    assert.equal(prod.hostname, 'oidc.try23pass.com.au');
    assert.equal(prod.authOrigin, 'https://auth.23pass.com');
    assert.equal(prod.appOrigin, 'https://app.23pass.com.au');
    assert.equal(prod.allowInsecureLocalCookie, false);
    assert.equal(prod.isDefaultClientConfigured, false);
    assert.equal(resolvePlaygroundPublicOrigin(prod.hostname, prod.allowInsecureLocalCookie), 'https://oidc.try23pass.com.au');

    const dev = loadPlaygroundOidcConfig({
      PASS23_PLAYGROUND_HOSTNAME: 'dev-oidc.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://dev-auth.23pass.com',
      PASS23_OIDC_CLIENT_ID: 'p23oidc_dev_123',
      PASS23_OIDC_CLIENT_SECRET: 'p23os_secret_xyz',
    });
    assert.equal(dev.appOrigin, 'https://dev-app.23pass.com.au');
    assert.equal(dev.demoOrigin, 'https://dev.try23pass.com.au');
    assert.equal(dev.demoAuthdOrigin, 'https://dev-authd.try23pass.com.au');
    assert.equal(dev.demoCloudflareOrigin, 'https://dev-cloudflare.try23pass.com.au');
    assert.equal(dev.demoSsoOrigin, 'https://dev-sso.try23pass.com.au');
    assert.equal(dev.demoLoginOrigin, 'https://dev-login.try23pass.com.au');
    assert.equal(dev.isDefaultClientConfigured, true);
    assert.equal(dev.defaultPublicClient, false);
  });

  it('seals and unseals AES-256-GCM cookies while rejecting tampering, wrong purpose, and expiration', () => {
    const txSealer = new CookieSealer('super-secret-32-byte-material-0001', 'tx');
    const otherSealer = new CookieSealer('super-secret-32-byte-material-0001', 'res');
    const now = 1_750_000_000_000;

    const sealed = txSealer.seal({ state: 'st_123', nonce: 'n_456' }, 600, now);
    assert.equal(sealed.startsWith('v1.'), true);
    assert.deepEqual(txSealer.unseal(sealed, now + 10_000), { state: 'st_123', nonce: 'n_456' });

    // Expired
    assert.equal(txSealer.unseal(sealed, now + 601_000), null);
    // Wrong purpose (AAD mismatch)
    assert.equal(otherSealer.unseal(sealed, now + 10_000), null);
    // Tampered ciphertext
    const tampered = `${sealed.slice(0, -2)}${sealed.endsWith('AA') ? 'BB' : 'AA'}`;
    assert.equal(txSealer.unseal(tampered, now + 10_000), null);
  });

  it('serves strict CSP without unsafe-inline, static assets, and health endpoint', async () => {
    const config = loadPlaygroundOidcConfig({
      NODE_ENV: 'production',
      PASS23_COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
    });
    const { app } = createPlaygroundOidcApp(config);

    const res = await app.fetch(new Request('https://oidc.try23pass.com.au/'));
    assert.equal(res.status, 200);
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    assertContains(csp, "script-src 'self'");
    assertContains(csp, "style-src 'self'");
    assertNotContains(csp, 'unsafe-inline');
    assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    assertContains(res.headers.get('Strict-Transport-Security'), 'max-age=31536000');

    const html = await res.text();
    assertContains(html, '23Pass™ OIDC Playground');
    assertContains(html, 'https://oidc.try23pass.com.au/callback');
    assertContains(html, 'https://try23pass.com.au');
    assertContains(html, 'https://authd.try23pass.com.au');
    assertContains(html, 'https://cloudflare.try23pass.com.au');
    assertContains(html, 'https://sso.try23pass.com.au');
    assertContains(html, 'https://login.try23pass.com.au');
    assertContains(html, 'https://23pass.com.au/identity#live-demo');
    assertContains(html, 'https://23pass.com.au/pricing');
    assertContains(html, 'Start Free Sandbox');
    assertContains(html, 'Dev Tool');
    assertNotContains(html, 'inp-client-secret');
    assertNotContains(html, 'No default');
    assertNotContains(html, 'Secret Manager');
    assertNotContains(html, 'mounted on this instance');
    assert.doesNotMatch(String(html ?? ''), /\sonclick=/i);
    assert.doesNotMatch(String(html ?? ''), /\sstyle="/i);

    const robotsRes = await app.fetch(new Request('https://oidc.try23pass.com.au/robots.txt'));
    assert.equal(robotsRes.status, 200);
    assertContains(await robotsRes.text(), 'Disallow: /callback');

    const cssRes = await app.fetch(
      new Request('https://oidc.try23pass.com.au/assets/playground.css'),
    );
    assert.equal(cssRes.status, 200);
    assertContains(cssRes.headers.get('Content-Type'), 'text/css');

    const jsRes = await app.fetch(
      new Request('https://oidc.try23pass.com.au/assets/playground.js'),
    );
    assert.equal(jsRes.status, 200);
    assertContains(jsRes.headers.get('Content-Type'), 'application/javascript');

    const healthRes = await app.fetch(new Request('https://oidc.try23pass.com.au/health'));
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; service: string; redirect_uri: string };
    assert.equal(health.ok, true);
    assert.equal(health.service, 'playground-oidc');
    assert.equal(health.redirect_uri, 'https://oidc.try23pass.com.au/callback');
  });

  it('enforces optional X-23Pass-Origin-Secret on non-health routes and requires cookie secret in prod', async () => {
    assert.throws(() =>
      createPlaygroundOidcApp(loadPlaygroundOidcConfig({ NODE_ENV: 'production' })), /PASS23_COOKIE_SECRET/);

    const config = loadPlaygroundOidcConfig({
      NODE_ENV: 'production',
      PASS23_COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
      PASS23_ENFORCE_ORIGIN_SECRET: 'true',
      PASS23_ORIGIN_SHARED_SECRET: 'edge-origin-secret-999',
    });
    const { app } = createPlaygroundOidcApp(config);

    const health = await app.fetch(new Request('https://oidc.try23pass.com.au/health'));
    assert.equal(health.status, 200);

    const blocked = await app.fetch(new Request('https://oidc.try23pass.com.au/'));
    assert.equal(blocked.status, 403);
    assert.equal(blocked.headers.get('X-Content-Type-Options'), 'nosniff');

    const allowed = await app.fetch(
      new Request('https://oidc.try23pass.com.au/', {
        headers: { 'X-23Pass-Origin-Secret': 'edge-origin-secret-999' },
      }),
    );
    assert.equal(allowed.status, 200);
  });

  it('blocks cross-origin browser CSRF mutations, BYO client_secret, and response_mode=fragment', async () => {
    const config = loadPlaygroundOidcConfig({
      NODE_ENV: 'production',
      PASS23_COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
      PASS23_OIDC_CLIENT_ID: 'p23oidc_demo_1',
    });
    const { app } = createPlaygroundOidcApp(config);

    const evilStart = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        body: JSON.stringify({ client_mode: 'default' }),
      }),
    );
    assert.equal(evilStart.status, 403);

    const noOriginStart = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_mode: 'default' }),
      }),
    );
    assert.equal(noOriginStart.status, 403);

    const evilReset = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/reset', {
        method: 'POST',
        headers: { 'Sec-Fetch-Site': 'cross-site' },
      }),
    );
    assert.equal(evilReset.status, 403);

    const byoSecretStart = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://oidc.try23pass.com.au',
        },
        body: JSON.stringify({
          client_mode: 'custom',
          client_id: 'p23oidc_custom_1',
          client_secret: 'p23os_stolen_secret',
        }),
      }),
    );
    assert.equal(byoSecretStart.status, 400);

    const fragmentStart = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://oidc.try23pass.com.au',
        },
        body: JSON.stringify({
          client_mode: 'default',
          response_type: 'id_token',
          response_mode: 'fragment',
        }),
      }),
    );
    assert.equal(fragmentStart.status, 400);
  });

  it('builds OIDC authorization URL previews with PKCE S256, warnings, and code snippets', async () => {
    const config = loadPlaygroundOidcConfig({
      NODE_ENV: 'production',
      PASS23_COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
      PASS23_OIDC_CLIENT_ID: 'p23oidc_demo_client',
      PASS23_OIDC_CLIENT_SECRET: 'p23os_demo_secret',
    });
    const { app } = createPlaygroundOidcApp(config);

    const buildRes = await app.fetch(
      new Request('https://oidc.try23pass.com.au/api/oidc/build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://oidc.try23pass.com.au',
        },
        body: JSON.stringify({
          client_mode: 'default',
          response_type: 'code',
          response_mode: 'form_post',
          scope: 'openid profile pass23:assurance',
          acr_values: 'urn:23pass:strength:strong:hwk',
          prompt: 'login',
          max_age: '0',
          use_pkce: true,
        }),
      }),
    );
    assert.equal(buildRes.status, 200);
    const plan = (await buildRes.json()) as {
      authorizeUrl: string;
      codeChallenge: string;
      codeChallengeMethod: string;
      warnings: string[];
      snippets: { nodeSdk: string; nextAuth: string; curlToken: string };
    };
    const parsed = new URL(plan.authorizeUrl);
    assert.equal(parsed.origin, 'https://auth.23pass.com');
    assert.equal(parsed.pathname, '/oidc/authorize');
    assert.equal(parsed.searchParams.get('client_id'), 'p23oidc_demo_client');
    assert.equal(parsed.searchParams.get('redirect_uri'), 'https://oidc.try23pass.com.au/callback');
    assert.equal(parsed.searchParams.get('response_mode'), 'form_post');
    assert.equal(parsed.searchParams.get('acr_values'), 'urn:23pass:strength:strong:hwk');
    assert.equal(parsed.searchParams.get('prompt'), 'login');
    assert.equal(parsed.searchParams.get('max_age'), '0');
    assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(plan.codeChallenge);
    assert.deepEqual(plan.warnings, []);
    assertContains(plan.snippets.nodeSdk, "minStrength: 'strong'");
    assertContains(plan.snippets.nextAuth, 'urn:23pass:strength:strong:hwk');
    assertNotContains(plan.snippets.curlToken, 'p23os_demo_secret');
  });

  it('redirects bare GET /callback safely without fragment bridge and blocks unverified error injection', async () => {
    const config = loadPlaygroundOidcConfig({
      NODE_ENV: 'production',
      PASS23_COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
    });
    const { app } = createPlaygroundOidcApp(config);

    const res = await app.fetch(new Request('https://oidc.try23pass.com.au/callback'));
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('Location'), '/?tab=trace&notice=missing_transaction');
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');

    const injectedErr = await app.fetch(
      new Request(
        'https://oidc.try23pass.com.au/callback?error=phish&error_description=Visit+evil.example',
      ),
    );
    assert.equal(injectedErr.status, 302);
    assert.equal(injectedErr.headers.get('Location'), '/?tab=trace&notice=missing_transaction');

    const homeAfter = await app.fetch(
      new Request('https://oidc.try23pass.com.au/?tab=trace&notice=missing_transaction'),
    );
    const html = await homeAfter.text();
    assertNotContains(html, 'evil.example');
    assertContains(html, 'No active pending OIDC transaction cookie');
  });

  it('activates the 5-minute JWKS cache when fetchImpl is default global fetch', async () => {
    const { verifyAndInspectIdToken } = await import('./oidc-inspector.js');
    const origFetch = globalThis.fetch;
    let jwksFetches = 0;
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/.well-known/oidc-jwks.json')) {
        jwksFetches += 1;
        return new Response(JSON.stringify({ keys: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;
    globalThis.fetch = mockFetch;
    try {
      const fakeHeader = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'kid_cache_test' })).toString('base64url');
      const fakePayload = Buffer.from(JSON.stringify({ iss: 'https://cache-test.23pass.com', sub: 'u1', aud: 'c1', exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url');
      const fakeJwt = `${fakeHeader}.${fakePayload}.sig`;
      await verifyAndInspectIdToken({
        idToken: fakeJwt,
        authOrigin: 'https://cache-test.23pass.com',
        clientId: 'c1',
        fetchImpl: globalThis.fetch,
      });
      await verifyAndInspectIdToken({
        idToken: fakeJwt,
        authOrigin: 'https://cache-test.23pass.com',
        clientId: 'c1',
        fetchImpl: globalThis.fetch,
      });
      assert.equal(jwksFetches, 1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
