# Meridian Australia — 23Pass™ Enterprise SSO & OIDC 3FA Live Demo

Source code for **[demo-enterprise-sso.23pass.com.au](https://demo-enterprise-sso.23pass.com.au)** — a synthetic Australian enterprise & MSP workspace demonstrating **23Pass Login** (passwordless OIDC + PKCE `S256`) and **23Pass OIDC 3FA Provider** via `@23pass/node`:

- **Live OIDC Authorization Code + PKCE `S256`:** Tiered step-up across `lite`, `standard` (Photo ID), `strong` (3FA), and `strong + FIDO2 Hardware Key` (AAL3 / `hwk`).
- **Microsoft Entra ID EAM (`response_type=id_token` + `form_post`):** Live External Authentication Method verification plus ready-to-copy presets for Okta, Cloudflare Access, Tailscale, AWS Cognito, Auth0, and Keycloak.
- **Custom Client Trust Branding Preview:** Interactive MSP / Enterprise client brand presets showing co-branded verification pages with zero synthetic-data leakage.
- **Essential Eight ML2/ML3 & Cyber Insurance Evidence Pack (`au.23pass.essential_eight.v1`):** Live exportable JSON audit trail and RS256 ID Token / JWKS claim inspector.

## Run Locally

```bash
cp .env.example .env
# Add PASS23_OIDC_CLIENT_ID and PASS23_OIDC_CLIENT_SECRET from https://app.23pass.com.au/admin/login
npm install
npm run dev
```

## Test, Build & Docker

```bash
npm run typecheck
npm test
npm run build
docker build -t 23pass-enterprise-sso-demo .
```
