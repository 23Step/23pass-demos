# 23Pass™ OIDC Playground & Debugger

Source code for **[playground-oidc.23pass.com.au](https://playground-oidc.23pass.com.au)** — an interactive OpenID Connect 1.0 protocol debugger & PKCE `S256` inspector for **23Pass Login** and **23Pass OIDC 3FA Provider** (`@23pass/node` + `jose`):

- **Interactive Parameter Builder:** Test `response_type`, `response_mode` (`query` & `form_post`), `acr_values` (`lite`, `standard`, `strong`, `hwk`), `prompt`, `max_age`, and PKCE `S256` with copy-ready Node.js, curl, and Entra EAM snippets.
- **Live Discovery & RS256 JWKS Inspector:** Inspects `/.well-known/openid-configuration`, RSA key bit length, and RFC 7638 JWK thumbprints.
- **Server-Side Token Exchange & JWT Debugger:** Verifies RS256 signatures, `iss`, `aud`, `nonce`, `acr`, and `/oidc/userinfo` `sub` binding, with strict CSP (`script-src 'self'; style-src 'self'`, zero inline styles/scripts).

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
docker build -t 23pass-oidc-playground .
```
