import { DEMO_VERIFY_BSB_PRESETS, formatAud } from '../portal-data.js';
import type { DemoPortalConfig } from '../config.js';
import { DEMO_VAULT_PDF_TEMPLATES } from '../sample-pdf.js';
import type { DemoVaultLinkDto, DemoVerifyRequestDto } from '../verify-vault-types.js';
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

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// =============================================================================
// 23VERIFY™ ANTI-VISHING & ANTI-BEC SCENARIOS (`/verify-desk`)
// =============================================================================

export function renderVerifyDeskPage(
  ctx: PageContext,
  initialRequests: readonly DemoVerifyRequestDto[],
): string {
  const { config } = ctx;
  const defaultBsbPreset = DEMO_VERIFY_BSB_PRESETS[0]!;

  return `
    <section class="scb-hero">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-orange">23VERIFY™ LIVE LAB · ${escapeHtml(config.verifyOrigin)}</span>
        <span class="scb-pill-dark">REST API (<code>POST /api/v1/requests</code>) + Zero-Link Short Codes</span>
      </div>
      <h1>Anti-Vishing Client Verification &amp; PEXA Settlement BSB Anti-BEC Screening</h1>
      <p>
        See how Harbour Conveyancing &amp; Advisory’s reception, conveyancers, and accounts teams use
        <strong>23Verify™</strong> in real time: read a 6-character code over the phone (zero phishable SMS links),
        screen settlement trust &amp; builder BSB changes against APRA retail banks (hard-blocking non-ADI mule wallets
        like Wise <code>802-985</code> &amp; Airwallex <code>774-001</code>), and collect signed SHA-256 receipts for
        Law Society / PI insurance audit trails.
      </p>
      <div class="scb-hero-actions">
        <a class="scb-btn scb-btn-primary" href="#caller-verify">1. Anti-Vishing Caller Check</a>
        <a class="scb-btn scb-btn-ghost-light" href="#bsb-verify">2. Anti-BEC BSB Screening</a>
        <a class="scb-btn scb-btn-ghost-light" href="#action-approval">3. Strong Disbursement Approval</a>
        <a class="scb-btn scb-btn-ghost-light" href="${escapeHtml(config.verifyOrigin)}/confirm" target="_blank" rel="noopener noreferrer">Open 23Verify™ Confirm Portal ↗</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-2" style="margin-bottom:20px;">
      <!-- Scenario 1: Anti-Vishing Client Caller Verification -->
      <section id="caller-verify" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>1. Client Desk Anti-Vishing Caller Check</h2>
            <p style="margin-bottom:0;"><code>kind: "caller_verify"</code> · Zero SMS links — caller enters a 6-char code.</p>
          </div>
          <span class="scb-badge scb-badge-blue">Zero SMS Links</span>
        </div>
        <p>
          Before changing a client’s settlement bank account, releasing a trust balance, or resetting portal access,
          staff generate a live 6-character 23Verify™ code. The caller navigates to
          <code>${escapeHtml(config.verifyOrigin)}/confirm</code> themselves, verifies with 1-Tap Passkey or AU ID,
          and flips this screen green with a signed audit receipt.
        </p>

        <form id="scb-vdesk-caller-form" class="scb-form">
          <div class="scb-field">
            <label for="vc-action">Action Shown to Caller (Context Binding)</label>
            <input
              id="vc-action"
              name="actionSummary"
              value="Confirm updated PEXA surplus refund instructions for 42 Cremorne Rd (Olivia Henderson)"
              required
            />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vc-caller">Client / Caller Name</label>
              <input id="vc-caller" name="recipientLabel" value="Olivia Henderson" />
            </div>
            <div class="scb-field">
              <label for="vc-ref">Matter / Call Ref</label>
              <input id="vc-ref" name="externalRef" value="HCA-CALL-4418" />
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vc-strength">Minimum Assurance Tier</label>
              <select id="vc-strength" name="requiredStrength">
                <option value="lite">Lite (AU SMS or AU Bank — No Photo ID)</option>
                <option value="standard" selected>Standard (AU Photo ID + 3D Selfie + SMS/Bank)</option>
                <option value="strong">Strong (3-Factor: SMS + APRA Bank + Photo ID)</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="vc-mobile">Lock to Expected AU Mobile (Optional)</label>
              <input id="vc-mobile" name="expectedMobile" placeholder="Leave blank so any AU tester can confirm" />
            </div>
          </div>
          <div>
            <button type="submit" id="scb-vc-submit" class="scb-btn scb-btn-primary">
              Generate Live Caller Verify Code
            </button>
          </div>
        </form>
        <div id="scb-vc-receipt" class="scb-receipt"></div>
      </section>

      <!-- Scenario 2: Anti-BEC Settlement & Supplier BSB Screening -->
      <section id="bsb-verify" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>2. Anti-BEC Trust &amp; Supplier BSB Screening</h2>
            <p style="margin-bottom:0;"><code>kind: "bsb_verify"</code> · Live APRA Retail ADI check + Non-ADI Mule Block.</p>
          </div>
          <span class="scb-badge scb-badge-red">APRA ADI Guard</span>
        </div>
        <p>
          Test both legitimate Australian law-practice / builder bank accounts and spoofed BEC mule accounts using the
          presets below. Non-ADI multi-currency wallets (e.g. Wise <code>802-985</code>, Airwallex <code>774-001</code>)
          are flagged immediately and hard-blocked from confirmation (HTTP 403).
        </p>

        <div class="scb-preset-row" role="group" aria-label="BSB screening scenario presets">
          ${DEMO_VERIFY_BSB_PRESETS.map(
            (preset) => `
            <button
              type="button"
              class="scb-preset-btn scb-preset-${preset.tone}"
              data-bsb-preset="${escapeHtml(preset.id)}"
            >${escapeHtml(preset.label)}</button>`,
          ).join('')}
        </div>

        <form id="scb-vdesk-bsb-form" class="scb-form">
          <div class="scb-field">
            <label for="vb-action">Settlement / Invoice Change Summary</label>
            <input
              id="vb-action"
              name="actionSummary"
              value="${escapeHtml(defaultBsbPreset.actionSummary)}"
              required
            />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vb-bsb">Australian BSB (6 digits)</label>
              <input id="vb-bsb" name="bsb" value="${escapeHtml(defaultBsbPreset.bsb)}" required />
            </div>
            <div class="scb-field">
              <label for="vb-acct">Account Number (hashed, never stored raw)</label>
              <input id="vb-acct" name="accountNumber" value="${escapeHtml(defaultBsbPreset.accountNumber)}" />
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vb-name">Trust / Account Holder Name</label>
              <input id="vb-name" name="accountName" value="${escapeHtml(defaultBsbPreset.accountName)}" />
            </div>
            <div class="scb-field">
              <label for="vb-amount">Settlement / Payment Amount (AUD)</label>
              <input id="vb-amount" name="amountAud" type="number" min="0" step="0.01" value="${defaultBsbPreset.amountAud}" />
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vb-recipient">Beneficiary / Law Practice Label</label>
              <input id="vb-recipient" name="recipientLabel" value="${escapeHtml(defaultBsbPreset.recipientLabel)}" />
            </div>
            <div class="scb-field">
              <label for="vb-strength">Required Assurance</label>
              <select id="vb-strength" name="requiredStrength">
                <option value="lite">Lite (SMS or Bank)</option>
                <option value="standard" selected>Standard (+Photo ID)</option>
                <option value="strong">Strong (3-Factor)</option>
              </select>
            </div>
          </div>
          <input type="hidden" id="vb-ref" name="externalRef" value="${escapeHtml(defaultBsbPreset.externalRef)}" />
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <button type="submit" id="scb-vb-submit" class="scb-btn scb-btn-dark">
              Screen BSB &amp; Create Live Challenge
            </button>
            <span class="scb-submeta">Demo sets <code>send_bank_deposit_now: false</code> (no live bank small payment to synthetic accounts).</span>
          </div>
        </form>
        <div id="scb-vb-receipt" class="scb-receipt"></div>
      </section>
    </div>

    <!-- Scenario 3: Out-of-Band Partner Trust Disbursement Approval -->
    <section id="action-approval" class="scb-card" style="margin-bottom:22px;">
      <div class="scb-card-head">
        <div>
          <h2>3. High-Risk Out-of-Band Trust Disbursement Approval</h2>
          <p style="margin-bottom:0;"><code>kind: "action_approval"</code> · Context-bound Strong 3-factor authorisation with SHA-256 compliance receipt.</p>
        </div>
        <span class="scb-badge scb-badge-orange">Strong 3-Factor Ready</span>
      </div>
      <p>
        When a partner or SMSF trustee authorises a high-value trust release or changes settlement instructions out-of-band,
        23Verify™ binds the exact matter summary and AUD amount to a live 23Pass approval challenge and emits an immutable
        audit receipt for Law Society / PI insurance files.
      </p>

      <form id="scb-vdesk-approval-form" class="scb-form">
        <div class="scb-field-row">
          <div class="scb-field" style="grid-column: span 2;">
            <label for="va-action">High-Risk Trust Instruction Summary</label>
            <input
              id="va-action"
              name="actionSummary"
              value="Authorise A$185,000 PEXA settlement trust release for 42 Cremorne Rd (Matter #HCA-CONV-2026-4418)"
              required
            />
          </div>
        </div>
        <div class="scb-field-row">
          <div class="scb-field">
            <label for="va-recipient">Authorising Client / Trustee</label>
            <input id="va-recipient" name="recipientLabel" value="Olivia Henderson (Purchaser / Trustee)" />
          </div>
          <div class="scb-field">
            <label for="va-ref">Matter / Audit Ref</label>
            <input id="va-ref" name="externalRef" value="HCA-TRUST-904" />
          </div>
          <div class="scb-field">
            <label for="va-strength">Required Assurance</label>
            <select id="va-strength" name="requiredStrength">
              <option value="lite">Lite (SMS or Bank)</option>
              <option value="standard">Standard (+Photo ID)</option>
              <option value="strong" selected>Strong (3-Factor: SMS + APRA Bank + Photo ID)</option>
            </select>
          </div>
          <div class="scb-field">
            <label for="va-expires">Expiry Window</label>
            <select id="va-expires" name="expiresInMinutes">
              <option value="5">5 minutes</option>
              <option value="15" selected>15 minutes (Live call)</option>
              <option value="30">30 minutes</option>
            </select>
          </div>
        </div>
        <div>
          <button type="submit" id="scb-va-submit" class="scb-btn scb-btn-primary">
            Issue Out-of-Band Approval Challenge
          </button>
        </div>
      </form>
      <div id="scb-va-receipt" class="scb-receipt"></div>
    </section>

    <!-- Live Verify Desk Session Feed -->
    <section class="scb-card">
      <div class="scb-card-head">
        <div>
          <h2>Live 23Verify™ Challenge Feed (This Demo Session)</h2>
          <p style="margin-bottom:0;">
            Open any generated <code>confirm_url</code> on <code>${escapeHtml(config.verifyOrigin)}</code> in a new tab,
            complete 23Pass verification, and watch status &amp; signed compliance receipts update here automatically.
          </p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span id="scb-vdesk-poll-badge" class="scb-badge scb-badge-slate">Session scoped · Auto-refresh ready</span>
          <button type="button" id="scb-vdesk-refresh-all" class="scb-btn scb-btn-sm scb-btn-outline">Refresh Statuses</button>
        </div>
      </div>

      <div id="scb-verify-feed" style="display:flex;flex-direction:column;gap:12px;">
        ${
          initialRequests.length === 0
            ? `<p class="scb-submeta" style="margin:8px 0;">No 23Verify™ challenges created yet in this browser session. Submit any scenario above to create a live request on <code>${escapeHtml(config.verifyOrigin)}</code>.</p>`
            : initialRequests
                .slice(0, 5)
                .map(
                  (r) => `
                <div class="scb-feed-item ${r.bsb_classification === 'blocked_non_adi' ? 'scb-feed-item-blocked' : r.status === 'verified' ? 'scb-feed-item-verified' : ''}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="scb-code-pill">${escapeHtml(r.short_code)}</span>
                      <span class="scb-badge ${r.status === 'verified' ? 'scb-badge-green' : r.status === 'pending' ? 'scb-badge-amber' : 'scb-badge-slate'}">${escapeHtml(r.status.toUpperCase())}</span>
                      <span class="scb-badge scb-badge-blue">${escapeHtml(r.kind)}</span>
                      <span class="scb-badge scb-badge-slate">${escapeHtml(r.required_strength)}</span>
                    </div>
                    <a class="scb-btn scb-btn-sm scb-btn-primary" href="${escapeHtml(safeHttpsLink(r.confirm_url, config.allowInsecureLocalCookie))}" target="_blank" rel="noopener noreferrer">Open on 23Verify™ ↗</a>
                  </div>
                  <div style="margin-top:8px;font-weight:700;">${escapeHtml(r.action_summary)}</div>
                  ${r.amount_aud !== null ? `<div class="scb-submeta" style="margin-top:4px;">Amount: ${escapeHtml(formatAud(r.amount_aud))}</div>` : ''}
                </div>`,
                )
                .join('')
        }
      </div>
      <div id="scb-verify-pagination" class="scb-pagination"></div>
    </section>
  `;
}

export function renderVerifyDeskScript(
  config: DemoPortalConfig,
  initialRequests: readonly DemoVerifyRequestDto[],
): string {
  const clientData = safeJsonForScript({
    verifyOrigin: config.verifyOrigin,
    isConfigured: config.verifyConfigured,
    allowLocalHttp: config.allowInsecureLocalCookie,
    presets: DEMO_VERIFY_BSB_PRESETS,
    initialRequests,
  });

  return `<script>
    (function () {
      var DATA = ${clientData};
      var items = Array.isArray(DATA.initialRequests) ? DATA.initialRequests.slice() : [];
      var receiptsById = {};
      var feedPage = 1;
      var feedPageSize = 5;
      var feedEl = document.getElementById('scb-verify-feed');
      var pagerEl = document.getElementById('scb-verify-pagination');
      var pollBadge = document.getElementById('scb-vdesk-poll-badge');
      var refreshAllBtn = document.getElementById('scb-vdesk-refresh-all');

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function safeLink(raw) {
        try {
          var u = new URL(String(raw || ''));
          if (u.protocol === 'https:') return u.toString();
          if (DATA.allowLocalHttp && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return u.toString();
        } catch (_) {}
        return '#';
      }

      function showReceipt(el, ok, title, data, extraHtml) {
        if (!el) return;
        el.className = 'scb-receipt show ' + (ok ? 'ok' : 'err');
        el.innerHTML =
          '<div class="scb-receipt-head"><span>' + esc(title) + '</span></div>' +
          (extraHtml || '') +
          '<pre class="scb-pre">' + esc(JSON.stringify(data, null, 2)) + '</pre>';
      }

      function upsertItem(req) {
        if (!req || !req.id) return;
        var idx = -1;
        for (var i = 0; i < items.length; i++) {
          if (items[i].id === req.id) { idx = i; break; }
        }
        if (idx >= 0) {
          items[idx] = req;
        } else {
          items.unshift(req);
          feedPage = 1;
        }
        renderFeed();
      }

      function formatAudJs(val) {
        if (val == null || isNaN(Number(val))) return '';
        return 'A$' + Number(val).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }

      function renderFeed() {
        if (!feedEl) return;
        if (items.length === 0) {
          feedEl.innerHTML = '<p class="scb-submeta" style="margin:8px 0;">No 23Verify™ challenges created yet in this browser session. Submit any scenario above to create a live request on <code>' + esc(DATA.verifyOrigin) + '</code>.</p>';
          if (pagerEl) pagerEl.innerHTML = '';
          if (pollBadge) pollBadge.textContent = 'Session scoped · Auto-refresh ready';
          return;
        }

        var pendingCount = 0;
        for (var pIdx = 0; pIdx < items.length; pIdx++) {
          if (items[pIdx].status === 'pending' && items[pIdx].bsb_classification !== 'blocked_non_adi') pendingCount++;
        }

        var totalPages = Math.max(1, Math.ceil(items.length / feedPageSize));
        if (feedPage > totalPages) feedPage = totalPages;
        var start = (feedPage - 1) * feedPageSize;
        var pageItems = items.slice(start, start + feedPageSize);

        var html = '';
        for (var i = 0; i < pageItems.length; i++) {
          var r = pageItems[i];
          var rowCls = 'scb-feed-item';
          if (r.bsb_classification === 'blocked_non_adi') rowCls += ' scb-feed-item-blocked';
          else if (r.status === 'verified') rowCls += ' scb-feed-item-verified';

          var statusTone = r.status === 'verified' ? 'green' : r.status === 'pending' ? 'amber' : 'slate';
          var kindLabel = r.kind === 'bsb_verify' ? 'BSB / Anti-BEC' : r.kind === 'caller_verify' ? 'Caller Verify' : 'Action Approval';

          var bsbBadge = '';
          if (r.bsb_classification === 'apra_adi') {
            bsbBadge = '<span class="scb-badge scb-badge-green">APRA ADI: ' + esc(r.expected_bank_institution || r.expected_bsb_formatted) + '</span>';
          } else if (r.bsb_classification === 'blocked_non_adi') {
            bsbBadge = '<span class="scb-badge scb-badge-red">BLOCKED NON-ADI MULE BSB</span>';
          }

          var metaBits = [];
          if (r.recipient_label) metaBits.push('Subject: <strong>' + esc(r.recipient_label) + '</strong>');
          if (r.external_ref) metaBits.push('Ref: <code>' + esc(r.external_ref) + '</code>');
          if (r.amount_aud != null) metaBits.push('Amount: <strong>' + esc(formatAudJs(r.amount_aud)) + '</strong>');
          if (r.expected_bank_masked) metaBits.push('Account: <code>' + esc(r.expected_bank_masked) + '</code>');
          if (r.expected_phone_masked) metaBits.push('Locked Mobile: <code>' + esc(r.expected_phone_masked) + '</code>');
          if (r.verified_at) metaBits.push('Verified: <strong>' + esc(r.verified_country || 'AU') + ' · ' + esc((r.verified_strength || r.required_strength).toUpperCase()) + '</strong>');
          if (r.receipt_hash) metaBits.push('Receipt SHA-256: <code>' + esc(String(r.receipt_hash).slice(0, 18)) + '…</code>');

          var receiptObj = receiptsById[r.id];
          var receiptHtml = receiptObj
            ? '<div class="scb-receipt show ok" style="margin-top:10px;"><div class="scb-receipt-head"><span>Tamper-Evident Compliance Receipt (GET /api/v1/requests/' + esc(r.id) + ')</span></div><pre class="scb-pre">' + esc(JSON.stringify(receiptObj, null, 2)) + '</pre></div>'
            : '';

          html +=
            '<div class="' + rowCls + '">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '<span class="scb-code-pill">' + esc(r.short_code) + '</span>' +
                  '<span class="scb-badge scb-badge-' + statusTone + '">' + esc(String(r.status).toUpperCase()) + '</span>' +
                  '<span class="scb-badge scb-badge-blue">' + esc(kindLabel) + '</span>' +
                  '<span class="scb-badge scb-badge-slate">' + esc(String(r.required_strength).toUpperCase()) + '</span>' +
                  bsbBadge +
                '</div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                  '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(safeLink(r.confirm_url)) + '" target="_blank" rel="noopener noreferrer">Open on 23Verify™ ↗</a>' +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-copy-btn" data-copy="' + esc(r.short_code) + '">Copy Code</button>' +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-copy-btn" data-copy="' + esc(r.confirm_url) + '">Copy Link</button>' +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-vdesk-refresh-one" data-id="' + esc(r.id) + '">Refresh / Receipt</button>' +
                  (r.status === 'pending' ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-danger scb-vdesk-cancel-one" data-id="' + esc(r.id) + '">Cancel</button>' : '') +
                '</div>' +
              '</div>' +
              '<div style="margin-top:8px;font-weight:700;font-size:14px;">' + esc(r.action_summary) + '</div>' +
              (metaBits.length ? '<div class="scb-submeta" style="margin-top:5px;display:flex;gap:14px;flex-wrap:wrap;">' + metaBits.join('<span>·</span>') + '</div>' : '') +
              (r.bsb_classification === 'blocked_non_adi' && r.bsb_warning
                ? '<div class="scb-receipt show err" style="margin-top:10px;padding:10px 12px;"><strong>Blocked by APRA ADI Screening:</strong> ' + esc(r.bsb_warning) + '</div>'
                : '') +
              receiptHtml +
            '</div>';
        }
        feedEl.innerHTML = html;
        if (pagerEl) {
          if (items.length <= 5) {
            pagerEl.innerHTML = '';
          } else {
            var end = Math.min(items.length, start + pageItems.length);
            pagerEl.innerHTML =
              '<span>Showing ' + (start + 1) + '–' + end + ' of ' + items.length + ' challenges</span>' +
              '<div class="scb-pagination-controls">' +
                '<select class="scb-pagination-select" aria-label="Challenges per page" data-vdesk-page-size>' +
                  '<option value="5"' + (feedPageSize === 5 ? ' selected' : '') + '>5 / page</option>' +
                  '<option value="10"' + (feedPageSize === 10 ? ' selected' : '') + '>10 / page</option>' +
                  '<option value="25"' + (feedPageSize === 25 ? ' selected' : '') + '>25 / page</option>' +
                '</select>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-vdesk-page="' + (feedPage - 1) + '"' + (feedPage <= 1 ? ' disabled' : '') + '>Prev</button>' +
                '<span>Page ' + feedPage + ' of ' + totalPages + '</span>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-vdesk-page="' + (feedPage + 1) + '"' + (feedPage >= totalPages ? ' disabled' : '') + '>Next</button>' +
              '</div>';
          }
        }
        if (pollBadge) {
          pollBadge.textContent = pendingCount > 0
            ? 'Polling ' + pendingCount + ' pending challenge(s) every 5s'
            : 'Session scoped · ' + items.length + ' challenge(s)';
        }
      }

      if (pagerEl) {
        pagerEl.addEventListener('click', function (e) {
          var btn = e.target && e.target.closest ? e.target.closest('[data-vdesk-page]') : null;
          if (!btn || btn.disabled) return;
          var nextPage = Number(btn.getAttribute('data-vdesk-page') || 1);
          if (nextPage >= 1) {
            feedPage = nextPage;
            renderFeed();
          }
        });
        pagerEl.addEventListener('change', function (e) {
          var sel = e.target && e.target.closest ? e.target.closest('[data-vdesk-page-size]') : null;
          if (!sel) return;
          feedPageSize = Number(sel.value || 5);
          feedPage = 1;
          renderFeed();
        });
      }

      function refreshOne(id, showReceiptPanel) {
        return fetch('/api/verify-desk/requests/' + encodeURIComponent(id), {
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        })
          .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (res) {
            if (res.ok && res.data && res.data.request) {
              if (res.data.receipt) {
                receiptsById[id] = res.data.receipt;
              } else if (showReceiptPanel) {
                receiptsById[id] = {
                  status: res.data.request.status,
                  note: 'Receipt is generated once the caller completes 23Pass verification on ' + res.data.request.confirm_url
                };
              }
              upsertItem(res.data.request);
            }
          })
          .catch(function () {});
      }

      function cancelOne(id) {
        return fetch('/api/verify-desk/requests/' + encodeURIComponent(id) + '/cancel', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        })
          .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (res) {
            if (res.ok && res.data && res.data.request) {
              upsertItem(res.data.request);
            }
          })
          .catch(function () {});
      }

      if (feedEl) {
        feedEl.addEventListener('click', function (e) {
          var target = e.target;
          if (!target || !target.closest) return;
          var copyBtn = target.closest('.scb-copy-btn');
          if (copyBtn) {
            var val = copyBtn.getAttribute('data-copy') || '';
            if (navigator.clipboard) {
              navigator.clipboard.writeText(val).catch(function () {});
            }
            var prev = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            setTimeout(function () { copyBtn.textContent = prev; }, 1400);
            return;
          }
          var refBtn = target.closest('.scb-vdesk-refresh-one');
          if (refBtn) {
            var id = refBtn.getAttribute('data-id');
            if (id) {
              refBtn.disabled = true;
              refreshOne(id, true).finally(function () { refBtn.disabled = false; });
            }
            return;
          }
          var cancelBtn = target.closest('.scb-vdesk-cancel-one');
          if (cancelBtn) {
            var cid = cancelBtn.getAttribute('data-id');
            if (cid) {
              cancelBtn.disabled = true;
              cancelOne(cid).finally(function () { cancelBtn.disabled = false; });
            }
          }
        });
      }

      if (refreshAllBtn) {
        refreshAllBtn.addEventListener('click', function () {
          refreshAllBtn.disabled = true;
          Promise.all(items.map(function (it) { return refreshOne(it.id, false); })).finally(function () {
            refreshAllBtn.disabled = false;
          });
        });
      }

      var presetBtns = document.querySelectorAll('[data-bsb-preset]');
      for (var p = 0; p < presetBtns.length; p++) {
        presetBtns[p].addEventListener('click', function () {
          var pid = this.getAttribute('data-bsb-preset');
          var found = null;
          for (var j = 0; j < DATA.presets.length; j++) {
            if (DATA.presets[j].id === pid) { found = DATA.presets[j]; break; }
          }
          if (!found) return;
          var setVal = function (id, val) {
            var el = document.getElementById(id);
            if (el) el.value = String(val == null ? '' : val);
          };
          setVal('vb-action', found.actionSummary);
          setVal('vb-bsb', found.bsb);
          setVal('vb-acct', found.accountNumber);
          setVal('vb-name', found.accountName);
          setVal('vb-amount', found.amountAud);
          setVal('vb-recipient', found.recipientLabel);
          setVal('vb-ref', found.externalRef);
          setVal('vb-strength', found.requiredStrength);
        });
      }

      function wireCreateForm(formId, btnId, receiptId, kind, defaultBtnText) {
        var form = document.getElementById(formId);
        var btn = document.getElementById(btnId);
        var out = document.getElementById(receiptId);
        if (!form || !btn) return;
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          btn.disabled = true;
          btn.textContent = 'Creating on 23Verify™...';
          var fd = new FormData(form);
          var payload = {
            kind: kind,
            actionSummary: String(fd.get('actionSummary') || ''),
            recipientLabel: String(fd.get('recipientLabel') || ''),
            externalRef: String(fd.get('externalRef') || ''),
            expectedMobile: String(fd.get('expectedMobile') || ''),
            requiredStrength: String(fd.get('requiredStrength') || 'standard')
          };
          if (fd.get('expiresInMinutes')) payload.expiresInMinutes = Number(fd.get('expiresInMinutes'));
          if (kind === 'bsb_verify') {
            payload.bsb = String(fd.get('bsb') || '');
            payload.accountNumber = String(fd.get('accountNumber') || '');
            payload.accountName = String(fd.get('accountName') || '');
            if (fd.get('amountAud') !== null && String(fd.get('amountAud')).trim() !== '') {
              payload.amountAud = Number(fd.get('amountAud'));
            }
          }
          var t0 = performance.now();
          fetch('/api/verify-desk/requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(payload)
          })
            .then(function (res) {
              return res.json().then(function (data) {
                return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), data: data };
              });
            })
            .then(function (res) {
              if (res.ok && res.data && res.data.request) {
                var r = res.data.request;
                upsertItem(r);
                var blocked = r.bsb_classification === 'blocked_non_adi';
                var quickBar =
                  '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">' +
                    '<span class="scb-code-pill">' + esc(r.short_code) + '</span>' +
                    '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(safeLink(r.confirm_url)) + '" target="_blank" rel="noopener noreferrer">' +
                      (blocked ? 'Inspect Blocked Page on 23Verify™ ↗' : 'Confirm Now on 23Verify™ ↗') +
                    '</a>' +
                  '</div>';
                showReceipt(
                  out,
                  !blocked,
                  (blocked ? 'Non-ADI Mule BSB Flagged & Blocked' : 'Live 23Verify™ Challenge Created') + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)',
                  res.data,
                  quickBar
                );
              } else {
                showReceipt(out, false, '23Verify™ Request Rejected (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data);
              }
            })
            .catch(function (err) {
              showReceipt(out, false, 'Network Error', { error: err && err.message ? err.message : String(err) });
            })
            .finally(function () {
              btn.disabled = false;
              btn.textContent = defaultBtnText;
            });
        });
      }

      wireCreateForm('scb-vdesk-caller-form', 'scb-vc-submit', 'scb-vc-receipt', 'caller_verify', 'Generate Live Caller Verify Code');
      wireCreateForm('scb-vdesk-bsb-form', 'scb-vb-submit', 'scb-vb-receipt', 'bsb_verify', 'Screen BSB & Create Live Challenge');
      wireCreateForm('scb-vdesk-approval-form', 'scb-va-submit', 'scb-va-receipt', 'action_approval', 'Issue Out-of-Band Approval Challenge');

      renderFeed();

      var pollCursor = 0;
      setInterval(function () {
        if (document.hidden) return;
        var pending = [];
        for (var i = 0; i < items.length; i++) {
          if (items[i].status === 'pending' && items[i].bsb_classification !== 'blocked_non_adi') {
            pending.push(items[i]);
          }
        }
        if (pending.length === 0) return;
        var maxPerTick = Math.min(5, pending.length);
        for (var k = 0; k < maxPerTick; k++) {
          var target = pending[(pollCursor + k) % pending.length];
          refreshOne(target.id, false);
        }
        pollCursor = (pollCursor + maxPerTick) % pending.length;
      }, 5000);
    })();
  </script>`;
}

// =============================================================================
// 23VAULT™ ENCRYPTED SETTLEMENT & TAX DOCUMENT SCENARIOS (`/doc-vault`)
// =============================================================================

export function renderDocVaultPage(
  ctx: PageContext,
  initialLinks: readonly DemoVaultLinkDto[],
): string {
  const { config } = ctx;
  const defaultTemplate = DEMO_VAULT_PDF_TEMPLATES[0]!;
  const defaultWrapperTarget = `${config.allowInsecureLocalCookie && config.hostname.startsWith('localhost') ? 'http' : 'https'}://${config.hostname}/setup`;

  return `
    <section class="scb-hero" style="background:linear-gradient(135deg,var(--navy) 0%,#143054 55%,#1b4332 100%);">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="scb-badge scb-badge-orange">23VAULT™ LIVE LAB · ${escapeHtml(config.vaultOrigin)}</span>
        <span class="scb-pill-dark">REST API (<code>POST /api/v1/vault/links</code>) + Sydney AES-256-GCM</span>
      </div>
      <h1>Encrypted Settlement PDFs, Client TFN/Payslip Intake &amp; Gated Deal Rooms</h1>
      <p>
        Stop emailing settlement trust BSB sheets, Contracts of Sale, or ATO Tax Notices. <strong>23Vault™</strong>
        encrypts PDFs in Sydney with <code>AES-256-GCM</code>, stamps dynamic <code>23P-XXXXXXXX</code> audit watermarks,
        burns ciphertext after 1 download, collects verified client payslips/TFN packs via Reverse Drops, and gates
        external deal rooms behind verified identity.
      </p>
      <div class="scb-hero-actions">
        <a class="scb-btn scb-btn-primary" href="#file-drop">1. Encrypted Settlement PDF Drop</a>
        <a class="scb-btn scb-btn-ghost-light" href="#upload-request">2. Client Tax &amp; Payslip Intake</a>
        <a class="scb-btn scb-btn-ghost-light" href="#url-wrapper">3. Gated Deal Room Wrapper</a>
        <a class="scb-btn scb-btn-ghost-light" href="${escapeHtml(config.vaultOrigin)}/open" target="_blank" rel="noopener noreferrer">Open 23Vault™ Recipient Portal ↗</a>
      </div>
    </section>

    <div class="scb-grid scb-grid-2" style="margin-bottom:20px;">
      <!-- Scenario 1: Encrypted File Drop -->
      <section id="file-drop" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>1. Encrypted Settlement &amp; Tax PDF Drop (AES-256-GCM)</h2>
            <p style="margin-bottom:0;"><code>mode: "file_drop"</code> · Burn-after-N-downloads + dynamic PDF audit watermark.</p>
          </div>
          <span class="scb-badge scb-badge-orange">Sydney Encrypted</span>
        </div>
        <p>
          Pick a synthetic Harbour Conveyancing &amp; Advisory PDF below (generated server-side as a real downloadable PDF).
          23Vault™ envelope-encrypts it in Sydney and only decrypts + watermarks after the client verifies with 23Pass.
          (Arbitrary custom file uploads are disabled on this public demo.)
        </p>

        <div class="scb-preset-row" role="group" aria-label="Sample conveyancing & tax PDF templates">
          ${DEMO_VAULT_PDF_TEMPLATES.map(
            (tpl) => `
            <button
              type="button"
              class="scb-preset-btn scb-preset-blue"
              data-vault-tpl="${escapeHtml(tpl.id)}"
            >${escapeHtml(tpl.badge)}: ${escapeHtml(tpl.fileName)}</button>`,
          ).join('')}
        </div>

        <form id="scb-vault-drop-form" class="scb-form">
          <div class="scb-field">
            <label for="vd-template">Document Template</label>
            <select id="vd-template" name="templateId">
              ${DEMO_VAULT_PDF_TEMPLATES.map(
                (tpl) => `<option value="${escapeHtml(tpl.id)}">${escapeHtml(tpl.label)}</option>`,
              ).join('')}
            </select>
          </div>
          <div class="scb-field">
            <label for="vd-title">Vault Link Title</label>
            <input id="vd-title" name="title" value="${escapeHtml(defaultTemplate.defaultTitle)}" required />
          </div>
          <div class="scb-field">
            <label for="vd-desc">Recipient Instructions</label>
            <input id="vd-desc" name="description" value="${escapeHtml(defaultTemplate.defaultDescription)}" />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vd-strength">Required 23Pass Assurance</label>
              <select id="vd-strength" name="requiredStrength">
                <option value="lite">Lite (AU SMS or AU Bank)</option>
                <option value="standard" selected>Standard (+Photo ID)</option>
                <option value="strong">Strong (3-Factor)</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="vd-max">Burn After N Downloads</label>
              <select id="vd-max" name="maxDownloads">
                <option value="1" selected>1 download (Burn after reading)</option>
                <option value="3">3 downloads</option>
                <option value="5">5 downloads</option>
              </select>
            </div>
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vd-mobile">Lock to Recipient AU Mobile (Optional)</label>
              <input id="vd-mobile" name="recipientMobile" placeholder="Leave blank so any AU tester can unlock" />
            </div>
            <div class="scb-field">
              <label for="vd-expires">Auto-Expire After</label>
              <select id="vd-expires" name="expiresInHours">
                <option value="1">1 hour</option>
                <option value="2" selected>2 hours</option>
                <option value="4">4 hours</option>
              </select>
            </div>
          </div>
          <div class="scb-checkbox-help-row">
            <label class="scb-checkbox-help-label">
              <input type="checkbox" id="vd-watermark" name="watermarkEnabled" checked />
              <span>Stamp dynamic <code>23P-XXXXXXXX</code> verified audit watermark onto downloaded PDF</span>
            </label>
            <span class="scb-tip-wrap" data-scb-tip>
              <button
                type="button"
                class="scb-tip-trigger"
                aria-label="How the 23Pass PDF audit watermark works"
                aria-expanded="false"
                aria-describedby="scb-vd-watermark-tip"
              >?</button>
              <div id="scb-vd-watermark-tip" role="tooltip" class="scb-tip-popover">
                <div class="scb-tip-head">
                  <span>Forensic PDF Audit Watermark</span>
                  <span class="scb-tip-pill">Invisible metadata</span>
                </div>
                <p>Appends an invisible PDF comment stamp after <code>%%EOF</code> on every verified recipient PDF download — never altering visible page layout or fonts.</p>
                <p>Turn off for cryptographically signed PDFs (DocuSign, Adobe Sign, PAdES) or strict SHA-256 / PDF/A checks.</p>
                <div class="scb-tip-example">
                  <span>Appended stamp:</span>
                  <code>% 23Pass-Verified-Vault-Download: ref=23P-A1B2C3D4 strength=standard country=AU at=2026-12-17T05:12:49.000Z</code>
                </div>
              </div>
            </span>
          </div>
          <div>
            <button type="submit" id="scb-vd-submit" class="scb-btn scb-btn-primary">
              Encrypt &amp; Create Live Vault Drop
            </button>
          </div>
        </form>
        <div id="scb-vd-receipt" class="scb-receipt"></div>
      </section>

      <!-- Scenario 2: Client Document Intake ("Reverse Drop") -->
      <section id="upload-request" class="scb-card">
        <div class="scb-card-head">
          <div>
            <h2>2. Client Tax, Payslip &amp; Trust Deed Intake ("Reverse Drop")</h2>
            <p style="margin-bottom:0;"><code>mode: "upload_request"</code> · Verified client uploads encrypted files directly to the firm.</p>
          </div>
          <span class="scb-badge scb-badge-green">Inbound Encrypted</span>
        </div>
        <p>
          Stop asking clients to email ATO Notices of Assessment, TFN declarations, finance approvals, or trust deeds.
          Create a verified upload link: the client proves their identity on <code>${escapeHtml(config.vaultOrigin)}</code>
          and uploads an encrypted file. Then click <strong>Inspect Audit Trail</strong> below to download the decrypted file!
        </p>

        <form id="scb-vault-upload-form" class="scb-form">
          <div class="scb-field">
            <label for="vu-title">Upload Request Title</label>
            <input
              id="vu-title"
              name="title"
              value="Upload ATO Notice of Assessment, Payslips & Finance Approval (Ref: HCA-CONV-2026-4418)"
              required
            />
          </div>
          <div class="scb-field">
            <label for="vu-desc">Client Upload Instructions</label>
            <input
              id="vu-desc"
              name="description"
              value="Verify with 23Pass to upload your tax notice or finance letter directly into Harbour Conveyancing & Advisory's encrypted Sydney vault."
            />
          </div>
          <div class="scb-field-row">
            <div class="scb-field">
              <label for="vu-strength">Required 23Pass Assurance</label>
              <select id="vu-strength" name="requiredStrength">
                <option value="lite" selected>Lite (AU SMS or AU Bank — Fast Intake)</option>
                <option value="standard">Standard (+Photo ID)</option>
                <option value="strong">Strong (3-Factor)</option>
              </select>
            </div>
            <div class="scb-field">
              <label for="vu-expires">Auto-Expire After</label>
              <select id="vu-expires" name="expiresInHours">
                <option value="1">1 hour</option>
                <option value="2" selected>2 hours</option>
                <option value="4">4 hours</option>
              </select>
            </div>
          </div>
          <div class="scb-field">
            <label for="vu-mobile">Lock to Expected Client Mobile (Optional)</label>
            <input id="vu-mobile" name="recipientMobile" placeholder="Leave blank so any AU tester can upload" />
          </div>
          <div>
            <button type="submit" id="scb-vu-submit" class="scb-btn scb-btn-dark">
              Create Live Client Upload Link
            </button>
          </div>
        </form>
        <div id="scb-vu-receipt" class="scb-receipt"></div>
      </section>
    </div>

    <!-- Scenario 3: Zero-Storage Gated URL Wrapper -->
    <section id="url-wrapper" class="scb-card" style="margin-bottom:22px;">
      <div class="scb-card-head">
        <div>
          <h2>3. Zero-Storage Identity-Gated Deal Room Wrapper</h2>
          <p style="margin-bottom:0;"><code>mode: "url_wrapper"</code> · Verify Australian human identity &amp; log audit trail before redirecting.</p>
        </div>
        <span class="scb-badge scb-badge-blue">Zero File Storage</span>
      </div>
      <p>
        Protect a SharePoint property due-diligence folder, Xero/ATO pack, or DocuSign settlement envelope without copying files.
        Wrap the destination URL behind 23Vault™: unverified visitors are blocked, while verified clients are audited and redirected straight through.
      </p>

      <form id="scb-vault-url-form" class="scb-form">
        <div class="scb-field-row">
          <div class="scb-field">
            <label for="vw-title">Gated Link Title</label>
            <input
              id="vw-title"
              name="title"
              value="42 Cremorne Rd — Due Diligence & Architecture Data Room"
              required
            />
          </div>
          <div class="scb-field">
            <label for="vw-target">Destination HTTPS URL</label>
            <input
              id="vw-target"
              name="targetUrl"
              type="url"
              value="${escapeHtml(defaultWrapperTarget)}"
              required
            />
          </div>
        </div>
        <div class="scb-field-row">
          <div class="scb-field">
            <label for="vw-strength">Required 23Pass Assurance</label>
            <select id="vw-strength" name="requiredStrength">
              <option value="lite">Lite (SMS or Bank)</option>
              <option value="standard" selected>Standard (+Photo ID)</option>
              <option value="strong">Strong (3-Factor)</option>
            </select>
          </div>
          <div class="scb-field">
            <label for="vw-max">Max Verified Redirects</label>
            <select id="vw-max" name="maxDownloads">
              <option value="1">1 use</option>
              <option value="3" selected>3 uses</option>
              <option value="5">5 uses</option>
            </select>
          </div>
          <div class="scb-field">
            <label for="vw-expires">Auto-Expire After</label>
            <select id="vw-expires" name="expiresInHours">
              <option value="1">1 hour</option>
              <option value="2" selected>2 hours</option>
              <option value="4">4 hours</option>
            </select>
          </div>
        </div>
        <div>
          <button type="submit" id="scb-vw-submit" class="scb-btn scb-btn-primary">
            Wrap Destination Behind 23Vault™
          </button>
        </div>
      </form>
      <div id="scb-vw-receipt" class="scb-receipt"></div>
    </section>

    <!-- Live Vault Links Feed -->
    <section class="scb-card">
      <div class="scb-card-head">
        <div>
          <h2>Live Vault Links &amp; Verified Audit Trail (This Demo Session)</h2>
          <p style="margin-bottom:0;">
            Open any generated <code>vault_url</code> on <code>${escapeHtml(config.vaultOrigin)}</code>, complete
            23Pass verification to download, upload, or redirect, then click <strong>Inspect Audit Trail</strong> or
            <strong>Revoke &amp; Purge</strong>.
          </p>
        </div>
        <button type="button" id="scb-vault-refresh-all" class="scb-btn scb-btn-sm scb-btn-outline">Refresh All Links</button>
      </div>

      <div id="scb-vault-feed" style="display:flex;flex-direction:column;gap:12px;">
        ${
          initialLinks.length === 0
            ? `<p class="scb-submeta" style="margin:8px 0;">No Vault links created yet in this browser session. Create an encrypted PDF drop, client upload request, or gated URL wrapper above.</p>`
            : initialLinks
                .slice(0, 5)
                .map(
                  (lnk) => `
                <div class="scb-feed-item">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${escapeHtml(lnk.title)}</strong>
                      <span class="scb-badge ${lnk.status === 'active' ? 'scb-badge-green' : 'scb-badge-slate'}">${escapeHtml(lnk.status.toUpperCase())}</span>
                      <span class="scb-badge scb-badge-orange">${escapeHtml(lnk.mode)}</span>
                      <span class="scb-badge scb-badge-blue">${escapeHtml(lnk.required_strength.toUpperCase())}</span>
                    </div>
                    <a class="scb-btn scb-btn-sm scb-btn-primary" href="${escapeHtml(safeHttpsLink(lnk.vault_url, config.allowInsecureLocalCookie))}" target="_blank" rel="noopener noreferrer">Open on Vault ↗</a>
                  </div>
                  <div class="scb-submeta" style="margin-top:6px;">
                    <code>${escapeHtml(lnk.vault_url)}</code>
                    ${lnk.file_name ? ` · ${escapeHtml(lnk.file_name)} (${escapeHtml(formatBytes(lnk.file_size_bytes))})` : ''}
                  </div>
                </div>`,
                )
                .join('')
        }
      </div>
      <div id="scb-vault-pagination" class="scb-pagination"></div>
    </section>
  `;
}

export function renderDocVaultScript(
  config: DemoPortalConfig,
  initialLinks: readonly DemoVaultLinkDto[],
): string {
  const clientData = safeJsonForScript({
    vaultOrigin: config.vaultOrigin,
    isConfigured: config.vaultConfigured,
    allowLocalHttp: config.allowInsecureLocalCookie,
    templates: DEMO_VAULT_PDF_TEMPLATES.map((t) => ({
      id: t.id,
      fileName: t.fileName,
      defaultTitle: t.defaultTitle,
      defaultDescription: t.defaultDescription,
      defaultStrength: t.defaultStrength,
    })),
    initialLinks,
  });

  return `<script>
    (function () {
      var DATA = ${clientData};
      var links = Array.isArray(DATA.initialLinks) ? DATA.initialLinks.slice() : [];
      var auditById = {};
      var linksPage = 1;
      var linksPageSize = 5;
      var AUDIT_EVENTS_PAGE_SIZE = 5;
      var feedEl = document.getElementById('scb-vault-feed');
      var pagerEl = document.getElementById('scb-vault-pagination');
      var refreshAllBtn = document.getElementById('scb-vault-refresh-all');

      function esc(val) {
        return String(val == null ? '' : val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function safeLink(raw) {
        try {
          var u = new URL(String(raw || ''));
          if (u.protocol === 'https:') return u.toString();
          if (DATA.allowLocalHttp && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return u.toString();
        } catch (_) {}
        return '#';
      }

      function formatBytesJs(bytes) {
        if (!bytes) return '—';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
      }

      function showReceipt(el, ok, title, data, extraHtml) {
        if (!el) return;
        el.className = 'scb-receipt show ' + (ok ? 'ok' : 'err');
        el.innerHTML =
          '<div class="scb-receipt-head"><span>' + esc(title) + '</span></div>' +
          (extraHtml || '') +
          '<pre class="scb-pre">' + esc(JSON.stringify(data, null, 2)) + '</pre>';
      }

      function upsertLink(lnk) {
        if (!lnk || !lnk.id) return;
        var idx = -1;
        for (var i = 0; i < links.length; i++) {
          if (links[i].id === lnk.id) { idx = i; break; }
        }
        if (idx >= 0) links[idx] = lnk;
        else {
          links.unshift(lnk);
          linksPage = 1;
        }
        renderFeed();
      }

      function renderFeed() {
        if (!feedEl) return;
        if (links.length === 0) {
          feedEl.innerHTML = '<p class="scb-submeta" style="margin:8px 0;">No Vault links created yet in this browser session. Create an encrypted PDF drop, client upload request, or gated URL wrapper above.</p>';
          if (pagerEl) pagerEl.innerHTML = '';
          return;
        }
        var totalPages = Math.max(1, Math.ceil(links.length / linksPageSize));
        if (linksPage > totalPages) linksPage = totalPages;
        var start = (linksPage - 1) * linksPageSize;
        var pageLinks = links.slice(start, start + linksPageSize);

        var html = '';
        for (var i = 0; i < pageLinks.length; i++) {
          var l = pageLinks[i];
          var modeLabel = l.mode === 'file_drop' ? 'File Drop' : l.mode === 'upload_request' ? 'Upload Request' : 'URL Wrapper';
          var statusTone = l.status === 'active' ? 'green' : l.status === 'exhausted' ? 'amber' : 'slate';
          var meta = [];
          meta.push('<code>' + esc(l.vault_url) + '</code>');
          if (l.file_name) meta.push('File: <strong>' + esc(l.file_name) + '</strong> (' + esc(formatBytesJs(l.file_size_bytes)) + ')');
          if (l.file_sha256) meta.push('SHA-256: <code>' + esc(String(l.file_sha256).slice(0, 14)) + '…</code>');
          if (l.recipient_phone_masked) meta.push('Locked: <code>' + esc(l.recipient_phone_masked) + '</code>');
          meta.push('Uses: <strong>' + esc(l.download_count) + (l.max_downloads != null ? ' / ' + esc(l.max_downloads) : '') + '</strong>');
          if (l.mode === 'file_drop' && l.watermark_enabled) meta.push('<span class="scb-badge scb-badge-slate">PDF Watermark ON</span>');

          var auditHtml = '';
          if (Object.prototype.hasOwnProperty.call(auditById, l.id)) {
            var auditState = auditById[l.id] || { events: [], pagination: null };
            var evs = auditState.events || [];
            var evMeta = auditState.pagination;
            if (evs.length === 0 && (!evMeta || evMeta.total === 0)) {
              auditHtml = '<div class="scb-receipt show" style="margin-top:10px;padding:10px 12px;">No verified downloads, uploads, or redirects recorded yet. Open <code>' + esc(l.vault_url) + '</code> and verify with 23Pass to generate an audit event!</div>';
            } else {
              var evRows = '';
              for (var k = 0; k < evs.length; k++) {
                var ev = evs[k];
                var dlBtn = ev.action === 'upload' && ev.uploaded_file_name
                  ? ' <a class="scb-btn scb-btn-sm scb-btn-dark" href="/api/doc-vault/links/' + encodeURIComponent(l.id) + '/uploads/' + encodeURIComponent(ev.id) + '/download">Download Decrypted Upload (' + esc(ev.uploaded_file_name) + ')</a>'
                  : '';
                evRows +=
                  '<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
                    '<div class="scb-submeta">' +
                      '<span class="scb-badge scb-badge-green">' + esc(String(ev.action).toUpperCase()) + '</span> ' +
                      '<strong>' + esc(ev.country || 'AU') + '</strong> · ' +
                      'Assurance: <strong>' + esc(String(ev.kyc_strength || '').toUpperCase()) + '</strong>' +
                      (ev.watermark_ref ? ' · Watermark: <code>' + esc(ev.watermark_ref) + '</code>' : '') +
                      (ev.uploaded_file_sha256 ? ' · SHA-256: <code>' + esc(String(ev.uploaded_file_sha256).slice(0, 14)) + '…</code>' : '') +
                      ' · User: <code>' + esc(String(ev.user_id || '').slice(0, 10)) + '…</code>' +
                    '</div>' +
                    dlBtn +
                  '</div>';
              }
              var evTotal = Number(evMeta ? evMeta.total : evs.length) || 0;
              var evPageNum = Number(evMeta && evMeta.page) || 1;
              var evTotalPages = Number(evMeta && evMeta.total_pages) || 1;
              var evPagerHtml = '';
              if (evMeta && evTotalPages > 1) {
                evPagerHtml =
                  '<div class="scb-pagination" style="margin-top:8px;padding-top:8px;">' +
                    '<span>Page ' + evPageNum + ' of ' + evTotalPages + ' (' + evTotal + ' events)</span>' +
                    '<div class="scb-pagination-controls">' +
                      '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-vault-audit-page" data-id="' + esc(l.id) + '" data-page="' + (evPageNum - 1) + '"' + (!evMeta.has_prev ? ' disabled' : '') + '>Prev</button>' +
                      '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-vault-audit-page" data-id="' + esc(l.id) + '" data-page="' + (evPageNum + 1) + '"' + (!evMeta.has_next ? ' disabled' : '') + '>Next</button>' +
                    '</div>' +
                  '</div>';
              }
              auditHtml =
                '<div class="scb-receipt show ok" style="margin-top:10px;">' +
                  '<div class="scb-receipt-head"><span>Verified Vault Audit Events (' + evTotal + ')</span></div>' +
                  evRows +
                  evPagerHtml +
                '</div>';
            }
          }

          html +=
            '<div class="scb-feed-item">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '<strong style="font-size:14px;">' + esc(l.title) + '</strong>' +
                  '<span class="scb-badge scb-badge-' + statusTone + '">' + esc(String(l.status).toUpperCase()) + '</span>' +
                  '<span class="scb-badge scb-badge-orange">' + esc(modeLabel) + '</span>' +
                  '<span class="scb-badge scb-badge-blue">' + esc(String(l.required_strength).toUpperCase()) + '</span>' +
                '</div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                  '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(safeLink(l.vault_url)) + '" target="_blank" rel="noopener noreferrer">Open on Vault ↗</a>' +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-copy-btn" data-copy="' + esc(l.vault_url) + '">Copy Link</button>' +
                  '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline scb-vault-audit-one" data-id="' + esc(l.id) + '">Inspect Audit Trail</button>' +
                  (l.status === 'active' ? '<button type="button" class="scb-btn scb-btn-sm scb-btn-danger scb-vault-revoke-one" data-id="' + esc(l.id) + '">Revoke &amp; Purge</button>' : '') +
                '</div>' +
              '</div>' +
              '<div class="scb-submeta" style="margin-top:6px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;">' + meta.join('<span>·</span>') + '</div>' +
              auditHtml +
            '</div>';
        }
        feedEl.innerHTML = html;
        if (pagerEl) {
          if (links.length <= 5) {
            pagerEl.innerHTML = '';
          } else {
            var end = Math.min(links.length, start + pageLinks.length);
            pagerEl.innerHTML =
              '<span>Showing ' + (start + 1) + '–' + end + ' of ' + links.length + ' links</span>' +
              '<div class="scb-pagination-controls">' +
                '<select class="scb-pagination-select" aria-label="Vault links per page" data-vault-page-size>' +
                  '<option value="5"' + (linksPageSize === 5 ? ' selected' : '') + '>5 / page</option>' +
                  '<option value="10"' + (linksPageSize === 10 ? ' selected' : '') + '>10 / page</option>' +
                  '<option value="25"' + (linksPageSize === 25 ? ' selected' : '') + '>25 / page</option>' +
                '</select>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-vault-page="' + (linksPage - 1) + '"' + (linksPage <= 1 ? ' disabled' : '') + '>Prev</button>' +
                '<span>Page ' + linksPage + ' of ' + totalPages + '</span>' +
                '<button type="button" class="scb-btn scb-btn-sm scb-btn-outline" data-vault-page="' + (linksPage + 1) + '"' + (linksPage >= totalPages ? ' disabled' : '') + '>Next</button>' +
              '</div>';
          }
        }
      }

      if (pagerEl) {
        pagerEl.addEventListener('click', function (e) {
          var btn = e.target && e.target.closest ? e.target.closest('[data-vault-page]') : null;
          if (!btn || btn.disabled) return;
          var nextPage = Number(btn.getAttribute('data-vault-page') || 1);
          if (nextPage >= 1) {
            linksPage = nextPage;
            renderFeed();
          }
        });
        pagerEl.addEventListener('change', function (e) {
          var sel = e.target && e.target.closest ? e.target.closest('[data-vault-page-size]') : null;
          if (!sel) return;
          linksPageSize = Number(sel.value || 5);
          linksPage = 1;
          renderFeed();
        });
      }

      function refreshLink(id, openAudit, eventsPage) {
        var existingAudit = auditById[id];
        var targetEventsPage = eventsPage || (existingAudit && existingAudit.pagination ? existingAudit.pagination.page : 1);
        return fetch(
          '/api/doc-vault/links/' + encodeURIComponent(id) +
          '?events_page=' + encodeURIComponent(String(targetEventsPage)) +
          '&events_page_size=' + encodeURIComponent(String(AUDIT_EVENTS_PAGE_SIZE)),
          {
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json' }
          }
        )
          .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (res) {
            if (res.ok && res.data && res.data.link) {
              if (openAudit || Object.prototype.hasOwnProperty.call(auditById, id)) {
                auditById[id] = {
                  events: res.data.events || [],
                  pagination: res.data.events_pagination || res.data.pagination || null
                };
              }
              upsertLink(res.data.link);
            }
          })
          .catch(function () {});
      }

      function revokeLink(id) {
        return fetch('/api/doc-vault/links/' + encodeURIComponent(id) + '/revoke', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        })
          .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (res) {
            if (res.ok && res.data && res.data.link) {
              upsertLink(res.data.link);
            }
          })
          .catch(function () {});
      }

      if (feedEl) {
        feedEl.addEventListener('click', function (e) {
          var target = e.target;
          if (!target || !target.closest) return;
          var copyBtn = target.closest('.scb-copy-btn');
          if (copyBtn) {
            var val = copyBtn.getAttribute('data-copy') || '';
            if (navigator.clipboard) navigator.clipboard.writeText(val).catch(function () {});
            var prev = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            setTimeout(function () { copyBtn.textContent = prev; }, 1400);
            return;
          }
          var auditBtn = target.closest('.scb-vault-audit-one');
          if (auditBtn) {
            var id = auditBtn.getAttribute('data-id');
            if (id) {
              auditBtn.disabled = true;
              refreshLink(id, true, 1).finally(function () { auditBtn.disabled = false; });
            }
            return;
          }
          var auditPageBtn = target.closest('.scb-vault-audit-page');
          if (auditPageBtn && !auditPageBtn.disabled) {
            var aid = auditPageBtn.getAttribute('data-id');
            var apage = Number(auditPageBtn.getAttribute('data-page') || 1);
            if (aid && apage >= 1) {
              auditPageBtn.disabled = true;
              refreshLink(aid, true, apage).finally(function () { auditPageBtn.disabled = false; });
            }
            return;
          }
          var revokeBtn = target.closest('.scb-vault-revoke-one');
          if (revokeBtn) {
            var rid = revokeBtn.getAttribute('data-id');
            if (rid) {
              revokeBtn.disabled = true;
              revokeLink(rid).finally(function () { revokeBtn.disabled = false; });
            }
          }
        });
      }

      if (refreshAllBtn) {
        refreshAllBtn.addEventListener('click', function () {
          refreshAllBtn.disabled = true;
          Promise.all(links.map(function (l) { return refreshLink(l.id, false); })).finally(function () {
            refreshAllBtn.disabled = false;
          });
        });
      }

      function applyTemplate(tplId) {
        var found = null;
        for (var i = 0; i < DATA.templates.length; i++) {
          if (DATA.templates[i].id === tplId) { found = DATA.templates[i]; break; }
        }
        if (!found) return;
        var sel = document.getElementById('vd-template');
        var titleEl = document.getElementById('vd-title');
        var descEl = document.getElementById('vd-desc');
        var strEl = document.getElementById('vd-strength');
        if (sel) sel.value = found.id;
        if (titleEl) titleEl.value = found.defaultTitle;
        if (descEl) descEl.value = found.defaultDescription;
        if (strEl) strEl.value = found.defaultStrength;
      }

      var tplSelect = document.getElementById('vd-template');
      if (tplSelect) {
        tplSelect.addEventListener('change', function () { applyTemplate(tplSelect.value); });
      }
      var tplBtns = document.querySelectorAll('[data-vault-tpl]');
      for (var t = 0; t < tplBtns.length; t++) {
        tplBtns[t].addEventListener('click', function () {
          applyTemplate(this.getAttribute('data-vault-tpl'));
        });
      }

      function submitVault(payload, btn, defaultText, receiptEl, okTitle) {
        btn.disabled = true;
        btn.textContent = 'Encrypting on 23Vault™...';
        var t0 = performance.now();
        fetch('/api/doc-vault/links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload)
        })
          .then(function (res) {
            return res.json().then(function (data) {
              return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - t0), data: data };
            });
          })
          .then(function (res) {
            if (res.ok && res.data && res.data.link) {
              var l = res.data.link;
              upsertLink(l);
              var bar =
                '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">' +
                  '<a class="scb-btn scb-btn-sm scb-btn-primary" href="' + esc(safeLink(l.vault_url)) + '" target="_blank" rel="noopener noreferrer">Open Live Vault Link ↗</a>' +
                  '<code>' + esc(l.vault_url) + '</code>' +
                '</div>';
              showReceipt(receiptEl, true, okTitle + ' (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data, bar);
            } else {
              showReceipt(receiptEl, false, 'Vault Link Creation Rejected (HTTP ' + res.status + ' · ' + res.ms + ' ms)', res.data);
            }
          })
          .catch(function (err) {
            showReceipt(receiptEl, false, 'Network Error', { error: err && err.message ? err.message : String(err) });
          })
          .finally(function () {
            btn.disabled = false;
            btn.textContent = defaultText;
          });
      }

      var dropForm = document.getElementById('scb-vault-drop-form');
      var dropBtn = document.getElementById('scb-vd-submit');
      var dropOut = document.getElementById('scb-vd-receipt');
      if (dropForm && dropBtn) {
        dropForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var fd = new FormData(dropForm);
          var payload = {
            mode: 'file_drop',
            templateId: String(fd.get('templateId') || 'settlement-bsb'),
            title: String(fd.get('title') || ''),
            description: String(fd.get('description') || ''),
            requiredStrength: String(fd.get('requiredStrength') || 'standard'),
            recipientMobile: String(fd.get('recipientMobile') || ''),
            maxDownloads: Number(fd.get('maxDownloads') || 1),
            watermarkEnabled: Boolean(document.getElementById('vd-watermark') && document.getElementById('vd-watermark').checked),
            expiresInHours: Number(fd.get('expiresInHours') || 2)
          };
          submitVault(payload, dropBtn, 'Encrypt & Create Live Vault Drop', dropOut, 'Encrypted PDF Drop Ready (Sydney AES-256-GCM)');
        });
      }

      var uploadForm = document.getElementById('scb-vault-upload-form');
      var uploadBtn = document.getElementById('scb-vu-submit');
      var uploadOut = document.getElementById('scb-vu-receipt');
      if (uploadForm && uploadBtn) {
        uploadForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var fd = new FormData(uploadForm);
          submitVault(
            {
              mode: 'upload_request',
              title: String(fd.get('title') || ''),
              description: String(fd.get('description') || ''),
              requiredStrength: String(fd.get('requiredStrength') || 'lite'),
              recipientMobile: String(fd.get('recipientMobile') || ''),
              expiresInHours: Number(fd.get('expiresInHours') || 2),
              maxDownloads: 5
            },
            uploadBtn,
            'Create Live Client Upload Link',
            uploadOut,
            'Client Reverse-Drop Upload Link Created'
          );
        });
      }

      var urlForm = document.getElementById('scb-vault-url-form');
      var urlBtn = document.getElementById('scb-vw-submit');
      var urlOut = document.getElementById('scb-vw-receipt');
      if (urlForm && urlBtn) {
        urlForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var fd = new FormData(urlForm);
          submitVault(
            {
              mode: 'url_wrapper',
              title: String(fd.get('title') || ''),
              targetUrl: String(fd.get('targetUrl') || ''),
              requiredStrength: String(fd.get('requiredStrength') || 'standard'),
              maxDownloads: Number(fd.get('maxDownloads') || 3),
              expiresInHours: Number(fd.get('expiresInHours') || 2)
            },
            urlBtn,
            'Wrap Destination Behind 23Vault™',
            urlOut,
            'Identity-Gated URL Wrapper Created'
          );
        });
      }

      document.querySelectorAll('[data-scb-tip]').forEach(function (wrap) {
        var btn = wrap.querySelector('.scb-tip-trigger');
        if (!btn) return;
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var open = wrap.classList.toggle('is-open');
          btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
      });
      document.addEventListener('click', function (e) {
        document.querySelectorAll('[data-scb-tip].is-open').forEach(function (wrap) {
          if (!wrap.contains(e.target)) {
            wrap.classList.remove('is-open');
            var btn = wrap.querySelector('.scb-tip-trigger');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }
        });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          document.querySelectorAll('[data-scb-tip].is-open').forEach(function (wrap) {
            wrap.classList.remove('is-open');
            var btn = wrap.querySelector('.scb-tip-trigger');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          });
        }
      });

      renderFeed();
    })();
  </script>`;
}
