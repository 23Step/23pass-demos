import type { Pass23RequestContext } from '@23pass/node';
import {
  DEMO_CLIENT,
  DEMO_ESCROW_MANDATES,
  DEMO_SAVED_PAYEES,
  DEMO_TAX_STATEMENTS,
  DEMO_TRANSACTIONS,
  DEMO_TRUST_LEDGERS,
  formatAud,
  formatCurrency,
  type SavedPayee,
} from '../portal-data.js';
import {
  RECOMMENDED_BYPASS_PATHS,
  RECOMMENDED_PORTAL_ROUTES,
  computeEmailFilterPolicyDigest,
  type DemoPortalConfig,
} from '../config.js';
import { escapeHtml, maskUserId, type PolicySummaryView } from './layout.js';
import { renderPortalArchitectureDiagram } from './diagrams.js';

export interface WireLedgerEntry {
  id: string;
  createdAt: string;
  beneficiary: string;
  swiftBic: string;
  destinationCountry: string;
  amountAud: number;
  reference: string;
  verifiedBy: string;
  lane: string;
}

export interface PageContext {
  config: DemoPortalConfig;
  pass23: Pass23RequestContext | null;
  policySummary: PolicySummaryView;
}

function renderProofBanner(pass23: Pass23RequestContext | null, routeExpectation: string): string {
  const decision = pass23?.decision ?? 'unconfigured';
  const verified = pass23?.verified === true;
  const tone = verified ? 'green' : decision === 'domestic_fastpath' ? 'blue' : 'amber';
  const headline = verified
    ? 'Unlocked via 23Pass Verified Session Cookie (<0.1 ms AES-256-GCM)'
    : decision === 'domestic_fastpath'
      ? 'Unlocked via Australian Domestic Fast-Path (<0.1 ms)'
      : 'Route Guard Telemetry';

  return `<div class="scb-card" style="margin-bottom:20px;border-left:4px solid var(--${tone});">
    <div class="scb-card-head" style="margin-bottom:6px;">
      <div>
        <span class="scb-badge scb-badge-${tone}">${escapeHtml(headline)}</span>
      </div>
      <code style="font-size:12px;color:var(--muted);">${escapeHtml(routeExpectation)}</code>
    </div>
    <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;color:var(--muted);">
      <span>Decision: <strong style="color:var(--ink);">${escapeHtml(decision)}</strong></span>
      <span>Country: <strong style="color:var(--ink);">${escapeHtml(pass23?.country ?? 'XX')}</strong></span>
      <span>ASN: <strong style="color:var(--ink);">${pass23?.asn ? `AS${pass23.asn}` : '—'}</strong></span>
      <span>Strength: <strong style="color:var(--ink);">${escapeHtml(pass23?.strength ?? 'none')}</strong></span>
      <span>Lane: <strong style="color:var(--ink);">${escapeHtml(pass23?.lane ?? '—')}</strong></span>
      <span>Subject: <code>${escapeHtml(maskUserId(pass23?.userId))}</code></span>
    </div>
  </div>`;
}

export function renderHomePage(ctx: PageContext): string {
  const totalTrust = DEMO_TRUST_LEDGERS.reduce((sum, a) => sum + a.balanceAud, 0);

  return `
    <section class="scb-hero">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-orange">LIVE AUSTRALIAN CLIENT PORTAL DEMO</span>
        <span class="scb-pill-dark">Conveyancing · Legal · Accounting · Bank-Grade Identity Without Breaking AU UX</span>
      </div>
      <h1>Protect Client Portals, PEXA Settlements &amp; Tax Files — With Zero ID Storage.</h1>
      <p>
        Explore how <strong>Harbour Conveyancing &amp; Advisory</strong> secures everyday client matter tracking,
        EOFY tax statements, PEXA trust disbursements, <strong>FIRB Global Passport onboarding</strong>,
        <strong>@23pass.com.au practitioner desks</strong>, <strong>ARNECC VOI sessions (23Pass Identity)</strong>,
        live caller &amp; settlement BSB anti-BEC screening (<strong>23Verify™</strong>), and encrypted settlement
        document drops (<strong>23Vault™</strong>)—with zero DNS cutover and &lt;0.1 ms local sessions.
      </p>
      <div class="scb-hero-actions">
        <a class="scb-btn scb-btn-primary" href="/identity">Try ARNECC VOI &amp; Identity →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/verify-desk">Try Anti-BEC BSB Check →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/doc-vault">Try 23Vault™ PDFs →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/biometric/passports">FIRB Passports →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/email-locked/portal">Practitioner Lock →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/actions">Action Guard</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-4" style="margin-bottom:24px;">
      <div class="scb-card">
        <div class="scb-submeta">Synthetic Client Trust Ledgers</div>
        <div class="scb-balance">${escapeHtml(formatAud(totalTrust))}</div>
        <div class="scb-submeta">3 active matters · Trust BSB ${DEMO_CLIENT.trustBsb}</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Route Guard Policy Sync</div>
        <div class="scb-balance" style="font-size:21px;">${ctx.policySummary.synced ? 'Live ETag Sync' : 'Pending Keys'}</div>
        <div class="scb-submeta">${ctx.policySummary.protectedRoutesCount} protected routes · ${ctx.policySummary.geoLookupEnabled ? 'Edge GeoIP active' : 'GeoIP standby'}</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Session Crypto</div>
        <div class="scb-balance" style="font-size:21px;">ML-DSA-87 + GCM</div>
        <div class="scb-submeta">Local cookie verify &lt;0.1 ms · Geo-jump revoke</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Open Source Reference</div>
        <div class="scb-balance" style="font-size:21px;">Zero Secrets</div>
        <div class="scb-submeta">Public repo: <a href="https://github.com/23Step/23pass-demos" target="_blank" rel="noopener noreferrer">23Step/23pass-demos ↗</a></div>
      </div>
    </div>

    ${renderPortalArchitectureDiagram({
      hostname: ctx.config.hostname,
      authOrigin: ctx.config.authOrigin,
      verifyOrigin: ctx.config.verifyOrigin,
      vaultOrigin: ctx.config.vaultOrigin,
    })}

    <div class="scb-section-title">
      <h2>1. Route Guard Client &amp; Staff Portal Tiers (<code>@23pass/node</code>)</h2>
      <span>Zero-DNS middleware synced live every 60s from <code>GET /api/v1/policy</code></span>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Client Matters &amp; Trust Ledgers</h3>
          <span class="scb-badge scb-badge-blue">foreign_only · redirect</span>
        </div>
        <p>
          Local Australian clients check matter milestones and settlement progress with <strong>0 ms friction</strong>
          (domestic AU fast-path). Offshore bots, scrapers, and commercial AU VPNs are automatically challenged.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /banking/accounts</code>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/banking/accounts">Open Client Matters →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>EOFY Tax &amp; Settlement Statements</h3>
          <span class="scb-badge scb-badge-green">all_traffic · lite</span>
        </div>
        <p>
          Every visitor (including Australia) verifies via <strong>Lite</strong> assurance—Australian SMS OTP or
          APRA Bank small payment—with <strong>no photo ID scan required</strong>. Ideal for annual tax &amp; settlement packs.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /statements/tax</code>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/statements/tax">Open Statements →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>PEXA Settlement &amp; Trust Disbursement Desk</h3>
          <span class="scb-badge scb-badge-orange">all_traffic · standard</span>
        </div>
        <p>
          Locked strictly to verified Australians (one-time ephemeral AU Photo ID + 3D selfie + AU SMS/Bank,
          then 1-Tap Passkey). Returning visits unlock in <strong>&lt;0.1 ms</strong> locally and auto-revoke on geo-jump.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET/POST /transfers/wire</code>
          <a class="scb-btn scb-btn-sm scb-btn-primary" href="/transfers/wire">Open PEXA Trust Desk →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Partner Escrow &amp; High-Value Trust Vault</h3>
          <span class="scb-badge scb-badge-red">all_traffic · strong (3-Factor)</span>
        </div>
        <p>
          Highest-assurance vault requiring <strong>Strong</strong> verification (AU Photo ID + SMS + APRA Bank).
          Users holding only a Lite or Standard session cookie are stepped up seamlessly for only the missing factor.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>ALL /vault/treasury</code>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/vault/treasury">Enter Partner Escrow →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>FIRB &amp; Overseas Buyer Passports (Biometric Only)</h3>
          <span class="scb-badge scb-badge-teal">biometric_only · allowed_countries: ["*"]</span>
        </div>
        <p>
          Runs <strong>Biometric Only</strong> (physical passport + live 3D selfie liveness) accepting
          <strong>all 190+ global ICAO passports</strong> with AU SMS and Bank rails completely turned off.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /biometric/passports</code>
          <a class="scb-btn scb-btn-sm scb-btn-primary" href="/biometric/passports">Open FIRB Passports →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Cross-Border Buyer &amp; Expat Onboarding (Hybrid)</h3>
          <span class="scb-badge scb-badge-blue">standard + allow_biometric · ["*"]</span>
        </div>
        <p>
          Combines <strong>AU Standard</strong> (AU Photo ID + SMS/Bank) alongside <strong>Global Biometric Passports</strong>
          in one portal—ideal for expat Australians and overseas co-purchasers.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /biometric-standard/onboarding</code>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/biometric-standard/onboarding">Open Hybrid Onboarding →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Practitioner &amp; Partner Desk (Email Domain Lock)</h3>
          <span class="scb-badge scb-badge-purple">email_filter · @23pass.com.au</span>
        </div>
        <p>
          Restricts internal conveyancer, solicitor, and accountant workspaces strictly to OTP-verified
          <code>23pass.com.au</code> &amp; <code>*.23pass.com.au</code> email domains with zero-PII edge policy digests.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /email-locked/portal</code>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/email-locked/portal">Open Practitioner Desk →</a>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>23Pass Identity — ARNECC VOI &amp; KYC Sessions</h3>
          <span class="scb-badge scb-badge-orange">POST /api/v1/identity/sessions</span>
        </div>
        <p>
          Create live <strong>23Pass Identity</strong> verification sessions for ARNECC VOI, FIRB Global Passports,
          Zero-DOB Age 18+, Strong 3FA, and Email-Locked flows—with structured JSON reports and zero stored ID images.
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <code>GET /identity</code>
          <a class="scb-btn scb-btn-sm scb-btn-primary" href="/identity">Launch VOI &amp; Identity Lab →</a>
        </div>
      </div>
    </div>

    <div class="scb-section-title">
      <h2>2. Action Guard Forms &amp; Authorisations (<code>/sdk.js</code> + <code>POST /api/v1/verify</code>)</h2>
      <span>Turnstile-style form &amp; settlement gates with atomic one-time replay protection</span>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h3>New Conveyancing &amp; Tax Matter Enquiry</h3>
          <span class="scb-badge scb-badge-blue">Drop-in HTML Widget</span>
        </div>
        <p>
          Zero-JS <code>&lt;div class="pass23-widget"&gt;</code>. Clean Australian clients auto-verify silently in
          ~40–80 ms; offshore spam bots &amp; VPNs hit an interactive popup. Includes a live <strong>Replay Attack Test</strong>.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/actions#home-loan">Test Matter Enquiry Form →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Authorise A$18,500 Trust Deposit Release</h3>
          <span class="scb-badge scb-badge-orange">Step-Up · required_strength: standard</span>
        </div>
        <p>
          Demonstrates server-side <code>requiredStrength: 'standard'</code> enforcement: rejects silent fast-path
          tokens with <code>insufficient_strength</code> and requires real interactive popup verification.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-primary" href="/actions#osko-transfer">Test Deposit Release →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Register External Settlement Payee (Anti-BEC)</h3>
          <span class="scb-badge scb-badge-orange">Scam-Safe Payee · standard</span>
        </div>
        <p>
          Stops account-takeover BSB swaps by requiring a fresh single-use interactive 23Pass token bound
          to <code>${escapeHtml(ctx.config.hostname)}</code> before saving any external trust BSB &amp; account.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/actions#add-payee">Test Payee Registration →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Client Authority &amp; Communication Controls</h3>
          <span class="scb-badge scb-badge-green">Step-Up · required_strength: lite</span>
        </div>
        <p>
          Low-friction step-up requiring only <strong>Lite</strong> verification (AU SMS or APRA Bank—no ID scan)
          for updating client authority caps and travel notices, plus live API testing in the <a href="/api-lab">API Lab</a>.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/actions#card-controls">Test Authority Controls →</a>
      </div>
    </div>

    <div class="scb-section-title">
      <h2>3. 23Verify™ Anti-Vishing &amp; Anti-BEC (<code>23verify.com.au</code>)</h2>
      <span>Zero-SMS-link caller verification, APRA ADI BSB screening &amp; signed compliance receipts</span>
    </div>

    <div class="scb-grid scb-grid-3">
      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Client Desk Caller Verification</h3>
          <span class="scb-badge scb-badge-blue">caller_verify · Zero SMS Links</span>
        </div>
        <p>
          Read a live 6-character 23Verify™ code over the phone before changing settlement refund details or resetting
          client access. Stops deepfake &amp; vishing calls and produces a signed SHA-256 receipt.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-primary" href="/verify-desk#caller-verify">Try Caller Verify →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>PEXA Trust &amp; Builder BSB Screening</h3>
          <span class="scb-badge scb-badge-red">bsb_verify · APRA ADI Guard</span>
        </div>
        <p>
          Screen settlement &amp; supplier BSBs in real time: approves APRA retail banks (CBA <code>062-000</code>,
          NAB <code>082-001</code>) and hard-blocks non-ADI mule wallets (Wise <code>802-985</code>, Airwallex <code>774-001</code>).
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/verify-desk#bsb-verify">Test BSB Screening →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Out-of-Band Strong Disbursement Approval</h3>
          <span class="scb-badge scb-badge-orange">action_approval · strong</span>
        </div>
        <p>
          Context-bind high-value PEXA settlement releases or SMSF trust instructions to a Strong 3-factor challenge
          with a tamper-evident JSON compliance receipt for Law Society / PI audit files.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/verify-desk#action-approval">Try Action Approval →</a>
      </div>
    </div>

    <div class="scb-section-title">
      <h2>4. 23Vault™ Encrypted Settlement &amp; Tax Documents (<code>23vault.com.au</code>)</h2>
      <span>Sydney AES-256-GCM encrypted drops, PDF watermarks, client tax/payslip intake &amp; gated deal rooms</span>
    </div>

    <div class="scb-grid scb-grid-3">
      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Encrypted Settlement &amp; Contract PDF Drops</h3>
          <span class="scb-badge scb-badge-orange">file_drop · Burn-After-1</span>
        </div>
        <p>
          Encrypt synthetic Settlement Trust BSB Instructions, Contract Exchange Packs, and EOFY Tax Summaries in
          Sydney with dynamic <code>23P-XXXXXXXX</code> PDF watermarks and burn-after-1-download auto-purge.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-primary" href="/doc-vault#file-drop">Create Encrypted PDF Drop →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Client Tax &amp; Payslip Intake ("Reverse Drop")</h3>
          <span class="scb-badge scb-badge-green">upload_request · Inbound</span>
        </div>
        <p>
          Collect client ATO Notices of Assessment, TFN declarations, payslips, and trust deeds through a verified
          encrypted link—never over insecure email attachments.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/doc-vault#upload-request">Try Client Upload Intake →</a>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h3>Identity-Gated Deal Room URL Wrapper</h3>
          <span class="scb-badge scb-badge-blue">url_wrapper · Zero Storage</span>
        </div>
        <p>
          Wrap SharePoint due-diligence folders, Xero packs, or DocuSign envelopes behind verified Australian
          identity with zero file storage, max-use caps, and instant revocation.
        </p>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/doc-vault#url-wrapper">Wrap a Gated URL →</a>
      </div>
    </div>
  `;
}

export function renderAccountsPage(ctx: PageContext): string {
  return `
    ${renderProofBanner(ctx.pass23, 'Route Guard: GET /banking/* · foreign_only · redirect')}

    <div class="scb-section-title" style="margin-top:0;">
      <div>
        <h2>Welcome back, ${escapeHtml(DEMO_CLIENT.fullName)}</h2>
        <span>Client #${DEMO_CLIENT.clientNumber} · ${DEMO_CLIENT.tier} · ${DEMO_CLIENT.domicile}</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a class="scb-btn scb-btn-sm scb-btn-primary" href="/transfers/wire">PEXA Trust Disbursement →</a>
        <a class="scb-btn scb-btn-sm scb-btn-outline" href="/actions#osko-transfer">Deposit Step-Up Release</a>
      </div>
    </div>

    <div class="scb-grid scb-grid-3" style="margin-bottom:22px;">
      ${DEMO_TRUST_LEDGERS.map(
        (acc) => `
        <div class="scb-card">
          <div class="scb-card-head" style="margin-bottom:4px;">
            <span class="scb-badge scb-badge-slate">${escapeHtml(acc.practiceArea)}</span>
            <span class="scb-badge ${acc.status === 'Settling' ? 'scb-badge-orange' : 'scb-badge-green'}">${escapeHtml(acc.status)}</span>
          </div>
          <h3 style="margin-top:8px;">${escapeHtml(acc.name)}</h3>
          <div class="scb-submeta">Matter ${escapeHtml(acc.matterRef)} · Trust BSB ${escapeHtml(acc.bsb)} · ${escapeHtml(acc.accountNumber)}</div>
          <div class="scb-balance">${escapeHtml(formatAud(acc.balanceAud))}</div>
          <div class="scb-submeta">${escapeHtml(acc.stageLabel)}</div>
        </div>`,
      ).join('')}
    </div>

    <div class="scb-card">
      <div class="scb-card-head">
        <div>
          <h2>Recent Matter &amp; Trust Activity</h2>
          <p style="margin-bottom:0;">Everyday residential Australian clients pass straight through Route Guard in &lt;0.1 ms; overseas traffic and AU commercial VPNs verify once at <code>${escapeHtml(ctx.config.authOrigin)}</code>.</p>
        </div>
        <a class="scb-btn scb-btn-sm scb-btn-outline" href="/statements/tax">Download EOFY &amp; Settlement Statements</a>
      </div>
      <div class="scb-table-wrap">
        <table class="scb-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Matter Activity</th>
              <th>Channel</th>
              <th>Status</th>
              <th style="text-align:right;">Amount (AUD)</th>
            </tr>
          </thead>
          <tbody>
            ${DEMO_TRANSACTIONS.map(
              (txn) => `
              <tr>
                <td>${escapeHtml(txn.date)}</td>
                <td>
                  <strong>${escapeHtml(txn.description)}</strong><br />
                  <span class="scb-submeta">${escapeHtml(txn.category)}</span>
                </td>
                <td><span class="scb-badge scb-badge-slate">${escapeHtml(txn.rail)}</span></td>
                <td><span class="scb-badge ${txn.status === 'Cleared' ? 'scb-badge-green' : 'scb-badge-amber'}">${escapeHtml(txn.status)}</span></td>
                <td class="scb-num ${txn.amountAud >= 0 ? 'scb-credit' : 'scb-debit'}">${txn.amountAud >= 0 ? '+' : ''}${escapeHtml(formatAud(txn.amountAud))}</td>
              </tr>`,
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderTaxStatementsPage(ctx: PageContext): string {
  const totalFy26 = DEMO_TAX_STATEMENTS.filter((s) => s.financialYear === 'FY 2025–26').reduce(
    (sum, s) => sum + s.grossAmountAud,
    0,
  );

  return `
    ${renderProofBanner(ctx.pass23, 'Route Guard: GET /statements/* · all_traffic · min_identity_strength: lite')}

    <div class="scb-card" style="margin-bottom:20px;">
      <div class="scb-card-head">
        <div>
          <h2>EOFY Tax &amp; Settlement Adjustment Statements (Lite Verification Tier)</h2>
          <p style="margin-bottom:0;">
            This route enforces <code>gate_policy: "all_traffic"</code> with <code>min_identity_strength: "lite"</code>.
            Every client—including Australian IPs—verifies using only an AU mobile SMS OTP or APRA Bank small payment (zero photo ID scan required).
          </p>
        </div>
        <span class="scb-badge scb-badge-green">FY 2025–26 Total: ${escapeHtml(formatAud(totalFy26))}</span>
      </div>

      <div class="scb-table-wrap">
        <table class="scb-table">
          <thead>
            <tr>
              <th>Financial Year</th>
              <th>Matter / Entity</th>
              <th>Document ID</th>
              <th>Issued</th>
              <th style="text-align:right;">Gross Amount</th>
              <th style="text-align:right;">TFN Withheld</th>
            </tr>
          </thead>
          <tbody>
            ${DEMO_TAX_STATEMENTS.map(
              (st) => `
              <tr>
                <td><strong>${escapeHtml(st.financialYear)}</strong></td>
                <td>${escapeHtml(st.matterName)}<br /><span class="scb-submeta">Trust BSB ${escapeHtml(st.bsb)} · ${escapeHtml(st.accountNumber)}</span></td>
                <td><code>${escapeHtml(st.documentCode)}</code></td>
                <td>${escapeHtml(st.issuedDate)}</td>
                <td class="scb-num scb-credit">${escapeHtml(formatAud(st.grossAmountAud))}</td>
                <td class="scb-num">${escapeHtml(formatAud(st.withheldAud))}</td>
              </tr>`,
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="scb-card scb-card-muted">
      <h3>Try Upgrading Your Identity Strength</h3>
      <p>
        If you unlocked this page with <strong>Lite</strong> (SMS or Bank only), step into the
        <a href="/transfers/wire">PEXA Trust Disbursement Desk (Standard)</a> or
        <a href="/vault/treasury">Partner Escrow Vault (Strong)</a> next. Route Guard inspects your existing
        <code>AES-256-GCM</code> session cookie locally and prompts only for the missing factor.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <a class="scb-btn scb-btn-sm scb-btn-primary" href="/transfers/wire">Step Up to Standard (/transfers/wire) →</a>
        <a class="scb-btn scb-btn-sm scb-btn-dark" href="/vault/treasury">Step Up to Strong (/vault/treasury) →</a>
      </div>
    </div>
  `;
}

export function renderWireDeskPage(ctx: PageContext, recentWires: readonly WireLedgerEntry[]): string {
  return `
    ${renderProofBanner(ctx.pass23, 'Route Guard: GET/POST /transfers/* · all_traffic · min_identity_strength: standard')}

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Queue PEXA Settlement / Trust Disbursement</h2>
          <span class="scb-badge scb-badge-orange">POST /api/banking/wires (Protected API)</span>
        </div>
        <p>
          Both this desk (<code>GET /transfers/wire</code>) and its submission endpoint (<code>POST /api/banking/wires</code>)
          are protected by <strong>Route Guard</strong> in <code>all_traffic</code> mode with <code>standard</code> strength.
          Submitting below validates your sealed session cookie in &lt;0.1 ms with zero upstream auth calls.
        </p>

        <form id="scb-wire-form" class="scb-form">
          <div class="scb-field">
            <label for="wire-beneficiary">Beneficiary / Law Practice Trust Account</label>
            <input id="wire-beneficiary" name="beneficiary" value="Bridgewater & Co Law Practice Trust" required />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="wire-swift">PEXA Workspace / BIC Code</label>
              <input id="wire-swift" name="swiftBic" value="CTBAAU2SXXX" required />
            </div>
            <div class="scb-field">
              <label for="wire-country">Jurisdiction / Rail</label>
              <select id="wire-country" name="destinationCountry">
                <option value="NSW — PEXA Settlement (AU)">NSW — PEXA Settlement (AU)</option>
                <option value="VIC — PEXA Settlement (AU)">VIC — PEXA Settlement (AU)</option>
                <option value="QLD — PEXA Settlement (AU)">QLD — PEXA Settlement (AU)</option>
                <option value="Singapore — Cross-Border Escrow (SG)">Singapore — Cross-Border Escrow (SG)</option>
                <option value="United Kingdom — Estate Distribution (GB)">United Kingdom — Estate Distribution (GB)</option>
              </select>
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="wire-amount">Disbursement Amount (AUD)</label>
              <input id="wire-amount" name="amountAud" type="number" min="100" max="250000" step="0.01" value="14500.00" required />
            </div>
            <div class="scb-field">
              <label for="wire-ref">Matter / Settlement Reference</label>
              <input id="wire-ref" name="reference" value="HCA-CONV-2026-4418" required />
            </div>
          </div>
          <div>
            <button type="submit" id="scb-wire-submit" class="scb-btn scb-btn-primary">Queue Verified Trust Disbursement</button>
          </div>
        </form>

        <div id="scb-wire-receipt" class="scb-receipt"></div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Recent Trust Disbursement Instructions</h2>
          <span class="scb-badge scb-badge-slate">Session Audit Trail</span>
        </div>
        <p>
          If an attacker steals your session cookie and replays it from an overseas IP or commercial AU VPN,
          <code>@23pass/node</code> immediately revokes the cookie on geo-jump and returns <code>401 JSON</code>.
        </p>
        <div class="scb-table-wrap">
          <table class="scb-table" id="scb-wire-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Beneficiary</th>
                <th>BIC / Code</th>
                <th style="text-align:right;">AUD</th>
              </tr>
            </thead>
            <tbody id="scb-wire-tbody">
              ${
                recentWires.length === 0
                  ? '<tr><td colspan="4" class="scb-submeta">No disbursements submitted yet in this browser session. Submit the form to test <code>POST /api/banking/wires</code>.</td></tr>'
                  : recentWires
                      .slice(0, 5)
                      .map(
                        (w) => `
                    <tr>
                      <td><code>${escapeHtml(w.id)}</code></td>
                      <td><strong>${escapeHtml(w.beneficiary)}</strong><br /><span class="scb-submeta">${escapeHtml(w.destinationCountry)} · ${escapeHtml(w.lane)}</span></td>
                      <td><code>${escapeHtml(w.swiftBic)}</code></td>
                      <td class="scb-num">${escapeHtml(formatAud(w.amountAud))}</td>
                    </tr>`,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
        <div id="scb-wire-pagination" class="scb-pagination"></div>
      </div>
    </div>
  `;
}

export function renderWireDeskScript(initialWires: readonly WireLedgerEntry[] = []): string {
  const initialData = JSON.stringify(initialWires)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<script>
    (function () {
      var form = document.getElementById('scb-wire-form');
      var btn = document.getElementById('scb-wire-submit');
      var receipt = document.getElementById('scb-wire-receipt');
      var tbody = document.getElementById('scb-wire-tbody');
      var pager = document.getElementById('scb-wire-pagination');
      var wires = ${initialData};
      var page = 1;
      var pageSize = 5;

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function renderWires() {
        if (!tbody) return;
        if (!wires.length) {
          tbody.innerHTML = '<tr><td colspan="4" class="scb-submeta">No disbursements submitted yet in this browser session. Submit the form to test <code>POST /api/banking/wires</code>.</td></tr>';
          if (pager) pager.innerHTML = '';
          return;
        }
        var totalPages = Math.max(1, Math.ceil(wires.length / pageSize));
        if (page > totalPages) page = totalPages;
        var start = (page - 1) * pageSize;
        var slice = wires.slice(start, start + pageSize);
        var html = '';
        for (var i = 0; i < slice.length; i++) {
          var w = slice[i];
          var meta = esc(w.destinationCountry) + (w.lane ? ' · ' + esc(w.lane) : '');
          html +=
            '<tr>' +
              '<td><code>' + esc(w.id) + '</code></td>' +
              '<td><strong>' + esc(w.beneficiary) + '</strong><br /><span class="scb-submeta">' + meta + '</span></td>' +
              '<td><code>' + esc(w.swiftBic) + '</code></td>' +
              '<td class="scb-num">A$' + Number(w.amountAud).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</td>' +
            '</tr>';
        }
        tbody.innerHTML = html;
        if (pager) {
          if (totalPages <= 1) {
            pager.innerHTML = '';
          } else {
            var end = Math.min(wires.length, start + slice.length);
            pager.innerHTML =
              '<span>Showing ' + (start + 1) + '–' + end + ' of ' + wires.length + ' disbursements</span>' +
              '<div class="scb-pagination-controls">' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-wire-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>Prev</button>' +
                '<span>Page ' + page + ' of ' + totalPages + '</span>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-wire-page="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + '>Next</button>' +
              '</div>';
          }
        }
      }

      if (pager) {
        pager.addEventListener('click', function (e) {
          var target = e.target && e.target.closest ? e.target.closest('[data-wire-page]') : null;
          if (!target || target.disabled) return;
          var nextPage = Number(target.getAttribute('data-wire-page') || 1);
          if (nextPage >= 1) {
            page = nextPage;
            renderWires();
          }
        });
      }

      renderWires();
      if (!form) return;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        btn.disabled = true;
        btn.textContent = 'Submitting to POST /api/banking/wires...';
        var fd = new FormData(form);
        var payload = {
          beneficiary: String(fd.get('beneficiary') || ''),
          swiftBic: String(fd.get('swiftBic') || ''),
          destinationCountry: String(fd.get('destinationCountry') || ''),
          amountAud: Number(fd.get('amountAud') || 0),
          reference: String(fd.get('reference') || '')
        };
        var t0 = performance.now();
        fetch('/api/banking/wires', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload)
        })
          .then(function (res) {
            return res.json().then(function (data) { return { status: res.status, ok: res.ok, data: data }; });
          })
          .then(function (res) {
            var ms = Math.round(performance.now() - t0);
            receipt.className = 'scb-receipt show ' + (res.ok ? 'ok' : 'err');
            receipt.innerHTML =
              '<div class="scb-receipt-head"><span>' +
              (res.ok ? 'Trust Disbursement Queued (HTTP ' + esc(res.status) + ' · ' + esc(ms) + ' ms)' : 'Blocked by Route Guard (HTTP ' + esc(res.status) + ')') +
              '</span></div>' +
              '<pre class="scb-pre">' + esc(JSON.stringify(res.data, null, 2)) + '</pre>';
            if (res.ok && res.data && res.data.wire) {
              wires.unshift(res.data.wire);
              page = 1;
              renderWires();
            }
          })
          .catch(function (err) {
            receipt.className = 'scb-receipt show err';
            receipt.textContent = 'Request failed: ' + (err && err.message ? err.message : String(err));
          })
          .finally(function () {
            btn.disabled = false;
            btn.textContent = 'Queue Verified Trust Disbursement';
          });
      });
    })();
  </script>`;
}

export function renderTreasuryVaultPage(ctx: PageContext): string {
  const totalAudEq = DEMO_ESCROW_MANDATES.reduce((sum, p) => sum + p.audEquivalent, 0);

  return `
    ${renderProofBanner(ctx.pass23, 'Route Guard: ALL /vault/* · all_traffic · min_identity_strength: strong (ID + SMS + AU Bank)')}

    <div class="scb-hero" style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 65%,#064e3b 100%);">
      <span class="scb-badge scb-badge-green">STRONG 3-FACTOR ESCROW VAULT UNLOCKED</span>
      <h1>Partner Escrow &amp; High-Value Trust Mandate Vault</h1>
      <p>
        Combined multi-party settlement &amp; escrow mandates: <strong>${escapeHtml(formatCurrency(totalAudEq, 'AUD'))} AUD equivalent</strong>.
        Protected with <code>gate_policy: "all_traffic"</code> and <code>min_identity_strength: "strong"</code>
        (Australian Photo ID + 3D Selfie + AU Mobile SMS + APRA Bank Small Payment).
      </p>
    </div>

    <div class="scb-card">
      <div class="scb-card-head">
        <h2>Active Property Settlement &amp; Trust Escrow Mandates</h2>
        <span class="scb-badge scb-badge-slate">Law Practice Trust Step-Up Demo</span>
      </div>
      <div class="scb-table-wrap">
        <table class="scb-table">
          <thead>
            <tr>
              <th>Escrow Mandate</th>
              <th>Currency</th>
              <th>Authority Control</th>
              <th>Target Settlement</th>
              <th style="text-align:right;">Balance</th>
              <th style="text-align:right;">AUD Equivalent</th>
            </tr>
          </thead>
          <tbody>
            ${DEMO_ESCROW_MANDATES.map(
              (pos) => `
              <tr>
                <td><strong>${escapeHtml(pos.mandate)}</strong></td>
                <td><span class="scb-badge scb-badge-blue">${escapeHtml(pos.currency)}</span></td>
                <td>${escapeHtml(pos.authorityRule)}</td>
                <td>${escapeHtml(pos.settlementDate)}</td>
                <td class="scb-num">${escapeHtml(formatCurrency(pos.balance, pos.currency))}</td>
                <td class="scb-num scb-credit">${escapeHtml(formatCurrency(pos.audEquivalent, 'AUD'))}</td>
              </tr>`,
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderBiometricPassportsPage(ctx: PageContext): string {
  const routeRuleJson = JSON.stringify(
    {
      pattern: '/biometric/*',
      methods: ['GET'],
      gate_policy: 'all_traffic',
      min_identity_strength: 'standard',
      allow_biometric: true,
      biometric_only: true,
      allowed_countries: ['*'],
      unauth_action: 'redirect',
    },
    null,
    2,
  );

  return `
    ${renderProofBanner(
      ctx.pass23,
      'Route Guard: GET /biometric/* · all_traffic · biometric_only: true · allowed_countries: ["*"] · AU SMS/Bank OFF',
    )}

    <section class="scb-hero" style="background:linear-gradient(135deg,#0b2239 0%,#0f4c5c 62%,#0f766e 100%);">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-teal">BIOMETRIC ONLY · ALL GLOBAL PASSPORTS</span>
        <span class="scb-pill-dark">biometric_only: true · AU SMS / Bank Modes OFF · 190+ Countries</span>
      </div>
      <h1>FIRB &amp; Overseas Property Buyer Onboarding (All Passports)</h1>
      <p>
        This route demonstrates <strong>Biometric-Only</strong> verification accepting <strong>all 190+ global ICAO-9303 passports</strong>
        (<code>allowed_countries: ["*"]</code>) with Australian SMS OTP and APRA Bank rails disabled
        (<code>biometric_only: true</code>). Non-resident buyers complete ARNECC-style photo ID + live 3D chromatic-flash
        liveness in Sydney RAM with 0 bytes retained.
      </p>
      <div class="scb-hero-actions">
        <button type="button" class="scb-btn scb-btn-primary" data-reset-23pass-cookie="1">Clear Cookie &amp; Re-Test Biometric-Only Flow</button>
        <a class="scb-btn scb-btn-ghost-light" href="/biometric-standard/onboarding">Compare: Cross-Border Hybrid →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/identity">Launch as 23Pass Identity Session →</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-3" style="margin-bottom:22px;">
      <div class="scb-card">
        <div class="scb-card-head" style="margin-bottom:4px;">
          <span class="scb-badge scb-badge-teal">Active Rail</span>
          <span class="scb-badge scb-badge-green">ON</span>
        </div>
        <h3>Biometric (Passport + Live 3D Face)</h3>
        <p style="margin-bottom:0;">
          MRZ checksum validation + live 3D chromatic-flash liveness and face match across all 190+ ICAO passport issuing countries (<code>["*"]</code>).
        </p>
      </div>
      <div class="scb-card">
        <div class="scb-card-head" style="margin-bottom:4px;">
          <span class="scb-badge scb-badge-slate">AU SMS &amp; Bank Rails</span>
          <span class="scb-badge scb-badge-red">OFF</span>
        </div>
        <h3>No Australian Phone or Bank Needed</h3>
        <p style="margin-bottom:0;">
          <code>biometric_only: true</code> hides AU SMS OTP and APRA Bank tabs on <code>/verify</code> and rejects SMS/Bank start attempts with <code>biometric_only_required</code>.
        </p>
      </div>
      <div class="scb-card">
        <div class="scb-card-head" style="margin-bottom:4px;">
          <span class="scb-badge scb-badge-blue">Privacy Act APP 3</span>
          <span class="scb-badge scb-badge-green">0 Bytes Stored</span>
        </div>
        <h3>Ephemeral Sydney RAM Processing</h3>
        <p style="margin-bottom:0;">
          Raw passport captures, selfies, and biometric frames are zeroed immediately after verification in Sydney—eliminating toxic passport storage at the firm.
        </p>
      </div>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>FIRB / Non-Resident Purchaser Eligibility</h2>
          <span class="scb-badge scb-badge-teal">Global Passports Accepted</span>
        </div>
        <p>
          Purpose-built for overseas property buyers, foreign directors, and international beneficiaries who do not hold an Australian mobile number or local bank account.
        </p>
        <div class="scb-table-wrap">
          <table class="scb-table">
            <thead>
              <tr>
                <th>Policy Control</th>
                <th>Configured Value</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Accepted Passports</td>
                <td><code>["*"]</code> (All 190+ ICAO Countries)</td>
                <td><span class="scb-badge scb-badge-green">Enabled</span></td>
              </tr>
              <tr>
                <td>Biometric-Only Lock</td>
                <td><code>biometric_only: true</code></td>
                <td><span class="scb-badge scb-badge-teal">Enforced</span></td>
              </tr>
              <tr>
                <td>AU Mobile SMS / APRA Bank</td>
                <td>Disabled on this route</td>
                <td><span class="scb-badge scb-badge-red">Off</span></td>
              </tr>
              <tr>
                <td>Live 3D Face Liveness</td>
                <td>Chromatic Flash + Anti-Spoof</td>
                <td><span class="scb-badge scb-badge-green">Required</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Route Guard Rule Configuration</h2>
          <span class="scb-badge scb-badge-slate">app.23pass.com.au</span>
        </div>
        <p>Exact per-route policy configured for <code>/biometric/*</code> on <code>${escapeHtml(ctx.config.hostname)}</code>:</p>
        <pre class="scb-pre">${escapeHtml(routeRuleJson)}</pre>
      </div>
    </div>
  `;
}

export function renderBiometricStandardPage(ctx: PageContext): string {
  const routeRuleJson = JSON.stringify(
    {
      pattern: '/biometric-standard/*',
      methods: ['GET'],
      gate_policy: 'all_traffic',
      min_identity_strength: 'standard',
      allow_biometric: true,
      biometric_only: false,
      allowed_countries: ['*'],
      unauth_action: 'redirect',
    },
    null,
    2,
  );

  return `
    ${renderProofBanner(
      ctx.pass23,
      'Route Guard: GET /biometric-standard/* · all_traffic · standard + allow_biometric: true · biometric_only: false · allowed_countries: ["*"]',
    )}

    <section class="scb-hero" style="background:linear-gradient(135deg,#0b2239 0%,#1d4ed8 58%,#0f766e 100%);">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-blue">BIOMETRIC + STANDARD HYBRID</span>
        <span class="scb-pill-dark">allow_biometric: true · biometric_only: false · AU Residents + Global Passports</span>
      </div>
      <h1>Cross-Border Buyer &amp; Expat Onboarding (Dual-Rail Hybrid)</h1>
      <p>
        Keeps <strong>AU Standard</strong> verification active for Australian residents (AU Photo ID + 3D Selfie + AU SMS/Bank)
        <strong>and</strong> enables <strong>Biometric Global Passports</strong> side by side—ideal for expats, joint
        domestic/overseas co-purchasers, and migrant property clients.
      </p>
      <div class="scb-hero-actions">
        <button type="button" class="scb-btn scb-btn-primary" data-reset-23pass-cookie="1">Clear Cookie &amp; Re-Test Hybrid Verify UI</button>
        <a class="scb-btn scb-btn-ghost-light" href="/biometric/passports">Compare: Biometric Only →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/transfers/wire">Compare: AU Standard Only →</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-2" style="margin-bottom:22px;">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Rail A: AU Standard VOI</h2>
          <span class="scb-badge scb-badge-orange">Active · Domestic AU</span>
        </div>
        <p>
          Australian residents verify with an Australian Driver Licence, Passport, or Photo Card + live 3D selfie + AU Mobile SMS OTP or APRA Bank small payment, then unlock future visits with 1-Tap Passkey.
        </p>
        <ul class="scb-evidence-list">
          <li><strong>Strength:</strong> <code>standard</code> (<code>default_id_sms</code> or <code>default_id_bank</code>)</li>
          <li><strong>Accepted IDs:</strong> AU Driver Licence, AU Passport, AU Photo Card</li>
          <li><strong>Returning UX:</strong> 1-Tap Passkey reuse across portals</li>
        </ul>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Rail B: Biometric Global Passports</h2>
          <span class="scb-badge scb-badge-teal">Active · All Countries (*)</span>
        </div>
        <p>
          Overseas co-purchasers and Australians living abroad verify with any global ICAO passport (<code>["*"]</code>) + live 3D biometric face check without needing an Australian SIM or local bank account.
        </p>
        <ul class="scb-evidence-list">
          <li><strong>Lane:</strong> <code>default_id_hardened</code> (Biometric ID + Live 3D Face)</li>
          <li><strong>Accepted Passports:</strong> All 190+ countries (<code>allowed_countries: ["*"]</code>)</li>
          <li><strong>Zero Storage:</strong> Ephemeral Sydney RAM processing (0 bytes stored)</li>
        </ul>
      </div>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Side-by-Side Mode Comparison on <code>${escapeHtml(ctx.config.hostname)}</code></h2>
          <span class="scb-badge scb-badge-blue">3 Live Routes</span>
        </div>
        <div class="scb-table-wrap">
          <table class="scb-table">
            <thead>
              <tr>
                <th>Demo Route</th>
                <th>AU Standard</th>
                <th>Biometric</th>
                <th>Passports</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><a href="/transfers/wire"><code>/transfers/wire</code></a></td>
                <td><span class="scb-badge scb-badge-green">ON</span></td>
                <td><span class="scb-badge scb-badge-slate">OFF</span></td>
                <td><code>["AU"]</code></td>
              </tr>
              <tr>
                <td><a href="/biometric/passports"><code>/biometric/passports</code></a></td>
                <td><span class="scb-badge scb-badge-red">OFF</span></td>
                <td><span class="scb-badge scb-badge-teal">ONLY</span></td>
                <td><code>["*"]</code> (All)</td>
              </tr>
              <tr>
                <td><strong><code>/biometric-standard/onboarding</code></strong></td>
                <td><span class="scb-badge scb-badge-green">ON</span></td>
                <td><span class="scb-badge scb-badge-teal">ON</span></td>
                <td><code>["*"]</code> (All)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Route Guard Rule Configuration</h2>
          <span class="scb-badge scb-badge-slate">app.23pass.com.au</span>
        </div>
        <p>Exact per-route policy configured for <code>/biometric-standard/*</code>:</p>
        <pre class="scb-pre">${escapeHtml(routeRuleJson)}</pre>
      </div>
    </div>
  `;
}

export function renderEmailLockedPage(ctx: PageContext): string {
  const emailFilterConfig = {
    mode: 'trusted_domains' as const,
    allowed_domains: ['23pass.com.au', '*.23pass.com.au'],
    allowed_emails: [] as string[],
    max_age_days: 30,
  };
  const expectedPolicyHash = computeEmailFilterPolicyDigest(emailFilterConfig);
  const routeRuleJson = JSON.stringify(
    {
      pattern: '/email-locked/*',
      methods: ['GET'],
      gate_policy: 'all_traffic',
      min_identity_strength: 'standard',
      email_filter: emailFilterConfig,
      unauth_action: 'redirect',
    },
    null,
    2,
  );

  return `
    ${renderProofBanner(
      ctx.pass23,
      'Route Guard: GET /email-locked/* · all_traffic · email_filter: trusted_domains ["23pass.com.au", "*.23pass.com.au"] · 30d freshness',
    )}

    <section class="scb-hero" style="background:linear-gradient(135deg,#0b2239 0%,#3b1d6a 60%,#5b21b6 100%);">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-purple">EMAIL DOMAIN LOCK · @23PASS.COM.AU</span>
        <span class="scb-pill-dark">trusted_domains: ["23pass.com.au", "*.23pass.com.au"] · Zero-PII Cookie Hash</span>
      </div>
      <h1>Practitioner &amp; Partner Desk — Locked to <code>23pass.com.au</code> Email Domains</h1>
      <p>
        Enforces an orthogonal <strong>Email Filter</strong> requiring every licensed conveyancer, solicitor, or partner
        to hold an OTP-verified email on <code>@23pass.com.au</code> (or <code>@*.23pass.com.au</code>) alongside 23Pass
        identity verification. Consumer freemail, disposable inboxes, and external domains are blocked with anti-enumeration protection.
      </p>
      <div class="scb-hero-actions">
        <button type="button" class="scb-btn scb-btn-primary" data-reset-23pass-cookie="1">Clear Cookie &amp; Re-Test @23pass.com.au Gate</button>
        <a class="scb-btn scb-btn-ghost-light" href="/identity">Try Email-Locked 23Pass Identity Session →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/verify-desk">Open 23Verify™ Anti-BEC Desk →</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-3" style="margin-bottom:22px;">
      <div class="scb-card">
        <div class="scb-submeta">Authorised Email Domains</div>
        <div class="scb-balance" style="font-size:20px;color:var(--purple);">@23pass.com.au</div>
        <div class="scb-submeta">Matches apex <code>23pass.com.au</code> &amp; subdomains <code>*.23pass.com.au</code></div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Zero-PII Edge Policy Digest</div>
        <div class="scb-balance" style="font-size:17px;"><code>${escapeHtml(expectedPolicyHash ?? '—')}</code></div>
        <div class="scb-submeta">Sealed in cookie — raw email never exposed in JWT or policy snapshot</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Email Freshness Window</div>
        <div class="scb-balance" style="font-size:20px;">30 Days</div>
        <div class="scb-submeta">Auto-revokes offboarded staff &amp; never skips AU residential IPs</div>
      </div>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Email Domain Access Policy Matrix</h2>
          <span class="scb-badge scb-badge-purple">Anti-Enumeration Enforced</span>
        </div>
        <p>
          Updating the domain allowlist immediately rotates <code>email_policy_hash</code>, invalidating older cookies across every edge node within 60 seconds.
        </p>
        <div class="scb-table-wrap">
          <table class="scb-table">
            <thead>
              <tr>
                <th>Example Email</th>
                <th>Evaluation</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>alex@23pass.com.au</code></td>
                <td>Exact domain match + OTP verified</td>
                <td><span class="scb-badge scb-badge-green">Allowed</span></td>
              </tr>
              <tr>
                <td><code>trust@ops.23pass.com.au</code></td>
                <td>Subdomain wildcard <code>*.23pass.com.au</code></td>
                <td><span class="scb-badge scb-badge-green">Allowed</span></td>
              </tr>
              <tr>
                <td><code>user@gmail.com</code></td>
                <td>Consumer freemail / not authorised</td>
                <td><span class="scb-badge scb-badge-red">Blocked</span></td>
              </tr>
              <tr>
                <td><code>contractor@partner.com.au</code></td>
                <td>External domain (<code>email_domain_not_allowed</code>)</td>
                <td><span class="scb-badge scb-badge-red">Blocked</span></td>
              </tr>
              <tr>
                <td><code>spoof@evil23pass.com.au</code></td>
                <td>Boundary-checked suffix mismatch</td>
                <td><span class="scb-badge scb-badge-red">Blocked</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Route Guard Rule Configuration</h2>
          <span class="scb-badge scb-badge-slate">app.23pass.com.au</span>
        </div>
        <p>Exact per-route policy configured for <code>/email-locked/*</code> on <code>${escapeHtml(ctx.config.hostname)}</code>:</p>
        <pre class="scb-pre">${escapeHtml(routeRuleJson)}</pre>
      </div>
    </div>
  `;
}

export function renderActionsPage(ctx: PageContext, savedPayees: readonly SavedPayee[]): string {
  const { config } = ctx;

  return `
    <div class="scb-hero">
      <span class="scb-badge scb-badge-orange">ACTION GUARD LIVE LAB (/sdk.js + POST /api/v1/verify)</span>
      <h1>Transaction-Level Identity Proofs for Client Intake &amp; Trust Approvals</h1>
      <p>
        Unlike Route Guard (which gates URL paths with a 30-day local cookie), <strong>Action Guard</strong> issues an
        <strong>atomic, single-use signed JWT</strong> scoped strictly to one submission—ideal for new matter enquiries,
        high-value trust deposit releases, settlement payee additions, and client authority changes.
      </p>
    </div>

    <div class="scb-grid scb-grid-2">
      <!-- Action 1: Declarative Drop-in Widget (New Matter Enquiry) -->
      <section id="home-loan" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>1. New Conveyancing &amp; Tax Matter Enquiry</h2>
            <p style="margin-bottom:0;">Declarative zero-JS <code>&lt;div class="pass23-widget"&gt;</code> drop-in.</p>
          </div>
          <span class="scb-badge scb-badge-blue">Silent AU Fast-Path / Overseas Popup</span>
        </div>
        <p>
          Genuine Australian clients auto-verify silently (~40–80 ms, zero popup) via <code>GET /api/v1/sdk/check</code>.
          Offshore spam bots &amp; VPNs must complete interactive verification. Submit, then click <strong>Replay Same Token</strong>
          to watch <code>POST /api/v1/verify</code> reject token reuse!
        </p>

        <form id="scb-homeloan-form" class="scb-form">
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="hl-name">Client Full Name</label>
              <input id="hl-name" name="applicantName" value="Olivia Henderson" required />
            </div>
            <div class="scb-field">
              <label for="hl-email">Email</label>
              <input id="hl-email" name="email" type="email" value="olivia.henderson@example.com.au" required />
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="hl-amount">Estimated Contract / Asset Value (AUD)</label>
              <input id="hl-amount" name="loanAmountAud" type="number" min="50000" max="5000000" value="1850000" required />
            </div>
            <div class="scb-field">
              <label for="hl-purpose">Matter Type</label>
              <select id="hl-purpose" name="purpose">
                <option value="Residential Conveyancing — Purchase">Residential Conveyancing — Purchase</option>
                <option value="Commercial Lease & Contract Review">Commercial Lease &amp; Contract Review</option>
                <option value="SMSF & Family Trust Tax Advisory">SMSF &amp; Family Trust Tax Advisory</option>
              </select>
            </div>
          </div>

          <div>
            ${
              config.isConfigured
                ? `<div class="pass23-widget" data-site="${escapeHtml(config.siteKey)}" data-auth-origin="${escapeHtml(config.authOrigin)}"></div>`
                : `<div class="scb-badge scb-badge-amber">Set PASS23_SITE_KEY to mount live /sdk.js widget</div>`
            }
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" id="scb-hl-submit" class="scb-btn scb-btn-dark">Submit Matter Enquiry</button>
            <button type="button" id="scb-hl-replay" class="scb-btn scb-btn-danger" style="display:none;">Replay Same Token (Test Attack)</button>
          </div>
        </form>
        <div id="scb-hl-receipt" class="scb-receipt"></div>
      </section>

      <!-- Action 2: Programmatic Step-Up (Trust Deposit Release) -->
      <section id="osko-transfer" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>2. Authorise A$18,500 Trust Deposit Release</h2>
            <p style="margin-bottom:0;">Programmatic SDK + server-side <code>requiredStrength: 'standard'</code>.</p>
          </div>
          <span class="scb-badge scb-badge-orange">Interactive Step-Up Required</span>
        </div>
        <p>
          Trust releases <strong>never</strong> accept a silent fast-path token. Test both buttons below: submitting a
          silent AU token is rejected by <code>POST /api/v1/verify</code> (<code>insufficient_strength</code>), whereas
          completing the interactive 23Pass popup authorises the release with a real <code>standard</code> proof!
        </p>

        <form id="scb-osko-form" class="scb-form">
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="osko-payid">Recipient Trust PayID / BSB-Account</label>
              <input id="osko-payid" name="recipient" value="settlements@bridgewaterlaw.example.com.au" required />
            </div>
            <div class="scb-field">
              <label for="osko-amount">Amount (AUD)</label>
              <input id="osko-amount" name="amountAud" type="number" min="100" max="100000" value="18500" required />
            </div>
          </div>
          <div class="scb-field">
            <label for="osko-desc">Settlement Narrative</label>
            <input id="osko-desc" name="description" value="Deposit Balance Release — 42 Cremorne Rd NSW" required />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="scb-osko-stepup-btn" class="scb-btn scb-btn-primary">Verify &amp; Authorise via 23Pass™ Popup (Standard)</button>
            <button type="button" id="scb-osko-silent-btn" class="scb-btn scb-btn-outline">Test Silent Token Rejection</button>
            <button type="button" id="scb-osko-replay" class="scb-btn scb-btn-danger" style="display:none;">Replay Same Token</button>
          </div>
        </form>
        <div id="scb-osko-receipt" class="scb-receipt"></div>
      </section>

      <!-- Action 3: Add External Settlement Payee -->
      <section id="add-payee" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>3. Register External Settlement Payee (Anti-BEC)</h2>
            <p style="margin-bottom:0;">Scam-Safe payee registration with <code>requiredStrength: 'standard'</code>.</p>
          </div>
          <span class="scb-badge scb-badge-orange">Interactive Step-Up</span>
        </div>
        <p>
          Stops account-takeover BSB injection: registering any new vendor solicitor, builder, or strata BSB requires a
          fresh single-use interactive 23Pass token bound to <code>expectedHostname: "${escapeHtml(config.hostname)}"</code>.
        </p>

        <form id="scb-payee-form" class="scb-form">
          <div class="scb-field">
            <label for="payee-name">Payee / Trust Account Name</label>
            <input id="payee-name" name="name" value="Bayside Master Builders Trust Pty Ltd" required />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="payee-bsb">BSB (6 digits)</label>
              <input id="payee-bsb" name="bsb" value="082-001" required />
            </div>
            <div class="scb-field">
              <label for="payee-acc">Account Number</label>
              <input id="payee-acc" name="accountNumber" value="7741 2093" required />
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="scb-payee-btn" class="scb-btn scb-btn-primary">Verify via 23Pass™ &amp; Save Payee</button>
            <button type="button" id="scb-payee-replay" class="scb-btn scb-btn-danger" style="display:none;">Replay Same Token</button>
          </div>
        </form>

        <div id="scb-payee-receipt" class="scb-receipt"></div>

        <div style="margin-top:16px;">
          <h3 style="margin-bottom:8px;">Verified Settlement Payees</h3>
          <div class="scb-table-wrap">
            <table class="scb-table">
              <thead>
                <tr>
                  <th>Payee</th>
                  <th>BSB / Account</th>
                  <th>Assurance</th>
                </tr>
              </thead>
              <tbody id="scb-payee-tbody">
                ${savedPayees
                  .slice(0, 5)
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${escapeHtml(p.name)}</strong><br /><span class="scb-submeta">${escapeHtml(p.bank)}</span></td>
                    <td><code>${escapeHtml(p.bsb)} · ${escapeHtml(p.accountNumber)}</code></td>
                    <td><span class="scb-badge scb-badge-green">${escapeHtml(p.verifiedVia)}</span></td>
                  </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <div id="scb-payee-pagination" class="scb-pagination"></div>
        </div>
      </section>

      <!-- Action 4: Client Authority & Travel Controls (Lite Step-Up) -->
      <section id="card-controls" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>4. Client Authority Cap &amp; Overseas Settlement Notice</h2>
            <p style="margin-bottom:0;">Low-friction <code>requiredStrength: 'lite'</code> (AU SMS or APRA Bank only).</p>
          </div>
          <span class="scb-badge scb-badge-green">Lite Interactive Step-Up</span>
        </div>
        <p>
          Not every portal update needs a photo ID check. Updating a client’s disbursement cap or notifying the practice
          of overseas travel during settlement only requires <strong>Lite</strong> verification—fast for clients, closed to bots.
        </p>

        <form id="scb-card-form" class="scb-form">
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="card-last4">Client Matter</label>
              <select id="card-last4" name="card">
                <option value="42 Cremorne Rd — Conveyancing (#4418)">42 Cremorne Rd — Conveyancing (#4418)</option>
                <option value="Henderson Family Trust — Tax (#1192)">Henderson Family Trust — Tax (#1192)</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="card-limit">Self-Service Disbursement Cap (AUD)</label>
              <select id="card-limit" name="dailyLimitAud">
                <option value="5000">A$5,000 / instruction</option>
                <option value="10000" selected>A$10,000 / instruction</option>
                <option value="20000">A$20,000 / instruction</option>
              </select>
            </div>
          </div>
          <div class="scb-field">
            <label for="card-dest">Overseas Travel Dates During Settlement (Optional)</label>
            <input id="card-dest" name="travelDestination" value="Singapore & Japan (18 Dec – 04 Jan)" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="scb-card-btn" class="scb-btn scb-btn-dark">Verify (Lite) &amp; Update Authority</button>
            <button type="button" id="scb-card-replay" class="scb-btn scb-btn-danger" style="display:none;">Replay Same Token</button>
          </div>
        </form>
        <div id="scb-card-receipt" class="scb-receipt"></div>
      </section>
    </div>
  `;
}

export function renderActionsPageHead(config: DemoPortalConfig, cspNonce?: string): string {
  if (!config.isConfigured) return '';
  const nonceAttr = cspNonce ? ` nonce="${escapeHtml(cspNonce)}"` : '';
  return `<script src="${escapeHtml(config.authOrigin)}/sdk.js"${nonceAttr} async defer></script>`;
}

export function renderActionsPageScript(
  config: DemoPortalConfig,
  initialPayees: readonly SavedPayee[] = [],
): string {
  const clientConfig = JSON.stringify({
    siteKey: config.siteKey,
    authOrigin: config.authOrigin,
    isConfigured: config.isConfigured,
    initialPayees,
  })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return `<script>
    (function () {
      var CFG = ${clientConfig};

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function showReceipt(el, ok, title, data) {
        if (!el) return;
        el.className = 'scb-receipt show ' + (ok ? 'ok' : 'err');
        el.innerHTML =
          '<div class="scb-receipt-head"><span>' + esc(title) + '</span></div>' +
          '<pre class="scb-pre">' + esc(JSON.stringify(data, null, 2)) + '</pre>';
      }

      function openInteractivePopup(returnPath) {
        if (!CFG.isConfigured || !CFG.siteKey) {
          return Promise.reject(new Error('PASS23_SITE_KEY is not configured on this demo service yet.'));
        }
        var returnTo = window.location.origin + returnPath;
        var verifyUrl =
          CFG.authOrigin +
          '/verify?site_key=' + encodeURIComponent(CFG.siteKey) +
          '&return_to=' + encodeURIComponent(returnTo) +
          '&mode=popup&reason=all_traffic';

        var w = 480, h = 720;
        var left = Math.max(0, Math.round((window.screen.width - w) / 2));
        var top = Math.max(0, Math.round((window.screen.height - h) / 2));
        var popup = window.open(
          verifyUrl,
          'pass23_verify_popup',
          'width=' + w + ',height=' + h + ',left=' + left + ',top=' + top + ',resizable=yes,scrollbars=yes'
        );
        if (!popup) {
          return Promise.reject(new Error('Popup blocked by browser. Allow popups for ' + window.location.host + ' to run interactive Action Guard verification.'));
        }
        return new Promise(function (resolve, reject) {
          var settled = false;
          var timer = setInterval(function () {
            if (popup.closed && !settled) {
              cleanup();
              reject(new Error('23Pass verification popup closed before completion.'));
            }
          }, 400);

          function cleanup() {
            settled = true;
            clearInterval(timer);
            window.removeEventListener('message', onMsg);
          }

          function onMsg(event) {
            if (event.origin !== CFG.authOrigin || event.source !== popup) return;
            var msg = event.data;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === '23pass:verified' && msg.token) {
              cleanup();
              try { popup.close(); } catch (_) {}
              resolve({
                token: String(msg.token),
                country: String(msg.country || 'AU'),
                kycLane: String(msg.kyc_lane || 'default_id_sms'),
                kycStrength: String(msg.kyc_strength || 'standard'),
                silent: false
              });
            } else if (msg.type === '23pass:error') {
              cleanup();
              try { popup.close(); } catch (_) {}
              reject(new Error(String(msg.error || '23Pass verification failed')));
            }
          }
          window.addEventListener('message', onMsg);
        });
      }

      function postJson(url, body) {
        var t0 = performance.now();
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body)
        }).then(function (res) {
          return res.json().then(function (data) {
            return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), data: data };
          });
        });
      }

      var hlForm = document.getElementById('scb-homeloan-form');
      var hlReceipt = document.getElementById('scb-hl-receipt');
      var hlReplay = document.getElementById('scb-hl-replay');
      var lastHlPayload = null;
      if (hlForm) {
        hlForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var fd = new FormData(hlForm);
          var token = String(fd.get('23pass_token') || '').trim();
          var payload = {
            applicantName: String(fd.get('applicantName') || ''),
            email: String(fd.get('email') || ''),
            loanAmountAud: Number(fd.get('loanAmountAud') || 0),
            purpose: String(fd.get('purpose') || ''),
            '23pass_token': token
          };
          if (!token) {
            showReceipt(hlReceipt, false, 'Action Guard token not ready yet', {
              hint: 'Click "Verify" on the 23Pass Action Guard widget above (or wait ~80 ms for AU silent fast-path) before submitting.'
            });
            return;
          }
          lastHlPayload = payload;
          postJson('/api/actions/home-loan', payload).then(function (res) {
            showReceipt(
              hlReceipt,
              res.ok,
              (res.ok ? 'Verified via POST /api/v1/verify' : 'Verification Rejected') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
              res.data
            );
            if (res.ok && hlReplay) hlReplay.style.display = 'inline-flex';
          });
        });
        if (hlReplay) {
          hlReplay.addEventListener('click', function () {
            if (!lastHlPayload) return;
            postJson('/api/actions/home-loan', lastHlPayload).then(function (res) {
              showReceipt(
                hlReceipt,
                false,
                'Replay Attack Result (HTTP ' + res.status + ' · ' + res.ms + ' ms — Atomic Single-Use jti)',
                res.data
              );
            });
          });
        }
      }

      var oskoForm = document.getElementById('scb-osko-form');
      var oskoReceipt = document.getElementById('scb-osko-receipt');
      var oskoStepupBtn = document.getElementById('scb-osko-stepup-btn');
      var oskoSilentBtn = document.getElementById('scb-osko-silent-btn');
      var oskoReplayBtn = document.getElementById('scb-osko-replay');
      var lastOskoPayload = null;

      function readOskoFields() {
        var fd = new FormData(oskoForm);
        return {
          recipient: String(fd.get('recipient') || ''),
          amountAud: Number(fd.get('amountAud') || 0),
          description: String(fd.get('description') || '')
        };
      }

      if (oskoStepupBtn && oskoForm) {
        oskoStepupBtn.addEventListener('click', function () {
          oskoStepupBtn.disabled = true;
          openInteractivePopup('/transfers/wire')
            .then(function (proof) {
              var payload = Object.assign(readOskoFields(), { '23pass_token': proof.token });
              lastOskoPayload = payload;
              return postJson('/api/actions/osko-transfer', payload);
            })
            .then(function (res) {
              showReceipt(
                oskoReceipt,
                res.ok,
                (res.ok ? 'Trust Deposit Release Authorised (Standard Step-Up)' : 'Release Rejected') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
                res.data
              );
              if (res.ok && oskoReplayBtn) oskoReplayBtn.style.display = 'inline-flex';
            })
            .catch(function (err) {
              showReceipt(oskoReceipt, false, 'Step-Up Cancelled or Failed', { error: err.message });
            })
            .finally(function () {
              oskoStepupBtn.disabled = false;
            });
        });
      }

      if (oskoSilentBtn && oskoForm) {
        oskoSilentBtn.addEventListener('click', function () {
          if (!window.Pass23 || typeof window.Pass23.verify !== 'function') {
            showReceipt(oskoReceipt, false, '23Pass /sdk.js not loaded', { error: 'Ensure PASS23_SITE_KEY is configured.' });
            return;
          }
          oskoSilentBtn.disabled = true;
          window.Pass23.verify({ siteKey: CFG.siteKey, authOrigin: CFG.authOrigin })
            .then(function (proof) {
              var payload = Object.assign(readOskoFields(), { '23pass_token': proof.token });
              return postJson('/api/actions/osko-transfer', payload).then(function (res) {
                showReceipt(
                  oskoReceipt,
                  res.ok,
                  (proof.silent
                    ? 'Silent AU Fast-Path Token Rejected by requiredStrength:"standard"'
                    : 'Interactive Token Verified') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
                  res.data
                );
              });
            })
            .catch(function (err) {
              showReceipt(oskoReceipt, false, 'SDK Check Failed', { error: err.message });
            })
            .finally(function () {
              oskoSilentBtn.disabled = false;
            });
        });
      }

      if (oskoReplayBtn) {
        oskoReplayBtn.addEventListener('click', function () {
          if (!lastOskoPayload) return;
          postJson('/api/actions/osko-transfer', lastOskoPayload).then(function (res) {
            showReceipt(oskoReceipt, false, 'Replay Attack Blocked (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data);
          });
        });
      }

      var payeeForm = document.getElementById('scb-payee-form');
      var payeeBtn = document.getElementById('scb-payee-btn');
      var payeeReplay = document.getElementById('scb-payee-replay');
      var payeeReceipt = document.getElementById('scb-payee-receipt');
      var payeeTbody = document.getElementById('scb-payee-tbody');
      var payeePager = document.getElementById('scb-payee-pagination');
      var payees = Array.isArray(CFG.initialPayees) ? CFG.initialPayees.slice() : [];
      var payeePage = 1;
      var payeePageSize = 5;
      var lastPayeePayload = null;

      function renderPayees() {
        if (!payeeTbody) return;
        var totalPages = Math.max(1, Math.ceil(payees.length / payeePageSize));
        if (payeePage > totalPages) payeePage = totalPages;
        var start = (payeePage - 1) * payeePageSize;
        var slice = payees.slice(start, start + payeePageSize);
        var html = '';
        for (var i = 0; i < slice.length; i++) {
          var p = slice[i];
          html +=
            '<tr>' +
              '<td><strong>' + esc(p.name) + '</strong><br /><span class="scb-submeta">' + esc(p.bank) + '</span></td>' +
              '<td><code>' + esc(p.bsb) + ' · ' + esc(p.accountNumber) + '</code></td>' +
              '<td><span class="scb-badge scb-badge-green">' + esc(p.verifiedVia) + '</span></td>' +
            '</tr>';
        }
        payeeTbody.innerHTML = html;
        if (payeePager) {
          if (totalPages <= 1) {
            payeePager.innerHTML = '';
          } else {
            var end = Math.min(payees.length, start + slice.length);
            payeePager.innerHTML =
              '<span>Showing ' + (start + 1) + '–' + end + ' of ' + payees.length + ' payees</span>' +
              '<div class="scb-pagination-controls">' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-payee-page="' + (payeePage - 1) + '"' + (payeePage <= 1 ? ' disabled' : '') + '>Prev</button>' +
                '<span>Page ' + payeePage + ' of ' + totalPages + '</span>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-payee-page="' + (payeePage + 1) + '"' + (payeePage >= totalPages ? ' disabled' : '') + '>Next</button>' +
              '</div>';
          }
        }
      }

      if (payeePager) {
        payeePager.addEventListener('click', function (e) {
          var target = e.target && e.target.closest ? e.target.closest('[data-payee-page]') : null;
          if (!target || target.disabled) return;
          var nextPage = Number(target.getAttribute('data-payee-page') || 1);
          if (nextPage >= 1) {
            payeePage = nextPage;
            renderPayees();
          }
        });
      }
      renderPayees();

      if (payeeBtn && payeeForm) {
        payeeBtn.addEventListener('click', function () {
          payeeBtn.disabled = true;
          var fd = new FormData(payeeForm);
          var fields = {
            name: String(fd.get('name') || ''),
            bsb: String(fd.get('bsb') || ''),
            accountNumber: String(fd.get('accountNumber') || '')
          };
          openInteractivePopup('/transfers/wire')
            .then(function (proof) {
              var payload = Object.assign(fields, { '23pass_token': proof.token });
              lastPayeePayload = payload;
              return postJson('/api/actions/add-payee', payload);
            })
            .then(function (res) {
              showReceipt(
                payeeReceipt,
                res.ok,
                (res.ok ? 'External Settlement Payee Added (Verified)' : 'Payee Rejected') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
                res.data
              );
              if (res.ok) {
                if (payeeReplay) payeeReplay.style.display = 'inline-flex';
                if (res.data && res.data.payee) {
                  payees.unshift(res.data.payee);
                  payeePage = 1;
                  renderPayees();
                }
              }
            })
            .catch(function (err) {
              showReceipt(payeeReceipt, false, 'Payee Verification Failed', { error: err.message });
            })
            .finally(function () {
              payeeBtn.disabled = false;
            });
        });
        if (payeeReplay) {
          payeeReplay.addEventListener('click', function () {
            if (!lastPayeePayload) return;
            postJson('/api/actions/add-payee', lastPayeePayload).then(function (res) {
              showReceipt(payeeReceipt, false, 'Replay Attack Blocked (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data);
            });
          });
        }
      }

      var cardForm = document.getElementById('scb-card-form');
      var cardBtn = document.getElementById('scb-card-btn');
      var cardReplay = document.getElementById('scb-card-replay');
      var cardReceipt = document.getElementById('scb-card-receipt');
      var lastCardPayload = null;

      if (cardBtn && cardForm) {
        cardBtn.addEventListener('click', function () {
          cardBtn.disabled = true;
          var fd = new FormData(cardForm);
          var fields = {
            card: String(fd.get('card') || ''),
            dailyLimitAud: Number(fd.get('dailyLimitAud') || 0),
            travelDestination: String(fd.get('travelDestination') || '')
          };
          openInteractivePopup('/statements/tax')
            .then(function (proof) {
              var payload = Object.assign(fields, { '23pass_token': proof.token });
              lastCardPayload = payload;
              return postJson('/api/actions/card-controls', payload);
            })
            .then(function (res) {
              showReceipt(
                cardReceipt,
                res.ok,
                (res.ok ? 'Client Authority Controls Updated (Lite Verified)' : 'Update Rejected') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
                res.data
              );
              if (res.ok && cardReplay) cardReplay.style.display = 'inline-flex';
            })
            .catch(function (err) {
              showReceipt(cardReceipt, false, 'Lite Verification Failed', { error: err.message });
            })
            .finally(function () {
              cardBtn.disabled = false;
            });
        });
        if (cardReplay) {
          cardReplay.addEventListener('click', function () {
            if (!lastCardPayload) return;
            postJson('/api/actions/card-controls', lastCardPayload).then(function (res) {
              showReceipt(cardReceipt, false, 'Replay Attack Blocked (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data);
            });
          });
        }
      }
    })();
  </script>`;
}

export function renderApiLabPage(ctx: PageContext): string {
  const endpoints = [
    {
      id: 'api-accounts',
      method: 'GET',
      path: '/api/banking/accounts',
      badge: 'foreign_only · json_401',
      tone: 'blue',
      desc: 'Client matter & trust summary API. Returns 200 OK on AU residential fast-path or verified cookie; returns JSON 401 + verify_url from overseas or AU VPNs (never an HTML redirect).',
      body: null,
    },
    {
      id: 'api-wires',
      method: 'POST',
      path: '/api/banking/wires',
      badge: 'all_traffic · standard · json_401',
      tone: 'orange',
      desc: 'Method-scoped trust disbursement API. Always returns JSON 401 until you verify via /transfers/wire (then unlocks in <0.1 ms locally via AES-256-GCM cookie).',
      body: {
        beneficiary: 'Bridgewater & Co Law Practice Trust',
        swiftBic: 'CTBAAU2SXXX',
        destinationCountry: 'NSW — PEXA Settlement (AU)',
        amountAud: 4200,
        reference: 'API-LAB-TEST',
      },
    },
    {
      id: 'api-compliance',
      method: 'POST',
      path: '/api/banking/compliance-export',
      badge: 'all_traffic · block_403',
      tone: 'red',
      desc: 'Hard-locked Law Society trust ledger audit export API configured with unauth_action: "block_403". Returns 403 Forbidden without a verified session.',
      body: { reportType: 'TRUST-AUDIT-QUARTERLY-SYNTHETIC', quarter: '2026-Q4' },
    },
    {
      id: 'api-webhook',
      method: 'POST',
      path: '/api/banking/webhooks/npp-settlement',
      badge: 'bypass_paths (Carved Out of /api/banking/*)',
      tone: 'green',
      desc: 'PEXA / NPP settlement notification webhook living inside protected /api/banking/* but listed in bypass_paths (/api/banking/webhooks/*). Always admitted with decision: "bypass_path".',
      body: { settlementId: 'PEXA-20261214-0092', status: 'SETTLED', amountAud: 18500 },
    },
    {
      id: 'api-traversal',
      method: 'POST',
      path: '/public/%2e%2e/api/banking/wires',
      badge: 'Path Canonicalization Defense',
      tone: 'amber',
      desc: 'Attempts to bypass /api/banking/wires using percent-encoded %2e%2e traversal on the wire. @23pass/node canonicalizes /public/%2e%2e/api/banking/wires -> /api/banking/wires before route matching and blocks unauthenticated requests.',
      body: {
        beneficiary: 'Traversal Test',
        swiftBic: 'CTBAAU2SXXX',
        destinationCountry: 'Australia (AU)',
        amountAud: 500,
        reference: 'CANON-CHECK',
      },
    },
  ];

  return `
    <div class="scb-hero">
      <span class="scb-badge scb-badge-orange">LIVE API ROUTE GUARD LAB</span>
      <h1>Test Method-Scoped JSON 401, Block 403, Bypass Paths &amp; Canonicalization</h1>
      <p>
        Fire live requests directly from your browser to <code>${escapeHtml(ctx.config.hostname)}</code> API routes.
        Try running them before and after verifying on <a style="color:#fed7aa;text-decoration:underline;" href="/transfers/wire">/transfers/wire</a>
        (or click <strong>Clear 23Pass Cookie</strong> above to reset!).
      </p>
    </div>

    <div class="scb-grid scb-grid-2">
      ${endpoints
        .map(
          (ep) => `
        <div class="scb-card">
          <div class="scb-card-head">
            <div>
              <span class="scb-badge scb-badge-${ep.tone}">${escapeHtml(ep.badge)}</span>
              <h3 style="margin-top:8px;"><code>${escapeHtml(ep.method)} ${escapeHtml(ep.path)}</code></h3>
            </div>
            <button
              type="button"
              class="scb-btn scb-btn-sm scb-btn-dark scb-api-probe-btn"
              data-method="${escapeHtml(ep.method)}"
              data-path="${escapeHtml(ep.path)}"
              data-target="out-${ep.id}"
              data-body="${escapeHtml(ep.body ? JSON.stringify(ep.body) : '')}"
            >Send Live Request</button>
          </div>
          <p>${escapeHtml(ep.desc)}</p>
          <div id="out-${ep.id}" class="scb-receipt"></div>
        </div>`,
        )
        .join('')}
    </div>
  `;
}

export function renderApiLabScript(): string {
  return `<script>
    (function () {
      var btns = document.querySelectorAll('.scb-api-probe-btn');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          var btn = this;
          var method = btn.getAttribute('data-method') || 'GET';
          var reqPath = btn.getAttribute('data-path') || '/';
          var targetId = btn.getAttribute('data-target');
          var rawBody = btn.getAttribute('data-body') || '';
          var out = document.getElementById(targetId);

          btn.disabled = true;
          btn.textContent = 'Calling...';
          var t0 = performance.now();
          var opts = {
            method: method,
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json' }
          };
          if (method !== 'GET' && rawBody) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = rawBody;
          }
          fetch(reqPath, opts)
            .then(function (res) {
              return res.text().then(function (txt) {
                var parsed = txt;
                try { parsed = JSON.parse(txt); } catch (_) {}
                return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), data: parsed };
              });
            })
            .then(function (res) {
              if (!out) return;
              out.className = 'scb-receipt show ' + (res.ok ? 'ok' : 'err');
              var formatted = typeof res.data === 'string' ? res.data : JSON.stringify(res.data, null, 2);
              var escapedFormatted = String(formatted)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
              out.innerHTML =
                '<div class="scb-receipt-head"><span>HTTP ' + Number(res.status) + ' · ' + Number(res.ms) + ' ms</span></div>' +
                '<pre class="scb-pre">' + escapedFormatted + '</pre>';
            })
            .catch(function (err) {
              if (!out) return;
              out.className = 'scb-receipt show err';
              out.textContent = 'Network error: ' + err.message;
            })
            .finally(function () {
              btn.disabled = false;
              btn.textContent = 'Send Live Request';
            });
        });
      }
    })();
  </script>`;
}

export function renderSetupPage(ctx: PageContext): string {
  const { config, policySummary } = ctx;
  const routeBlueprintJson = JSON.stringify(
    {
      hostname: config.hostname,
      display_name: 'Harbour Conveyancing & Advisory (23Pass Demo)',
      mode: 'enforce',
      route_strategy: 'protect_listed',
      gate_policy: 'foreign_only',
      min_identity_strength: 'standard',
      session_ttl_days: 30,
      block_au_vpns: true,
      allow_verified_bots: true,
      protected_routes: RECOMMENDED_PORTAL_ROUTES,
      bypass_paths: RECOMMENDED_BYPASS_PATHS,
    },
    null,
    2,
  );

  const middlewareSnippet = `import { Hono } from 'hono';
import { createHonoMiddleware, verifyPass23Token } from '@23pass/node';

const app = new Hono();

// 1. Route Guard — syncs routes & JWKS live every 60s from app.23pass.com.au
app.use('*', createHonoMiddleware({
  siteKey: process.env.PASS23_SITE_KEY!,
  secretKey: process.env.PASS23_SECRET_KEY!,
  authOrigin: '${config.authOrigin}',
}));

// 2. Action Guard — verify single-use token on high-risk trust deposit releases
app.post('/api/actions/osko-transfer', async (c) => {
  const body = await c.req.json();
  const check = await verifyPass23Token({
    token: body['23pass_token'],
    secretKey: process.env.PASS23_SECRET_KEY!,
    expectedHostname: '${config.hostname}',
    requiredStrength: 'standard',
  });
  if (!check.valid) return c.json(check, 403);
  return c.json({ ok: true, verification: check });
});

// 3. 23Pass Identity — create live ARNECC VOI / Global Passport session
const idRes = await fetch('${config.identityOrigin}/api/v1/identity/sessions', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.PASS23_SECRET_KEY!}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    type: 'document_selfie',
    required_strength: 'standard',
    allow_biometric: true,
    allowed_countries: ['*'],
    return_url: 'https://${config.hostname}/identity',
  }),
});

// 4. 23Verify™ — create live Anti-Vishing / Anti-BEC BSB challenge
const verifyRes = await fetch('${config.verifyOrigin}/api/v1/requests', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.PASS23_VERIFY_API_KEY!}\`, // sk_verify_...
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    kind: 'bsb_verify',
    action_summary: 'Confirm settlement trust BSB (42 Cremorne Rd)',
    bsb: '062-000',
    required_strength: 'standard',
  }),
});

// 5. 23Vault™ — create AES-256-GCM encrypted settlement PDF drop
const vaultRes = await fetch('${config.vaultOrigin}/api/v1/vault/links', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.PASS23_VAULT_API_KEY!}\`, // sk_vault_...
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    mode: 'file_drop',
    title: 'PEXA Settlement & Verified Trust BSB Instructions',
    file_name: 'HCA-Settlement-Trust-BSB-Instructions.pdf',
    file_mime_type: 'application/pdf',
    file_content_base64: pdfBase64,
    watermark_enabled: true,
    max_downloads: 1,
    required_strength: 'standard',
  }),
});`;

  return `
    <div class="scb-hero">
      <span class="scb-badge scb-badge-orange">OPEN-SOURCE ARCHITECTURE &amp; SETUP BLUEPRINT</span>
      <h1>Standalone Node.js 22 Portal + Live 23Pass™ Policy Sync</h1>
      <p>
        This demo runs as a lightweight Node.js 22 container using only published public packages
        (<code>@23pass/node</code>, <code>hono</code>) and connects directly to <code>${escapeHtml(config.authOrigin)}</code>—no
        database, no DNS cutover, and zero internal platform privileges. Inspect or fork the exact source at
        <a style="color:#fed7aa;text-decoration:underline;" href="https://github.com/23Step/23pass-demos" target="_blank" rel="noopener noreferrer">github.com/23Step/23pass-demos ↗</a>.
      </p>
    </div>

    ${renderPortalArchitectureDiagram({
      hostname: config.hostname,
      authOrigin: config.authOrigin,
      verifyOrigin: config.verifyOrigin,
      vaultOrigin: config.vaultOrigin,
    })}

    <div class="scb-grid scb-grid-2" style="margin-bottom:20px;">
      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Live Synced Policy Snapshot</h2>
          <span class="scb-badge ${policySummary.synced ? 'scb-badge-green' : 'scb-badge-amber'}">${policySummary.synced ? 'Synced' : 'Not Synced'}</span>
        </div>
        <div class="scb-table-wrap">
          <table class="scb-table">
            <tbody>
              <tr><td>Target Hostname</td><td><code>${escapeHtml(config.hostname)}</code></td></tr>
              <tr><td>Auth Origin</td><td><code>${escapeHtml(config.authOrigin)}</code></td></tr>
              <tr><td>Identity API Origin</td><td><code>${escapeHtml(config.identityOrigin)}</code></td></tr>
              <tr><td>23Verify™ Origin</td><td><code>${escapeHtml(config.verifyOrigin)}</code></td></tr>
              <tr><td>23Vault™ Origin</td><td><code>${escapeHtml(config.vaultOrigin)}</code></td></tr>
              <tr><td>Publishable Site Key</td><td><code>${config.siteKey ? escapeHtml(config.siteKey) : 'Not set'}</code></td></tr>
              <tr><td>Mode / Strategy</td><td><code>${escapeHtml(policySummary.mode ?? '—')}</code> / <code>${escapeHtml(policySummary.routeStrategy ?? '—')}</code></td></tr>
              <tr><td>Default Gate Policy</td><td><code>${escapeHtml(policySummary.gatePolicy ?? '—')}</code> (VPN block: <strong>${policySummary.blockAuVpns === null ? '—' : policySummary.blockAuVpns ? 'ON' : 'OFF'}</strong>)</td></tr>
              <tr><td>Protected Routes / Bypass</td><td><strong>${policySummary.protectedRoutesCount}</strong> rules · <strong>${policySummary.bypassPathsCount}</strong> bypass paths</td></tr>
              <tr><td>JWKS / Edge GeoIP</td><td><strong>${policySummary.jwksKeyCount}</strong> PQC key(s) · Edge GeoIP: <strong>${policySummary.geoLookupEnabled ? 'Active' : 'Standby'}</strong></td></tr>
              <tr><td>Policy ETag</td><td><code>${escapeHtml(policySummary.etag ?? '—')}</code></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="scb-card">
        <div class="scb-card-head">
          <h2>Runtime &amp; Live Demo Suite</h2>
          <span class="scb-badge scb-badge-blue">Scale to Zero</span>
        </div>
        <div class="scb-table-wrap">
          <table class="scb-table">
            <tbody>
              <tr><td>Public Source Repo</td><td><a href="https://github.com/23Step/23pass-demos" target="_blank" rel="noopener noreferrer">23Step/23pass-demos ↗</a></td></tr>
              <tr><td>Region</td><td><code>${escapeHtml(config.runtime.region)}</code> (Sydney)</td></tr>
              <tr><td>Trusted Geo Provider</td><td><code>${escapeHtml(config.trustedGeoProvider)}</code></td></tr>
              <tr><td>Health Endpoint</td><td><code>GET /health</code> (Bypassed)</td></tr>
              <tr><td>NGINX Sidecar Demo</td><td><a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.authdDemoOrigin)} ↗</a></td></tr>
              <tr><td>Cloudflare Edge Demo</td><td><a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.cloudflareDemoOrigin)} ↗</a></td></tr>
              <tr><td>Enterprise SSO Demo</td><td><a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.ssoDemoOrigin)} ↗</a></td></tr>
              <tr><td>Login Edge Demo</td><td><a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.loginDemoOrigin)} ↗</a></td></tr>
              <tr><td>OIDC Playground</td><td><a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.playgroundOidcOrigin)} ↗</a></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="scb-grid scb-grid-2">
      <div class="scb-card">
        <h2>Recommended <code>app.23pass.com.au</code> Site Configuration</h2>
        <p>Add <code>${escapeHtml(config.hostname)}</code> in your 23Pass Dashboard with these portal routes:</p>
        <pre class="scb-pre">${escapeHtml(routeBlueprintJson)}</pre>
      </div>

      <div class="scb-card">
        <h2>Actual Integration Code Running Here</h2>
        <p>Identical to how any Node.js, Hono, Next.js, or Express portal integrates 23Pass:</p>
        <pre class="scb-pre">${escapeHtml(middlewareSnippet)}</pre>
      </div>
    </div>
  `;
}
