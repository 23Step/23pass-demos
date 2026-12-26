# 23Pass™ Live Production Demos

Official open-source code for the live hosted **[23Pass™](https://23pass.com.au)** demonstration applications.

Every application in this repository is standalone, installs only published public packages (`@23pass/node`, `hono`, `@hono/node-server`), uses 100% synthetic data, and contains **zero secrets or internal infrastructure configuration**.

## Live Demos

| Directory | Demo Persona | Live URL | Capabilities Showcased |
| --- | --- | --- | --- |
| [`conveyancing-advisory-portal`](./conveyancing-advisory-portal) | **Harbour Conveyancing & Advisory** (AU Conveyancing, Legal & Accounting Portal) | [demo.23pass.com.au](https://demo.23pass.com.au) | **Route Guard** (`@23pass/node`: AU Domestic Fast-Path, Lite, Standard, Strong 3FA, Biometric-Only All Passports, Biometric + Standard Hybrid, Email Domain Lock), **Action Guard** (`/sdk.js` + single-use `verifyPass23Token()`), **23Pass Identity** (ARNECC VOI, Global Passports & Zero-DOB Age Checks), **23Verify™** (Anti-Vishing Caller Codes & APRA ADI BSB Anti-BEC Screening), and **23Vault™** (Watermarked Settlement PDFs & Client Tax/Payslip Intake) |

## Prerequisites

- **Node.js `>= 22`**
- A free 23Pass site and API credentials from **[app.23pass.com.au](https://app.23pass.com.au)**

## Quick Start

```bash
cd conveyancing-advisory-portal
cp .env.example .env
# Add PASS23_SITE_KEY and PASS23_SECRET_KEY (and optional 23Verify / 23Vault keys)
npm install
npm run dev
```

Run tests without live credentials:

```bash
cd conveyancing-advisory-portal
npm test
```

## Security Model

- All credentials are injected exclusively via environment variables at runtime (never committed).
- Every public interactive demo endpoint enforces strict same-origin CSRF checks, nonce-based CSP, per-browser HMAC-signed session cookie isolation (`__Host-demo_sid`), per-IP and container-wide rate limits, and payload size caps.
- Production reverse-proxy deployments can optionally enable `PASS23_ENFORCE_ORIGIN_SECRET=true` with a shared `X-23Pass-Origin-Secret` header so direct origin requests are rejected fail-closed.
- See [SECURITY.md](./SECURITY.md) for responsible vulnerability disclosure.

## Related Repositories & Docs

- **Documentation:** [23pass.com.au/docs](https://23pass.com.au/docs)
- **Minimal Starter Examples:** [23Step/23pass-examples](https://github.com/23Step/23pass-examples)
- **Node.js / Edge SDK:** [23Step/23pass-node](https://github.com/23Step/23pass-node) (`npm i @23pass/node`)
- **Browser SDK:** [23Step/23pass-js](https://github.com/23Step/23pass-js)
- **Reverse Proxy Sidecar:** [23Step/23pass-authd](https://github.com/23Step/23pass-authd)
- **Python SDK:** [23Step/23pass-python](https://github.com/23Step/23pass-python)
- **WordPress Plugin:** [23Step/23pass-wordpress](https://github.com/23Step/23pass-wordpress)

## License

[MIT](./LICENSE)
