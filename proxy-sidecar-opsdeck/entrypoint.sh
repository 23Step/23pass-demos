#!/usr/bin/env bash
set -euo pipefail

PUBLIC_PORT="${PORT:-8080}"
UPSTREAM_PORT="${UPSTREAM_PORT:-8081}"
SIDECAR_PORT="${PASS23_SIDECAR_PORT:-${SIDECAR_PORT:-2323}}"
DEMO_HOSTNAME="${PASS23_DEMO_AUTHD_HOSTNAME:-authd.try23pass.com.au}"

if ! [[ "$PUBLIC_PORT" =~ ^[0-9]+$ ]]; then
  echo "[demo-authd] Invalid PORT: $PUBLIC_PORT" >&2
  exit 1
fi
if ! [[ "$DEMO_HOSTNAME" =~ ^[a-zA-Z0-9.-]+$ ]]; then
  echo "[demo-authd] Invalid DEMO_HOSTNAME: $DEMO_HOSTNAME" >&2
  exit 1
fi

render_nginx_conf() {
  local template_path="$1"
  local output_path="$2"
  TEMPLATE_PATH="$template_path" \
  OUTPUT_PATH="$output_path" \
  PUBLIC_PORT="$PUBLIC_PORT" \
  DEMO_HOSTNAME="$DEMO_HOSTNAME" \
  node -e '
    const fs = require("node:fs");
    const tpl = fs.readFileSync(process.env.TEMPLATE_PATH, "utf8");
    const enforceRaw = (process.env.PASS23_ENFORCE_ORIGIN_SECRET || "").trim().toLowerCase();
    const isCloudRun = Boolean((process.env.K_SERVICE || "").trim());
    const secret = (process.env.PASS23_ORIGIN_SHARED_SECRET || "").trim();
    // Fail closed on Cloud Run or whenever an origin secret is configured, unless explicitly disabled for local dev.
    const enforce =
      enforceRaw === "true" || enforceRaw === "1" || enforceRaw === "yes"
        ? true
        : enforceRaw === "false" || enforceRaw === "0" || enforceRaw === "no"
          ? false
          : isCloudRun || secret.length > 0;
    let originGuard = "";
    if (enforce) {
      if (!secret) {
        originGuard = `
      error_page 418 = @pass23_origin_misconfigured;
      return 418;`;
      } else {
        if (/[\0\r\n"\\$]/.test(secret)) {
          console.error("[demo-authd] PASS23_ORIGIN_SHARED_SECRET contains unsupported characters for NGINX comparison");
          process.exit(1);
        }
        // Edge origin-secret rejection runs at NGINX so the zero-SDK upstream never receives
        // PASS23_ORIGIN_SHARED_SECRET or raw X-23Pass-Origin-Secret headers (stripped below via env -u).
        originGuard = `
      error_page 418 = @pass23_origin_forbidden;
      if ($http_x_23pass_origin_secret != "${secret}") {
        return 418;
      }`;
      }
    }
    const rendered = tpl
      .replaceAll("__PORT__", process.env.PUBLIC_PORT)
      .replaceAll("__DEMO_HOSTNAME__", process.env.DEMO_HOSTNAME)
      .replaceAll("__ORIGIN_SECRET_GUARD__", originGuard);
    fs.writeFileSync(process.env.OUTPUT_PATH, rendered, { mode: 0o600 });
  '
}

mkdir -p /tmp/nginx-client-body /tmp/nginx-proxy /tmp/nginx-fastcgi /tmp/nginx-uwsgi /tmp/nginx-scgi

PIDS=()
cleanup() {
  local code=$?
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
  exit "$code"
}
trap cleanup SIGTERM SIGINT EXIT

wait_for_http() {
  local name="$1"
  local url="$2"
  local attempts=50
  for ((i=1; i<=attempts; i++)); do
    if node -e "fetch(process.argv[1]).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" "$url" 2>/dev/null; then
      echo "[demo-authd] ${name} ready at ${url}"
      return 0
    fi
    sleep 0.2
  done
  echo "[demo-authd] ERROR: ${name} did not become ready at ${url}" >&2
  return 1
}

HAS_KEYS="false"
if [[ -n "${PASS23_SITE_KEY:-}" && -n "${PASS23_SECRET_KEY:-}" ]]; then
  HAS_KEYS="true"
fi

if [[ "$HAS_KEYS" == "true" ]]; then
  echo "[demo-authd] Starting 23pass-authd sidecar on 127.0.0.1:${SIDECAR_PORT} (mode=nginx, host=${DEMO_HOSTNAME})..."
  HOST="127.0.0.1" \
  PORT="${SIDECAR_PORT}" \
  PASS23_PROXY_MODE="nginx" \
  PASS23_PROXY_TYPE="nginx" \
  PASS23_DEFAULT_HOSTNAME="${DEMO_HOSTNAME}" \
  node /app/sidecar/node_modules/@23pass/authd/dist/server.js &
  PIDS+=($!)

  wait_for_http "23pass-authd" "http://127.0.0.1:${SIDECAR_PORT}/healthz"

  echo "[demo-authd] Starting zero-SDK OpsDeck AU upstream on 127.0.0.1:${UPSTREAM_PORT} (23Pass secrets stripped from env)..."
  env -u PASS23_SITE_KEY -u PASS23_SECRET_KEY -u PASS23_COOKIE_SECRET -u PASS23_ORIGIN_SHARED_SECRET -u PASS23_ENFORCE_ORIGIN_SECRET \
    UPSTREAM_HOST="127.0.0.1" \
    UPSTREAM_PORT="${UPSTREAM_PORT}" \
    PASS23_SIDECAR_URL="http://127.0.0.1:${SIDECAR_PORT}" \
    PASS23_SIDECAR_STANDBY="false" \
    PASS23_PROXY_ENGINE_LABEL="nginx+23pass-authd" \
    node dist/server.js &
  PIDS+=($!)

  render_nginx_conf nginx/nginx.conf.template /tmp/nginx.conf
else
  echo "[demo-authd] WARNING: PASS23_SITE_KEY / PASS23_SECRET_KEY not set — starting in NGINX standby mode."
  env -u PASS23_SITE_KEY -u PASS23_SECRET_KEY -u PASS23_COOKIE_SECRET -u PASS23_ORIGIN_SHARED_SECRET -u PASS23_ENFORCE_ORIGIN_SECRET \
    UPSTREAM_HOST="127.0.0.1" \
    UPSTREAM_PORT="${UPSTREAM_PORT}" \
    PASS23_SIDECAR_URL="http://127.0.0.1:${SIDECAR_PORT}" \
    PASS23_SIDECAR_STANDBY="true" \
    PASS23_PROXY_ENGINE_LABEL="nginx-standby" \
    node dist/server.js &
  PIDS+=($!)

  render_nginx_conf nginx/nginx.standby.conf.template /tmp/nginx.conf
fi

wait_for_http "opsdeck-upstream" "http://127.0.0.1:${UPSTREAM_PORT}/health"

echo "[demo-authd] Starting NGINX reverse proxy on 0.0.0.0:${PUBLIC_PORT}..."
nginx -c /tmp/nginx.conf -g "daemon off;" &
PIDS+=($!)

# Exit immediately if any supervised process dies so Cloud Run restarts cleanly
wait -n "${PIDS[@]}"
exit $?
