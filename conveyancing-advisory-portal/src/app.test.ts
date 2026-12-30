import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDemoPortalApp } from './app.js';
import { computeEmailFilterPolicyDigest, loadDemoPortalConfig } from './config.js';
import { escapeHtml } from './views/layout.js';

describe('@23pass/demo-conveyancing-advisory unit & security tests', () => {
  it('loads production defaults cleanly and derives local sandbox origins', () => {
    const cfg = loadDemoPortalConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'demo-portal',
      K_REVISION: 'demo-portal-00001',
      CLOUD_RUN_REGION: 'australia-southeast1',
    });

    assert.equal(cfg.port, 8080);
    assert.equal(cfg.hostname, 'try23pass.com.au');
    assert.equal(cfg.authOrigin, 'https://auth.23pass.com');
    assert.equal(cfg.identityOrigin, 'https://app.23pass.com.au');
    assert.equal(cfg.verifyOrigin, 'https://www.23verify.com.au');
    assert.equal(cfg.vaultOrigin, 'https://www.23vault.com.au');
    assert.equal(cfg.isConfigured, false);
    assert.equal(cfg.identityConfigured, false);
    assert.equal(cfg.allowInsecureLocalCookie, false);
    assert.equal(cfg.trustForwardedHost, false);
    assert.equal(cfg.trustedGeoProvider, 'auto');
    assert.equal(cfg.runtime.scaleToZero, true);

    const localCfg = loadDemoPortalConfig({
      PASS23_AUTH_ORIGIN: 'http://localhost:8788',
    });
    assert.equal(localCfg.identityOrigin, 'http://localhost:8788');
    assert.equal(localCfg.verifyOrigin, 'http://localhost:8788');
    assert.equal(localCfg.vaultOrigin, 'http://localhost:8788');
  });

  it('computes stable non-PII email filter policy digests', () => {
    const digest = computeEmailFilterPolicyDigest({
      mode: 'trusted_domains',
      allowed_domains: ['23pass.com.au', '*.23pass.com.au'],
      allowed_emails: [],
      max_age_days: 30,
    });
    assert.match(digest ?? '', /^ef1_[A-Za-z0-9_-]{24}$/);
    assert.equal(
      computeEmailFilterPolicyDigest({
        mode: 'off',
        allowed_domains: [],
        allowed_emails: [],
        max_age_days: null,
      }),
      null,
    );
  });

  it('boots cleanly without 23Pass keys and renders all Conveyancing & Advisory pages', async () => {
    const cfg = loadDemoPortalConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'demo-portal',
      CLOUD_RUN_REGION: 'australia-southeast1',
    });
    const { app } = createDemoPortalApp(cfg);

    const healthRes = await app.fetch(new Request('https://try23pass.com.au/health'));
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(health.ok, true);
    assert.equal(health.configured, false);
    assert.equal(health.hostname, 'try23pass.com.au');
    assert.equal(health.identity_origin, 'https://app.23pass.com.au');
    assert.equal(health.revision, undefined);

    for (const path of [
      '/',
      '/banking/accounts',
      '/statements/tax',
      '/transfers/wire',
      '/vault/treasury',
      '/biometric/passports',
      '/biometric-standard/onboarding',
      '/email-locked/portal',
      '/identity',
      '/actions',
      '/api-lab',
      '/setup',
    ]) {
      const res = await app.fetch(new Request(`https://try23pass.com.au${path}`));
      assert.equal(res.status, 200, `Expected 200 for ${path}`);
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
      const html = await res.text();
      assert.ok(html.includes('Harbour Conveyancing &amp; Advisory'), `Expected brand on ${path}`);
      if (path === '/') {
        // 23Verify™ and 23Vault™ live as external links in the top suite bar, not in the portal nav
        const suiteBarMatch = html.match(/<nav class="scb-suite-bar"[\s\S]*?<\/nav>/);
        assert.ok(suiteBarMatch, 'Expected top suite bar');
        assert.ok(
          suiteBarMatch[0].includes('href="https://www.23verify.com.au" target="_blank" rel="noopener noreferrer">23Verify™ ↗</a>'),
          'Expected external 23Verify™ link in top suite bar',
        );
        assert.ok(
          suiteBarMatch[0].includes('href="https://www.23vault.com.au" target="_blank" rel="noopener noreferrer">23Vault™ ↗</a>'),
          'Expected external 23Vault™ link in top suite bar',
        );
        const navMatch = html.match(/<nav class="scb-nav"[\s\S]*?<\/nav>/);
        assert.ok(navMatch, 'Expected portal navigation');
        assert.ok(!navMatch[0].includes('/verify-desk'), 'Expected /verify-desk removed from portal nav');
        assert.ok(!navMatch[0].includes('/doc-vault'), 'Expected /doc-vault removed from portal nav');
        assert.ok(!navMatch[0].includes('23Verify'), 'Expected 23Verify™ removed from portal nav');
        assert.ok(!navMatch[0].includes('23Vault'), 'Expected 23Vault™ removed from portal nav');
      }
    }

    for (const removedPath of [
      '/verify-desk',
      '/verify-desk/bsb-verify',
      '/doc-vault',
      '/doc-vault/file-drop',
      '/api/verify-desk/requests',
      '/api/doc-vault/links',
    ]) {
      const removedRes = await app.fetch(new Request(`https://try23pass.com.au${removedPath}`));
      assert.equal(removedRes.status, 404, `Expected 404 for removed route ${removedPath}`);
    }

    const notFoundRes = await app.fetch(new Request('https://try23pass.com.au/unknown-route'));
    assert.equal(notFoundRes.status, 404);

    const actionRes = await app.fetch(
      new Request('https://try23pass.com.au/api/actions/home-loan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
        },
        body: JSON.stringify({
          applicantName: 'Olivia Henderson',
          email: 'olivia@example.com.au',
          loanAmountAud: 850000,
          '23pass_token': 'tok',
        }),
      }),
    );
    assert.equal(actionRes.status, 503);

    const identityNoOrigin = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'document_selfie' }),
      }),
    );
    assert.equal(identityNoOrigin.status, 403);

    const identityUnconf = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
        },
        body: JSON.stringify({ type: 'document_selfie' }),
      }),
    );
    assert.equal(identityUnconf.status, 503);
  });

  it('enforces X-23Pass-Origin-Secret fail-closed on non-/health routes when enabled', async () => {
    const cfg = loadDemoPortalConfig({
      NODE_ENV: 'production',
      PASS23_ENFORCE_ORIGIN_SECRET: 'true',
      PASS23_ORIGIN_SHARED_SECRET: 'origin-lock-secret-test-value',
    });
    const { app } = createDemoPortalApp(cfg);

    assert.equal((await app.fetch(new Request('https://try23pass.com.au/health'))).status, 200);
    assert.equal((await app.fetch(new Request('https://try23pass.com.au/'))).status, 403);
    assert.equal(
      (
        await app.fetch(
          new Request('https://try23pass.com.au/', {
            headers: { 'X-23Pass-Origin-Secret': 'wrong' },
          }),
        )
      ).status,
      403,
    );

    const okRes = await app.fetch(
      new Request('https://try23pass.com.au/', {
        headers: { 'X-23Pass-Origin-Secret': 'origin-lock-secret-test-value' },
      }),
    );
    assert.equal(okRes.status, 200);
    assert.ok((okRes.headers.get('Strict-Transport-Security') ?? '').includes('max-age=31536000'));

    const misconf = createDemoPortalApp(
      loadDemoPortalConfig({
        PASS23_ENFORCE_ORIGIN_SECRET: 'true',
        PASS23_ORIGIN_SHARED_SECRET: '',
      }),
    ).app;
    assert.equal((await misconf.fetch(new Request('https://try23pass.com.au/'))).status, 503);
  });

  it('isolates Identity sessions per HMAC cookie, blocks IDOR, CSRF, oversized bodies, and enforces rate limits', async () => {
    const upstreamCalls: Array<{ url: string; body: Record<string, unknown> | null }> = [];
    const cfg = loadDemoPortalConfig({
      NODE_ENV: 'production',
      PASS23_SITE_KEY: 'pk_test_demo',
      PASS23_SECRET_KEY: 'sk_test_secret_demo_key_1234',
    });
    cfg.fetchImpl = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/v1/policy')) {
        return Response.json({
          version: 1,
          site_key: 'pk_test_demo',
          hostname: 'try23pass.com.au',
          display_name: 'Harbour Conveyancing & Advisory',
          status: 'active',
          mode: 'enforce',
          route_strategy: 'protect_listed',
          protected_routes: [],
          gate_policy: 'foreign_only',
          min_identity_strength: 'standard',
          session_ttl_days: 30,
          block_au_vpns: true,
          allow_verified_bots: true,
          fail_open: false,
          allowed_bot_categories: [],
          bypass_paths: [],
          ip_allowlist: [],
          auth_origin: 'https://auth.23pass.com',
          jwks: { keys: [] },
          au_vpn_asns: [],
          updated_at: new Date().toISOString(),
        });
      }
      const parsedBody =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
      upstreamCalls.push({ url, body: parsedBody });

      if (url.endsWith('/api/v1/identity/sessions')) {
        return Response.json(
          {
            id: 'vs_demo_1',
            type: 'document_selfie',
            status: 'requires_input',
            url: 'https://auth.23pass.com/id/vs_demo_1',
            required_strength: 'standard',
            required_scopes: ['au_human'],
            options: { allowed_countries: ['*'], allow_biometric: true, biometric_only: true },
          },
          { status: 201 },
        );
      }
      if (url.endsWith('/api/v1/identity/sessions/vs_demo_1')) {
        return Response.json({
          id: 'vs_demo_1',
          type: 'document_selfie',
          status: 'verified',
          url: 'https://auth.23pass.com/id/vs_demo_1',
          required_strength: 'standard',
        });
      }
      return new Response('Not found', { status: 404 });
    };

    const { app } = createDemoPortalApp(cfg);

    const homeRes = await app.fetch(new Request('https://try23pass.com.au/'));
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('Set-Cookie'), null);
    assert.match(homeRes.headers.get('Content-Security-Policy') ?? '', /script-src 'self' 'nonce-[A-Za-z0-9_-]+'/);

    const idCreate = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({
          type: 'document_selfie',
          verificationMode: 'biometric_only',
          allowedCountries: ['*'],
          clientReferenceId: 'HCA-FIRB-1',
          expiresInMinutes: 120,
        }),
      }),
    );
    assert.equal(idCreate.status, 201);
    const idCall = upstreamCalls.find((c) => c.url.endsWith('/api/v1/identity/sessions'));
    assert.equal(idCall?.body?.expires_in_minutes, 30);
    assert.equal(idCall?.body?.required_scopes, undefined);
    const setCookie = idCreate.headers.get('Set-Cookie') ?? '';
    assert.ok(setCookie.includes('__Host-demo_sid='));
    const cookieA = setCookie.split(';')[0]!;

    // Explicit valid metadata & display scopes are forwarded verbatim (23Pass enforces org tier server-side)
    const scopedIdCreate = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
          Cookie: cookieA,
        },
        body: JSON.stringify({
          type: 'document_selfie',
          verificationMode: 'biometric_only',
          allowedCountries: ['*'],
          requiredScopes: [
            'identity:document_metadata',
            'location:country',
            'identity:name_display',
          ],
          clientReferenceId: 'HCA-FIRB-META',
        }),
      }),
    );
    assert.equal(scopedIdCreate.status, 201);
    const scopedIdCall = upstreamCalls
      .filter((c) => c.url.endsWith('/api/v1/identity/sessions'))
      .at(-1);
    assert.deepEqual(scopedIdCall?.body?.required_scopes, [
      'identity:document_metadata',
      'location:country',
      'identity:name_display',
    ]);

    assert.equal(
      (
        await app.fetch(
          new Request('https://try23pass.com.au/api/identity/sessions/vs_demo_1', {
            headers: { Cookie: cookieA },
          }),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await app.fetch(
          new Request('https://try23pass.com.au/api/identity/sessions/vs_demo_1', {
            headers: { Cookie: '__Host-demo_sid=00000000000000000000000000000000.tampered' },
          }),
        )
      ).status,
      404,
    );

    const csrfRes = await app.fetch(
      new Request('https://try23pass.com.au/api/demo/reset-session', {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com', 'Sec-Fetch-Site': 'cross-site' },
      }),
    );
    assert.equal(csrfRes.status, 403);

    const hugeBody = await app.fetch(
      new Request('https://try23pass.com.au/api/actions/home-loan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
        },
        body: JSON.stringify({ applicantName: 'A'.repeat(70 * 1024) }),
      }),
    );
    assert.equal(hugeBody.status, 413);

    // Tight per-IP rate limit: 5 creations allowed per 10 min (2 already used above; 3 more succeed, 6th returns 429)
    for (let i = 0; i < 3; i++) {
      const okRateRes = await app.fetch(
        new Request('https://try23pass.com.au/api/identity/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://try23pass.com.au',
            Cookie: cookieA,
          },
          body: JSON.stringify({ type: 'document_selfie' }),
        }),
      );
      assert.equal(okRateRes.status, 201);
    }
    const rateLimitedRes = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          Cookie: cookieA,
        },
        body: JSON.stringify({ type: 'document_selfie' }),
      }),
    );
    assert.equal(rateLimitedRes.status, 429);
  });

  it('forwards full KYC Identity options (scopes, geofencing, HWK, Medicare, freshness, doc types, blind match, DVS) and rejects invalid inputs', async () => {
    const cfg = loadDemoPortalConfig({
      PASS23_DEMO_HOSTNAME: 'try23pass.com.au',
      PASS23_IDENTITY_API_KEY: 'sk_test_identity_demo_key_1234',
      PASS23_COOKIE_SECRET: 'b'.repeat(64),
    });

    const capturedPayloads: Array<Record<string, unknown>> = [];
    cfg.fetchImpl = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/v1/identity/sessions') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        capturedPayloads.push(parsed);
        return Response.json(
          {
            id: 'ids_full_opts_1',
            type: parsed.type ?? 'document_selfie',
            status: 'requires_input',
            url: 'https://auth.23pass.com/id/ids_full_opts_1#client_secret=test',
            required_strength: parsed.required_strength ?? 'standard',
            required_scopes: parsed.required_scopes ?? ['au_human'],
          },
          { status: 201 },
        );
      }
      return new Response('Not found', { status: 404 });
    };

    const { app } = createDemoPortalApp(cfg);

    // 1. Rendered /identity page exposes all KYC options without inline CSP-violating handlers
    const identityPageRes = await app.fetch(new Request('https://try23pass.com.au/identity'));
    assert.equal(identityPageRes.status, 200);
    const identityHtml = await identityPageRes.text();
    assert.match(identityHtml, /identity:document_metadata/);
    assert.match(identityHtml, /identity:country/);
    assert.match(identityHtml, /location:country/);
    assert.match(identityHtml, /allowed_physical_countries/);
    assert.match(identityHtml, /require_hardware_key/);
    assert.match(identityHtml, /require_medicare/);
    assert.match(identityHtml, /max_id_age_days/);
    assert.match(identityHtml, /allowed_document_types/);
    assert.match(identityHtml, /identity:name_display/);
    assert.match(identityHtml, /identity:au_document_dvs/);
    assert.match(identityHtml, /Data Minimization &amp; Privacy Firewall Pipeline/);
    assert.match(identityHtml, /scb-pipe-grid/);
    assert.match(identityHtml, /data-pipe-gate="zero"/);
    assert.match(identityHtml, /data-ps-level="0"/);
    assert.match(identityHtml, /id="scb-adv-toggle"[^>]*aria-expanded="false"/);
    assert.match(identityHtml, /id="scb-adv-body"[^>]*hidden/);
    assert.match(identityHtml, /Verified Privately Inside 23Pass/);
    assert.match(identityHtml, /Disclosed to Your App/);
    assert.match(identityHtml, /id="scb-id-copy-json"/);
    assert.match(identityHtml, /scb-io-workspace/);
    assert.match(identityHtml, /scb-io-panel-input/);
    assert.match(identityHtml, /scb-io-panel-output/);
    assert.match(identityHtml, /Input · POST Request/);
    assert.match(identityHtml, /id="scb-io-action-box"/);
    assert.match(identityHtml, /id="scb-io-output-body"/);
    assert.match(identityHtml, /id="scb-io-copy-output"/);
    assert.match(identityHtml, /data-io-out-view="summary"/);
    assert.match(identityHtml, /data-io-out-view="json"/);
    assert.doesNotMatch(identityHtml, /\sonclick=|\sonchange=/i);

    // 2. Full valid payload forwards every supported 23Pass Identity option cleanly
    const fullRes = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({
          type: 'document_selfie',
          verificationMode: 'standard',
          allowedCountries: ['AU', 'NZ'],
          allowedPhysicalCountries: ['AU'],
          requireHardwareKey: true,
          requireMedicare: true,
          allowReturningPasskey: false,
          maxIdAgeDays: 90,
          allowedDocumentTypes: ['au_driver_licence', 'au_passport'],
          requiredScopes: [
            'identity:document_metadata',
            'identity:country',
            'location:country',
            'au_state:NSW',
            'country:AU',
            'identity:au_document_dvs',
          ],
          emailLock: 'custom_domains',
          emailDomains: ['harbour.com.au', '*.harbour.com.au'],
          emailMaxAgeDays: 45,
          expectedFullName: 'Jane Elizabeth Citizen',
          expectedBirthYm: '1990-05',
          expectedEmail: 'jane@harbour.com.au',
          expectedBsb: '062-000',
          expectedAccountNumber: '10482911',
          expectedPairwiseSub: 'p23id_8c887395e3c2435069771c7eb438',
          disclosedClaimsTtlMinutes: 30,
          dvsConsentPurpose: 'ARNECC property VOI and AML/CTF CDD',
          clientReferenceId: 'HCA-FULL-2026',
        }),
      }),
    );
    assert.equal(fullRes.status, 201);
    const up = capturedPayloads[0]!;
    assert.deepEqual(up.allowed_countries, ['AU', 'NZ']);
    assert.deepEqual(up.allowed_physical_countries, ['AU']);
    assert.equal(up.require_hardware_key, true);
    assert.equal(up.require_medicare, true);
    assert.equal(up.max_id_age_days, 90);
    assert.deepEqual(up.options, {
      allow_returning_passkey: false,
      allowed_document_types: ['au_driver_licence', 'au_passport'],
    });
    assert.deepEqual(up.required_scopes, [
      'identity:document_metadata',
      'identity:country',
      'location:country',
      'au_state:NSW',
      'country:AU',
      'identity:au_document_dvs',
    ]);
    assert.deepEqual(up.email_filter, {
      mode: 'trusted_domains',
      allowed_domains: ['harbour.com.au', '*.harbour.com.au'],
      allowed_emails: [],
      max_age_days: 45,
    });
    assert.equal(up.expected_full_name, 'Jane Elizabeth Citizen');
    assert.equal(up.expected_birth_ym, '1990-05');
    assert.equal(up.expected_email, 'jane@harbour.com.au');
    assert.equal(up.expected_bsb, '062-000');
    assert.equal(up.expected_account_number, '10482911');
    assert.equal(up.expected_pairwise_sub, 'p23id_8c887395e3c2435069771c7eb438');
    assert.equal(up.disclosed_claims_ttl_minutes, 30);
    assert.deepEqual(up.dvs_consent, { purpose: 'ARNECC property VOI and AML/CTF CDD' });

    // 3. Invalid scope, URL in name, malformed pairwise subject, and partial BSB are rejected 400
    const badScope = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({
          type: 'document_selfie',
          requiredScopes: ['not:a_real_scope'],
        }),
      }),
    );
    assert.equal(badScope.status, 400);

    const urlInName = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({
          type: 'document_selfie',
          expectedFullName: 'Visit https://evil.example',
        }),
      }),
    );
    assert.equal(urlInName.status, 400);

    const partialBank = await app.fetch(
      new Request('https://try23pass.com.au/api/identity/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://try23pass.com.au',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({
          type: 'document_selfie',
          expectedBsb: '062-000',
        }),
      }),
    );
    assert.equal(partialBank.status, 400);
  });

  it('escapes HTML safely', () => {
    assert.equal(
      escapeHtml('<script>alert("xss")</script>'),
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;',
    );
  });
});
