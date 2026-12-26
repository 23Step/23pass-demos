import type { DemoCloudflareOriginConfig } from './config.js';

export interface CloudflareConfigSnippet {
  id: 'worker-proxy' | 'wrangler' | 'pages' | 'hono-worker' | 'origin-lock';
  label: string;
  badge: string;
  filename: string;
  summary: string;
  code: string;
}

export function buildCloudflareConfigSnippets(
  config: DemoCloudflareOriginConfig,
): readonly CloudflareConfigSnippet[] {
  const host = config.hostname;
  const authOrigin = config.authOrigin;

  return [
    {
      id: 'worker-proxy',
      label: 'Cloudflare Worker Proxy',
      badge: 'Live on this Demo',
      filename: 'src/index.ts',
      summary:
        'Customer-owned Cloudflare Worker using createCloudflareWorkerHandler from @23pass/node. Reads native request.cf (country, ASN, verifiedBotCategory) in <0.1 ms, syncs policy in the background via ctx.waitUntil(), strips spoofed client X-23Pass-* headers, injects verified identity + origin shared secret headers, and streams allowed traffic to your unmodified origin.',
      code: `import { createCloudflareWorkerHandler, PASS23_HEADERS } from '@23pass/node';

// Generate Env types automatically via \`npx wrangler types\` (never hand-write bindings)
const guardedWorker = createCloudflareWorkerHandler<Env>({
  config: (env) => ({
    siteKey: env.PASS23_SITE_KEY,
    secretKey: env.PASS23_SECRET_KEY,
    authOrigin: env.PASS23_AUTH_ORIGIN ?? '${authOrigin}',
    trustedGeoProvider: 'cloudflare', // reads native request.cf.country, request.cf.asn & bots
    failOpen: true,
  }),
  async onAllow(request, env, _ctx, pass23) {
    const incomingUrl = new URL(request.url);
    const upstreamUrl = new URL(env.UPSTREAM_ORIGIN);
    upstreamUrl.pathname = incomingUrl.pathname;
    upstreamUrl.search = incomingUrl.search;

    // 1. Strip EVERY client-sent X-23Pass-* header so visitors can NEVER spoof identity
    const headers = new Headers(request.headers);
    for (const key of [...headers.keys()]) {
      if (key.toLowerCase().startsWith('x-23pass-')) headers.delete(key);
    }

    // 2. Rewrite Host for Cloud Run / origin and authenticate edge-proxied traffic
    headers.set('Host', upstreamUrl.host);
    headers.set('X-Forwarded-Host', incomingUrl.host);
    headers.set('X-Forwarded-Proto', incomingUrl.protocol.replace(/:$/, ''));
    if (env.ORIGIN_SHARED_SECRET) {
      headers.set('X-23Pass-Origin-Secret', env.ORIGIN_SHARED_SECRET);
    }

    // 3. Inject ONLY verified 23Pass context headers for your zero-SDK origin
    headers.set(PASS23_HEADERS.VERIFIED, pass23.verified ? '1' : '0');
    headers.set(PASS23_HEADERS.DECISION, pass23.decision);
    headers.set(PASS23_HEADERS.COUNTRY, pass23.country);
    headers.set(PASS23_HEADERS.ROUTE, pass23.route);
    if (pass23.userId) headers.set(PASS23_HEADERS.USER_ID, pass23.userId);
    if (pass23.lane) headers.set(PASS23_HEADERS.LANE, pass23.lane);
    if (pass23.strength) headers.set(PASS23_HEADERS.STRENGTH, pass23.strength);

    // 4. Stream request & response bodies directly (zero buffering)
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    return fetch(upstreamUrl.toString(), {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
  },
});

export default guardedWorker satisfies ExportedHandler<Env>;`,
    },
    {
      id: 'wrangler',
      label: 'wrangler.jsonc + Secrets',
      badge: 'Zero nodejs_compat',
      filename: 'wrangler.jsonc',
      summary:
        'Pure Web Crypto & Web Fetch — zero Node.js compatibility flags required. Custom Domains automatically provision proxied DNS + free edge TLS on your Cloudflare zone, and Workers Logs + Traces are enabled for production observability.',
      code: `{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "pass23-demo-cloudflare",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-20",
  "workers_dev": false,
  "observability": {
    "enabled": true,
    "head_sampling_rate": 1,
    "traces": {
      "enabled": true,
      "head_sampling_rate": 0.25
    }
  },
  "vars": {
    "DEMO_HOSTNAME": "${host}",
    "PASS23_SITE_KEY": "pk_live_YOUR_SITE_KEY",
    "PASS23_AUTH_ORIGIN": "${authOrigin}",
    "UPSTREAM_ORIGIN": "https://your-origin.australia-southeast1.run.app"
  },
  "routes": [
    { "pattern": "${host}", "custom_domain": true }
  ]
}

// Store secrets strictly via Wrangler Secrets (NEVER commit secrets to wrangler.jsonc):
//   npx wrangler secret put PASS23_SECRET_KEY
//   npx wrangler secret put ORIGIN_SHARED_SECRET
// Generate strongly typed Env definitions:
//   npx wrangler types
// Deploy directly to your custom domain:
//   npx wrangler deploy`,
    },
    {
      id: 'pages',
      label: 'Cloudflare Pages',
      badge: 'functions/_middleware.ts',
      filename: 'functions/_middleware.ts',
      summary:
        'Drop-in middleware for Cloudflare Pages sites (Astro, Next.js, Remix, SvelteKit, React/Vue SPAs, or static sites). Populates context.data.pass23 and refreshes policy asynchronously via context.waitUntil().',
      code: `import { createCloudflarePagesMiddleware } from '@23pass/node';

interface Env {
  PASS23_SITE_KEY: string;     // Pages environment variable (public)
  PASS23_SECRET_KEY: string;   // Pages encrypted secret
  PASS23_AUTH_ORIGIN?: string; // ${authOrigin}
}

export const onRequest = createCloudflarePagesMiddleware<Env>((env) => ({
  siteKey: env.PASS23_SITE_KEY,
  secretKey: env.PASS23_SECRET_KEY,
  authOrigin: env.PASS23_AUTH_ORIGIN ?? '${authOrigin}',
  trustedGeoProvider: 'cloudflare',
  failOpen: true,
}));`,
    },
    {
      id: 'hono-worker',
      label: 'Hono on Workers',
      badge: 'Edge App + API',
      filename: 'src/app.ts',
      summary:
        'Use createHonoMiddleware() with a dynamic (c) => ({ ... }) env resolver when your Cloudflare Worker serves routes directly with Hono. Automatically wires c.executionCtx.waitUntil().',
      code: `import { Hono } from 'hono';
import { createHonoMiddleware, type Pass23RequestContext } from '@23pass/node';

type Variables = { pass23: Pass23RequestContext };
const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use(
  '*',
  createHonoMiddleware<Env>((c) => ({
    siteKey: c.env.PASS23_SITE_KEY,
    secretKey: c.env.PASS23_SECRET_KEY,
    authOrigin: c.env.PASS23_AUTH_ORIGIN ?? '${authOrigin}',
    trustedGeoProvider: 'cloudflare',
  })),
);

app.post('/api/drops/reserve', (c) => {
  const identity = c.get('pass23');
  return c.json({
    ok: true,
    verified: identity.verified,
    strength: identity.strength,
    country: identity.country,
  });
});

export default app;`,
    },
    {
      id: 'origin-lock',
      label: 'Origin Lock (Zero-SDK)',
      badge: 'Anti-Bypass Guard',
      filename: 'origin-lock.ts',
      summary:
        'Lock down your upstream Cloud Run / Express / Hono / NGINX origin with a constant-time shared secret check so direct internet traffic hitting *.run.app or your origin IP cannot bypass your Cloudflare Worker or forge X-23Pass-* headers.',
      code: `import crypto from 'node:crypto';
import type { MiddlewareHandler } from 'hono';

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// Mount on your zero-SDK origin (no @23pass/node dependency required!)
export function requireCloudflareOriginSecret(expectedSecret: string): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.path === '/health' || c.req.path === '/api/health') {
      return next();
    }
    const provided = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
    if (!provided || !timingSafeMatch(provided, expectedSecret)) {
      return c.json(
        { error: 'direct_origin_blocked', message: 'Access via https://${host} only.' },
        403,
      );
    }
    return next();
  };
}`,
    },
  ];
}
