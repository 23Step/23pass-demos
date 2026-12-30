import type { DemoPortalConfig } from '../config.js';
import type { DemoIdentitySessionDto } from '../identity-types.js';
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

    <form id="scb-identity-form" class="scb-ps-stack">
      <!-- 1. V1 Privacy Firewall Pipeline + Collapsed-by-Default Tabbed Advanced Drawer -->
      <section class="scb-card" id="identity-builder">
        <div class="scb-card-head" style="margin-bottom:6px;">
          <div>
            <h2>1. Data Minimization &amp; Privacy Firewall Pipeline</h2>
            <p style="margin-bottom:0;">Configure what users provide, what 23Pass checks privately in Sydney RAM, and what crosses the consent firewall into your signed JWT.</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span id="scb-id-privacy-pill" class="scb-badge scb-badge-green">0 Disclosed Scopes · Minimal Yes/No Only</span>
            <span class="scb-badge scb-badge-orange">Hosted Session API</span>
          </div>
        </div>

        <!-- Compact Quick-Preset Strip -->
        <div class="scb-pipe-quickbar">
          <div class="scb-pipe-quick-pills" role="group" aria-label="Quick compliance presets">
            <span class="scb-pipe-quick-label">Quick preset:</span>
            <button type="button" class="scb-preset-btn scb-preset-blue is-active" data-id-preset="standard-au-kyc">ARNECC VOI Minimal</button>
            <button type="button" class="scb-preset-btn scb-preset-green" data-id-preset="voi-scoped-metadata">ARNECC + Metadata</button>
            <button type="button" class="scb-preset-btn scb-preset-blue" data-id-preset="biometric-country-scoped">FIRB Country Only</button>
            <button type="button" class="scb-preset-btn scb-preset-red" data-id-preset="au-geofenced-medicare">AU + Medicare 90d</button>
            <button type="button" class="scb-preset-btn scb-preset-green" data-id-preset="age-18-plus">Age 18+ Zero-DOB</button>
            <button type="button" class="scb-preset-btn scb-preset-red" data-id-preset="strong-bank-and-id">Strong 3FA Trust</button>
          </div>
          <span id="scb-id-active-preset-badge" class="scb-submeta">Active: <strong>${escapeHtml(defaultPreset.label)}</strong></span>
        </div>

        <!-- 4-Stage Horizontal Privacy Firewall Pipeline -->
        <div class="scb-pipe-grid" role="region" aria-label="4-Stage Privacy Firewall Pipeline">
          <!-- Stage 1: User Provides -->
          <div class="scb-pipe-stage">
            <div class="scb-pipe-stage-head">1. User Provides</div>
            <button type="button" id="scb-pipe-in-id" class="scb-pipe-btn is-on" disabled>
              <span id="scb-pipe-in-id-label">Photo ID + Live 3D Selfie</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">✓</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-in="bank" aria-pressed="false">
              <span>AU SMS + APRA Bank (3FA)</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-in="medicare" aria-pressed="false">
              <span>AU Medicare Card</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-in="fido2" aria-pressed="false">
              <span>FIDO2 Hardware Key (4FA)</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
          </div>

          <!-- Stage 2: Checked Privately in Sydney RAM -->
          <div class="scb-pipe-stage scb-pipe-stage-ram">
            <div class="scb-pipe-stage-head">2. Checked in Sydney RAM</div>
            <button type="button" class="scb-pipe-btn is-on" data-pipe-ram="auDoc" aria-pressed="true">
              <span id="scb-pipe-ram-doc-label">AU Documents Only</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">🔒</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-ram="auIp" aria-pressed="false">
              <span id="scb-pipe-ram-ip-label">Physically in Australia</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-ram="age18" aria-pressed="false">
              <span id="scb-pipe-ram-age-label">Age 18+ (Zero-DOB)</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
            <button type="button" class="scb-pipe-btn" data-pipe-ram="fresh90" aria-pressed="false">
              <span id="scb-pipe-ram-fresh-label">Fresh ID ≤ 90d</span>
              <span class="scb-pipe-btn-mark" aria-hidden="true">+</span>
            </button>
            <div class="scb-pipe-ram-foot">Raw ID photos &amp; DOB wiped immediately.</div>
          </div>

          <!-- Zero-Leak Privacy Firewall Divider -->
          <div class="scb-pipe-firewall" aria-hidden="true">
            <span class="scb-pipe-firewall-icon">🛡️</span>
            <span class="scb-pipe-firewall-label">Privacy Firewall</span>
          </div>

          <!-- Stage 3: Consent Gate -->
          <div class="scb-pipe-stage scb-pipe-stage-consent" role="group" aria-label="Consent Gate Disclosure Level">
            <div class="scb-pipe-stage-head">3. Consent Gate</div>
            <button type="button" class="scb-pipe-gate-btn is-active" data-pipe-gate="zero" data-ps-level="0">Zero Metadata</button>
            <button type="button" class="scb-pipe-gate-btn" data-pipe-gate="country" data-ps-level="1">Country ISO-2</button>
            <button type="button" class="scb-pipe-gate-btn" data-pipe-gate="booleans" data-ps-level="2">Proof Booleans</button>
            <button type="button" class="scb-pipe-gate-btn" data-pipe-gate="audit" data-ps-level="3">Full Audit Trail</button>
            <div id="scb-pipe-custom-note" class="scb-pipe-custom-note" hidden>Custom scopes active</div>
          </div>

          <!-- Stage 4: Your App JWT -->
          <div class="scb-pipe-stage scb-pipe-stage-jwt">
            <div class="scb-pipe-stage-head">4. Your App JWT</div>
            <div id="scb-pipe-jwt-claims" class="scb-pipe-claims">
              <span class="scb-pipe-claim scb-pipe-claim-ok">verified: true</span>
            </div>
            <div id="scb-pipe-jwt-empty" class="scb-pipe-jwt-empty">Strict zero-metadata proof.</div>
          </div>
        </div>

        <p id="scb-id-preset-note" class="scb-submeta" style="margin:10px 0 0;">${escapeHtml(defaultPreset.summary)}</p>

        <!-- Collapsed-by-Default Tabbed Advanced Drawer (All Original Controls) -->
        <div class="scb-adv-box" id="scb-adv-panel">
          <button
            type="button"
            id="scb-adv-toggle"
            class="scb-adv-toggle"
            aria-expanded="false"
            aria-controls="scb-adv-body"
          >
            <span class="scb-adv-toggle-left">
              <span id="scb-adv-caret" class="scb-adv-caret" aria-hidden="true">▸</span>
              <span>
                <span class="scb-adv-title" style="display:block;">Advanced Options (All Parameters &amp; 9 Audited Recipes)</span>
                <span class="scb-adv-sub">Session template, verification mode, custom countries, email lock, document types, granular scopes, blind matching &amp; DVS</span>
              </span>
            </span>
            <span class="scb-adv-toggle-right">
              <span id="scb-adv-summary-badge" class="scb-badge scb-badge-slate">0 scopes · 22+ controls</span>
              <span id="scb-adv-toggle-label" class="scb-adv-action">Expand</span>
            </span>
          </button>

          <div id="scb-adv-body" class="scb-adv-body" hidden>
            <div class="scb-adv-tabs" role="tablist" aria-label="Advanced configuration sections">
              <button type="button" role="tab" aria-selected="true" class="scb-adv-tab is-active" data-adv-tab="private">
                Verified Privately Inside 23Pass
              </button>
              <button type="button" role="tab" aria-selected="false" class="scb-adv-tab" data-adv-tab="scopes">
                Disclosed to Your App (Scopes)
              </button>
              <button type="button" role="tab" aria-selected="false" class="scb-adv-tab" data-adv-tab="kyb">
                Blind Match, KYB &amp; All 9 Recipes
              </button>
            </div>

            <!-- Tab 1: Verified Privately Inside 23Pass -->
            <div class="scb-adv-pane" data-adv-pane="private" role="tabpanel">
              <div class="scb-card-head" style="margin-bottom:0;">
                <div>
                  <h3 style="margin-bottom:2px;">Verified Privately Inside 23Pass</h3>
                  <p class="scb-submeta" style="margin:0;">Enforced during verification in ephemeral Sydney RAM — never leaks raw ID images, DOB, or unrequested attributes.</p>
                </div>
                <span class="scb-badge scb-badge-green">Zero Leak · Internal</span>
              </div>

              <div class="scb-ps-group-label">Verification Lane &amp; Jurisdiction</div>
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
                  <label for="id-min-age">Minimum Age Proof (Zero-DOB)</label>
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
              </div>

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

              <div class="scb-ps-group-label">Private Assurance Enforcement</div>
              <div class="scb-ps-toggle-list">
                <label class="scb-ps-toggle scb-ps-toggle-private">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>require_hardware_key</code>
                      <span class="scb-badge scb-badge-red">FIDO2 · 4FA</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Enforce USB/NFC hardware security key presence (AAL3)</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" id="id-require-hwk" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle scb-ps-toggle-private">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>require_medicare</code>
                      <span class="scb-badge scb-badge-green">AU Medicare</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Require supplementary AU Medicare card without disclosing card number</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" id="id-require-medicare" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle scb-ps-toggle-private">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>allow_returning_passkey</code>
                      <span class="scb-badge scb-badge-slate">1-Tap Reuse</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Allow returning verified users to confirm in 1 tap instead of re-scanning ID</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" id="id-allow-returning" checked />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>
              </div>

              <details style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--surface-muted);">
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
            </div>

            <!-- Tab 2: Disclosed to Your App (User-Consented Scopes) -->
            <div class="scb-adv-pane" data-adv-pane="scopes" role="tabpanel" hidden>
              <div class="scb-card-head" style="margin-bottom:0;">
                <div>
                  <h3 style="margin-bottom:2px;">Disclosed to Your App (User-Consented)</h3>
                  <p class="scb-submeta" style="margin:0;">Every enabled scope appears explicitly on the user’s 23Pass confirmation screen and unlocks matching claims in the report &amp; <code>signed_evidence_jwt</code>.</p>
                </div>
                <span class="scb-badge scb-badge-amber">Opt-In Only · Consent Screen</span>
              </div>

              <div id="scb-dup-country-warn" class="scb-adv-warn" hidden>
                <span><strong>Redundant scope:</strong> <code>identity:country</code> is already included inside <code>identity:document_metadata</code>.</span>
                <button type="button" id="scb-remove-dup-country" class="scb-btn scb-btn-sm scb-btn-outline">Remove identity:country</button>
              </div>

              <div class="scb-ps-group-label">Opt-In Verification Metadata Scopes (<code>required_scopes</code>)</div>
              <div class="scb-ps-toggle-list">
                <label class="scb-ps-toggle scb-ps-toggle-warn">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>identity:document_metadata</code>
                      <span class="scb-badge scb-badge-amber">Doc · Expiry · Liveness</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Unlocks doc type, issuing country, nationality, expiry date, liveness &amp; timestamps</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="identity:document_metadata" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>identity:country</code>
                      <span class="scb-badge scb-badge-teal">1 ISO-2 Claim</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Verified photo ID issuing country ISO-2 only (omits expiry &amp; doc type)</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="identity:country" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>location:country</code>
                      <span class="scb-badge scb-badge-blue">IP + AU VPN</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Current physical network IP country &amp; Australian VPN detection signal</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="location:country" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>
              </div>

              <div class="scb-ps-group-label">Non-PII Proof Scopes (Boolean Yes/No Claims)</div>
              <div class="scb-ps-toggle-list">
                <label class="scb-ps-toggle">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>au_medicare</code>
                      <span class="scb-badge scb-badge-green">Boolean</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Confirms AU Medicare proof claim in the signed verification report</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="au_medicare" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>bank:apra_adi</code>
                      <span class="scb-badge scb-badge-blue">AU Bank</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Confirms user holds an active Australian APRA-regulated ADI bank account</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="bank:apra_adi" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
                </label>

                <label class="scb-ps-toggle">
                  <span class="scb-ps-toggle-body">
                    <span class="scb-ps-toggle-title">
                      <code>bank:name_matched</code>
                      <span class="scb-badge scb-badge-blue">ID ↔ Bank</span>
                    </span>
                    <span class="scb-ps-toggle-desc">Confirms verified photo ID name matches the APRA ADI bank account holder</span>
                  </span>
                  <span class="scb-ps-switch">
                    <input type="checkbox" data-scope-check="bank:name_matched" />
                    <span class="scb-ps-switch-track" aria-hidden="true"></span>
                  </span>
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

            <!-- Tab 3: Blind Identity Matching, Higher-Tier KYB & All 9 Audited Recipes -->
            <div class="scb-adv-pane" data-adv-pane="kyb" role="tabpanel" hidden>
              <div class="scb-ps-group-label">All 9 Audited Compliance Recipes</div>
              <div class="scb-preset-row" role="group" aria-label="23Pass Identity scenario presets" style="margin-bottom:4px;">
                ${DEMO_IDENTITY_PRESETS.map(
                  (p, idx) => `
                  <button
                    type="button"
                    class="scb-preset-btn scb-preset-${p.tone}${idx === 0 ? ' is-active' : ''}"
                    data-id-preset="${escapeHtml(p.id)}"
                  >${escapeHtml(p.label)}</button>`,
                ).join('')}
              </div>

              <div style="border:1px solid var(--amber-border);border-radius:10px;padding:12px 14px;background:var(--amber-soft);display:flex;flex-direction:column;gap:12px;">
                <div>
                  <strong style="font-size:13px;color:var(--amber);display:block;margin-bottom:2px;">
                    Blind Identity Matching &amp; Higher-Tier Scopes (KYB Verified / Regulated Enterprise)
                  </strong>
                  <span class="scb-submeta" style="color:#78350f;">
                    23Pass enforces org <code>verification_tier</code> server-side: unentitled scopes cleanly return <code>403 scope_not_entitled</code>. Blind match inputs are encrypted in transit and never revealed back in plaintext.
                  </span>
                </div>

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
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:6px;">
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
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Unified Input (Left) <-> Live Session & Output (Right) Workspace (Layout #1) -->
      <section class="scb-card" id="identity-io-workspace">
        <div class="scb-card-head" style="margin-bottom:14px;">
          <div>
            <h2>2. Create Session (Input) &amp; Verification Report (Output)</h2>
            <p style="margin-bottom:0;">
              Left panel shows the exact <strong>Input</strong> sent to <code>POST ${escapeHtml(config.identityOrigin)}/api/v1/identity/sessions</code>.
              Right panel keeps <strong>Create</strong>, <strong>Open Hosted Flow</strong>, <strong>Redact Claims</strong>, and the returned <strong>Output</strong> together in one place.
            </p>
          </div>
        </div>

        <div class="scb-io-workspace">
          <!-- LEFT PANEL: STRICTLY INPUT -->
          <div class="scb-io-panel scb-io-panel-input">
            <div class="scb-io-head">
              <span class="scb-io-pill scb-io-pill-input">Input · POST Request</span>
              <span class="scb-submeta">Live payload for <code>${escapeHtml(config.identityOrigin)}</code></span>
            </div>

            <div class="scb-field-row">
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

            <div id="scb-id-disclosure-summary" class="scb-ps-summary-box">
              <strong>Strict Zero-Metadata Posture:</strong> Only verified Yes/No assertion is returned. Document type, expiry, issuing country, and IP geolocation remain withheld.
            </div>

            <div class="scb-io-code-wrap">
              <div class="scb-io-code-bar">
                <div class="scb-io-code-bar-left">
                  <span class="scb-io-code-method">POST</span>
                  <span class="scb-io-code-bar-path">/api/v1/identity/sessions</span>
                </div>
                <button type="button" id="scb-id-copy-json" class="scb-io-code-copy">Copy Input JSON</button>
              </div>
              <pre id="scb-id-payload-preview" class="scb-pre">{}</pre>
            </div>
          </div>

          <!-- RIGHT PANEL: IN-PLACE LAUNCH CONTROLS & RETURNED OUTPUT -->
          <div id="scb-io-output-panel" class="scb-io-panel scb-io-panel-output">
            <div class="scb-io-head">
              <span id="scb-io-output-pill" class="scb-io-pill scb-io-pill-output">Output · Waiting</span>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span id="scb-io-status-badge" class="scb-badge scb-badge-slate">NOT CREATED</span>
                <span id="scb-id-poll-badge" class="scb-badge scb-badge-slate">Auto-refresh ready</span>
              </div>
            </div>

            <!-- UNIFIED ACTION BOX: Create + Open Hosted Flow + Refresh + Cancel + Redact stay 12px apart -->
            <div id="scb-io-action-box" class="scb-io-action-box">
              <div id="scb-io-active-controls"></div>
              <button type="submit" id="scb-id-submit" class="scb-btn scb-btn-primary" style="width:100%;padding:11px 16px;font-size:13.5px;">
                Create Live 23Pass Identity Session →
              </button>
              <span id="scb-io-submit-hint" class="scb-submeta" style="text-align:center;">
                Issues a hosted <code>${escapeHtml(config.authOrigin)}/id/ids_…</code> link — launch button &amp; output report appear right here.
              </span>
            </div>

            <div id="scb-id-receipt" class="scb-receipt" style="margin-top:0;"></div>

            <!-- STRUCTURED OUTPUT / RAW JSON VIEWER -->
            <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
              <div class="scb-io-head">
                <strong style="font-size:12.5px;color:var(--navy);">Returned Output</strong>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <div class="scb-io-segmented" role="group" aria-label="Output format">
                    <button type="button" class="scb-io-seg-btn is-active" data-io-out-view="summary">Summary</button>
                    <button type="button" class="scb-io-seg-btn" data-io-out-view="json">Raw JSON</button>
                  </div>
                  <button type="button" id="scb-io-copy-output" class="scb-btn scb-btn-sm scb-btn-outline" disabled>Copy Output</button>
                </div>
              </div>
              <div id="scb-io-output-body">
                <div class="scb-io-output-card is-empty">
                  <strong style="font-size:13px;color:var(--navy);">No Verification Output Yet</strong>
                  <span class="scb-submeta">
                    Click <strong>Create Live 23Pass Identity Session →</strong> above. Your hosted flow button, live status, Zero-Metadata proof, and signed <code>identity.verification_report</code> JSON will appear directly here.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Privacy Guarantees neatly beneath BOTH columns (never between actions) -->
        <div class="scb-io-guarantees-strip">
          <div class="scb-ps-guarantee">
            <strong>Zero Surprise Leakage</strong>
            Default sessions omit <code>doc_type</code>, <code>issuing_country</code>, <code>nationality</code>, <code>id_expiry_date</code>, IP country &amp; VPN flags.
          </div>
          <div class="scb-ps-guarantee">
            <strong>Transparent User Consent</strong>
            Every requested scope is shown explicitly on the 23Pass confirmation screen before sharing.
          </div>
          <div class="scb-ps-guarantee">
            <strong>Separated Country Controls</strong>
            Filter accepted IDs independently from physical IP location so travellers pass unless geofenced.
          </div>
          <div class="scb-ps-guarantee">
            <strong>Instant Redaction</strong>
            Click <code>Redact Claims</code> on any verified session to scrub ephemeral claims on demand.
          </div>
        </div>
      </section>
    </form>

    <section class="scb-card" id="identity-feed">
      <div class="scb-card-head">
        <div>
          <h2>Session History (This Demo Session)</h2>
          <p style="margin-bottom:0;">
            Every created session appears here. Click any session to inspect its controls and structured Verification Report in the <strong>Output</strong> panel above.
          </p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button type="button" id="scb-id-refresh-all" class="scb-btn scb-btn-sm scb-btn-outline">Refresh All</button>
        </div>
      </div>

      <div id="scb-identity-sessions-list" style="display:flex;flex-direction:column;gap:10px;">
        ${
          initialSessions.length === 0
            ? `<p class="scb-submeta" style="margin:6px 0;">No 23Pass Identity sessions created yet in this browser session. Create one above to start.</p>`
            : initialSessions
                .map((sess, idx) => {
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
                  <article class="scb-feed-item ${sess.status === 'verified' ? 'scb-feed-item-verified' : ''}${idx === 0 ? ' is-selected' : ''}">
                    <div class="scb-card-head" style="margin-bottom:6px;">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                        <span class="scb-code-pill">${escapeHtml(sess.id)}</span>
                        <span class="scb-badge scb-badge-${statusTone(sess.status)}">${escapeHtml(sess.status.toUpperCase())}</span>
                        <span class="scb-badge scb-badge-blue">${escapeHtml(modeLabel)}</span>
                        <span class="scb-badge scb-badge-slate">IDs: ${escapeHtml(countries)}</span>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-id-select="${escapeHtml(sess.id)}">${idx === 0 ? 'Viewing Above ↑' : 'Inspect Output ↑'}</button>
                        ${safeUrl !== '#' && sess.status === 'requires_input' ? `<a class="scb-btn scb-btn-sm scb-btn-outline" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}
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
      var activePresetBadgeEl = document.getElementById('scb-id-active-preset-badge');
      var disclosureSummaryEl = document.getElementById('scb-id-disclosure-summary');
      var copyJsonBtn = document.getElementById('scb-id-copy-json');
      var pipeInBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pipe-in]'));
      var pipeRamBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pipe-ram]'));
      var pipeGateBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pipe-gate]'));
      var pipeInIdLabelEl = document.getElementById('scb-pipe-in-id-label');
      var pipeRamDocLabelEl = document.getElementById('scb-pipe-ram-doc-label');
      var pipeRamIpLabelEl = document.getElementById('scb-pipe-ram-ip-label');
      var pipeRamAgeLabelEl = document.getElementById('scb-pipe-ram-age-label');
      var pipeRamFreshLabelEl = document.getElementById('scb-pipe-ram-fresh-label');
      var pipeCustomNoteEl = document.getElementById('scb-pipe-custom-note');
      var pipeJwtClaimsEl = document.getElementById('scb-pipe-jwt-claims');
      var pipeJwtEmptyEl = document.getElementById('scb-pipe-jwt-empty');
      var advToggleBtn = document.getElementById('scb-adv-toggle');
      var advBodyEl = document.getElementById('scb-adv-body');
      var advCaretEl = document.getElementById('scb-adv-caret');
      var advToggleLabelEl = document.getElementById('scb-adv-toggle-label');
      var advSummaryBadgeEl = document.getElementById('scb-adv-summary-badge');
      var advTabBtns = Array.prototype.slice.call(document.querySelectorAll('[data-adv-tab]'));
      var advPanes = Array.prototype.slice.call(document.querySelectorAll('[data-adv-pane]'));
      var dupCountryWarnEl = document.getElementById('scb-dup-country-warn');
      var removeDupCountryBtn = document.getElementById('scb-remove-dup-country');
      var feedEl = document.getElementById('scb-identity-sessions-list');
      var pollBadge = document.getElementById('scb-id-poll-badge');
      var refreshAllBtn = document.getElementById('scb-id-refresh-all');
      var ioOutputPanelEl = document.getElementById('scb-io-output-panel');
      var ioOutputPillEl = document.getElementById('scb-io-output-pill');
      var ioStatusBadgeEl = document.getElementById('scb-io-status-badge');
      var ioActionBoxEl = document.getElementById('scb-io-action-box');
      var ioActiveControlsEl = document.getElementById('scb-io-active-controls');
      var ioSubmitHintEl = document.getElementById('scb-io-submit-hint');
      var ioOutputBodyEl = document.getElementById('scb-io-output-body');
      var ioCopyOutputBtn = document.getElementById('scb-io-copy-output');
      var ioOutViewBtns = Array.prototype.slice.call(document.querySelectorAll('[data-io-out-view]'));
      var selectedSessionId = CFG.returnedSessionId || (sessions[0] && sessions[0].id) || null;
      var outputViewMode = 'summary';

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

        var scopes = req.requiredScopes || [];
        var hasDisplay = scopes.some(function (s) { return Boolean(DISPLAY_SCOPES[s]); });
        var hasDocMeta = scopes.indexOf('identity:document_metadata') !== -1;
        var hasIdCountry = scopes.indexOf('identity:country') !== -1;
        var hasLocCountry = scopes.indexOf('location:country') !== -1;
        var hasMeta = scopes.some(function (s) { return Boolean(METADATA_SCOPES[s]); });
        var hasBlindMatch = Boolean(
          req.expectedFullName || req.expectedBirthYm || req.expectedDob || req.expectedEmail || (req.expectedBsb && req.expectedAccountNumber)
        );

        // Sync V1 Pipeline Stages 1–4 from form state
        var bankActive = req.type === 'bank_and_id' || req.verificationMode === 'strong';
        var medicareActive = Boolean(req.requireMedicare);
        var fido2Active = Boolean(req.requireHardwareKey);
        if (pipeInIdLabelEl) {
          pipeInIdLabelEl.textContent =
            req.verificationMode === 'lite' || req.type === 'australian_human'
              ? 'AU SMS / Bank Lite (No ID)'
              : 'Photo ID + Live 3D Selfie';
        }
        for (var pi = 0; pi < pipeInBtns.length; pi++) {
          var pKey = pipeInBtns[pi].getAttribute('data-pipe-in');
          var pOn = pKey === 'bank' ? bankActive : pKey === 'medicare' ? medicareActive : fido2Active;
          pipeInBtns[pi].classList.toggle('is-on', pOn);
          pipeInBtns[pi].setAttribute('aria-pressed', pOn ? 'true' : 'false');
          var pMark = pipeInBtns[pi].querySelector('.scb-pipe-btn-mark');
          if (pMark) pMark.textContent = pOn ? '✓' : '+';
        }

        var cPreset = countriesEl ? countriesEl.value : 'AU';
        var pPreset = physCountriesEl ? physCountriesEl.value : 'ANY';
        var auDocOn = cPreset !== 'GLOBAL';
        var auIpOn = pPreset !== 'ANY';
        var ageOn = Boolean(minAgeEl && minAgeEl.value);
        var freshOn = Boolean(maxIdAgeEl && maxIdAgeEl.value);
        if (pipeRamDocLabelEl) {
          pipeRamDocLabelEl.textContent =
            cPreset === 'AU' ? 'AU Documents Only' :
            cPreset === 'AU_NZ' ? 'AU / NZ Documents' :
            cPreset === 'FIVE_EYES' ? 'Five Eyes Documents' :
            cPreset === 'CUSTOM' ? 'Custom ID Countries' : 'AU Documents Only';
        }
        if (pipeRamIpLabelEl) {
          pipeRamIpLabelEl.textContent =
            pPreset === 'AU' ? 'Physically in Australia' :
            pPreset === 'AU_NZ' ? 'Physically in AU / NZ' :
            pPreset === 'FIVE_EYES' ? 'Physically in Five Eyes' :
            pPreset === 'CUSTOM' ? 'Custom IP Geofence' : 'Physically in Australia';
        }
        if (pipeRamAgeLabelEl) {
          var ageRaw = minAgeEl ? minAgeEl.value : '';
          pipeRamAgeLabelEl.textContent = ageRaw
            ? (ageRaw === 'declared:18' ? 'Age 18+ (Self-Declared)' : 'Age ' + ageRaw + '+ (Zero-DOB)')
            : 'Age 18+ (Zero-DOB)';
        }
        if (pipeRamFreshLabelEl) {
          var freshRaw = maxIdAgeEl ? maxIdAgeEl.value : '';
          pipeRamFreshLabelEl.textContent = freshRaw ? 'Fresh ID ≤ ' + freshRaw + 'd' : 'Fresh ID ≤ 90d';
        }
        for (var ri = 0; ri < pipeRamBtns.length; ri++) {
          var rKey = pipeRamBtns[ri].getAttribute('data-pipe-ram');
          var rOn = rKey === 'auDoc' ? auDocOn : rKey === 'auIp' ? auIpOn : rKey === 'age18' ? ageOn : freshOn;
          pipeRamBtns[ri].classList.toggle('is-on', rOn);
          pipeRamBtns[ri].setAttribute('aria-pressed', rOn ? 'true' : 'false');
          var rMark = pipeRamBtns[ri].querySelector('.scb-pipe-btn-mark');
          if (rMark) rMark.textContent = rOn ? '🔒' : '+';
        }

        // Determine active Stage 3 Consent Gate preset
        var hasTargetedScope = Boolean((auStateScopeEl && auStateScopeEl.value) || (countryScopeEl && countryScopeEl.value));
        var hasNonPiiBool =
          scopes.indexOf('bank:apra_adi') !== -1 ||
          scopes.indexOf('bank:name_matched') !== -1 ||
          scopes.indexOf('au_medicare') !== -1;
        var activeGate = 'custom';
        if (!hasDisplay && !hasBlindMatch && !hasTargetedScope) {
          if (scopes.length === 0) {
            activeGate = 'zero';
          } else if (scopes.length === 1 && hasIdCountry) {
            activeGate = 'country';
          } else if (hasDocMeta) {
            activeGate = 'audit';
          } else if (!hasDocMeta && !hasIdCountry && !hasLocCountry && hasNonPiiBool) {
            activeGate = 'booleans';
          }
        }
        for (var gi = 0; gi < pipeGateBtns.length; gi++) {
          var gKey = pipeGateBtns[gi].getAttribute('data-pipe-gate');
          pipeGateBtns[gi].classList.toggle('is-active', gKey === activeGate);
        }
        if (pipeCustomNoteEl) {
          pipeCustomNoteEl.hidden = activeGate !== 'custom';
        }

        // Stage 4: Live JWT Claims output
        if (pipeJwtClaimsEl) {
          var claimHtml = '<span class="scb-pipe-claim scb-pipe-claim-ok">verified: true</span>';
          if (req.minAge) {
            claimHtml += '<span class="scb-pipe-claim">age:' + esc(req.minAge) + '+</span>';
          }
          for (var ci = 0; ci < scopes.length; ci++) {
            var scName = scopes[ci];
            var cls = DISPLAY_SCOPES[scName] || scName === 'identity:document_metadata'
              ? 'scb-pipe-claim scb-pipe-claim-warn'
              : 'scb-pipe-claim';
            claimHtml += '<span class="' + cls + '">' + esc(scName) + '</span>';
          }
          if (hasBlindMatch) {
            claimHtml += '<span class="scb-pipe-claim scb-pipe-claim-warn">blind_match: boolean</span>';
          }
          pipeJwtClaimsEl.innerHTML = claimHtml;
        }
        if (pipeJwtEmptyEl) {
          pipeJwtEmptyEl.hidden = scopes.length > 0 || Boolean(req.minAge) || hasBlindMatch;
        }

        // Redundant country warning & collapsed Advanced summary badge
        if (dupCountryWarnEl) {
          dupCountryWarnEl.hidden = !(hasDocMeta && hasIdCountry);
        }
        if (advSummaryBadgeEl) {
          var advOverrides = 0;
          if (req.emailLock && req.emailLock !== 'off') advOverrides++;
          if (req.allowReturningPasskey === false) advOverrides++;
          if (Array.isArray(req.allowedDocumentTypes) && req.allowedDocumentTypes.length > 0) advOverrides++;
          if (hasTargetedScope) advOverrides++;
          if (hasDisplay) advOverrides++;
          if (hasBlindMatch) advOverrides++;
          var prefix = advOverrides > 0 ? advOverrides + ' custom · ' : '';
          advSummaryBadgeEl.textContent = prefix + scopes.length + ' scope' + (scopes.length === 1 ? '' : 's') + ' · 22+ controls';
        }

        if (privacyPillEl) {
          var scopePrefix = scopes.length + ' Disclosed Scope' + (scopes.length === 1 ? '' : 's') + ' · ';
          if (hasDisplay) {
            privacyPillEl.className = 'scb-badge scb-badge-amber';
            privacyPillEl.textContent = scopePrefix + 'Consented Details (Explicit Consent)';
          } else if (req.requireHardwareKey || req.verificationMode === 'strong') {
            privacyPillEl.className = 'scb-badge scb-badge-red';
            privacyPillEl.textContent = scopePrefix + 'High-Assurance 3FA/4FA';
          } else if (hasMeta) {
            privacyPillEl.className = 'scb-badge scb-badge-teal';
            privacyPillEl.textContent = scopePrefix + 'Opt-In Metadata Scopes';
          } else if (hasBlindMatch) {
            privacyPillEl.className = 'scb-badge scb-badge-purple';
            privacyPillEl.textContent = 'Private Yes/No + Blind Match';
          } else {
            privacyPillEl.className = 'scb-badge scb-badge-green';
            privacyPillEl.textContent = scopes.length > 0 ? scopePrefix + 'Non-PII Proof Scopes' : '0 Disclosed Scopes · Minimal Yes/No Only';
          }
        }

        if (disclosureSummaryEl) {
          if (scopes.length === 0 && !hasBlindMatch) {
            disclosureSummaryEl.className = 'scb-ps-summary-box';
            disclosureSummaryEl.innerHTML =
              '<strong>Strict Zero-Metadata Posture:</strong> Only verified Yes/No assertion is returned. Document type, expiry, issuing country, and IP geolocation remain withheld.';
          } else if (hasDisplay || hasDocMeta || hasBlindMatch) {
            disclosureSummaryEl.className = 'scb-ps-summary-box is-elevated';
            disclosureSummaryEl.innerHTML =
              '<strong>Elevated Consent Required:</strong> User will explicitly confirm <code>' +
              esc(scopes.join(', ') || 'blind_match') +
              '</code> before anything is included in the verification report &amp; JWT.';
          } else {
            disclosureSummaryEl.className = 'scb-ps-summary-box is-scoped';
            disclosureSummaryEl.innerHTML =
              '<strong>Scoped Minimal Disclosure:</strong> Unlocks <code>' +
              esc(scopes.join(', ')) +
              '</code> on consent; all other document metadata &amp; raw PII remain omitted.';
          }
        }
      }

      function upsertSession(sess, selectIt) {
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
        if (selectIt || !selectedSessionId) {
          selectedSessionId = sess.id;
        }
      }

      function getActiveSession() {
        if (!sessions.length) return null;
        if (selectedSessionId) {
          for (var i = 0; i < sessions.length; i++) {
            if (sessions[i].id === selectedSessionId) return sessions[i];
          }
        }
        selectedSessionId = sessions[0].id;
        return sessions[0];
      }

      function sessionOutputJson(sess) {
        if (!sess) return '';
        if (sess.last_verification_report) {
          return JSON.stringify(sess.last_verification_report, null, 2);
        }
        return JSON.stringify(sess, null, 2);
      }

      function syncPollBadge() {
        if (!pollBadge) return;
        var pending = sessions.filter(function (s) {
          return s.status === 'requires_input' || s.status === 'processing';
        });
        if (!sessions.length) {
          pollBadge.className = 'scb-badge scb-badge-slate';
          pollBadge.textContent = 'Auto-refresh ready';
        } else if (pending.length > 0) {
          pollBadge.className = 'scb-badge scb-badge-amber';
          pollBadge.textContent = 'Live polling ' + pending.length + ' active…';
        } else {
          pollBadge.className = 'scb-badge scb-badge-green';
          pollBadge.textContent = 'All sessions settled';
        }
      }

      function renderOutputPanel() {
        syncPollBadge();
        var active = getActiveSession();
        for (var vi = 0; vi < ioOutViewBtns.length; vi++) {
          var isOn = ioOutViewBtns[vi].getAttribute('data-io-out-view') === outputViewMode;
          ioOutViewBtns[vi].classList.toggle('is-active', isOn);
        }
        if (ioCopyOutputBtn) {
          ioCopyOutputBtn.disabled = !active;
        }

        // Empty state — no sessions created yet
        if (!active) {
          if (ioOutputPanelEl) ioOutputPanelEl.className = 'scb-io-panel scb-io-panel-output';
          if (ioOutputPillEl) {
            ioOutputPillEl.className = 'scb-io-pill scb-io-pill-output';
            ioOutputPillEl.textContent = 'Output · Waiting';
          }
          if (ioStatusBadgeEl) {
            ioStatusBadgeEl.className = 'scb-badge scb-badge-slate';
            ioStatusBadgeEl.textContent = 'NOT CREATED';
          }
          if (ioActionBoxEl) ioActionBoxEl.className = 'scb-io-action-box';
          if (ioActiveControlsEl) ioActiveControlsEl.innerHTML = '';
          if (submitBtn && !submitBtn.disabled) {
            submitBtn.className = 'scb-btn scb-btn-primary';
            submitBtn.textContent = 'Create Live 23Pass Identity Session →';
          }
          if (ioSubmitHintEl) ioSubmitHintEl.style.display = '';
          if (ioOutputBodyEl) {
            ioOutputBodyEl.innerHTML =
              '<div class="scb-io-output-card is-empty">' +
                '<strong style="font-size:13px;color:var(--navy);">No Verification Output Yet</strong>' +
                '<span class="scb-submeta">Click <strong>Create Live 23Pass Identity Session →</strong> above. Your hosted flow button, live status, Zero-Metadata proof, and signed <code>identity.verification_report</code> JSON will appear directly here.</span>' +
              '</div>';
          }
          return;
        }

        var isPending = active.status === 'requires_input' || active.status === 'processing';
        var isVerified = active.status === 'verified';
        var isRedacted = Boolean(isVerified && active.redacted_at);
        var isCanceled = active.status === 'canceled' || active.status === 'expired';
        var stateCls = isPending ? 'is-pending' : isRedacted ? 'is-redacted' : isVerified ? 'is-verified' : isCanceled ? 'is-canceled' : '';

        if (ioOutputPanelEl) ioOutputPanelEl.className = 'scb-io-panel scb-io-panel-output ' + stateCls;
        if (ioOutputPillEl) {
          ioOutputPillEl.className = 'scb-io-pill scb-io-pill-output ' + stateCls;
          ioOutputPillEl.textContent = isPending
            ? 'Output · Pending User'
            : isRedacted
              ? 'Output · Redacted Report'
              : isVerified
                ? 'Output · Verification Report'
                : 'Output · ' + String(active.status || 'closed').toUpperCase();
        }
        if (ioStatusBadgeEl) {
          ioStatusBadgeEl.className = 'scb-badge scb-badge-' + (isRedacted ? 'purple' : badgeTone(active.status));
          ioStatusBadgeEl.textContent = isRedacted ? 'VERIFIED · REDACTED' : isVerified ? 'VERIFIED ✓' : String(active.status || '').toUpperCase();
        }
        if (ioActionBoxEl) ioActionBoxEl.className = 'scb-io-action-box' + (isPending ? ' is-ready' : '');

        // Demote Create button while a pending session is waiting so Open Hosted Flow is the sole orange CTA
        if (submitBtn && !submitBtn.disabled) {
          if (isPending) {
            submitBtn.className = 'scb-btn scb-btn-outline';
            submitBtn.textContent = '+ Create Another Identity Session';
          } else {
            submitBtn.className = 'scb-btn scb-btn-primary';
            submitBtn.textContent = '+ Create New 23Pass Identity Session →';
          }
        }
        if (ioSubmitHintEl) ioSubmitHintEl.style.display = 'none';

        var opts = active.options || {};
        var countries = Array.isArray(opts.allowed_countries) ? opts.allowed_countries.join(', ') : 'AU';
        var physCountries = Array.isArray(opts.allowed_physical_countries) ? opts.allowed_physical_countries.join(', ') : '';
        var modeLabel = opts.biometric_only
          ? 'Biometric Only'
          : opts.allow_biometric
            ? 'Biometric + ' + String(active.required_strength || 'standard').toUpperCase()
            : String(active.required_strength || 'standard').toUpperCase();
        var link = safeUrl(active.url);

        if (ioActiveControlsEl) {
          var metaPills =
            '<span class="scb-code-pill" style="font-size:12px;">' + esc(active.id) + '</span>' +
            '<span class="scb-badge scb-badge-blue">' + esc(modeLabel) + '</span>' +
            '<span class="scb-badge scb-badge-slate">IDs: ' + esc(countries) + '</span>' +
            (physCountries ? '<span class="scb-badge scb-badge-teal">IP: ' + esc(physCountries) + '</span>' : '') +
            (active.client_reference_id ? '<span class="scb-submeta">Ref: <code>' + esc(active.client_reference_id) + '</code></span>' : '');

          var actionBtns = '';
          if (isPending) {
            actionBtns =
              (link !== '#'
                ? '<a class="scb-btn scb-btn-primary scb-io-btn-grow" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Open Hosted Flow ↗</a>'
                : '') +
              '<button type="button" class="scb-btn scb-btn-outline" data-id-refresh="' + esc(active.id) + '">Refresh</button>' +
              '<button type="button" class="scb-btn scb-btn-danger" data-id-cancel="' + esc(active.id) + '">Cancel</button>';
          } else if (isVerified && !isRedacted) {
            actionBtns =
              '<button type="button" class="scb-btn scb-btn-purple scb-io-btn-grow" data-id-redact="' + esc(active.id) + '">Redact Claims</button>' +
              '<button type="button" class="scb-btn scb-btn-outline" data-id-refresh="' + esc(active.id) + '">Refresh</button>';
          } else {
            actionBtns =
              (isRedacted ? '<span class="scb-badge scb-badge-purple">✓ Ephemeral Claims Scrubbed</span>' : '') +
              '<button type="button" class="scb-btn scb-btn-outline" data-id-refresh="' + esc(active.id) + '">Refresh Status</button>';
          }

          ioActiveControlsEl.innerHTML =
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
              '<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:' + (isPending ? 'var(--amber)' : isVerified ? 'var(--green)' : 'var(--muted)') + ';">' +
                '<span class="scb-io-dot' + (isPending ? ' is-amber' : '') + '"></span>' +
                (isPending ? 'Session Ready · Launch Hosted Verification' : isRedacted ? 'Session Verified &amp; Redacted' : isVerified ? 'Verification Complete · Report Ready' : 'Session ' + esc(active.status)) +
              '</span>' +
            '</div>' +
            '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">' + metaPills + '</div>' +
            '<div class="scb-io-action-row">' + actionBtns + '</div>';
        }

        if (!ioOutputBodyEl) return;

        if (outputViewMode === 'json') {
          var httpLabel = isPending ? '201' : '200';
          var objLabel = active.last_verification_report ? 'identity.verification_report' : 'identity.verification_session';
          ioOutputBodyEl.innerHTML =
            '<div class="scb-io-code-wrap scb-io-code-wrap-output">' +
              '<div class="scb-io-code-bar">' +
                '<div class="scb-io-code-bar-left">' +
                  '<span class="scb-io-code-method">' + httpLabel + '</span>' +
                  '<span class="scb-io-code-bar-path">' + esc(objLabel) + '</span>' +
                '</div>' +
              '</div>' +
              '<pre class="scb-pre">' + esc(sessionOutputJson(active)) + '</pre>' +
            '</div>';
          return;
        }

        // Summary View
        var report = active.last_verification_report;
        if (report) {
          var docCheck = report.document_check || {};
          var selfieCheck = report.selfie_check || {};
          var bankCheck = report.bank_check || {};
          var returnedRows = [];
          if (docCheck.status) returnedRows.push('<div class="scb-io-check-ok">✓ Document check: <strong>' + esc(docCheck.status) + '</strong></div>');
          if (selfieCheck.status && selfieCheck.status !== 'not_required') {
            returnedRows.push('<div class="scb-io-check-ok">✓ Selfie &amp; liveness: <strong>' + (selfieCheck.face_matched ? 'matched' : esc(selfieCheck.status)) + '</strong></div>');
          }
          if (bankCheck.status && bankCheck.status !== 'not_required') {
            returnedRows.push('<div class="scb-io-check-ok">✓ APRA Bank check: <strong>' + esc(bankCheck.status) + '</strong></div>');
          }
          returnedRows.push('<div>✓ Storage: <strong>' + (docCheck.ephemeral_zero_storage !== false ? '0 bytes retained' : 'ephemeral') + '</strong></div>');
          if (docCheck.doc_type) returnedRows.push('<div>• Doc type (consented): <code>' + esc(docCheck.doc_type) + '</code></div>');
          if (report.identity_country) returnedRows.push('<div>• ID country (consented): <code>' + esc(report.identity_country) + '</code></div>');
          if (report.country) returnedRows.push('<div>• IP country (consented): <code>' + esc(report.country) + '</code></div>');

          var withheldRows = [];
          if (!docCheck.doc_type) withheldRows.push('<div class="scb-io-check-withheld">✕ <code>doc_type</code>: <strong>null</strong></div>');
          if (!docCheck.issuing_country && !report.identity_country) withheldRows.push('<div class="scb-io-check-withheld">✕ <code>issuing_country</code>: <strong>omitted</strong></div>');
          if (!docCheck.nationality) withheldRows.push('<div class="scb-io-check-withheld">✕ <code>nationality / expiry</code>: <strong>omitted</strong></div>');
          if (!report.country) withheldRows.push('<div class="scb-io-check-withheld">✕ <code>IP country / VPN</code>: <strong>omitted</strong></div>');
          if (!report.disclosed_claims) withheldRows.push('<div class="scb-io-check-withheld">✕ <code>disclosed_claims</code>: <strong>' + (isRedacted ? 'redacted' : 'none') + '</strong></div>');
          if (!withheldRows.length) {
            withheldRows.push('<div>All optional metadata scopes were explicitly consented by the user.</div>');
          }

          ioOutputBodyEl.innerHTML =
            '<div class="scb-io-output-card ' + (isRedacted ? 'is-redacted' : 'is-verified') + '">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
                '<strong style="font-size:13px;color:var(--green);">✓ Verified Human Assertion Returned</strong>' +
                (report.verified_user_id ? '<span class="scb-badge scb-badge-slate" style="font-family:var(--mono);">' + esc(report.verified_user_id) + '</span>' : '') +
              '</div>' +
              '<div class="scb-io-proof-grid">' +
                '<div class="scb-io-proof-col"><strong>Returned Assertions</strong>' + returnedRows.join('') + '</div>' +
                '<div class="scb-io-proof-col"><strong>Withheld (Zero-Metadata Proof)</strong>' + withheldRows.join('') + '</div>' +
              '</div>' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--muted);">' +
                '<span>Lane: <code>' + esc(report.verified_lane || active.required_strength || 'standard') + '</code>' + (report.receipt_hash ? ' · Receipt: <code>' + esc(String(report.receipt_hash).slice(0, 20)) + '…</code>' : '') + '</span>' +
                (isRedacted ? '<strong style="color:var(--purple);">✓ Redacted on demand</strong>' : '<span>Switch to <strong>Raw JSON</strong> to inspect full report</span>') +
              '</div>' +
            '</div>';
        } else if (isPending) {
          ioOutputBodyEl.innerHTML =
            '<div class="scb-io-output-card is-pending">' +
              '<strong style="font-size:12.5px;color:var(--amber);">Awaiting User Completion on Hosted Flow</strong>' +
              '<span class="scb-submeta" style="color:#78350f;">Click <strong>Open Hosted Flow ↗</strong> above to complete verification. As soon as you finish, this panel refreshes automatically with the structured Verification Report and raw JSON.</span>' +
              (link !== '#' ? '<div style="font-family:var(--mono);font-size:11.5px;background:#fff;border:1px solid var(--amber-border);border-radius:6px;padding:6px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);">' + esc(link) + '</div>' : '') +
            '</div>';
        } else {
          ioOutputBodyEl.innerHTML =
            '<div class="scb-io-output-card">' +
              '<strong style="font-size:12.5px;color:var(--navy);">Session Status: ' + esc(String(active.status || '').toUpperCase()) + '</strong>' +
              '<span class="scb-submeta">No verification report was issued for this session. Create a fresh session above or switch to <strong>Raw JSON</strong> to inspect the session object.</span>' +
            '</div>';
        }
      }

      function renderFeed() {
        renderOutputPanel();
        if (!feedEl) return;
        if (!sessions.length) {
          feedEl.innerHTML = '<p class="scb-submeta" style="margin:6px 0;">No 23Pass Identity sessions created yet in this browser session. Create one above to start.</p>';
          return;
        }
        var html = '';
        for (var i = 0; i < sessions.length; i++) {
          var s = sessions[i];
          var isSelected = s.id === selectedSessionId;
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
          var reportBadge = report
            ? '<span class="scb-badge scb-badge-green">Report Ready</span>'
            : '';
          html +=
            '<article class="scb-feed-item ' +
              (s.status === 'verified' ? 'scb-feed-item-verified ' : s.status === 'canceled' || s.status === 'expired' ? 'scb-feed-item-blocked ' : '') +
              (isSelected ? 'is-selected' : '') + '">' +
              '<div class="scb-card-head" style="margin-bottom:6px;">' +
                '<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;">' +
                  '<span class="scb-code-pill">' + esc(s.id) + '</span>' +
                  '<span class="scb-badge scb-badge-' + badgeTone(s.status) + '">' + esc(String(s.status || '').toUpperCase()) + '</span>' +
                  '<span class="scb-badge scb-badge-blue">' + esc(modeLabel) + '</span>' +
                  '<span class="scb-badge scb-badge-slate">IDs: ' + esc(countries) + '</span>' +
                  extraBadges +
                  reportBadge +
                '</div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                  '<button type="button" class="scb-btn scb-btn-sm ' + (isSelected ? 'scb-btn-dark' : 'scb-btn-outline') + '" data-id-select="' + esc(s.id) + '">' + (isSelected ? 'Viewing Above ↑' : 'Inspect Output ↑') + '</button>' +
                  (!isSelected && link !== '#' && s.status === 'requires_input'
                    ? '<a class="scb-btn scb-btn-sm scb-btn-outline" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Open ↗</a>'
                    : '') +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-id-refresh="' + esc(s.id) + '">Refresh</button>' +
                  (s.status === 'requires_input'
                    ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-danger" data-id-cancel="' + esc(s.id) + '">Cancel</button>'
                    : '') +
                  (s.status === 'verified' && !s.redacted_at
                    ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-purple" data-id-redact="' + esc(s.id) + '">Redact Claims</button>'
                    : '') +
                '</div>' +
              '</div>' +
              '<div class="scb-submeta">' +
                'Template: <code>' + esc(s.type) + '</code> · Ref: <code>' + esc(s.client_reference_id || '—') + '</code> · Scopes: <code>' + esc((s.required_scopes || []).join(', ') || 'au_human') + '</code>' +
                (s.redacted_at ? ' · <span class="scb-badge scb-badge-purple">Redacted</span>' : '') +
              '</div>' +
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
      var presetPillBtns = Array.prototype.slice.call(document.querySelectorAll('.scb-preset-btn[data-id-preset]'));
      function markActivePreset(pid, label) {
        for (var pb = 0; pb < presetPillBtns.length; pb++) {
          if (presetPillBtns[pb].getAttribute('data-id-preset') === pid) {
            presetPillBtns[pb].classList.add('is-active');
          } else {
            presetPillBtns[pb].classList.remove('is-active');
          }
        }
        if (activePresetBadgeEl) {
          activePresetBadgeEl.innerHTML = label
            ? 'Active: <strong>' + esc(label) + '</strong>'
            : 'Active: <strong>Custom Configuration</strong>';
        }
      }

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
          markActivePreset(found.id, found.label);
          syncPreview();
        });
      }

      function setScopeChecked(scopeName, checked) {
        for (var i = 0; i < scopeCheckboxes.length; i++) {
          if (scopeCheckboxes[i].getAttribute('data-scope-check') === scopeName) {
            scopeCheckboxes[i].checked = Boolean(checked);
            break;
          }
        }
      }

      function isScopeChecked(scopeName) {
        for (var i = 0; i < scopeCheckboxes.length; i++) {
          if (scopeCheckboxes[i].getAttribute('data-scope-check') === scopeName) {
            return Boolean(scopeCheckboxes[i].checked);
          }
        }
        return false;
      }

      // Collapsed-by-default Advanced Drawer toggle & tab switcher
      if (advToggleBtn && advBodyEl) {
        advToggleBtn.addEventListener('click', function () {
          var isOpen = !advBodyEl.hidden;
          advBodyEl.hidden = isOpen;
          advToggleBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
          if (advCaretEl) advCaretEl.textContent = isOpen ? '▸' : '▾';
          if (advToggleLabelEl) advToggleLabelEl.textContent = isOpen ? 'Expand' : 'Hide';
        });
      }

      for (var ti = 0; ti < advTabBtns.length; ti++) {
        advTabBtns[ti].addEventListener('click', function () {
          var targetTab = this.getAttribute('data-adv-tab');
          for (var j = 0; j < advTabBtns.length; j++) {
            var active = advTabBtns[j].getAttribute('data-adv-tab') === targetTab;
            advTabBtns[j].classList.toggle('is-active', active);
            advTabBtns[j].setAttribute('aria-selected', active ? 'true' : 'false');
          }
          for (var k = 0; k < advPanes.length; k++) {
            advPanes[k].hidden = advPanes[k].getAttribute('data-adv-pane') !== targetTab;
          }
        });
      }

      if (removeDupCountryBtn) {
        removeDupCountryBtn.addEventListener('click', function () {
          setScopeChecked('identity:country', false);
          markActivePreset('', '');
          syncPreview();
        });
      }

      // Pipeline Stage 1 interactive chips -> sync to Advanced form controls
      for (var pin = 0; pin < pipeInBtns.length; pin++) {
        pipeInBtns[pin].addEventListener('click', function () {
          var key = this.getAttribute('data-pipe-in');
          if (key === 'bank') {
            var turningOn = !(typeEl && typeEl.value === 'bank_and_id') && !(modeEl && modeEl.value === 'strong');
            if (typeEl) typeEl.value = turningOn ? 'bank_and_id' : 'document_selfie';
            if (modeEl) modeEl.value = turningOn ? 'strong' : 'standard';
            if (turningOn && countriesEl) countriesEl.value = 'AU';
            if (!turningOn) {
              setScopeChecked('bank:apra_adi', false);
              setScopeChecked('bank:name_matched', false);
            } else if (isScopeChecked('identity:document_metadata') || isScopeChecked('au_medicare')) {
              setScopeChecked('bank:apra_adi', true);
              setScopeChecked('bank:name_matched', true);
            }
          } else if (key === 'medicare' && medicareEl) {
            medicareEl.checked = !medicareEl.checked;
            if (!medicareEl.checked) {
              setScopeChecked('au_medicare', false);
            } else if (isScopeChecked('identity:document_metadata') || isScopeChecked('bank:apra_adi') || isScopeChecked('bank:name_matched')) {
              setScopeChecked('au_medicare', true);
            }
          } else if (key === 'fido2' && hwkEl) {
            hwkEl.checked = !hwkEl.checked;
          }
          markActivePreset('', '');
          syncPreview();
        });
      }

      // Pipeline Stage 2 (Sydney RAM) interactive chips -> sync to Advanced form controls
      for (var pram = 0; pram < pipeRamBtns.length; pram++) {
        pipeRamBtns[pram].addEventListener('click', function () {
          var key = this.getAttribute('data-pipe-ram');
          if (key === 'auDoc' && countriesEl) {
            if (countriesEl.value !== 'GLOBAL') {
              countriesEl.value = 'GLOBAL';
              if (modeEl && modeEl.value === 'strong') {
                modeEl.value = 'biometric_standard';
                if (typeEl && typeEl.value === 'bank_and_id') typeEl.value = 'document_selfie';
              }
            } else {
              countriesEl.value = 'AU';
            }
          } else if (key === 'auIp' && physCountriesEl) {
            physCountriesEl.value = physCountriesEl.value === 'ANY' ? 'AU' : 'ANY';
          } else if (key === 'age18' && minAgeEl) {
            minAgeEl.value = minAgeEl.value ? '' : '18';
          } else if (key === 'fresh90' && maxIdAgeEl) {
            maxIdAgeEl.value = maxIdAgeEl.value ? '' : '90';
          }
          markActivePreset('', '');
          syncPreview();
        });
      }

      // Pipeline Stage 3 (Consent Gate) interactive chips -> sync scopes cleanly
      for (var pg = 0; pg < pipeGateBtns.length; pg++) {
        pipeGateBtns[pg].addEventListener('click', function () {
          var gate = this.getAttribute('data-pipe-gate');
          var hasBank = Boolean((typeEl && typeEl.value === 'bank_and_id') || (modeEl && modeEl.value === 'strong'));
          var hasMed = Boolean(medicareEl && medicareEl.checked);
          for (var scIdx = 0; scIdx < scopeCheckboxes.length; scIdx++) {
            scopeCheckboxes[scIdx].checked = false;
          }
          if (auStateScopeEl) auStateScopeEl.value = '';
          if (countryScopeEl) countryScopeEl.value = '';

          if (gate === 'country') {
            setScopeChecked('identity:country', true);
          } else if (gate === 'booleans') {
            if (hasBank) {
              setScopeChecked('bank:apra_adi', true);
              setScopeChecked('bank:name_matched', true);
            }
            if (hasMed) setScopeChecked('au_medicare', true);
            if (!hasBank && !hasMed) {
              setScopeChecked('bank:apra_adi', true);
            }
          } else if (gate === 'audit') {
            setScopeChecked('identity:document_metadata', true);
            setScopeChecked('location:country', true);
            if (hasBank) {
              setScopeChecked('bank:apra_adi', true);
              setScopeChecked('bank:name_matched', true);
            }
            if (hasMed) setScopeChecked('au_medicare', true);
          }
          markActivePreset('', '');
          syncPreview();
        });
      }

      if (copyJsonBtn) {
        copyJsonBtn.addEventListener('click', function () {
          var text = previewEl ? previewEl.textContent || '' : '';
          if (!text) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function () {});
          }
          var prev = copyJsonBtn.textContent;
          copyJsonBtn.textContent = 'Copied ✓';
          setTimeout(function () { copyJsonBtn.textContent = prev; }, 1600);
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
          markActivePreset('', '');
          syncPreview();
        });
        form.addEventListener('input', function () {
          markActivePreset('', '');
          syncPreview();
        });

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
              if (res.ok && res.data && res.data.session) {
                if (receiptEl) {
                  receiptEl.className = 'scb-receipt';
                  receiptEl.innerHTML = '';
                }
                upsertSession(res.data.session, true);
                renderFeed();
              } else if (receiptEl) {
                receiptEl.className = 'scb-receipt show err';
                receiptEl.innerHTML =
                  '<div class="scb-receipt-head"><span>Session Creation Failed (HTTP ' + res.status + ' · ' + res.ms + ' ms)</span></div>' +
                  '<pre class="scb-pre">' + esc(JSON.stringify(res.data, null, 2)) + '</pre>';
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
              }
              renderOutputPanel();
            });
        });
      }

      // Output format toggle (Summary / Raw JSON) & Copy Output button
      for (var ovi = 0; ovi < ioOutViewBtns.length; ovi++) {
        ioOutViewBtns[ovi].addEventListener('click', function () {
          var mode = this.getAttribute('data-io-out-view');
          if (mode === 'summary' || mode === 'json') {
            outputViewMode = mode;
            renderOutputPanel();
          }
        });
      }

      if (ioCopyOutputBtn) {
        ioCopyOutputBtn.addEventListener('click', function () {
          var active = getActiveSession();
          var text = sessionOutputJson(active);
          if (!text) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function () {});
          }
          var prev = ioCopyOutputBtn.textContent;
          ioCopyOutputBtn.textContent = 'Copied ✓';
          setTimeout(function () { ioCopyOutputBtn.textContent = prev; }, 1600);
        });
      }

      function handleSessionActionClick(e) {
        var selectTarget = e.target && e.target.closest ? e.target.closest('[data-id-select]') : null;
        if (selectTarget) {
          var sid = selectTarget.getAttribute('data-id-select');
          if (sid) {
            selectedSessionId = sid;
            renderFeed();
            if (ioOutputPanelEl && ioOutputPanelEl.scrollIntoView) {
              ioOutputPanelEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
          return;
        }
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
                if (data && data.session) { upsertSession(data.session, true); renderFeed(); }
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
                if (data && data.session) { upsertSession(data.session, true); renderFeed(); }
              })
              .finally(function () { redactTarget.disabled = false; });
          }
        }
      }

      if (feedEl) feedEl.addEventListener('click', handleSessionActionClick);
      if (ioOutputPanelEl) ioOutputPanelEl.addEventListener('click', handleSessionActionClick);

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
        syncPollBadge();
        var pending = sessions.filter(function (s) {
          return s.status === 'requires_input' || s.status === 'processing';
        });
        if (!pending.length) return;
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
