/**
 * Cloudflare Worker environment bindings for `cloudflare-edge-worker`.
 * Runtime values and secrets are injected via Wrangler `--var` / `wrangler secret put`
 * (never committed to this public repository).
 */
interface Env {
  DEMO_HOSTNAME?: string;
  PASS23_AUTH_ORIGIN?: string;
  PASS23_SITE_KEY?: string;
  PASS23_SECRET_KEY?: string;
  UPSTREAM_ORIGIN?: string;
  ORIGIN_SHARED_SECRET?: string;
  ALLOW_DEV_HEADERS?: string;
}
