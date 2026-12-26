# 23Pass™ Live Production Demos

Official open-source code for the live hosted **[23Pass™](https://23pass.com.au)** demonstration applications.

Every application in this repository is standalone, installs only published public packages (`@23pass/node`, `@23pass/authd`, `hono`, `@hono/node-server`, `jose`), uses 100% synthetic data, and contains **zero secrets or internal infrastructure configuration**.

## Live Demos

| Directory | Demo Persona | Live URL | Capabilities Showcased |
| --- | --- | --- | --- |
| [`conveyancing-advisory-portal`](./conveyancing-advisory-portal) | **Harbour Conveyancing & Advisory** (AU Conveyancing, Legal & Accounting Portal) | [demo.23pass.com.au](https://demo.23pass.com.au) | **Route Guard** (`@23pass/node`: AU Domestic Fast-Path, Lite, Standard, Strong 3FA, Biometric-Only All Passports, Biometric + Standard Hybrid, Email Domain Lock), **Action Guard** (`/sdk.js` + single-use `verifyPass23Token()`), **23Pass Identity** (ARNECC VOI, Global Passports & Zero-DOB Age Checks), **23Verify™** (Anti-Vishing Caller Codes & APRA ADI BSB Anti-BEC Screening), and **23Vault™** (Watermarked Settlement PDFs & Client Tax/Payslip Intake) |
| [`enterprise-sso-portal`](./enterprise-sso-portal) | **Meridian Australia** (Enterprise & MSP SSO Workspace) | [demo-enterprise-sso.23pass.com.au](https://demo-enterprise-sso.23pass.com.au) | **23Pass Login** (Passwordless OIDC + PKCE `S256` across Lite / Standard / Strong / FIDO2 AAL3), **OIDC 3FA Provider** (Live Microsoft Entra ID EAM `form_post`, Okta, Cloudflare Access, Tailscale, AWS Cognito, Auth0, Keycloak), **Custom Client Trust Branding Preview**, and **Essential Eight ML2/ML3 Evidence Pack** |
| [`cloudflare-edge-worker`](./cloudflare-edge-worker) + [`cloudflare-edge-origin`](./cloudflare-edge-origin) | **Outback Supply Co.** (Cloudflare Edge Route Guard + Zero-SDK Origin) | [demo-cloudflare.23pass.com.au](https://demo-cloudflare.23pass.com.au) | Customer-owned **Cloudflare Worker** running `@23pass/node` `createCloudflareWorkerHandler` (`request.cf` geo/ASN/bot signals, `<1 ms` edge `302`/`401`/`403` interception, spoofed header stripping) in front of a **zero-SDK** origin with **18+ Zero-DOB Age-Gated Checkout** |
| [`proxy-sidecar-opsdeck`](./proxy-sidecar-opsdeck) | **OpsDeck AU** (Zero-Code DevOps Suite — Dev Tool) | [demo-authd.23pass.com.au](https://demo-authd.23pass.com.au) | Unmodified zero-SDK DevOps suite (Grafana, Jenkins, pgAdmin, SSH Bastion) protected externally by **NGINX `auth_request` + `@23pass/authd`** loopback sidecar, headless `X-23Pass-Token` / Bearer auth, and copy-ready Traefik/Caddy/Envoy templates |
| [`oidc-playground`](./oidc-playground) | **23Pass OIDC Playground & Debugger** (Dev Tool) | [playground-oidc.23pass.com.au](https://playground-oidc.23pass.com.au) | Interactive OIDC 1.0 parameter builder, PKCE `S256` trace, live `/.well-known/openid-configuration` & RS256 JWKS thumbprint inspector, JWT debugger, and `/oidc/userinfo` subject binding verifier |

## Prerequisites

- **Node.js `>= 22`**
- A free 23Pass site or OIDC client from **[app.23pass.com.au](https://app.23pass.com.au)**

## Quick Start

```bash
cd conveyancing-advisory-portal   # or any demo directory above
cp .env.example .env              # or .dev.vars.example -> .dev.vars for cloudflare-edge-worker
npm install
npm run dev
```

Run tests without live credentials:

```bash
cd enterprise-sso-portal
npm test
```

## Security Model

- All credentials, origins, and deployment bindings are injected exclusively via runtime environment variables or secret stores (never committed to this repository).
- Every public interactive demo endpoint enforces strict same-origin CSRF checks (`Origin` / `Sec-Fetch-Site`), strict CSP (`script-src 'self'` or nonce-based CSP), per-browser HMAC/AES-256-GCM signed `__Host-` session cookies, per-IP and container-wide rate limits, and bounded request bodies.
- Production reverse-proxy deployments enforce `PASS23_ENFORCE_ORIGIN_SECRET=true` with a shared `X-23Pass-Origin-Secret` header so direct origin requests are rejected fail-closed.
- CI runs an automated leak guard rejecting symlinks, internal infrastructure hostnames, and live API key patterns on every pull request.
- See [SECURITY.md](./SECURITY.md) for responsible vulnerability disclosure.

## Related Repositories & Docs

- **Documentation:** [23pass.com.au/docs](https://23pass.com.au/docs)
- **Minimal Starter Examples:** [23Step/23pass-examples](https://github.com/23Step/23pass-examples)
- **Node.js / Edge SDK:** [23Step/23pass-node](https://github.com/23Step/23pass-node) (`npm i @23pass/node`)
- **Browser SDK:** [23Step/23pass-js](https://github.com/23Step/23pass-js)
- **Reverse Proxy Sidecar:** [23Step/23pass-authd](https://github.com/23Step/23pass-authd) (`npm i @23pass/authd`)
- **Python SDK:** [23Step/23pass-python](https://github.com/23Step/23pass-python)
- **WordPress Plugin:** [23Step/23pass-wordpress](https://github.com/23Step/23pass-wordpress)

## License

[MIT](./LICENSE)
