# Harbour Conveyancing & Advisory — 23Pass™ Live Portal Demo

Source code for **[demo.23pass.com.au](https://demo.23pass.com.au)** — a synthetic Australian **Conveyancing, Legal & Accounting Client Portal** demonstrating the full 23Pass platform end-to-end with `@23pass/node`:

- **Route Guard (`@23pass/node`)**: Live ETag policy sync (`GET /api/v1/policy`), `<0.1 ms` offline `AES-256-GCM` session cookies, `ML-DSA-87` post-quantum signatures, and per-route assurance tiers:
  - `GET /banking/accounts` — Domestic AU fast-path (`foreign_only`) for Client Matters & Trust Ledgers
  - `GET /statements/tax` — `all_traffic` · `lite` (AU SMS or APRA Bank, no Photo ID) for EOFY Tax & Settlement Statements
  - `GET/POST /transfers/wire` — `all_traffic` · `standard` for PEXA Settlement & Trust Disbursements
  - `ALL /vault/treasury` — `all_traffic` · `strong` (3FA) for Partner Escrow & High-Value Trust Mandates
  - `GET /biometric/passports` — `biometric_only` · `["*"]` (all global passports, AU SMS/Bank off) for FIRB / Foreign Property Buyers
  - `GET /biometric-standard/onboarding` — Dual-rail Hybrid (`standard` + `allow_biometric`, `["*"]`) for Cross-Border Buyers & Expats
  - `GET /email-locked/portal` — `@23pass.com.au` Email Domain Lock for Practitioners & Partners
- **Action Guard (`/sdk.js` + `verifyPass23Token()`)** at `/actions`: Drop-in matter enquiry widget with live replay-attack test, high-value deposit release (`standard`), Scam-Safe settlement payee onboarding (`standard`), and client authority controls (`lite`).
- **23Pass Identity (`POST /api/v1/identity/sessions`)** at `/identity`: ARNECC VOI, FIRB Biometric Passports, Zero-DOB Age 18+, Strong 3FA, and Email-Locked verification sessions.
- **23Verify™ (`POST /api/v1/requests`)** at `/verify-desk`: Zero-SMS-link caller anti-vishing codes, live APRA ADI vs non-ADI BEC mule BSB screening, and signed compliance receipts.
- **23Vault™ (`POST /api/v1/vault/links`)** at `/doc-vault`: Burn-after-1 watermarked settlement PDF drops, client tax/payslip reverse-drop intake, and identity-gated data room URL wrappers.
- **Live API Lab** at `/api-lab`: Interactive tests for JSON `401`, `block_403`, `bypass_paths`, and percent-encoded path canonicalization.

## Run Locally

```bash
cp .env.example .env
# Edit .env with PASS23_SITE_KEY and PASS23_SECRET_KEY from https://app.23pass.com.au
npm install
npm run dev
```

Open [http://localhost:8080](http://localhost:8080).

## Test & Build

```bash
npm run typecheck
npm test
npm run build
```

## Docker

```bash
docker build -t 23pass-conveyancing-demo .
docker run --rm -p 8080:8080 --env-file .env 23pass-conveyancing-demo
```
