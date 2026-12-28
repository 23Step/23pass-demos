import type { DemoPortalConfig } from '../config.js';
import type { DemoIdentitySessionDto } from '../verify-vault-types.js';
import { escapeHtml } from './layout.js';
import type { PageContext } from './pages.js';

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function safeHttpsLink(raw: string | null | undefined, allowLocalHttp: boolean): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '#';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
    if (
      allowLocalHttp &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export interface DemoIdentityPreset {
  id: string;
  label: string;
  tone: 'blue' | 'green' | 'red';
  summary: string;
  type: 'document_selfie' | 'age_check' | 'bank_and_id' | 'australian_human';
  verificationMode: 'standard' | 'biometric_only' | 'biometric_standard' | 'lite' | 'strong';
  countryPreset: 'AU' | 'AU_NZ' | 'GLOBAL' | 'FIVE_EYES' | 'CUSTOM';
  physicalCountryPreset: 'ANY' | 'AU' | 'AU_NZ' | 'FIVE_EYES' | 'CUSTOM';
  emailLock: 'off' | 'trusted_23pass' | 'work_only' | 'custom_domains';
  minAge: string;
  maxIdAgeDays: string;
  requireHardwareKey: boolean;
  requireMedicare: boolean;
  allowReturningPasskey: boolean;
  allowedDocumentTypes: string[];
  requiredScopes: string[];
  auStateScope: string;
  countryScope: string;
  clientReferenceId: string;
}

export const DEMO_IDENTITY_PRESETS: readonly DemoIdentityPreset[] = [
  {
    id: 'standard-au-kyc',
    label: 'ARNECC VOI — Minimal AU Proof (Zero Metadata)',
    tone: 'blue',
    summary:
      'Minimal AU Standard VOI: Australian photo ID + 3D selfie with zero extra scopes — omits document type, expiry, issuing country, and IP geolocation from the report & signed JWT.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: [],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-VOI-4418',
  },
  {
    id: 'voi-scoped-metadata',
    label: 'ARNECC VOI — Scoped Metadata + IP Location',
    tone: 'green',
    summary:
      'Explicitly requests `identity:document_metadata` and `location:country` so the user sees both scopes transparently on the 23Pass consent screen and the report includes doc type, expiry, nationality, and IP country.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: ['identity:document_metadata', 'location:country'],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-VOI-META-2026',
  },
  {
    id: 'biometric-all-passports',
    label: 'FIRB Overseas — Biometric Only (Minimal)',
    tone: 'green',
    summary:
      'Turns off AU SMS/Bank rails (`biometric_only: true`) and accepts all 190+ ICAO passports globally (`["*"]`) with minimal `verified_human` scope only (no passport country, expiry, or IP leaked).',
    type: 'document_selfie',
    verificationMode: 'biometric_only',
    countryPreset: 'GLOBAL',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: [],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-FIRB-GLOBAL-2026',
  },
  {
    id: 'biometric-country-scoped',
    label: 'FIRB Overseas — ID Country Scope Only',
    tone: 'blue',
    summary:
      'Accepts all global ICAO passports (`["*"]`) and requests ONLY `identity:country` so the report discloses `identity_country` without exposing passport expiry, nationality, liveness method, or IP location.',
    type: 'document_selfie',
    verificationMode: 'biometric_only',
    countryPreset: 'GLOBAL',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: ['identity:country'],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-FIRB-COUNTRY-2026',
  },
  {
    id: 'biometric-plus-standard',
    label: 'Cross-Border Hybrid (AU + Global)',
    tone: 'blue',
    summary:
      'Keeps AU Standard rails active for local purchasers while enabling Global Biometric Passports side-by-side (`biometric_only: false`).',
    type: 'document_selfie',
    verificationMode: 'biometric_standard',
    countryPreset: 'GLOBAL',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: [],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-HYBRID-2026',
  },
  {
    id: 'au-geofenced-medicare',
    label: 'AU Geofenced + Medicare + Fresh ID (90d)',
    tone: 'red',
    summary:
      'Requires physical presence in Australia (`allowed_physical_countries: ["AU"]`), supplementary AU Medicare Card (`require_medicare: true`), fresh ID within 90 days, and explicit `location:country` reporting.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    physicalCountryPreset: 'AU',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '90',
    requireHardwareKey: false,
    requireMedicare: true,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: ['location:country'],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-AU-MEDICARE-90D',
  },
  {
    id: 'age-18-plus',
    label: 'Zero-DOB Age 18+ Capacity Check',
    tone: 'green',
    summary:
      'Returns cryptographic `age:18+` scope for contract execution & director declarations without persisting raw date of birth or leaking document metadata.',
    type: 'age_check',
    verificationMode: 'standard',
    countryPreset: 'AU',
    physicalCountryPreset: 'ANY',
    emailLock: 'off',
    minAge: '18',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: [],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-AGE18-2026',
  },
  {
    id: 'strong-bank-and-id',
    label: 'Strong 3FA / 4FA Trust Signatory',
    tone: 'red',
    summary:
      'Highest assurance tier (AU SMS + APRA Bank + Photo ID) for PEXA settlement authorities, SMSF trustees, and corporate directors. Toggle FIDO2 Hardware Key below for Strong 4FA (AAL3).',
    type: 'bank_and_id',
    verificationMode: 'strong',
    countryPreset: 'AU',
    physicalCountryPreset: 'AU',
    emailLock: 'off',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: ['bank:name_matched'],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-STRONG-TRUST-2026',
  },
  {
    id: 'email-locked-23pass',
    label: 'Practitioner Email-Locked (@23pass.com.au)',
    tone: 'blue',
    summary:
      'Requires OTP-verified email on `23pass.com.au` or `*.23pass.com.au` alongside identity verification for licensed practitioners.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    physicalCountryPreset: 'ANY',
    emailLock: 'trusted_23pass',
    minAge: '',
    maxIdAgeDays: '',
    requireHardwareKey: false,
    requireMedicare: false,
    allowReturningPasskey: true,
    allowedDocumentTypes: [],
    requiredScopes: [],
    auStateScope: '',
    countryScope: '',
    clientReferenceId: 'HCA-PRACTITIONER-2026',
  },
];

function statusTone(status: string): string {
  switch (status) {
    case 'verified':
      return 'green';
    case 'processing':
      return 'blue';
    case 'requires_input':
      return 'amber';
    case 'canceled':
    case 'expired':
      return 'red';
    default:
      return 'slate';
  }
}

export function renderIdentityPage(
  ctx: PageContext,
  initialSessions: readonly DemoIdentitySessionDto[],
  returnedSession?: { sessionId: string; status: string } | null,
): string {
  const { config } = ctx;
  const defaultPreset = DEMO_IDENTITY_PRESETS[0]!;

  return `
    <section class="scb-hero">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-orange">23PASS™ IDENTITY LIVE LAB · ${escapeHtml(config.identityOrigin)}</span>
        <span class="scb-pill-dark">Programmable KYC REST API (<code>POST /api/v1/identity/sessions</code>)</span>
      </div>
      <h1>Scope-Gated KYC, Global Passports &amp; Zero-DOB Proofs — With Zero ID Storage</h1>
      <p>
        Configure and launch live <strong>23Pass Identity</strong> verification sessions directly from Harbour Conveyancing &amp; Advisory’s backend.
        Test strict <strong>scope-gated disclosure</strong> (minimal Yes/No proofs vs. opt-in metadata, blind record matching, and consented details),
        separate <strong>ID country</strong> vs. <strong>physical IP geofencing</strong>, <strong>FIDO2 4FA</strong>, <strong>AU Medicare add-on</strong>,
        <strong>KYC freshness</strong>, and <strong>email domain locks</strong>—then inspect the signed report and pairwise <code>p23id_...</code> subject live.
      </p>
      <div class="scb-hero-actions">
        <a class="scb-btn scb-btn-primary" href="#identity-builder">Create Live Identity Session →</a>
        <a class="scb-btn scb-btn-ghost-light" href="#identity-feed">Live Session Feed (${initialSessions.length})</a>
        <a class="scb-btn scb-btn-ghost-light" href="/biometric/passports">Try FIRB Biometric Route →</a>
        <a class="scb-btn scb-btn-ghost-light" href="/email-locked/portal">Try @23pass.com.au Route Lock →</a>
      </div>
    </section>

    ${
      returnedSession
        ? `<div class="scb-card" style="margin-bottom:20px;border-left:4px solid var(--${returnedSession.status === 'verified' ? 'green' : 'blue'});">
            <div class="scb-card-head" style="margin-bottom:4px;">
              <strong>Returned from 23Pass Identity Hosted Flow</strong>
              <span class="scb-badge scb-badge-${statusTone(returnedSession.status)}">${escapeHtml(returnedSession.status.toUpperCase())}</span>
            </div>
            <p style="margin-bottom:0;">
              Session <code>${escapeHtml(returnedSession.sessionId)}</code> returned to Harbour Conveyancing &amp; Advisory. Refreshing live structured Verification Report below…
            </p>
          </div>`
        : ''
    }

    <div class="scb-grid scb-grid-4" style="margin-bottom:22px;">
      <div class="scb-card">
        <div class="scb-submeta">API Endpoint</div>
        <div class="scb-balance" style="font-size:18px;">/api/v1/identity/sessions</div>
        <div class="scb-submeta">Origin: <code>${escapeHtml(config.identityOrigin)}</code></div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Stored Raw ID Photos</div>
        <div class="scb-balance" style="font-size:21px;color:var(--green);">0 Bytes</div>
        <div class="scb-submeta">Ephemeral Sydney RAM · APP 3 &amp; APP 9</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Disclosure Model</div>
        <div class="scb-balance" style="font-size:21px;color:var(--teal);">Scope-Gated</div>
        <div class="scb-submeta">Report &amp; JWT emit only consented scopes</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Live API Status</div>
        <div class="scb-balance" style="font-size:21px;">${config.identityConfigured ? 'Ready' : 'Keys Pending'}</div>
        <div class="scb-submeta">${config.identityConfigured ? 'Bearer API key mounted' : 'Configure PASS23_SECRET_KEY or PASS23_IDENTITY_API_KEY'}</div>
      </div>
    </div>

    <div class="scb-grid scb-grid-2" style="margin-bottom:22px;align-items:start;" id="identity-builder">
      <section class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>1. Configure &amp; Create a Live 23Pass Identity Session</h2>
            <p style="margin-bottom:0;">Pick a preset or customize scopes, assurance, countries, geofencing, freshness, document filters, and blind matching.</p>
          </div>
          <span class="scb-badge scb-badge-orange">Hosted Session API</span>
        </div>

        <div class="scb-preset-row" role="group" aria-label="23Pass Identity scenario presets">
          ${DEMO_IDENTITY_PRESETS.map(
            (p) => `
            <button
              type="button"
              class="scb-preset-btn scb-preset-${p.tone}"
              data-id-preset="${escapeHtml(p.id)}"
            >${escapeHtml(p.label)}</button>`,
          ).join('')}
        </div>

        <p id="scb-id-preset-note" class="scb-submeta" style="margin-bottom:14px;">${escapeHtml(defaultPreset.summary)}</p>

        <form id="scb-identity-form" class="scb-form">
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="id-type">Session Template (<code>type</code>)</label>
              <select id="id-type" name="type">
                <option value="document_selfie" selected>document_selfie — Photo ID + Live 3D Selfie</option>
                <option value="age_check">age_check — Zero-DOB Age Threshold</option>
                <option value="bank_and_id">bank_and_id — Strong 3-Factor (Bank + ID + SMS)</option>
                <option value="australian_human">australian_human — Lite AU Resident Check</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="id-mode">Verification Mode</label>
              <select id="id-mode" name="verificationMode">
                <option value="standard" selected>AU Standard (ID + 3D Selfie + SMS/Bank)</option>
                <option value="biometric_only">Biometric Only (All Passports · No SMS/Bank)</option>
                <option value="biometric_standard">Biometric + Standard Hybrid (AU + Global)</option>
                <option value="lite">Lite (AU SMS or APRA Bank · No ID)</option>
                <option value="strong">Strong 3-Factor (AU SMS + Bank + Photo ID)</option>
              </select>
            </div>
          </div>

          <div class="scb-field-row">
            <div class="scb-field">
              <label for="id-countries">ID / Document Countries (<code>allowed_countries</code>)</label>
              <select id="id-countries" name="countryPreset">
                <option value="AU" selected>Australia Only (["AU"])</option>
                <option value="AU_NZ">Australia &amp; New Zealand (["AU","NZ"])</option>
                <option value="GLOBAL">Global — All Passports (["*"])</option>
                <option value="FIVE_EYES">Five Eyes (["AU","NZ","GB","US","CA"])</option>
                <option value="CUSTOM">Custom ISO-2 List…</option>
              </select>
              <input id="id-countries-custom" type="text" placeholder="e.g. AU, US, GB, SG" maxlength="80" style="display:none;margin-top:4px;" aria-label="Custom allowed document country ISO-2 codes" />
            </div>
            <div class="scb-field">
              <label for="id-physical-countries">Physical / IP Location (<code>allowed_physical_countries</code>)</label>
              <select id="id-physical-countries" name="physicalCountryPreset">
                <option value="ANY" selected>Any Country (["*"] · Travellers OK)</option>
                <option value="AU">Physically in Australia Only (["AU"])</option>
                <option value="AU_NZ">Australia &amp; New Zealand (["AU","NZ"])</option>
                <option value="FIVE_EYES">Five Eyes (["AU","NZ","GB","US","CA"])</option>
                <option value="CUSTOM">Custom ISO-2 List…</option>
              </select>
              <input id="id-physical-countries-custom" type="text" placeholder="e.g. AU, NZ, GB" maxlength="80" style="display:none;margin-top:4px;" aria-label="Custom allowed physical country ISO-2 codes" />
            </div>
          </div>

          <div class="scb-field-row">
            <div class="scb-field">
              <label for="id-email-lock">Email Filter (<code>email_filter</code>)</label>
              <select id="id-email-lock" name="emailLock">
                <option value="off" selected>Off (Any client)</option>
                <option value="trusted_23pass">Locked to 23pass.com.au &amp; *.23pass.com.au</option>
                <option value="work_only">Work / Corporate Emails Only (Block Freemail)</option>
                <option value="custom_domains">Custom Trusted Domains…</option>
              </select>
              <div id="id-email-custom-wrap" style="display:none;margin-top:4px;gap:6px;flex-direction:column;">
                <input id="id-email-domains" type="text" placeholder="e.g. acme.com.au, *.lawfirm.com.au" maxlength="200" aria-label="Custom trusted email domains" />
                <input id="id-email-max-age" type="number" min="1" max="3650" placeholder="Email freshness max_age_days (optional, e.g. 30)" aria-label="Email verification max age in days" />
              </div>
            </div>
            <div class="scb-field">
              <label for="id-min-age">Minimum Age Proof</label>
              <select id="id-min-age" name="minAge">
                <option value="" selected>None</option>
                <option value="16">16+ (age:16+ · ID-verified)</option>
                <option value="18">18+ (age:18+ · ID-verified)</option>
                <option value="21">21+ (age:21+ · ID-verified)</option>
                <option value="25">25+ (age:25+ · ID-verified)</option>
                <option value="65">65+ (age:65+ · ID-verified)</option>
                <option value="declared:18">18+ Lite Self-Declared (age_declared:18+)</option>
              </select>
            </div>
          </div>

          <div class="scb-field-row">
            <div class="scb-field">
              <label for="id-max-age-days">KYC Freshness (<code>max_id_age_days</code>)</label>
              <select id="id-max-age-days" name="maxIdAgeDays">
                <option value="" selected>Any age (default)</option>
                <option value="30">Within 30 days</option>
                <option value="90">Within 90 days (AML/CDD)</option>
                <option value="180">Within 180 days</option>
                <option value="365">Within 365 days</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="id-ref">Matter / Client Reference ID</label>
              <input id="id-ref" name="clientReferenceId" value="${escapeHtml(defaultPreset.clientReferenceId)}" maxlength="100" required />
            </div>
            <div class="scb-field">
              <label for="id-exp">Expiry Window</label>
              <select id="id-exp" name="expiresInMinutes">
                <option value="10">10 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30" selected>30 minutes</option>
              </select>
            </div>
          </div>

          <!-- Scoping Section: Strictly Scope-Gated Metadata & Proof Scopes -->
          <div style="border:1px solid var(--teal-border);border-radius:10px;padding:12px;background:var(--teal-soft);display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:12.5px;color:var(--teal);">Opt-In Verification Metadata Scopes (<code>required_scopes</code>)</strong>
              <span class="scb-badge scb-badge-teal">Standard Tier · Shown on Consent Screen</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <label style="display:inline-flex;align-items:center;gap:7px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="identity:document_metadata" />
                <span><code>identity:document_metadata</code> — Doc type, issuing country, nationality, expiry date, liveness &amp; timestamps</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:7px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="identity:country" />
                <span><code>identity:country</code> — Verified photo ID issuing country ISO-2 only (no expiry or doc type)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:7px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="location:country" />
                <span><code>location:country</code> — Current physical network IP country &amp; Australian VPN signal</span>
              </label>
            </div>
            <span class="scb-submeta" style="color:#0f514e;">
              Leave all unchecked for strict zero-metadata Yes/No proofs. Checked scopes appear explicitly on the user’s 23Pass confirmation screen and unlock matching fields in the JSON report &amp; <code>signed_evidence_jwt</code>.
            </span>
          </div>

          <!-- Standard Proof Scopes & Assurance Toggles -->
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;background:var(--surface-muted);display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:12.5px;color:var(--ink);">Proof Scopes, Assurance &amp; Add-Ons</strong>
              <span class="scb-badge scb-badge-green">Non-PII Yes/No</span>
            </div>

            <div style="display:flex;gap:14px;flex-wrap:wrap;">
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-require-hwk" />
                <span><code>require_hardware_key</code> (FIDO2 USB/NFC · 4FA)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-require-medicare" />
                <span><code>require_medicare</code> (AU Medicare Card)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-allow-returning" checked />
                <span><code>allow_returning_passkey</code> (1-Tap Reuse)</span>
              </label>
            </div>

            <div style="display:flex;gap:14px;flex-wrap:wrap;">
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="au_medicare" />
                <span><code>au_medicare</code></span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="bank:apra_adi" />
                <span><code>bank:apra_adi</code> (AU Bank)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-scope-check="bank:name_matched" />
                <span><code>bank:name_matched</code> (ID ↔ Bank Name)</span>
              </label>
            </div>

            <div class="scb-field-row">
              <div class="scb-field">
                <label for="id-au-state-scope">AU Issuing State Scope (<code>au_state:*</code>)</label>
                <select id="id-au-state-scope">
                  <option value="" selected>None</option>
                  <option value="au_state:NSW">au_state:NSW (New South Wales)</option>
                  <option value="au_state:VIC">au_state:VIC (Victoria)</option>
                  <option value="au_state:QLD">au_state:QLD (Queensland)</option>
                  <option value="au_state:WA">au_state:WA (Western Australia)</option>
                  <option value="au_state:SA">au_state:SA (South Australia)</option>
                  <option value="au_state:TAS">au_state:TAS (Tasmania)</option>
                  <option value="au_state:ACT">au_state:ACT (Australian Capital Territory)</option>
                  <option value="au_state:NT">au_state:NT (Northern Territory)</option>
                  <option value="au_state:COMMONWEALTH">au_state:COMMONWEALTH (AU Passport / ImmiCard)</option>
                </select>
              </div>
              <div class="scb-field">
                <label for="id-country-scope">Specific ID Country Scope (<code>country:*</code>)</label>
                <select id="id-country-scope">
                  <option value="" selected>None</option>
                  <option value="country:AU">country:AU (Australia)</option>
                  <option value="country:NZ">country:NZ (New Zealand)</option>
                  <option value="country:GB">country:GB (United Kingdom)</option>
                  <option value="country:US">country:US (United States)</option>
                  <option value="country:CA">country:CA (Canada)</option>
                  <option value="country:SG">country:SG (Singapore)</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Collapsible: Accepted Document Types -->
          <details style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:#fff;">
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:var(--ink);">
              Accepted Document Types (<code>options.allowed_document_types</code>) — Optional Restrict
            </summary>
            <div style="margin-top:10px;display:flex;gap:12px;flex-wrap:wrap;">
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-doc-type="au_driver_licence" />
                <span><code>au_driver_licence</code></span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-doc-type="au_passport" />
                <span><code>au_passport</code></span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-doc-type="au_photo_card" />
                <span><code>au_photo_card</code></span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-doc-type="au_immicard" />
                <span><code>au_immicard</code></span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12.5px;margin:0;cursor:pointer;">
                <input type="checkbox" data-doc-type="global_passport" />
                <span><code>global_passport</code></span>
              </label>
            </div>
            <span class="scb-submeta" style="display:block;margin-top:6px;">
              Leave all unchecked to accept the default document set for the selected country filter.
            </span>
          </details>

          <!-- Collapsible: Blind Record Matching & Higher-Tier Scopes -->
          <details style="border:1px solid var(--amber-border);border-radius:10px;padding:10px 12px;background:var(--amber-soft);">
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:var(--amber);">
              Blind Identity Matching &amp; Higher-Tier Scopes (KYB Verified / Regulated Enterprise)
            </summary>
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:12px;">
              <span class="scb-submeta" style="color:#78350f;">
                23Pass enforces org <code>verification_tier</code> server-side: unentitled scopes cleanly return <code>403 scope_not_entitled</code>. Blind match inputs are encrypted in transit and never revealed back in plaintext.
              </span>

              <div style="display:flex;flex-direction:column;gap:8px;">
                <strong style="font-size:12px;color:var(--ink);">Blind Record Match &amp; Locks (Zero-Disclosure Yes/No)</strong>
                <div class="scb-field-row">
                  <div class="scb-field">
                    <label for="id-exp-name">Expected Full Name (<code>identity:name_match</code> · KYB+)</label>
                    <input id="id-exp-name" type="text" placeholder="e.g. Jane Elizabeth Citizen" maxlength="140" />
                  </div>
                  <div class="scb-field">
                    <label for="id-exp-birth-ym">Expected Birth Month (<code>YYYY-MM</code> · KYB+)</label>
                    <input id="id-exp-birth-ym" type="text" placeholder="e.g. 1990-05" maxlength="10" />
                  </div>
                </div>
                <div class="scb-field-row">
                  <div class="scb-field">
                    <label for="id-exp-dob">Expected Exact DOB (<code>YYYY-MM-DD</code> · Regulated)</label>
                    <input id="id-exp-dob" type="text" placeholder="e.g. 1990-05-14" maxlength="16" />
                  </div>
                  <div class="scb-field">
                    <label for="id-exp-email">Expected Email (<code>email:match</code> · KYB+)</label>
                    <input id="id-exp-email" type="email" placeholder="e.g. client@example.com.au" maxlength="254" />
                  </div>
                </div>
                <div class="scb-field-row">
                  <div class="scb-field">
                    <label for="id-exp-mobile">Expected AU Mobile Lock (<code>expected_mobile</code>)</label>
                    <input id="id-exp-mobile" type="text" placeholder="e.g. +61 412 345 678" maxlength="32" />
                  </div>
                  <div class="scb-field">
                    <label for="id-exp-sub">Returning Subject Lock (<code>expected_pairwise_sub</code>)</label>
                    <input id="id-exp-sub" type="text" placeholder="e.g. p23id_8c887395..." maxlength="80" />
                  </div>
                </div>
                <div class="scb-field-row">
                  <div class="scb-field">
                    <label for="id-exp-bsb">Expected BSB (<code>bank:match</code> · KYB+)</label>
                    <input id="id-exp-bsb" type="text" placeholder="e.g. 062-000" maxlength="16" />
                  </div>
                  <div class="scb-field">
                    <label for="id-exp-acct">Expected Account Number (<code>bank:match</code>)</label>
                    <input id="id-exp-acct" type="text" placeholder="e.g. 10482911" maxlength="24" />
                  </div>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:6px;">
                <strong style="font-size:12px;color:var(--ink);">Consented Personal Details &amp; DVS Scopes (Explicit User Consent Checkbox)</strong>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;">
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:name_display" />
                    <span><code>identity:name_display</code> (KYB+)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:birth_ym_display" />
                    <span><code>identity:birth_ym_display</code> (Regulated)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:dob_display" />
                    <span><code>identity:dob_display</code> (Regulated)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:address_display" />
                    <span><code>identity:address_display</code> (Regulated)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:au_document_dvs" />
                    <span><code>identity:au_document_dvs</code> (Regulated · DVS)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:passport_dvs" />
                    <span><code>identity:passport_dvs</code> (Regulated · DVS)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="identity:au_medicare_dvs" />
                    <span><code>identity:au_medicare_dvs</code> (Regulated · DVS)</span>
                  </label>
                  <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:12px;margin:0;cursor:pointer;">
                    <input type="checkbox" data-scope-check="bank:details_display" />
                    <span><code>bank:details_display</code> (Regulated)</span>
                  </label>
                </div>
                <div class="scb-field-row" style="margin-top:4px;">
                  <div class="scb-field">
                    <label for="id-disclosed-ttl">Disclosed Claims TTL (min, 5–120)</label>
                    <input id="id-disclosed-ttl" type="number" min="5" max="120" placeholder="Default 15" />
                  </div>
                  <div class="scb-field">
                    <label for="id-dvs-purpose">DVS Consent Purpose (<code>dvs_consent.purpose</code>)</label>
                    <input id="id-dvs-purpose" type="text" placeholder="e.g. ARNECC property VOI / AML CDD" maxlength="200" />
                  </div>
                </div>
              </div>
            </div>
          </details>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="submit" id="scb-id-submit" class="scb-btn scb-btn-primary">
              Create Live 23Pass Identity Session
            </button>
            <span class="scb-submeta">Returns hosted <code>auth.23pass.com/id/ids_…</code> URL &amp; redirects back here on completion.</span>
          </div>
        </form>

        <div id="scb-id-receipt" class="scb-receipt"></div>
      </section>

      <section class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>2. Exact Upstream API Payload Preview</h2>
            <p style="margin-bottom:0;">Live preview of the JSON sent to <code>POST ${escapeHtml(config.identityOrigin)}/api/v1/identity/sessions</code>.</p>
          </div>
          <span id="scb-id-privacy-pill" class="scb-badge scb-badge-green">Minimal Yes/No Only</span>
        </div>
        <pre id="scb-id-payload-preview" class="scb-pre">{}</pre>
        <div style="margin-top:16px;">
          <h3>Strict Scope-Gated Verification Reports</h3>
          <ul class="scb-evidence-list" style="margin-top:6px;">
            <li><strong>Zero Surprise Leakage:</strong> Default sessions omit <code>doc_type</code>, <code>issuing_country</code>, <code>nationality</code>, <code>id_expiry_date</code>, <code>country</code> (IP), and <code>is_au_vpn</code> from both the JSON report and <code>signed_evidence_jwt</code>.</li>
            <li><strong>Transparent User Consent:</strong> Requesting <code>identity:document_metadata</code>, <code>identity:country</code>, <code>location:country</code>, blind matches, or display scopes surfaces each scope on the user’s 23Pass confirmation screen before anything is shared.</li>
            <li><strong>Separated Country Controls:</strong> Filter accepted IDs (<code>allowed_countries</code>) independently from physical IP location (<code>allowed_physical_countries</code>) so verified citizens travelling overseas still pass unless geofenced.</li>
            <li><strong>Instant Redaction:</strong> Click <code>Redact Claims</code> on any verified session to scrub ephemeral claims, document metadata, and country fields on demand.</li>
          </ul>
        </div>
      </section>
    </div>

    <section class="scb-card" id="identity-feed">
      <div class="scb-card-head">
        <div>
          <h2>Live 23Pass Identity Sessions (This Demo Session)</h2>
          <p style="margin-bottom:0;">
            Open any generated hosted URL to complete verification on <code>${escapeHtml(config.authOrigin)}</code>. Status and structured Verification Reports refresh automatically.
          </p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span id="scb-id-poll-badge" class="scb-badge scb-badge-slate">Session scoped · Auto-refresh ready</span>
          <button type="button" id="scb-id-refresh-all" class="scb-btn scb-btn-sm scb-btn-outline">Refresh Statuses</button>
        </div>
      </div>

      <div id="scb-identity-sessions-list" style="display:flex;flex-direction:column;gap:12px;">
        ${
          initialSessions.length === 0
            ? `<p class="scb-submeta" style="margin:8px 0;">No 23Pass Identity sessions created yet in this browser session. Use a preset above to create a live session.</p>`
            : initialSessions
                .map((sess) => {
                  const safeUrl = safeHttpsLink(sess.url, config.allowInsecureLocalCookie);
                  const opts = sess.options;
                  const countries = Array.isArray(opts?.allowed_countries)
                    ? opts.allowed_countries.join(', ')
                    : 'AU';
                  const modeLabel = opts?.biometric_only
                    ? 'Biometric Only'
                    : opts?.allow_biometric
                      ? `Biometric + ${sess.required_strength.toUpperCase()}`
                      : sess.required_strength.toUpperCase();
                  return `
                  <article class="scb-feed-item ${sess.status === 'verified' ? 'scb-feed-item-verified' : ''}">
                    <div class="scb-card-head" style="margin-bottom:8px;">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                        <span class="scb-code-pill">${escapeHtml(sess.id)}</span>
                        <span class="scb-badge scb-badge-${statusTone(sess.status)}">${escapeHtml(sess.status.toUpperCase())}</span>
                        <span class="scb-badge scb-badge-blue">${escapeHtml(modeLabel)}</span>
                        <span class="scb-badge scb-badge-slate">IDs: ${escapeHtml(countries)}</span>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${safeUrl !== '#' ? `<a class="scb-btn scb-btn-sm scb-btn-primary" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Open Hosted Flow ↗</a>` : ''}
                        <button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-id-refresh="${escapeHtml(sess.id)}">Refresh</button>
                      </div>
                    </div>
                    <div class="scb-submeta">
                      Template: <code>${escapeHtml(sess.type)}</code> · Ref: <code>${escapeHtml(sess.client_reference_id ?? '—')}</code> · Scopes: <code>${escapeHtml((sess.required_scopes ?? []).join(', ') || 'au_human')}</code>
                    </div>
                  </article>`;
                })
                .join('')
        }
      </div>
    </section>
  `;
}

export function renderIdentityPageScript(
  config: DemoPortalConfig,
  initialSessions: readonly DemoIdentitySessionDto[],
  returnedSessionId?: string | null,
): string {
  const bootstrap = safeJsonForScript({
    identityOrigin: config.identityOrigin,
    allowLocalHttp: config.allowInsecureLocalCookie,
    presets: DEMO_IDENTITY_PRESETS,
    initialSessions,
    returnedSessionId: returnedSessionId ?? null,
  });

  return `<script>
    (function () {
      var CFG = ${bootstrap};
      var sessions = Array.isArray(CFG.initialSessions) ? CFG.initialSessions.slice() : [];
      var form = document.getElementById('scb-identity-form');
      var submitBtn = document.getElementById('scb-id-submit');
      var receiptEl = document.getElementById('scb-id-receipt');
      var previewEl = document.getElementById('scb-id-payload-preview');
      var privacyPillEl = document.getElementById('scb-id-privacy-pill');
      var presetNoteEl = document.getElementById('scb-id-preset-note');
      var feedEl = document.getElementById('scb-identity-sessions-list');
      var pollBadge = document.getElementById('scb-id-poll-badge');
      var refreshAllBtn = document.getElementById('scb-id-refresh-all');

      var typeEl = document.getElementById('id-type');
      var modeEl = document.getElementById('id-mode');
      var countriesEl = document.getElementById('id-countries');
      var countriesCustomEl = document.getElementById('id-countries-custom');
      var physCountriesEl = document.getElementById('id-physical-countries');
      var physCountriesCustomEl = document.getElementById('id-physical-countries-custom');
      var emailLockEl = document.getElementById('id-email-lock');
      var emailCustomWrapEl = document.getElementById('id-email-custom-wrap');
      var emailDomainsEl = document.getElementById('id-email-domains');
      var emailMaxAgeEl = document.getElementById('id-email-max-age');
      var minAgeEl = document.getElementById('id-min-age');
      var maxIdAgeEl = document.getElementById('id-max-age-days');
      var refEl = document.getElementById('id-ref');
      var expEl = document.getElementById('id-exp');
      var hwkEl = document.getElementById('id-require-hwk');
      var medicareEl = document.getElementById('id-require-medicare');
      var allowReturningEl = document.getElementById('id-allow-returning');
      var auStateScopeEl = document.getElementById('id-au-state-scope');
      var countryScopeEl = document.getElementById('id-country-scope');

      var expNameEl = document.getElementById('id-exp-name');
      var expBirthYmEl = document.getElementById('id-exp-birth-ym');
      var expDobEl = document.getElementById('id-exp-dob');
      var expEmailEl = document.getElementById('id-exp-email');
      var expMobileEl = document.getElementById('id-exp-mobile');
      var expBsbEl = document.getElementById('id-exp-bsb');
      var expAcctEl = document.getElementById('id-exp-acct');
      var expSubEl = document.getElementById('id-exp-sub');
      var disclosedTtlEl = document.getElementById('id-disclosed-ttl');
      var dvsPurposeEl = document.getElementById('id-dvs-purpose');

      var scopeCheckboxes = Array.prototype.slice.call(document.querySelectorAll('[data-scope-check]'));
      var docTypeCheckboxes = Array.prototype.slice.call(document.querySelectorAll('[data-doc-type]'));

      var METADATA_SCOPES = {
        'identity:document_metadata': true,
        'identity:country': true,
        'location:country': true
      };
      var DISPLAY_SCOPES = {
        'identity:name_display': true,
        'identity:birth_ym_display': true,
        'identity:dob_display': true,
        'identity:address_display': true,
        'identity:au_document_dvs': true,
        'identity:passport_dvs': true,
        'identity:au_medicare_dvs': true,
        'bank:details_display': true
      };

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function safeUrl(raw) {
        if (!raw) return '#';
        try {
          var u = new URL(String(raw));
          if (u.protocol === 'https:') return u.toString();
          if (CFG.allowLocalHttp && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
            return u.toString();
          }
        } catch (_) {}
        return '#';
      }

      function badgeTone(status) {
        if (status === 'verified') return 'green';
        if (status === 'processing') return 'blue';
        if (status === 'requires_input') return 'amber';
        if (status === 'canceled' || status === 'expired') return 'red';
        return 'slate';
      }

      function parseCustomIsoList(raw, fallback) {
        var parts = String(raw || '').split(/[\\s,]+/);
        var out = [];
        for (var i = 0; i < parts.length; i++) {
          var code = parts[i].trim().toUpperCase();
          if (code === '*') return ['*'];
          if (/^[A-Z]{2}$/.test(code) && out.indexOf(code) === -1) out.push(code);
        }
        return out.length > 0 ? out.slice(0, 20) : fallback;
      }

      function resolveCountryPreset(preset, customRaw, fallback) {
        if (preset === 'ANY' || preset === 'GLOBAL') return ['*'];
        if (preset === 'AU_NZ') return ['AU', 'NZ'];
        if (preset === 'FIVE_EYES') return ['AU', 'NZ', 'GB', 'US', 'CA'];
        if (preset === 'CUSTOM') return parseCustomIsoList(customRaw, fallback);
        return ['AU'];
      }

      function syncConditionalInputs() {
        if (countriesCustomEl && countriesEl) {
          countriesCustomEl.style.display = countriesEl.value === 'CUSTOM' ? 'block' : 'none';
        }
        if (physCountriesCustomEl && physCountriesEl) {
          physCountriesCustomEl.style.display = physCountriesEl.value === 'CUSTOM' ? 'block' : 'none';
        }
        if (emailCustomWrapEl && emailLockEl) {
          emailCustomWrapEl.style.display = emailLockEl.value === 'custom_domains' ? 'flex' : 'none';
        }
      }

      function collectSelectedScopes(minAgeRaw) {
        var out = [];
        function add(s) {
          if (s && out.indexOf(s) === -1) out.push(s);
        }
        for (var i = 0; i < scopeCheckboxes.length; i++) {
          if (scopeCheckboxes[i].checked) {
            add(scopeCheckboxes[i].getAttribute('data-scope-check'));
          }
        }
        if (auStateScopeEl && auStateScopeEl.value) add(auStateScopeEl.value);
        if (countryScopeEl && countryScopeEl.value) add(countryScopeEl.value);
        if (minAgeRaw === 'declared:18') add('age_declared:18+');
        return out;
      }

      function collectSelectedDocTypes() {
        var out = [];
        for (var i = 0; i < docTypeCheckboxes.length; i++) {
          if (docTypeCheckboxes[i].checked) {
            out.push(docTypeCheckboxes[i].getAttribute('data-doc-type'));
          }
        }
        return out;
      }

      function buildRequestPayload() {
        var type = typeEl ? typeEl.value : 'document_selfie';
        var mode = modeEl ? modeEl.value : 'standard';
        var countries = resolveCountryPreset(
          countriesEl ? countriesEl.value : 'AU',
          countriesCustomEl ? countriesCustomEl.value : '',
          ['AU']
        );
        var physicalCountries = resolveCountryPreset(
          physCountriesEl ? physCountriesEl.value : 'ANY',
          physCountriesCustomEl ? physCountriesCustomEl.value : '',
          ['*']
        );
        var emailLock = emailLockEl ? emailLockEl.value : 'off';
        var minAgeRaw = minAgeEl ? minAgeEl.value : '';
        var maxIdAgeRaw = maxIdAgeEl ? maxIdAgeEl.value : '';
        var clientReferenceId = refEl ? refEl.value.trim() : '';
        var expiresInMinutes = expEl ? Number(expEl.value || 30) : 30;
        var requiredScopes = collectSelectedScopes(minAgeRaw);
        var allowedDocumentTypes = collectSelectedDocTypes();

        var payload = {
          type: type,
          verificationMode: mode,
          allowedCountries: countries,
          allowedPhysicalCountries: physicalCountries,
          emailLock: emailLock,
          clientReferenceId: clientReferenceId,
          expiresInMinutes: expiresInMinutes
        };
        if (minAgeRaw && minAgeRaw.indexOf('declared:') !== 0) {
          payload.minAge = Number(minAgeRaw);
        }
        if (maxIdAgeRaw) payload.maxIdAgeDays = Number(maxIdAgeRaw);
        if (hwkEl && hwkEl.checked) payload.requireHardwareKey = true;
        if (medicareEl && medicareEl.checked) payload.requireMedicare = true;
        if (allowReturningEl && !allowReturningEl.checked) payload.allowReturningPasskey = false;
        if (allowedDocumentTypes.length > 0) payload.allowedDocumentTypes = allowedDocumentTypes;
        if (requiredScopes.length > 0) payload.requiredScopes = requiredScopes;

        if (emailLock === 'custom_domains' && emailDomainsEl) {
          var doms = emailDomainsEl.value.split(/[\\s,]+/).map(function (d) { return d.trim(); }).filter(Boolean);
          if (doms.length > 0) payload.emailDomains = doms;
          if (emailMaxAgeEl && emailMaxAgeEl.value) payload.emailMaxAgeDays = Number(emailMaxAgeEl.value);
        }

        if (expNameEl && expNameEl.value.trim()) payload.expectedFullName = expNameEl.value.trim();
        if (expBirthYmEl && expBirthYmEl.value.trim()) payload.expectedBirthYm = expBirthYmEl.value.trim();
        if (expDobEl && expDobEl.value.trim()) payload.expectedDob = expDobEl.value.trim();
        if (expEmailEl && expEmailEl.value.trim()) payload.expectedEmail = expEmailEl.value.trim();
        if (expMobileEl && expMobileEl.value.trim()) payload.expectedMobile = expMobileEl.value.trim();
        if (expBsbEl && expBsbEl.value.trim()) payload.expectedBsb = expBsbEl.value.trim();
        if (expAcctEl && expAcctEl.value.trim()) payload.expectedAccountNumber = expAcctEl.value.trim();
        if (expSubEl && expSubEl.value.trim()) payload.expectedPairwiseSub = expSubEl.value.trim();
        if (disclosedTtlEl && disclosedTtlEl.value) payload.disclosedClaimsTtlMinutes = Number(disclosedTtlEl.value);
        if (dvsPurposeEl && dvsPurposeEl.value.trim()) payload.dvsConsentPurpose = dvsPurposeEl.value.trim();

        return payload;
      }

      function buildUpstreamPreview(req) {
        var up = {
          type: req.type,
          return_url: window.location.origin + '/identity',
          expires_in_minutes: req.expiresInMinutes
        };
        if (req.clientReferenceId) up.client_reference_id = req.clientReferenceId;
        if (req.minAge) up.min_age = req.minAge;
        if (Array.isArray(req.requiredScopes) && req.requiredScopes.length > 0) {
          up.required_scopes = req.requiredScopes;
        }
        if (req.requireHardwareKey) up.require_hardware_key = true;
        if (req.requireMedicare) up.require_medicare = true;
        if (req.maxIdAgeDays) up.max_id_age_days = req.maxIdAgeDays;
        if (req.disclosedClaimsTtlMinutes) up.disclosed_claims_ttl_minutes = req.disclosedClaimsTtlMinutes;
        if (req.dvsConsentPurpose) up.dvs_consent = { purpose: req.dvsConsentPurpose };
        if (req.expectedFullName) up.expected_full_name = req.expectedFullName;
        if (req.expectedBirthYm) up.expected_birth_ym = req.expectedBirthYm;
        if (req.expectedDob) up.expected_dob = req.expectedDob;
        if (req.expectedEmail) up.expected_email = req.expectedEmail;
        if (req.expectedMobile) up.expected_mobile = req.expectedMobile;
        if (req.expectedBsb && req.expectedAccountNumber) {
          up.expected_bsb = req.expectedBsb;
          up.expected_account_number = req.expectedAccountNumber;
        }
        if (req.expectedPairwiseSub) up.expected_pairwise_sub = req.expectedPairwiseSub;

        if (req.verificationMode === 'biometric_only') {
          up.required_strength = 'standard';
          up.allow_biometric = true;
          up.biometric_only = true;
          up.allowed_countries = req.allowedCountries;
        } else if (req.verificationMode === 'biometric_standard') {
          up.required_strength = 'standard';
          up.allow_biometric = true;
          up.biometric_only = false;
          up.allowed_countries = req.allowedCountries;
        } else if (req.verificationMode === 'strong') {
          up.required_strength = 'strong';
          up.allow_biometric = false;
          up.biometric_only = false;
          up.allowed_countries = ['AU'];
        } else {
          up.required_strength = req.verificationMode;
          up.allow_biometric = req.allowedCountries.indexOf('*') !== -1 || req.allowedCountries.some(function (c) { return c !== 'AU'; });
          up.biometric_only = false;
          up.allowed_countries = req.allowedCountries;
        }

        if (Array.isArray(req.allowedPhysicalCountries) && req.allowedPhysicalCountries.indexOf('*') === -1) {
          up.allowed_physical_countries = req.allowedPhysicalCountries;
        }

        var opts = {};
        if (req.allowReturningPasskey === false) opts.allow_returning_passkey = false;
        if (Array.isArray(req.allowedDocumentTypes) && req.allowedDocumentTypes.length > 0) {
          opts.allowed_document_types = req.allowedDocumentTypes;
        }
        if (Object.keys(opts).length > 0) up.options = opts;

        if (req.emailLock === 'trusted_23pass') {
          up.email_filter = {
            mode: 'trusted_domains',
            allowed_domains: ['23pass.com.au', '*.23pass.com.au'],
            max_age_days: 30
          };
        } else if (req.emailLock === 'work_only') {
          up.email_filter = {
            mode: 'work_only',
            allowed_domains: [],
            max_age_days: null
          };
        } else if (req.emailLock === 'custom_domains' && Array.isArray(req.emailDomains) && req.emailDomains.length > 0) {
          up.email_filter = {
            mode: 'trusted_domains',
            allowed_domains: req.emailDomains,
            max_age_days: req.emailMaxAgeDays || null
          };
        }
        return up;
      }

      function syncPreview() {
        syncConditionalInputs();
        var req = buildRequestPayload();
        var up = buildUpstreamPreview(req);
        if (previewEl) {
          previewEl.textContent = JSON.stringify(up, null, 2);
        }
        if (privacyPillEl) {
          var scopes = req.requiredScopes || [];
          var hasDisplay = scopes.some(function (s) { return Boolean(DISPLAY_SCOPES[s]); });
          var hasMeta = scopes.some(function (s) { return Boolean(METADATA_SCOPES[s]); });
          var hasBlindMatch = Boolean(
            req.expectedFullName || req.expectedBirthYm || req.expectedDob || req.expectedEmail || (req.expectedBsb && req.expectedAccountNumber)
          );
          if (hasDisplay) {
            privacyPillEl.className = 'scb-badge scb-badge-amber';
            privacyPillEl.textContent = 'Consented Details (Explicit Consent)';
          } else if (hasMeta) {
            privacyPillEl.className = 'scb-badge scb-badge-teal';
            privacyPillEl.textContent = 'Includes Opt-In Metadata Scopes';
          } else if (hasBlindMatch) {
            privacyPillEl.className = 'scb-badge scb-badge-purple';
            privacyPillEl.textContent = 'Private Yes/No + Blind Match';
          } else {
            privacyPillEl.className = 'scb-badge scb-badge-green';
            privacyPillEl.textContent = 'Minimal Yes/No Only';
          }
        }
      }

      function upsertSession(sess) {
        if (!sess || !sess.id) return;
        var idx = -1;
        for (var i = 0; i < sessions.length; i++) {
          if (sessions[i].id === sess.id) { idx = i; break; }
        }
        if (idx >= 0) {
          sessions[idx] = sess;
        } else {
          sessions.unshift(sess);
        }
      }

      function renderFeed() {
        if (!feedEl) return;
        if (!sessions.length) {
          feedEl.innerHTML = '<p class="scb-submeta" style="margin:8px 0;">No 23Pass Identity sessions created yet in this browser session. Use a preset above to create a live session.</p>';
          return;
        }
        var html = '';
        for (var i = 0; i < sessions.length; i++) {
          var s = sessions[i];
          var opts = s.options || {};
          var countries = Array.isArray(opts.allowed_countries) ? opts.allowed_countries.join(', ') : 'AU';
          var physCountries = Array.isArray(opts.allowed_physical_countries) ? opts.allowed_physical_countries.join(', ') : '';
          var modeLabel = opts.biometric_only
            ? 'Biometric Only'
            : opts.allow_biometric
              ? 'Biometric + ' + String(s.required_strength || 'standard').toUpperCase()
              : String(s.required_strength || 'standard').toUpperCase();
          var extraBadges = '';
          if (physCountries) extraBadges += '<span class="scb-badge scb-badge-teal">IP: ' + esc(physCountries) + '</span>';
          if (s.require_hardware_key) extraBadges += '<span class="scb-badge scb-badge-red">FIDO2 4FA</span>';
          if (s.require_medicare || opts.require_medicare) extraBadges += '<span class="scb-badge scb-badge-green">Medicare</span>';
          if (s.max_id_age_days || opts.max_id_age_days) extraBadges += '<span class="scb-badge scb-badge-amber">Fresh &le;' + esc(s.max_id_age_days || opts.max_id_age_days) + 'd</span>';
          if (opts.allow_returning_passkey === false) extraBadges += '<span class="scb-badge scb-badge-amber">Fresh Scan</span>';
          if (opts.email_filter_public && opts.email_filter_public.mode && opts.email_filter_public.mode !== 'off') {
            extraBadges += '<span class="scb-badge scb-badge-purple">Email: ' + esc(opts.email_filter_public.mode) + '</span>';
          }
          var link = safeUrl(s.url);
          var report = s.last_verification_report;
          var reportHtml = '';
          if (report) {
            var docCheck = report.document_check || {};
            var disclosedItems = [];
            if (docCheck.doc_type) disclosedItems.push('Doc: <code>' + esc(docCheck.doc_type) + '</code>');
            if (report.identity_country) disclosedItems.push('ID Country: <code>' + esc(report.identity_country) + '</code>');
            if (report.country) disclosedItems.push('IP Country: <code>' + esc(report.country) + '</code>');
            if (report.disclosed_claims) disclosedItems.push('Disclosed Claims: <strong>Yes</strong>');
            var disclosurePill = disclosedItems.length > 0
              ? '<span class="scb-kv">' + disclosedItems.join(' · ') + '</span>'
              : '<span class="scb-badge scb-badge-teal">Minimal Proof · Zero Unrequested Metadata</span>';
            reportHtml =
              '<div style="margin-top:10px;padding:12px;border-radius:8px;background:#fff;border:1px solid var(--green-border);">' +
                '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;">' +
                  '<span class="scb-badge scb-badge-green">VERIFIED REPORT</span>' +
                  '<span class="scb-kv">Subject: <code>' + esc(report.verified_user_id) + '</code></span>' +
                  '<span class="scb-kv">Lane: <code>' + esc(report.verified_lane) + '</code></span>' +
                  '<span class="scb-kv">Zero-Storage: <strong>' + (docCheck.ephemeral_zero_storage ? '0 bytes retained' : 'Yes') + '</strong></span>' +
                  disclosurePill +
                '</div>' +
                '<pre class="scb-pre" style="margin-top:6px;">' + esc(JSON.stringify(report, null, 2)) + '</pre>' +
              '</div>';
          }
          html +=
            '<article class="scb-feed-item ' + (s.status === 'verified' ? 'scb-feed-item-verified' : s.status === 'canceled' || s.status === 'expired' ? 'scb-feed-item-blocked' : '') + '">' +
              '<div class="scb-card-head" style="margin-bottom:8px;">' +
                '<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;">' +
                  '<span class="scb-code-pill">' + esc(s.id) + '</span>' +
                  '<span class="scb-badge scb-badge-' + badgeTone(s.status) + '">' + esc(String(s.status || '').toUpperCase()) + '</span>' +
                  '<span class="scb-badge scb-badge-blue">' + esc(modeLabel) + '</span>' +
                  '<span class="scb-badge scb-badge-slate">IDs: ' + esc(countries) + '</span>' +
                  extraBadges +
                '</div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                  (link !== '#' && s.status === 'requires_input'
                    ? '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Open Hosted Flow ↗</a>'
                    : '') +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-id-refresh="' + esc(s.id) + '">Refresh</button>' +
                  (s.status === 'requires_input'
                    ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-danger" data-id-cancel="' + esc(s.id) + '">Cancel</button>'
                    : '') +
                  (s.status === 'verified' && !s.redacted_at
                    ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-id-redact="' + esc(s.id) + '">Redact Claims</button>'
                    : '') +
                '</div>' +
              '</div>' +
              '<div class="scb-submeta">' +
                'Template: <code>' + esc(s.type) + '</code> · Ref: <code>' + esc(s.client_reference_id || '—') + '</code> · Scopes: <code>' + esc((s.required_scopes || []).join(', ') || 'au_human') + '</code>' +
                (s.redacted_at ? ' · <span class="scb-badge scb-badge-slate">Redacted</span>' : '') +
              '</div>' +
              reportHtml +
            '</article>';
        }
        feedEl.innerHTML = html;
      }

      function refreshOne(id) {
        return fetch('/api/identity/sessions/' + encodeURIComponent(id), {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' }
        })
          .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (res) {
            if (res.ok && res.data && res.data.session) {
              upsertSession(res.data.session);
              renderFeed();
            }
          })
          .catch(function () {});
      }

      var presetBtns = document.querySelectorAll('[data-id-preset]');
      for (var i = 0; i < presetBtns.length; i++) {
        presetBtns[i].addEventListener('click', function () {
          var pid = this.getAttribute('data-id-preset');
          var found = null;
          for (var j = 0; j < CFG.presets.length; j++) {
            if (CFG.presets[j].id === pid) { found = CFG.presets[j]; break; }
          }
          if (!found) return;
          if (typeEl) typeEl.value = found.type;
          if (modeEl) modeEl.value = found.verificationMode;
          if (countriesEl) countriesEl.value = found.countryPreset;
          if (countriesCustomEl) countriesCustomEl.value = '';
          if (physCountriesEl) physCountriesEl.value = found.physicalCountryPreset;
          if (physCountriesCustomEl) physCountriesCustomEl.value = '';
          if (emailLockEl) emailLockEl.value = found.emailLock;
          if (emailDomainsEl) emailDomainsEl.value = '';
          if (emailMaxAgeEl) emailMaxAgeEl.value = '';
          if (minAgeEl) minAgeEl.value = found.minAge;
          if (maxIdAgeEl) maxIdAgeEl.value = found.maxIdAgeDays;
          if (refEl) refEl.value = found.clientReferenceId;
          if (hwkEl) hwkEl.checked = Boolean(found.requireHardwareKey);
          if (medicareEl) medicareEl.checked = Boolean(found.requireMedicare);
          if (allowReturningEl) allowReturningEl.checked = found.allowReturningPasskey !== false;
          if (auStateScopeEl) auStateScopeEl.value = found.auStateScope || '';
          if (countryScopeEl) countryScopeEl.value = found.countryScope || '';

          var presetScopes = found.requiredScopes || [];
          for (var k = 0; k < scopeCheckboxes.length; k++) {
            var sc = scopeCheckboxes[k].getAttribute('data-scope-check');
            scopeCheckboxes[k].checked = presetScopes.indexOf(sc) !== -1;
          }
          var presetDocs = found.allowedDocumentTypes || [];
          for (var d = 0; d < docTypeCheckboxes.length; d++) {
            var dt = docTypeCheckboxes[d].getAttribute('data-doc-type');
            docTypeCheckboxes[d].checked = presetDocs.indexOf(dt) !== -1;
          }
          [expNameEl, expBirthYmEl, expDobEl, expEmailEl, expMobileEl, expBsbEl, expAcctEl, expSubEl, disclosedTtlEl, dvsPurposeEl].forEach(function (el) {
            if (el) el.value = '';
          });
          if (presetNoteEl) presetNoteEl.textContent = found.summary;
          syncPreview();
        });
      }

      if (form) {
        form.addEventListener('change', function (e) {
          if (e.target === modeEl && modeEl) {
            if (modeEl.value === 'biometric_only' && countriesEl && countriesEl.value === 'AU') {
              countriesEl.value = 'GLOBAL';
            } else if (modeEl.value === 'strong' && countriesEl) {
              countriesEl.value = 'AU';
            }
          }
          syncPreview();
        });
        form.addEventListener('input', syncPreview);

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Creating Live 23Pass Identity Session...';
          }
          var payload = buildRequestPayload();
          var t0 = performance.now();
          fetch('/api/identity/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(payload)
          })
            .then(function (res) {
              return res.json().then(function (data) {
                return { ok: res.ok, status: res.status, ms: Math.round(performance.now() - t0), data: data };
              });
            })
            .then(function (res) {
              if (receiptEl) {
                receiptEl.className = 'scb-receipt show ' + (res.ok ? 'ok' : 'err');
                var linkHtml = '';
                if (res.ok && res.data && res.data.session && res.data.session.url) {
                  var safeHosted = safeUrl(res.data.session.url);
                  if (safeHosted !== '#') {
                    linkHtml = '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(safeHosted) + '" target="_blank" rel="noopener noreferrer">Launch Hosted Identity Flow ↗</a>';
                  }
                }
                receiptEl.innerHTML =
                  '<div class="scb-receipt-head"><span>' +
                    (res.ok ? '23Pass Identity Session Created (HTTP ' + res.status + ' · ' + res.ms + ' ms)' : 'Session Creation Failed (HTTP ' + res.status + ')') +
                  '</span>' + linkHtml + '</div>' +
                  '<pre class="scb-pre">' + esc(JSON.stringify(res.data, null, 2)) + '</pre>';
              }
              if (res.ok && res.data && res.data.session) {
                upsertSession(res.data.session);
                renderFeed();
              }
            })
            .catch(function (err) {
              if (receiptEl) {
                receiptEl.className = 'scb-receipt show err';
                receiptEl.textContent = 'Request failed: ' + (err && err.message ? err.message : String(err));
              }
            })
            .finally(function () {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Create Live 23Pass Identity Session';
              }
            });
        });
      }

      if (feedEl) {
        feedEl.addEventListener('click', function (e) {
          var refreshTarget = e.target && e.target.closest ? e.target.closest('[data-id-refresh]') : null;
          if (refreshTarget) {
            var rid = refreshTarget.getAttribute('data-id-refresh');
            if (rid) {
              refreshTarget.disabled = true;
              refreshOne(rid).finally(function () { refreshTarget.disabled = false; });
            }
            return;
          }
          var cancelTarget = e.target && e.target.closest ? e.target.closest('[data-id-cancel]') : null;
          if (cancelTarget) {
            var cid = cancelTarget.getAttribute('data-id-cancel');
            if (cid) {
              cancelTarget.disabled = true;
              fetch('/api/identity/sessions/' + encodeURIComponent(cid) + '/cancel', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' }
              })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                  if (data && data.session) { upsertSession(data.session); renderFeed(); }
                })
                .finally(function () { cancelTarget.disabled = false; });
            }
            return;
          }
          var redactTarget = e.target && e.target.closest ? e.target.closest('[data-id-redact]') : null;
          if (redactTarget) {
            var redId = redactTarget.getAttribute('data-id-redact');
            if (redId) {
              redactTarget.disabled = true;
              fetch('/api/identity/sessions/' + encodeURIComponent(redId) + '/redact', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' }
              })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                  if (data && data.session) { upsertSession(data.session); renderFeed(); }
                })
                .finally(function () { redactTarget.disabled = false; });
            }
          }
        });
      }

      if (refreshAllBtn) {
        refreshAllBtn.addEventListener('click', function () {
          var active = sessions.slice(0, 6);
          if (!active.length) return;
          refreshAllBtn.disabled = true;
          Promise.all(active.map(function (s) { return refreshOne(s.id); })).finally(function () {
            refreshAllBtn.disabled = false;
          });
        });
      }

      setInterval(function () {
        if (document.hidden) return;
        var pending = sessions.filter(function (s) {
          return s.status === 'requires_input' || s.status === 'processing';
        });
        if (!pending.length) {
          if (pollBadge) pollBadge.textContent = 'Session scoped · All sessions settled';
          return;
        }
        if (pollBadge) pollBadge.textContent = 'Live polling ' + pending.length + ' active session(s)…';
        Promise.all(pending.slice(0, 4).map(function (s) { return refreshOne(s.id); }));
      }, 4000);

      syncPreview();
      renderFeed();
      if (CFG.returnedSessionId) {
        refreshOne(CFG.returnedSessionId);
      }
    })();
  </script>`;
}
