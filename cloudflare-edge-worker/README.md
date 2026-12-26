# 23Pass™ Cloudflare Worker Edge Route Guard Proxy

Source code for the Cloudflare Worker fronting **[demo-cloudflare.23pass.com.au](https://demo-cloudflare.23pass.com.au)** (paired with the zero-SDK origin in [`../cloudflare-edge-origin`](../cloudflare-edge-origin)).

- **Pure Web Crypto & Web Fetch (`@23pass/node` `createCloudflareWorkerHandler`):** Zero `nodejs_compat` flag required; uses native `request.cf` (country, ASN, colo, verifiedBotCategory) and `ctx.waitUntil()` ETag policy sync.
- **Zero-Origin-Cost Interception:** Enforces `302` redirects, `401` JSON, `403` hard blocks, and `/__23pass/callback` directly at the Cloudflare edge without waking a scale-to-zero origin.
- **Header & Cookie Isolation:** Unconditionally strips spoofed client `X-23Pass-*` / `X-CF-Edge-*` headers and sealed 23Pass session cookies before forwarding allowed requests with `X-23Pass-Origin-Secret` and verified identity headers.

## Run Locally

```bash
cp .dev.vars.example .dev.vars
# Add your PASS23_SITE_KEY, PASS23_SECRET_KEY, ORIGIN_SHARED_SECRET, and UPSTREAM_ORIGIN
npm install
npm run dev
```

## Test, Typecheck & Dry-Run Bundle

```bash
npm run typecheck
npm test
npm run build
npm run deploy:dry-run
```
