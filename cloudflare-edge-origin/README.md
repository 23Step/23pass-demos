# Outback Supply Co. — Zero-SDK Origin (Cloudflare Edge Proxy Demo)

Source code for the zero-SDK origin behind **[demo-cloudflare.23pass.com.au](https://demo-cloudflare.23pass.com.au)** (paired with [`../cloudflare-edge-worker`](../cloudflare-edge-worker)).

- **Zero `@23pass/*` Origin Dependencies:** Installs only `hono` and `@hono/node-server`. All Route Guard enforcement (`302`, `401`, `403`, `/__23pass/callback`) happens externally at the Cloudflare Edge Worker before traffic ever wakes the origin.
- **Fail-Closed Origin Lock:** Rejects direct origin requests missing the constant-time `X-23Pass-Origin-Secret` header injected by the Cloudflare Worker.
- **18+ Age-Gated Checkout Defense-in-Depth:** Demonstrates Zero-DOB 18+ restricted checkout (`min_age: 18`, `age_require_id: true`, `dob_stored_bytes: 0`) with server-side fail-closed verification of edge assurance headers.

## Run Locally

```bash
cp .env.example .env
npm install
npm run dev
```

## Test, Build & Docker

```bash
npm run typecheck
npm test
npm run build
docker build -t 23pass-cloudflare-origin-demo .
```
