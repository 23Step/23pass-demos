import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import { createDemoAuthdApp, verifyOriginSecretConstantTime } from './app.js';
import { loadDemoAuthdConfig, parseProxyIdentityHeaders } from './config.js';
import { buildProxyConfigSnippets } from './proxy-configs.js';
import { escapeHtml } from './views/layout.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('@23pass/demo-authd unit tests (zero-SDK upstream)', () => {
  it('has strictly ZERO @23pass/* package dependencies in package.json', () => {
    const pkgRaw = fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const depNames = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    assert.equal(depNames.some((d) => d.startsWith('@23pass/')), false);
  });

  it('loads production Cloud Run defaults cleanly', () => {
    const cfg = loadDemoAuthdConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'pass23-demo-authd',
      K_REVISION: 'pass23-demo-authd-00001',
      CLOUD_RUN_REGION: 'australia-southeast1',
    });

    assert.equal(cfg.port, 8081);
    assert.equal(cfg.host, '127.0.0.1');
    assert.equal(cfg.hostname, 'authd.try23pass.com.au');
    assert.equal(cfg.authOrigin, 'https://auth.23pass.com');
    assert.equal(cfg.sdkDemoOrigin, 'https://try23pass.com.au');
    assert.equal(cfg.sidecarStandby, false);
    assert.equal(cfg.allowInsecureLocalCookie, false);
    assert.equal(cfg.runtime.scaleToZero, true);
    assert.equal(cfg.runtime.serviceName, 'pass23-demo-authd');

    const devCfg = loadDemoAuthdConfig({
      PASS23_DEMO_AUTHD_HOSTNAME: 'dev-authd.try23pass.com.au',
      PASS23_AUTH_ORIGIN: 'https://dev-auth.23pass.com',
    });
    assert.equal(devCfg.sdkDemoOrigin, 'https://dev.try23pass.com.au');
    assert.equal(devCfg.cloudflareDemoOrigin, 'https://dev-cloudflare.try23pass.com.au');
    assert.equal(devCfg.ssoDemoOrigin, 'https://dev-sso.try23pass.com.au');
    assert.equal(devCfg.loginDemoOrigin, 'https://dev-login.try23pass.com.au');
    assert.equal(devCfg.playgroundOidcOrigin, 'https://dev-oidc.try23pass.com.au');
  });

  it('parses authoritative X-23Pass-* headers injected by NGINX', () => {
    const parsed = parseProxyIdentityHeaders(
      new Headers({
        'X-23Pass-Verified': '1',
        'X-23Pass-Decision': 'verified_cookie',
        'X-23Pass-User-Id': 'usr_sre_au_123456',
        'X-23Pass-Lane': 'passkey',
        'X-23Pass-Strength': 'strong',
        'X-23Pass-Hardware-Key': '1',
        'X-23Pass-Country': 'AU',
        'X-23Pass-Route': '/bastion/*',
        'X-23Pass-Break-Glass': 'BG-991',
        'X-23Pass-Break-Glass-Code': 'SPOOFED-LEGACY-HEADER',
        'X-23Pass-Proxy-Engine': 'nginx+23pass-authd',
      }),
    );

    assert.equal(parsed.verified, true);
    assert.equal(parsed.decision, 'verified_cookie');
    assert.equal(parsed.userId, 'usr_sre_au_123456');
    assert.equal(parsed.strength, 'strong');
    assert.equal(parsed.hardwareKey, true);
    assert.equal(parsed.country, 'AU');
    assert.equal(parsed.breakGlassCode, 'BG-991');
    assert.equal(parsed.proxyEngine, 'nginx+23pass-authd');
  });

  it('renders all DevOps suite pages with strict security headers and zero external scripts', async () => {
    const mockFetch: typeof fetch = async () =>
      Response.json({ ok: true, service: '23pass-authd', policy_synced: true });
    const cfg = loadDemoAuthdConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'pass23-demo-authd',
    });
    cfg.fetchImpl = mockFetch;
    const { app } = createDemoAuthdApp(cfg);

    const healthRes = await app.fetch(new Request('https://authd.try23pass.com.au/health'));
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      zero_sdk_upstream: boolean;
      sidecar: { reachable: boolean; policySynced: boolean };
    };
    assert.equal(health.ok, true);
    assert.equal(health.zero_sdk_upstream, true);
    assert.equal(health.sidecar.reachable, true);
    assert.equal(health.sidecar.policySynced, true);

    for (const p of [
      '/',
      '/grafana/cluster',
      '/jenkins/pipelines',
      '/pgadmin/console',
      '/bastion/access',
      '/inspector',
      '/api-lab',
      '/setup',
    ]) {
      const res = await app.fetch(
        new Request(`https://authd.try23pass.com.au${p}`, {
          headers: {
            'X-23Pass-Decision': 'verified_cookie',
            'X-23Pass-Verified': '1',
            'X-23Pass-Country': 'AU',
            'X-23Pass-Strength': 'strong',
            'X-23Pass-User-Id': 'usr_au_sre_demo01',
            'X-23Pass-Proxy-Engine': 'nginx+23pass-authd',
          },
        }),
      );
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
      assert.equal(res.headers.get('X-23Pass-Upstream-SDK'), 'none');
      const csp = res.headers.get('Content-Security-Policy') ?? '';
      assert.match(String(csp ?? ''), /script-src 'self' 'nonce-[A-Za-z0-9_-]+'/);
      assertNotContains(csp, "script-src 'self' 'unsafe-inline'");
      const html = await res.text();
      assertContains(html, 'OpsDeck AU');
      assert.doesNotMatch(String(html ?? ''), /<script[^>]+src=/i);
    }

    // Convenience redirects for tool roots
    assert.equal((await app.fetch(new Request('https://authd.try23pass.com.au/grafana'))).headers.get('Location'), '/grafana/cluster');
    assert.equal((await app.fetch(new Request('https://authd.try23pass.com.au/jenkins'))).headers.get('Location'), '/jenkins/pipelines');
    assert.equal((await app.fetch(new Request('https://authd.try23pass.com.au/pgadmin'))).headers.get('Location'), '/pgadmin/console');
    assert.equal((await app.fetch(new Request('https://authd.try23pass.com.au/bastion'))).headers.get('Location'), '/bastion/access');
  });

  it('enforces same-origin CSRF guard on browser POSTs, isolates demo sessions, and clears 23Pass cookies on reset', async () => {
    const cfg = loadDemoAuthdConfig({ PASS23_SIDECAR_STANDBY: 'true' });
    const { app } = createDemoAuthdApp(cfg);

    // Cross-origin POST without Bearer/X-23Pass-Token is rejected (403)
    const crossOrigin = await app.fetch(
      new Request('https://authd.try23pass.com.au/api/jenkins/trigger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
          'Sec-Fetch-Site': 'cross-site',
        },
        body: JSON.stringify({ jobId: 'au-ingress-edge' }),
      }),
    );
    assert.equal(crossOrigin.status, 403);

    // Non-browser X-23Pass-Token API POST bypasses browser CSRF check
    const apiTokenPost = await app.fetch(
      new Request('https://authd.try23pass.com.au/api/jenkins/trigger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-23Pass-Token': 'v2pqc.sample',
          'X-23Pass-User-Id': 'usr_ci_runner_01',
          'X-23Pass-Strength': 'standard',
        },
        body: JSON.stringify({ jobId: 'au-ingress-edge' }),
      }),
    );
    assert.equal(apiTokenPost.status, 200);
    const body = (await apiTokenPost.json()) as { ok: boolean; build: { lastBuildNumber: number } };
    assert.equal(body.ok, true);
    assert.equal(body.build.lastBuildNumber, 419);

    // Separate visitor session still sees untouched initial build count (418)
    const freshHtml = await (
      await app.fetch(new Request('https://authd.try23pass.com.au/jenkins/pipelines'))
    ).text();
    assertContains(freshHtml, '#418');

    // Reset session clears both prod & dev 23Pass cookies
    const resetRes = await app.fetch(
      new Request('https://authd.try23pass.com.au/api/demo/reset-session', {
        method: 'POST',
        headers: { Origin: 'https://authd.try23pass.com.au' },
      }),
    );
    assert.equal(resetRes.status, 200);
    const cookies = resetRes.headers.getSetCookie().join(' | ');
    assertContains(cookies, '__Host-23pass_session=;');
    assertContains(cookies, '23pass_session=;');

    assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  });

  it('hardens session cookies (HMAC-signed, no GET allocation), sidecar caching, whoami masking, NGINX templates, and 6-demo cross-links', async () => {
    let sidecarProbeCount = 0;
    const cfg = loadDemoAuthdConfig({
      NODE_ENV: 'production',
      K_SERVICE: 'pass23-demo-authd',
    });
    cfg.fetchImpl = async () => {
      sidecarProbeCount += 1;
      return Response.json({ ok: true, service: '23pass-authd', policy_synced: true });
    };
    const { app } = createDemoAuthdApp(cfg);

    // Anonymous GET emits zero Set-Cookie, includes COOP & Permissions-Policy, and links all 6 demos
    const homeRes = await app.fetch(new Request('https://authd.try23pass.com.au/'));
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('Set-Cookie'), null);
    assert.equal(homeRes.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
    assertContains(homeRes.headers.get('Permissions-Policy'), 'camera=()');
    const html = await homeRes.text();
    assertContains(html, 'aria-label="23Pass live demos"');
    assertContains(html, 'https://try23pass.com.au');
    assertContains(html, 'https://cloudflare.try23pass.com.au');
    assertContains(html, 'https://sso.try23pass.com.au');
    assertContains(html, 'https://login.try23pass.com.au');
    assertContains(html, 'https://oidc.try23pass.com.au');

    // /robots.txt & trimmed /health
    const robots = await app.fetch(new Request('https://authd.try23pass.com.au/robots.txt'));
    assert.equal(robots.status, 200);
    const healthJson = (await (
      await app.fetch(new Request('https://authd.try23pass.com.au/health'))
    ).json()) as Record<string, unknown>;
    assert.equal(healthJson.revision, undefined);
    assert.equal(healthJson.started_at, undefined);

    // /api/ops/sidecar-status respects 2s cache and omits internal 127.0.0.1 loopback URL
    const s1 = await app.fetch(new Request('https://authd.try23pass.com.au/api/ops/sidecar-status'));
    const s2 = await app.fetch(new Request('https://authd.try23pass.com.au/api/ops/sidecar-status'));
    assert.equal(s1.status, 200);
    assert.equal(s2.status, 200);
    const s1Json = (await s1.json()) as Record<string, unknown>;
    assert.equal(s1Json.sidecar_url, undefined);
    assert.equal(sidecarProbeCount, 1);

    // /api/ops/whoami masks non-empty X-23Pass-User-Id and X-23Pass-Break-Glass
    const whoamiRes = await app.fetch(
      new Request('https://authd.try23pass.com.au/api/ops/whoami', {
        headers: {
          'X-23Pass-Verified': '1',
          'X-23Pass-User-Id': 'usr_sensitive_full_identifier_9999',
          'X-23Pass-Break-Glass': 'BG-SECRET-1234',
        },
      }),
    );
    const whoami = (await whoamiRes.json()) as {
      proxy_headers: Record<string, string>;
      parsed_identity: { user_id: string | null; break_glass_code: string | null };
    };
    assert.notEqual(whoami.proxy_headers['X-23Pass-User-Id'], 'usr_sensitive_full_identifier_9999');
    assertContains(whoami.proxy_headers['X-23Pass-User-Id'], '…');
    assert.notEqual(whoami.proxy_headers['X-23Pass-Break-Glass'], 'BG-SECRET-1234');
    assertContains(whoami.proxy_headers['X-23Pass-Break-Glass'], '…');
    assertContains(whoami.parsed_identity.user_id, '…');
    assertContains(whoami.parsed_identity.break_glass_code, '…');

    // Mutating POST mints HMAC-signed __Host-authd_demo_sid cookie; unsigned 32-hex cookie is ignored
    const triggerRes = await app.fetch(
      new Request('https://authd.try23pass.com.au/api/jenkins/trigger', {
        method: 'POST',
        headers: {
          Origin: 'https://authd.try23pass.com.au',
          Cookie: '__Host-authd_demo_sid=0123456789abcdef0123456789abcdef',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jobId: 'au-ingress-edge' }),
      }),
    );
    assert.equal(triggerRes.status, 200);
    const setCookie = triggerRes.headers.get('Set-Cookie') ?? '';
    assert.match(String(setCookie ?? ''), /__Host-authd_demo_sid=[a-f0-9]{32}\.[A-Za-z0-9_-]{32,64}/);

    // NGINX templates enforce 64k body cap, hostname pinning, and standby fail-closed
    const nginxTpl = fs.readFileSync(path.resolve(__dirname, '../nginx/nginx.conf.template'), 'utf-8');
    const standbyTpl = fs.readFileSync(
      path.resolve(__dirname, '../nginx/nginx.standby.conf.template'),
      'utf-8',
    );
    assertContains(nginxTpl, 'client_max_body_size 64k;');
    assertContains(nginxTpl, '__ORIGIN_SECRET_GUARD__');
    assertContains(nginxTpl, 'location @pass23_origin_forbidden');
    assertContains(nginxTpl, 'location @pass23_origin_misconfigured');
    assertContains(nginxTpl, 'proxy_set_header X-23Pass-Origin-Secret "";');
    assertContains(standbyTpl, 'location @pass23_origin_forbidden');
    assertContains(standbyTpl, 'location @pass23_origin_misconfigured');
    assertContains(standbyTpl, 'proxy_set_header X-23Pass-Country "XX";');
    assertContains(standbyTpl, 'return 503');
    assertNotContains(standbyTpl, '$http_cf_ipcountry');

    // Regression guard: NGINX rejects `default_type` inside `if (...)` blocks at startup
    const entrypoint = fs.readFileSync(path.resolve(__dirname, '../entrypoint.sh'), 'utf-8');
    assertContains(entrypoint, '@pass23_origin_forbidden');
    assertContains(entrypoint, '@pass23_origin_misconfigured');
    assertNotContains(entrypoint, 'default_type');
    assertContains(entrypoint, '-u PASS23_ORIGIN_SHARED_SECRET -u PASS23_ENFORCE_ORIGIN_SECRET');
  });

  it('aligns canonical X-23Pass-Break-Glass headers, strips legacy Break-Glass-Code, and emits all 4 NGINX Set-Cookie headers (HIGH-10, MED-12)', () => {
    const nginxTpl = fs.readFileSync(path.resolve(__dirname, '../nginx/nginx.conf.template'), 'utf-8');
    const standbyTpl = fs.readFileSync(
      path.resolve(__dirname, '../nginx/nginx.standby.conf.template'),
      'utf-8',
    );
    const snippets = buildProxyConfigSnippets(loadDemoAuthdConfig({}));
    const nginxSnippet = snippets.find((s) => s.id === 'nginx')?.code ?? '';
    const traefikSnippet = snippets.find((s) => s.id === 'traefik')?.code ?? '';
    const caddySnippet = snippets.find((s) => s.id === 'caddy')?.code ?? '';

    for (const cfgText of [nginxTpl, nginxSnippet]) {
      // HIGH-10: canonical break-glass capture & forward + explicit strip of legacy header
      assertContains(cfgText, '$upstream_http_x_23pass_break_glass;');
      assertNotContains(cfgText, '$upstream_http_x_23pass_break_glass_code');
      assert.match(String(cfgText ?? ''), /proxy_set_header\s+X-23Pass-Break-Glass\s+\$p23_break_glass;/);
      assert.match(String(cfgText ?? ''), /proxy_set_header\s+X-23Pass-Break-Glass-Code\s+"";/);

      // MED-12: dedicated single-value cookie headers captured and emitted across /, @pass23_challenge, @pass23_forbidden
      assertNotContains(cfgText, '$upstream_http_set_cookie');
      assertContains(cfgText, '$upstream_http_x_23pass_set_cookie_state;');
      assertContains(cfgText, '$upstream_http_x_23pass_clear_cookie_prod;');
      assertContains(cfgText, '$upstream_http_x_23pass_clear_cookie_dev;');
      assertContains(cfgText, '$upstream_http_x_23pass_set_cookie_session;');

      assert.equal((cfgText.match(/add_header Set-Cookie \$p23_cookie_state always;/g) ?? []).length, 3);
      assert.equal((cfgText.match(/add_header Set-Cookie \$p23_clear_prod always;/g) ?? []).length, 3);
      assert.equal((cfgText.match(/add_header Set-Cookie \$p23_clear_dev always;/g) ?? []).length, 3);
      assert.equal((cfgText.match(/add_header Set-Cookie \$p23_cookie_session always;/g) ?? []).length, 3);
    }

    // Standby template strips both canonical and legacy break-glass headers
    assertContains(standbyTpl, 'proxy_set_header X-23Pass-Break-Glass "";');
    assertContains(standbyTpl, 'proxy_set_header X-23Pass-Break-Glass-Code "";');

    // Traefik & Caddy snippets use canonical X-23Pass-Break-Glass and include monitor/fail-open headers
    for (const snippet of [traefikSnippet, caddySnippet]) {
      assertContains(snippet, 'X-23Pass-Break-Glass');
      assertNotContains(snippet, 'X-23Pass-Break-Glass-Code');
      assertContains(snippet, 'X-23Pass-Monitor-Would-Gate');
      assertContains(snippet, 'X-23Pass-Fail-Open');
      assertContains(snippet, 'X-23Pass-Fail-Open-Reason');
    }

    // Spoofed legacy header alone is ignored by parseProxyIdentityHeaders
    const ignoredLegacy = parseProxyIdentityHeaders(
      new Headers({ 'X-23Pass-Break-Glass-Code': 'BG-SPOOF' }),
    );
    assert.equal(ignoredLegacy.breakGlassCode, '');
  });

  it('supports constant-time SHA-256 origin secret verification when enabled directly (INFO-06)', async () => {
    assert.equal(verifyOriginSecretConstantTime('secret-abc', 'secret-abc'), true);
    assert.equal(verifyOriginSecretConstantTime('secret-abc', 'secret-abd'), false);
    assert.equal(verifyOriginSecretConstantTime('', ''), false);

    // Fails closed (503) if enforced with empty secret
    const misconfiguredCfg = loadDemoAuthdConfig({
      PASS23_ENFORCE_ORIGIN_SECRET: 'true',
      PASS23_ORIGIN_SHARED_SECRET: '',
    });
    const { app: misconfiguredApp } = createDemoAuthdApp(misconfiguredCfg);
    assert.equal((await misconfiguredApp.fetch(new Request('https://authd.try23pass.com.au/'))).status, 503);
    assert.equal((await misconfiguredApp.fetch(new Request('https://authd.try23pass.com.au/health'))).status, 200);

    // Enforces constant-time match (403 on missing/wrong, 200 on exact secret)
    const enforcedCfg = loadDemoAuthdConfig({
      PASS23_ORIGIN_SHARED_SECRET: 'demo-authd-origin-secret-0123456789',
    });
    assert.equal(enforcedCfg.enforceOriginSecret, true);
    const { app: enforcedApp } = createDemoAuthdApp(enforcedCfg);
    assert.equal((await enforcedApp.fetch(new Request('https://authd.try23pass.com.au/'))).status, 403);
    assert.equal((
        await enforcedApp.fetch(
          new Request('https://authd.try23pass.com.au/', {
            headers: { 'X-23Pass-Origin-Secret': 'wrong-secret' },
          }),
        )
      ).status, 403);
    assert.equal((
        await enforcedApp.fetch(
          new Request('https://authd.try23pass.com.au/', {
            headers: { 'X-23Pass-Origin-Secret': 'demo-authd-origin-secret-0123456789' },
          }),
        )
      ).status, 200);
  });
});
