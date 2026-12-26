# OpsDeck AU — 23Pass™ Zero-Code Reverse Proxy Sidecar Demo

Source code for **[demo-authd.23pass.com.au](https://demo-authd.23pass.com.au)** — a synthetic self-hosted DevOps suite (**Grafana**, **Jenkins**, **pgAdmin**, **SSH Bastion**) with **zero `@23pass/*` dependencies** in the upstream application, protected externally by **NGINX `auth_request`** + the published **`@23pass/authd`** sidecar:

- **Strict Upstream Isolation:** Root `package.json` depends only on `hono` and `@hono/node-server`. Inside the container, `@23pass/authd` is installed in an isolated `/sidecar` prefix and all 23Pass secrets are stripped via `env -u` before starting the upstream process.
- **Live NGINX `auth_request` Enforcement:** Demonstrates `foreign_only` fast-path (`/grafana/*`), `standard` CI/DB gates (`/jenkins/*`, `/pgadmin/*`), `strong` 3FA SSH bastion (`/bastion/*`), hard `block_403` (`/api/pgadmin/sql-export`), `bypass_paths`, and headless `X-23Pass-Token` / `Bearer v2pqc.*` auth.
- **Copy-Ready Proxy Templates:** Includes ready-to-use snippets for NGINX, Traefik `forwardAuth`, Caddy `forward_auth`, and Envoy / Istio `ext_authz`.

## Run Upstream Locally

```bash
cp .env.example .env
npm install
npm run dev
```

## Test, Build & Full NGINX + Sidecar Container

```bash
npm run typecheck
npm test
npm run build
docker build -t 23pass-proxy-sidecar-demo .
docker run --rm -p 8080:8080 --env-file .env 23pass-proxy-sidecar-demo
```
