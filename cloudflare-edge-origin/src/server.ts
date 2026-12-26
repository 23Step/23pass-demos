import { serve } from '@hono/node-server';
import { createDemoCloudflareOriginApp } from './app.js';
import { loadOriginConfig } from './config.js';

const config = loadOriginConfig();
const app = createDemoCloudflareOriginApp(config);

serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: '0.0.0.0',
  },
  (info) => {
    console.log(
      JSON.stringify({
        severity: 'INFO',
        event: 'demo_cloudflare_origin_started',
        service: config.runtime.serviceName,
        port: info.port,
        hostname: config.hostname,
        region: config.runtime.region,
        origin_secret_enforced: config.enforceOriginSecret,
        sdk_packages: 0,
      }),
    );
  },
);
