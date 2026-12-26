import { serve } from '@hono/node-server';
import { createPlaygroundOidcApp } from './app.js';
import { loadPlaygroundOidcConfig, resolvePlaygroundPublicOrigin } from './config.js';

async function main() {
  const config = loadPlaygroundOidcConfig(process.env);
  const { app } = createPlaygroundOidcApp(config);
  const publicOrigin = resolvePlaygroundPublicOrigin(
    config.hostname,
    config.allowInsecureLocalCookie,
  );

  const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    console.log(`[23Pass OIDC Playground] Listening on http://0.0.0.0:${info.port}`);
    console.log(`  Public Origin:  ${publicOrigin}`);
    console.log(`  Redirect URI:   ${publicOrigin}/callback`);
    console.log(`  OIDC Issuer:    ${config.authOrigin}`);
    console.log(`  Default Client: ${config.defaultClientId || '(BYO Client ID mode)'}`);
    console.log(
      `  Cloud Run:      ${config.runtime.serviceName} (${config.runtime.region}, scale-to-zero)`,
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
  console.error('Failed to start 23Pass OIDC Playground:', err);
  process.exit(1);
});
