import { serve } from '@hono/node-server';
import { createDemoAuthdApp } from './app.js';
import { loadDemoAuthdConfig } from './config.js';

async function main() {
  const config = loadDemoAuthdConfig(process.env);
  const { app } = createDemoAuthdApp(config);

  const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () => {
    console.log(
      `[demo-authd-upstream] OpsDeck AU (zero-SDK upstream) listening on http://${config.host}:${config.port} (hostname=${config.hostname}, standby=${config.sidecarStandby})`,
    );
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await Promise.race([
      new Promise<void>((resolve) => server.close(() => resolve())),
      new Promise<void>((resolve) => setTimeout(resolve, 8_000)),
    ]);
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((err) => {
  console.error('[demo-authd-upstream] Fatal startup error:', err);
  process.exit(1);
});
