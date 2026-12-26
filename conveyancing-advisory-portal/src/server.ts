import { serve } from '@hono/node-server';
import { createDemoPortalApp } from './app.js';
import { loadDemoPortalConfig } from './config.js';

async function main() {
  const config = loadDemoPortalConfig(process.env);
  const { app, warmSyncPolicy } = createDemoPortalApp(config);

  const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    console.log(`[Harbour Conveyancing & Advisory · 23Pass Demo] Listening on http://0.0.0.0:${info.port}`);
    console.log(`  Hostname:        https://${config.hostname}`);
    console.log(`  Auth Origin:     ${config.authOrigin}`);
    console.log(`  Identity Origin: ${config.identityOrigin}`);
    console.log(`  Verify Origin:   ${config.verifyOrigin}`);
    console.log(`  Vault Origin:    ${config.vaultOrigin}`);
    console.log(`  Site Key:        ${config.siteKey || '(not configured yet)'}`);
    console.log(`  Geo Provider:    ${config.trustedGeoProvider}`);
    console.log(`  Runtime:         ${config.runtime.serviceName} (${config.runtime.region})`);
  });

  // Warm-sync Route Guard policy & JWKS immediately after cold start without blocking port listen
  if (config.isConfigured) {
    void warmSyncPolicy().then((summary) => {
      console.log(
        `  Policy Sync:     ${summary.synced ? `OK (${summary.protectedRoutesCount} routes, mode=${summary.mode}, geo=${summary.geoLookupEnabled})` : 'deferred (will retry on first request)'}`,
      );
    });
  }

  const shutdown = () => {
    server.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start Harbour Conveyancing & Advisory 23Pass Demo:', err);
  process.exit(1);
});
