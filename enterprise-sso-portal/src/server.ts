import { serve } from '@hono/node-server';
import { createDemoEnterpriseSsoApp } from './app.js';
import { loadDemoEnterpriseSsoConfig } from './config.js';

async function main() {
  const config = loadDemoEnterpriseSsoConfig(process.env);
  const { app, warmDiscovery } = createDemoEnterpriseSsoApp(config);

  const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    console.log(`[Meridian Australia · 23Pass Enterprise SSO Demo] Listening on http://0.0.0.0:${info.port}`);
    console.log(`  Hostname:      https://${config.hostname}`);
    console.log(`  Auth Origin:   ${config.authOrigin}`);
    console.log(`  App Origin:    ${config.appOrigin}`);
    console.log(`  OIDC Client:   ${config.oidcClientId || '(not configured yet)'}`);
    console.log(`  EAM Client:    ${config.eamClientId || '(optional — PKCE form_post fallback)'}`);
    console.log(`  Cloud Run:     ${config.runtime.serviceName} (${config.runtime.region}, scale-to-zero)`);
  });

  void warmDiscovery().then((disc) => {
    console.log(
      `  Discovery:     ${disc.ok ? `OK (${disc.jwksKeyCount} RS256 key(s), ${disc.latencyMs} ms)` : `deferred (${disc.error ?? 'unreachable'})`}`,
    );
  });

  const shutdown = () => {
    server.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start Meridian Australia 23Pass Enterprise SSO Demo:', err);
  process.exit(1);
});
