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
  countryPreset: 'AU' | 'GLOBAL' | 'FIVE_EYES';
  emailLock: 'off' | 'trusted_23pass' | 'work_only';
  minAge: string;
  clientReferenceId: string;
}

export const DEMO_IDENTITY_PRESETS: readonly DemoIdentityPreset[] = [
  {
    id: 'standard-au-kyc',
    label: 'ARNECC VOI — Standard AU Client (ID + 3D Selfie + SMS/Bank)',
    tone: 'blue',
    summary: 'Property Verification of Identity (VOI): Australian photo ID, live 3D selfie liveness, and AU SMS/Bank confirmation with 0 bytes stored.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    emailLock: 'off',
    minAge: '',
    clientReferenceId: 'HCA-VOI-4418',
  },
  {
    id: 'biometric-all-passports',
    label: 'FIRB Overseas Buyer — Biometric Only (All Passports)',
    tone: 'green',
    summary: 'Turns off AU SMS/Bank rails (`biometric_only: true`) and accepts all 190+ ICAO passports globally (`["*"]`) for non-resident property buyers.',
    type: 'document_selfie',
    verificationMode: 'biometric_only',
    countryPreset: 'GLOBAL',
    emailLock: 'off',
    minAge: '',
    clientReferenceId: 'HCA-FIRB-GLOBAL-2026',
  },
  {
    id: 'biometric-plus-standard',
    label: 'Cross-Border Co-Purchaser — Biometric + Standard Hybrid',
    tone: 'blue',
    summary: 'Keeps AU Standard rails active for local purchasers while enabling Global Biometric Passports side-by-side (`biometric_only: false`).',
    type: 'document_selfie',
    verificationMode: 'biometric_standard',
    countryPreset: 'GLOBAL',
    emailLock: 'off',
    minAge: '',
    clientReferenceId: 'HCA-HYBRID-2026',
  },
  {
    id: 'age-18-plus',
    label: 'Zero-DOB Age 18+ Legal Capacity Check',
    tone: 'green',
    summary: 'Returns cryptographic `age:18+` scope for contract execution & director declarations without persisting raw date of birth or ID photos.',
    type: 'age_check',
    verificationMode: 'standard',
    countryPreset: 'AU',
    emailLock: 'off',
    minAge: '18',
    clientReferenceId: 'HCA-AGE18-2026',
  },
  {
    id: 'strong-bank-and-id',
    label: 'Strong 3-Factor — Trust Disbursement Signatory (ID + SMS + Bank)',
    tone: 'red',
    summary: 'Highest assurance tier for high-value PEXA settlement authorities, SMSF trustees, and corporate directors.',
    type: 'bank_and_id',
    verificationMode: 'strong',
    countryPreset: 'AU',
    emailLock: 'off',
    minAge: '',
    clientReferenceId: 'HCA-STRONG-TRUST-2026',
  },
  {
    id: 'email-locked-23pass',
    label: 'Practitioner Email-Locked KYC (@23pass.com.au Domains)',
    tone: 'blue',
    summary: 'Requires OTP-verified email on `23pass.com.au` or `*.23pass.com.au` alongside identity verification for licensed practitioners.',
    type: 'document_selfie',
    verificationMode: 'standard',
    countryPreset: 'AU',
    emailLock: 'trusted_23pass',
    minAge: '',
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
      <h1>ARNECC VOI, Global Passports &amp; Zero-DOB Age Checks — With Zero ID Storage</h1>
      <p>
        Launch live <strong>23Pass Identity</strong> verification sessions directly from Harbour Conveyancing &amp; Advisory’s backend.
        Test <strong>AU Standard VOI</strong>, <strong>FIRB Biometric-Only All Passports</strong>, <strong>Cross-Border Hybrid</strong>,
        <strong>Zero-DOB Age 18+</strong>, <strong>Strong 3-Factor Trust Signatory</strong>, and <strong>@23pass.com.au Email-Locked</strong>
        sessions—then inspect the signed, zero-storage Verification Report and pairwise <code>p23id_...</code> subject live.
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
        <div class="scb-submeta">Returning Passkey Network</div>
        <div class="scb-balance" style="font-size:21px;">1-Tap Reuse</div>
        <div class="scb-submeta">Pairwise <code>p23id_...</code> per practice</div>
      </div>
      <div class="scb-card">
        <div class="scb-submeta">Live API Status</div>
        <div class="scb-balance" style="font-size:21px;">${config.identityConfigured ? 'Ready' : 'Keys Pending'}</div>
        <div class="scb-submeta">${config.identityConfigured ? 'Bearer API key mounted' : 'Configure PASS23_SECRET_KEY or PASS23_IDENTITY_API_KEY'}</div>
      </div>
    </div>

    <div class="scb-grid scb-grid-2" style="margin-bottom:22px;" id="identity-builder">
      <section class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>1. Create a Live 23Pass Identity Session</h2>
            <p style="margin-bottom:0;">Choose a conveyancing/advisory preset or customize biometric, country, age, and email-domain policy options.</p>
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

        <p id="scb-id-preset-note" class="scb-submeta" style="margin-bottom:12px;">${escapeHtml(defaultPreset.summary)}</p>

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
              <label for="id-countries">Country Filter (<code>allowed_countries</code>)</label>
              <select id="id-countries" name="countryPreset">
                <option value="AU" selected>Australia Only (["AU"])</option>
                <option value="GLOBAL">Global — All Passports (["*"])</option>
                <option value="FIVE_EYES">Five Eyes (["AU","NZ","GB","US","CA"])</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="id-email-lock">Email Domain Lock (<code>email_filter</code>)</label>
              <select id="id-email-lock" name="emailLock">
                <option value="off" selected>Off (Any client)</option>
                <option value="trusted_23pass">Locked to 23pass.com.au &amp; *.23pass.com.au</option>
                <option value="work_only">Work / Corporate Emails Only (Block Freemail)</option>
              </select>
            </div>
          </div>

          <div class="scb-field-row">
            <div class="scb-field">
              <label for="id-min-age">Minimum Age Scope (Optional)</label>
              <select id="id-min-age" name="minAge">
                <option value="" selected>None</option>
                <option value="16">16+ (age:16+)</option>
                <option value="18">18+ (age:18+)</option>
                <option value="21">21+ (age:21+)</option>
                <option value="25">25+ (age:25+)</option>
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

          <div class="scb-field" style="margin-top:4px;">
            <label>Optional Metadata Scopes (<code>required_scopes</code>)</label>
            <div style="display:flex;gap:14px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-subtle, #faf9f6);">
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:13px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-scope-doc-meta" value="identity:document_metadata" />
                <span><code>identity:document_metadata</code> (doc type, country, nationality, expiry)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:13px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-scope-id-country" value="identity:country" />
                <span><code>identity:country</code> (ID issuing country)</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;font-size:13px;margin:0;cursor:pointer;">
                <input type="checkbox" id="id-scope-loc-country" value="location:country" />
                <span><code>location:country</code> (IP country &amp; VPN signal)</span>
              </label>
            </div>
            <span class="scb-submeta" style="margin-top:4px;display:block;">
              Unchecked by default for strict zero-metadata Yes/No proofs. Checked scopes are shown transparently on the 23Pass user consent screen and returned in the report &amp; signed JWT.
            </span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="submit" id="scb-id-submit" class="scb-btn scb-btn-primary">
              Create Live 23Pass Identity Session
            </button>
            <span class="scb-submeta">Returns hosted <code>auth.23pass.com/id/vs_…</code> URL &amp; redirects back here on completion.</span>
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
          <span class="scb-badge scb-badge-slate">Developer Inspector</span>
        </div>
        <pre id="scb-id-payload-preview" class="scb-pre">{}</pre>
        <div style="margin-top:16px;">
          <h3>Why Firms Replace Emailed Driver Licences with 23Pass Identity</h3>
          <ul class="scb-evidence-list" style="margin-top:6px;">
            <li><strong>Structured VOI Audit Report:</strong> Retrieve pairwise <code>p23id_...</code> subject, verified scopes, document/selfie/bank/email checks, and tamper-evident <code>receipt_hash</code> via API or signed webhook (<code>X-23Pass-Signature</code>).</li>
            <li><strong>Per-Matter Policy Control:</strong> Mix AU Standard VOI, FIRB Biometric-Only All Passports, Age 18+, Strong 3FA, and practitioner email locks per workflow.</li>
            <li><strong>Zero Toxic ID Storage:</strong> Zero raw passport or driver licence images retained on disk; immediate <code>POST /redact</code> purges short-lived claims on demand.</li>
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
                        <span class="scb-badge scb-badge-slate">Countries: ${escapeHtml(countries)}</span>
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
      var presetNoteEl = document.getElementById('scb-id-preset-note');
      var feedEl = document.getElementById('scb-identity-sessions-list');
      var pollBadge = document.getElementById('scb-id-poll-badge');
      var refreshAllBtn = document.getElementById('scb-id-refresh-all');

      var typeEl = document.getElementById('id-type');
      var modeEl = document.getElementById('id-mode');
      var countriesEl = document.getElementById('id-countries');
      var emailLockEl = document.getElementById('id-email-lock');
      var minAgeEl = document.getElementById('id-min-age');
      var refEl = document.getElementById('id-ref');
      var expEl = document.getElementById('id-exp');
      var scopeDocMetaEl = document.getElementById('id-scope-doc-meta');
      var scopeIdCountryEl = document.getElementById('id-scope-id-country');
      var scopeLocCountryEl = document.getElementById('id-scope-loc-country');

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

      function buildRequestPayload() {
        var type = typeEl ? typeEl.value : 'document_selfie';
        var mode = modeEl ? modeEl.value : 'standard';
        var countryPreset = countriesEl ? countriesEl.value : 'AU';
        var emailLock = emailLockEl ? emailLockEl.value : 'off';
        var minAgeRaw = minAgeEl ? minAgeEl.value : '';
        var clientReferenceId = refEl ? refEl.value.trim() : '';
        var expiresInMinutes = expEl ? Number(expEl.value || 30) : 30;

        var countries =
          countryPreset === 'GLOBAL'
            ? ['*']
            : countryPreset === 'FIVE_EYES'
              ? ['AU', 'NZ', 'GB', 'US', 'CA']
              : ['AU'];

        var requiredScopes = [];
        if (scopeDocMetaEl && scopeDocMetaEl.checked) requiredScopes.push('identity:document_metadata');
        if (scopeIdCountryEl && scopeIdCountryEl.checked) requiredScopes.push('identity:country');
        if (scopeLocCountryEl && scopeLocCountryEl.checked) requiredScopes.push('location:country');

        var payload = {
          type: type,
          verificationMode: mode,
          allowedCountries: countries,
          emailLock: emailLock,
          clientReferenceId: clientReferenceId,
          expiresInMinutes: expiresInMinutes
        };
        if (minAgeRaw) payload.minAge = Number(minAgeRaw);
        if (requiredScopes.length > 0) payload.requiredScopes = requiredScopes;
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
        }
        return up;
      }

      function syncPreview() {
        if (!previewEl) return;
        var req = buildRequestPayload();
        previewEl.textContent = JSON.stringify(buildUpstreamPreview(req), null, 2);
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
          var modeLabel = opts.biometric_only
            ? 'Biometric Only (All Modes Off)'
            : opts.allow_biometric
              ? 'Biometric + ' + String(s.required_strength || 'standard').toUpperCase()
              : String(s.required_strength || 'standard').toUpperCase();
          var emailBadge = opts.email_filter_public && opts.email_filter_public.mode && opts.email_filter_public.mode !== 'off'
            ? '<span class="scb-badge scb-badge-purple">Email: ' + esc(opts.email_filter_public.mode) + '</span>'
            : '';
          var link = safeUrl(s.url);
          var report = s.last_verification_report;
          var reportHtml = '';
          if (report) {
            reportHtml =
              '<div style="margin-top:10px;padding:12px;border-radius:8px;background:#fff;border:1px solid var(--green-border);">' +
                '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;">' +
                  '<span class="scb-badge scb-badge-green">VERIFIED REPORT</span>' +
                  '<span class="scb-kv">Subject: <code>' + esc(report.verified_user_id) + '</code></span>' +
                  '<span class="scb-kv">Lane: <code>' + esc(report.verified_lane) + '</code></span>' +
                  '<span class="scb-kv">Zero-Storage: <strong>' + (report.document_check && report.document_check.ephemeral_zero_storage ? '0 bytes retained' : 'Yes') + '</strong></span>' +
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
                  '<span class="scb-badge scb-badge-slate">Countries: ' + esc(countries) + '</span>' +
                  emailBadge +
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
          if (emailLockEl) emailLockEl.value = found.emailLock;
          if (minAgeEl) minAgeEl.value = found.minAge;
          if (refEl) refEl.value = found.clientReferenceId;
          if (presetNoteEl) presetNoteEl.textContent = found.summary;
          syncPreview();
        });
      }

      [typeEl, modeEl, countriesEl, emailLockEl, minAgeEl, refEl, expEl, scopeDocMetaEl, scopeIdCountryEl, scopeLocCountryEl].forEach(function (el) {
        if (!el) return;
        el.addEventListener('change', function () {
          if (el === modeEl) {
            if (modeEl.value === 'biometric_only' && countriesEl && countriesEl.value === 'AU') {
              countriesEl.value = 'GLOBAL';
            } else if (modeEl.value === 'strong' && countriesEl) {
              countriesEl.value = 'AU';
            }
          }
          syncPreview();
        });
        el.addEventListener('input', syncPreview);
      });

      if (form) {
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
