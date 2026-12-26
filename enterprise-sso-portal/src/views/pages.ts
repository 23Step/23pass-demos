import type { DemoEnterpriseSsoConfig } from '../config.js';
import { EAM_CALLBACK_PATH, OIDC_CALLBACK_PATH } from '../config.js';
import {
  DIRECTORY_SNAPSHOT,
  ENTERPRISE_PERSONAS,
  IDP_PRESET_SCENARIOS,
  WORKSPACE_ACTIONS,
  findPersonaById,
} from '../enterprise-data.js';
import {
  buildAcrValue,
  satisfiesStrengthTier,
  type OidcDiscoverySnapshot,
} from '../oidc-client.js';
import type { DemoSsoSessionState } from '../types.js';
import { escapeHtml, formatStrengthBadge, maskSub } from './layout.js';
import { renderEnterpriseSsoDiagram } from './diagrams.js';

function jsonBlock(value: unknown): string {
  return `<pre class="msso-pre">${escapeHtml(JSON.stringify(value, null, 2))}</pre>`;
}

export function renderHomePage(
  config: DemoEnterpriseSsoConfig,
  session: DemoSsoSessionState,
  discovery: OidcDiscoverySnapshot,
): string {
  const auth = session.auth;
  const currentStrength = auth?.claims.kyc_strength ?? null;
  const hasHwk = Boolean(auth?.claims.hardware_key_verified);

  return `
    <section class="msso-hero">
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <span class="msso-badge msso-badge-orange">23Pass™ Login &amp; OIDC 3FA Provider</span>
        <span class="msso-badge msso-badge-blue">RS256 JWKS + PKCE S256</span>
        <span class="msso-badge msso-badge-green">Zero Stored ID Documents</span>
      </div>
      <h1>Sovereign Australian Enterprise SSO &amp; Step-Up 3FA</h1>
      <p>
        <strong>Meridian Australia</strong> is a live sibling enterprise demo to
        <a href="${escapeHtml(config.bankDemoOrigin)}" style="color:#fdba74; font-weight:600;" target="_blank" rel="noopener noreferrer">Southern Cross Bank</a>,
        showcasing passwordless <strong>&ldquo;Continue with 23Pass™&rdquo;</strong> sign-in and standard
        <strong>OpenID Connect 3FA</strong> step-up for Microsoft Entra ID EAM, Okta, Cloudflare Access, Tailscale, AWS Cognito, Auth0, and Keycloak.
      </p>
      <div class="msso-hero-actions">
        <a class="msso-btn msso-btn-primary msso-btn-lg" href="/login">Continue with 23Pass™ Login →</a>
        <a class="msso-btn msso-btn-lg" style="background:rgba(255,255,255,0.12); color:#fff; border-color:rgba(255,255,255,0.22);" href="/idp-3fa">Try Entra ID / Okta 3FA Step-Up</a>
        <a class="msso-btn msso-btn-lg" style="background:rgba(255,255,255,0.08); color:#e2e8f0; border-color:rgba(255,255,255,0.18);" href="/workspace">Open Gated Workspace</a>
      </div>
    </section>

    ${renderEnterpriseSsoDiagram({
      hostname: config.hostname,
      authOrigin: config.authOrigin,
    })}

    <div class="msso-grid-4">
      <div class="msso-card">
        <span class="msso-badge msso-badge-orange">Track 1 · CIAM &amp; Workforce</span>
        <h3 style="margin-top:10px;">Passwordless 23Pass Login</h3>
        <p class="msso-muted">Authorization Code + PKCE <code>S256</code> returning a privacy-preserving pairwise <code>sub</code> and verified Australian assurance claims.</p>
        <a class="msso-btn msso-btn-sm msso-btn-primary" href="/login">Launch Login Portal</a>
      </div>

      <div class="msso-card">
        <span class="msso-badge msso-badge-blue">Track 2 · Enterprise IdPs</span>
        <h3 style="margin-top:10px;">OIDC 3FA Step-Up</h3>
        <p class="msso-muted">Drop 23Pass into Microsoft Entra ID External Auth Method (<code>form_post</code>), Okta, Cloudflare Access, or Tailscale Conditional Access.</p>
        <a class="msso-btn msso-btn-sm msso-btn-dark" href="/idp-3fa">Explore IdP Presets</a>
      </div>

      <div class="msso-card">
        <span class="msso-badge msso-badge-green">Track 3 · Progressive ACR</span>
        <h3 style="margin-top:10px;">Assurance-Gated Actions</h3>
        <p class="msso-muted">Test server-enforced Lite → Standard → Strong → FIDO2 Hardware Key (AAL3) step-up on BSB approvals, IAM elevation, and HSM signing.</p>
        <a class="msso-btn msso-btn-sm" href="/workspace">Test Gated Actions</a>
      </div>

      <div class="msso-card">
        <span class="msso-badge msso-badge-purple">Track 4 · Cryptography</span>
        <h3 style="margin-top:10px;">RS256 &amp; UserInfo Inspector</h3>
        <p class="msso-muted">Inspect live <code>/.well-known/openid-configuration</code>, dedicated RS256 JWKS, verified <code>id_token</code> claims, and live <code>/oidc/userinfo</code>.</p>
        <a class="msso-btn msso-btn-sm" href="/inspector">Open Inspector</a>
      </div>
    </div>

    <div class="msso-section-head">
      <div>
        <h2>Your Live Assurance Tier Matrix</h2>
        <div class="msso-muted">Each tier maps directly to an OpenID Connect <code>acr_values</code> contract enforced at <code>${escapeHtml(config.authOrigin)}/oidc/authorize</code>.</div>
      </div>
      <a class="msso-btn msso-btn-sm" href="/workspace">Execute Actions →</a>
    </div>

    <div class="msso-grid-4">
      ${WORKSPACE_ACTIONS.map((action) => {
        const strengthOk = satisfiesStrengthTier(currentStrength, action.requiredStrength);
        const hwkOk = !action.requireHardwareKey || hasHwk;
        const unlocked = Boolean(auth && strengthOk && hwkOk);
        const acr = buildAcrValue(action.requiredStrength, action.requireHardwareKey);
        return `
          <div class="msso-tier-card ${unlocked ? 'active' : ''}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <span class="msso-badge msso-badge-${unlocked ? 'green' : 'slate'}">${unlocked ? 'Unlocked' : 'Requires Step-Up'}</span>
              <span class="msso-muted" style="font-size:11px;">${escapeHtml(action.category)}</span>
            </div>
            <strong>${escapeHtml(action.title)}</strong>
            <div class="msso-muted" style="font-size:12px;">ACR: <code>${escapeHtml(acr)}</code></div>
            <div style="margin-top:auto; padding-top:6px;">
              <form method="post" action="/auth/login" style="margin:0;">
                <input type="hidden" name="min_strength" value="${escapeHtml(action.requiredStrength)}" />
                <input type="hidden" name="require_hwk" value="${action.requireHardwareKey ? '1' : '0'}" />
                <input type="hidden" name="prompt" value="${action.requireFreshAuthSeconds ? 'login' : ''}" />
                <input type="hidden" name="action_id" value="${escapeHtml(action.id)}" />
                <input type="hidden" name="return_to" value="/workspace" />
                <button type="submit" class="msso-btn msso-btn-sm ${unlocked ? '' : 'msso-btn-primary'}" style="width:100%;">
                  ${unlocked ? 'Re-Verify Tier' : `Authenticate (${escapeHtml(action.requiredStrength.toUpperCase())}${action.requireHardwareKey ? ' + HWK' : ''})`}
                </button>
              </form>
            </div>
          </div>`;
      }).join('')}
    </div>

    <div class="msso-section-head">
      <div>
        <h2>MSP Client Trust Branding &amp; Essential Eight / Cyber Insurance Proof</h2>
        <div class="msso-muted">See how MSPs &amp; IT teams put each client&rsquo;s logo and ABN on Entra ID 3FA prompts and export phishing-resistant Essential Eight ML2/ML3 compliance evidence.</div>
      </div>
      <a class="msso-btn msso-btn-sm msso-btn-primary" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">Agency / MSP Fleet Plans →</a>
    </div>

    <div class="msso-grid-2 msso-msp-grid">
      <div class="msso-card">
        <div class="msso-card-top-row">
          <h3>Custom Client Trust Branding Preview</h3>
          <span class="msso-badge msso-badge-orange">Business &amp; Agency / MSP</span>
        </div>
        <p class="msso-muted msso-mt-6">
          Switch between client workspaces below to preview the exact branded Entra ID 3FA / Passkey screen employees see (zero authenticator app resets):
        </p>
        <div class="msso-brand-tabs" role="group" aria-label="MSP client branding presets">
          <button type="button" class="msso-brand-tab active js-msp-brand" data-brand-id="meridian">Meridian (Enterprise)</button>
          <button type="button" class="msso-brand-tab js-msp-brand" data-brand-id="law">Harbour Law (MSP Client)</button>
          <button type="button" class="msso-brand-tab js-msp-brand" data-brand-id="health">Southern Health (MSP Client)</button>
          <button type="button" class="msso-brand-tab js-msp-brand" data-brand-id="tax">Kestrel Tax (MSP Client)</button>
        </div>
        <div class="msso-brand-preview" id="msp-brand-preview">
          <div class="msso-brand-preview-head">
            <div class="msso-brand-preview-id">
              <div class="msso-brand-avatar" id="msp-brand-avatar">M·AU</div>
              <div>
                <div class="msso-brand-name" id="msp-brand-name">Meridian Australia Pty Ltd</div>
                <div class="msso-muted msso-brand-meta" id="msp-brand-meta">meridian.com.au · Demo ABN 51 824 753 556 · KYB Verified</div>
              </div>
            </div>
            <span class="msso-badge msso-badge-green" id="msp-brand-policy">Entra ID EAM · Strong + 4FA Key</span>
          </div>
          <div class="msso-brand-prompt" id="msp-brand-prompt">
            <strong>Microsoft 365 Conditional Access:</strong> Confirm your identity with a phishing-resistant 23Pass™ 1-Tap Passkey or FIDO2 security key — zero authenticator codes or helpdesk resets.
          </div>
          <div class="msso-brand-foot">
            <span id="msp-brand-vertical">ASX-200 Workforce · Zero per-seat tax</span>
            <code>RP ID: auth.23pass.com · 0 B IDs stored</code>
          </div>
        </div>
      </div>

      <div class="msso-card">
        <div class="msso-card-top-row">
          <h3>Essential Eight &amp; Cyber Insurance Evidence Pack</h3>
          <span class="msso-badge msso-badge-green">E8 ML2 / ML3 Ready</span>
        </div>
        <p class="msso-muted msso-mt-6">
          Verifiable cryptographic attestation mapped directly to ASD Essential Eight phishing-resistant MFA and Australian cyber insurance underwriting questionnaires:
        </p>
        <pre class="msso-pre" id="msp-compliance-json">${escapeHtml(
          JSON.stringify(
            {
              attestation_schema: 'au.23pass.essential_eight.v1',
              organisation: 'Meridian Australia Pty Ltd',
              essential_eight_mfa: {
                maturity_level: 'ML3 (Phishing-Resistant Passkey + FIDO2 AAL3)',
                verifier_impersonation_resistant: true,
                idp_integration: 'Microsoft Entra ID External Authentication Method (OIDC)',
                active_session_acr: auth?.claims.acr ?? 'urn:23pass:strength:strong:hwk',
              },
              cyber_insurance_controls: {
                privileged_access_4fa: true,
                zero_stored_id_honeypot_app9: true,
                sydney_data_residency: 'australia-southeast1',
                post_quantum_sessions: 'NIST FIPS 204 ML-DSA-87',
              },
            },
            null,
            2,
          ),
        )}</pre>
      </div>
    </div>

    <div class="msso-section-head">
      <h2>Live OIDC Issuer Telemetry</h2>
      <a class="msso-btn msso-btn-sm" href="/setup">Architecture &amp; Cloud Run Details</a>
    </div>

    <div class="msso-grid-2">
      <div class="msso-card">
        <h3>OpenID Connect Discovery (Live)</h3>
        <dl class="msso-kv" style="margin-top:10px;">
          <dt>Issuer</dt><dd><code>${escapeHtml(discovery.issuer)}</code></dd>
          <dt>Discovery Document</dt><dd><a href="${escapeHtml(discovery.discoveryUrl)}" target="_blank" rel="noopener noreferrer"><code>/.well-known/openid-configuration</code></a></dd>
          <dt>RS256 JWKS URI</dt><dd><a href="${escapeHtml(discovery.jwksUrl)}" target="_blank" rel="noopener noreferrer"><code>/.well-known/oidc-jwks.json</code></a> (${discovery.jwksKeyCount} key${discovery.jwksKeyCount === 1 ? '' : 's'})</dd>
          <dt>Algorithms</dt><dd>${discovery.jwksAlgorithms.length ? discovery.jwksAlgorithms.map((a) => `<code>${escapeHtml(a)}</code>`).join(' ') : '<code>RS256</code>'}</dd>
          <dt>Client Configured</dt><dd>${config.isConfigured ? `<span class="msso-badge msso-badge-green">Live (${escapeHtml(config.oidcClientId)})</span>` : '<span class="msso-badge msso-badge-amber">Pending OIDC Client ID</span>'}</dd>
          <dt>Entra EAM Client</dt><dd>${config.eamConfigured ? `<span class="msso-badge msso-badge-green">Live (${escapeHtml(config.eamClientId)})</span>` : '<span class="msso-badge msso-badge-slate">Uses PKCE form_post fallback</span>'}</dd>
        </dl>
      </div>

      <div class="msso-card">
        <h3>Supported ACR Assurance Values</h3>
        <p class="msso-muted">Published dynamically by <code>${escapeHtml(config.authOrigin)}</code> and verified cryptographically via <code>@23pass/node</code>:</p>
        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:10px;">
          ${(discovery.acrValuesSupported.length > 0
            ? discovery.acrValuesSupported
            : [
                'urn:23pass:strength:lite',
                'urn:23pass:strength:standard',
                'urn:23pass:strength:strong',
                'urn:23pass:aal:3',
                'urn:23pass:strength:strong:hwk',
              ]
          )
            .map((acr) => `<span class="msso-badge msso-badge-slate"><code>${escapeHtml(acr)}</code></span>`)
            .join('')}
        </div>
        <div style="margin-top:14px; font-size:12.5px; color:var(--muted);">
          Active session events recorded: <strong>${session.auditTrail.length}</strong> · Workspace approvals: <strong>${session.approvals.length}</strong>
        </div>
      </div>
    </div>
  `;
}

export function renderLoginPage(
  config: DemoEnterpriseSsoConfig,
  session: DemoSsoSessionState,
): string {
  const auth = session.auth;
  const boundPersona = findPersonaById(session.boundPersonaId);

  return `
    <div class="msso-section-head" style="margin-top:0;">
      <div>
        <h2 style="font-size:22px;">Passwordless &ldquo;Continue with 23Pass™&rdquo; Login</h2>
        <div class="msso-muted">Standard OIDC Authorization Code + PKCE <code>S256</code> with configurable Australian assurance tier and pairwise <code>sub</code> account binding.</div>
      </div>
    </div>

    <div class="msso-grid-2">
      <div class="msso-card">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
          <h3 style="margin:0;">Meridian Workforce Sign-In</h3>
          <span class="msso-badge msso-badge-orange">PKCE S256</span>
        </div>
        <p class="msso-muted" style="margin-top:0;">
          Choose an assurance tier and optionally select a demo staff profile to bind your verified pairwise <code>sub</code> (<code>p23_...</code>) upon return.
        </p>

        <form method="post" action="/auth/login" id="msso-login-form">
          <div class="msso-field">
            <label for="persona_id">Corporate Account Binding (Optional)</label>
            <select class="msso-select" id="persona_id" name="persona_id">
              <option value="">Zero-Directory Passwordless Sign-In (Pairwise sub only)</option>
              ${ENTERPRISE_PERSONAS.map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${boundPersona?.id === p.id ? 'selected' : ''}>${escapeHtml(p.name)} — ${escapeHtml(p.email)} (${escapeHtml(p.title)})</option>`,
              ).join('')}
            </select>
          </div>

          <div class="msso-field">
            <label for="min_strength">Minimum Assurance Tier (<code>acr_values</code>)</label>
            <select class="msso-select" id="min_strength" name="min_strength">
              <option value="lite">Lite — AU Mobile SMS or A$0.01 Bank (~15s first time, 1-Tap Passkey returning)</option>
              <option value="standard" selected>Standard — Ephemeral AU Photo ID + 3D Live Selfie (Recommended Enterprise)</option>
              <option value="strong">Strong — 3-Factor: SMS + APRA AU Bank + AU Photo ID (Regulated / Privileged)</option>
            </select>
          </div>

          <div class="msso-field">
            <label for="response_mode">OIDC Callback Delivery (<code>response_mode</code>)</label>
            <select class="msso-select" id="response_mode" name="response_mode">
              <option value="query" selected>query — Standard 302 redirect (?code=...&amp;state=...)</option>
              <option value="form_post">form_post — Hidden HTML POST to /auth/callback (keeps code out of browser URL history)</option>
            </select>
          </div>

          <div class="msso-field" style="display:flex; flex-direction:column; gap:8px;">
            <label class="msso-checkbox">
              <input type="checkbox" id="require_hwk" name="require_hwk" value="1" />
              <span>Require FIDO2 / YubiKey Hardware Security Key (<code>:hwk</code> · NIST AAL3)</span>
            </label>
            <label class="msso-checkbox">
              <input type="checkbox" id="force_login" name="prompt" value="login" />
              <span>Force fresh authentication (<code>prompt=login</code> + <code>max_age=0</code>)</span>
            </label>
          </div>

          <input type="hidden" name="preset_id" value="pass23_login" />
          <input type="hidden" name="return_to" value="/workspace" />

          <button type="submit" class="msso-btn msso-btn-primary msso-btn-lg" style="width:100%; margin-top:6px;">
            Continue with 23Pass™ →
          </button>
        </form>

        <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border); font-size:12px; color:var(--muted);">
          <strong>Zero PII Stored:</strong> 23Pass issues a deterministic organization-scoped pairwise subject (<code>p23_...</code>) plus assurance claims (<code>kyc_strength</code>, <code>country</code>, <code>amr</code>) without exposing driver licence numbers or passport images.
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="msso-card">
          <h3>Active Verified Session</h3>
          ${
            auth
              ? `
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin:8px 0 12px;">
                  <span class="msso-badge msso-badge-${formatStrengthBadge(auth.claims.kyc_strength).tone}">${escapeHtml(formatStrengthBadge(auth.claims.kyc_strength).label)}</span>
                  <span class="msso-badge msso-badge-blue">Country: ${escapeHtml(auth.claims.country)}</span>
                  ${auth.claims.hardware_key_verified ? '<span class="msso-badge msso-badge-purple">Hardware Key Verified</span>' : ''}
                </div>
                <dl class="msso-kv">
                  <dt>Pairwise <code>sub</code></dt><dd><code>${escapeHtml(auth.claims.sub)}</code></dd>
                  <dt><code>acr</code></dt><dd><code>${escapeHtml(auth.claims.acr ?? '—')}</code></dd>
                  <dt><code>amr</code></dt><dd>${auth.claims.amr.map((m) => `<code>${escapeHtml(m)}</code>`).join(' ') || '—'}</dd>
                  <dt>Verified Factors</dt><dd>${auth.claims.verified_factors.map((f) => `<code>${escapeHtml(f)}</code>`).join(' ') || '—'}</dd>
                  <dt>Auth Time</dt><dd><code>${auth.claims.auth_time ? new Date(auth.claims.auth_time * 1000).toISOString() : auth.authenticatedAtIso}</code></dd>
                  <dt>Bound Profile</dt><dd>${boundPersona ? `${escapeHtml(boundPersona.name)} (<code>${escapeHtml(boundPersona.email)}</code>)` : 'None — bind any staff profile below'}</dd>
                </dl>
                <div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">
                  <a class="msso-btn msso-btn-sm msso-btn-primary" href="/workspace">Open Gated Workspace</a>
                  <a class="msso-btn msso-btn-sm" href="/inspector">Inspect RS256 ID Token</a>
                </div>
              `
              : `
                <p class="msso-muted">No verified 23Pass Login session yet. Click <strong>Continue with 23Pass™</strong> to run a real OIDC PKCE <code>S256</code> redirect to <code>${escapeHtml(config.authOrigin)}</code>.</p>
                <div class="msso-card" style="background:var(--surface-muted); box-shadow:none; padding:12px;">
                  <div style="font-size:12px; font-weight:700; margin-bottom:6px;">Live Authorization Request Preview</div>
                  <code
                    id="msso-auth-preview"
                    data-auth-origin="${escapeHtml(config.authOrigin)}"
                    data-client-id="${escapeHtml(config.oidcClientId || 'p23oidc_demo_pending')}"
                    data-callback-uri="${escapeHtml(`${config.publicOrigin}${OIDC_CALLBACK_PATH}`)}"
                    style="font-size:11.5px; word-break:break-all; color:var(--ink);"
                  >
                    ${escapeHtml(config.authOrigin)}/oidc/authorize?response_type=code&amp;client_id=${escapeHtml(config.oidcClientId || 'p23oidc_demo_pending')}&amp;redirect_uri=${escapeHtml(encodeURIComponent(`${config.publicOrigin}${OIDC_CALLBACK_PATH}`))}&amp;scope=openid+profile+pass23%3Aassurance&amp;code_challenge_method=S256&amp;acr_values=urn%3A23pass%3Astrength%3Astandard
                  </code>
                </div>
              `
          }
        </div>

        <div class="msso-card">
          <h3>Bind Verified <code>sub</code> to a Demo Staff Profile</h3>
          <p class="msso-muted" style="margin-top:0;">Simulates linking a returning 23Pass pairwise <code>sub</code> to an internal enterprise directory account (e.g., Entra ID UPN or Okta username).</p>
          <form method="post" action="/api/sso/bind-persona" style="display:flex; gap:8px; flex-wrap:wrap;">
            <select class="msso-select" name="persona_id" style="flex:1; min-width:200px;">
              ${ENTERPRISE_PERSONAS.map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${boundPersona?.id === p.id ? 'selected' : ''}>${escapeHtml(p.email)} · ${escapeHtml(p.department)}</option>`,
              ).join('')}
            </select>
            <button type="submit" class="msso-btn msso-btn-dark">Bind Profile</button>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function renderIdp3faPage(
  config: DemoEnterpriseSsoConfig,
  session: DemoSsoSessionState,
): string {
  const auth = session.auth;
  return `
    <div class="msso-section-head" style="margin-top:0;">
      <div>
        <h2 style="font-size:22px;">Enterprise IdP Step-Up 3FA Simulator</h2>
        <div class="msso-muted">Test how <strong>23Pass™ OIDC 3FA Provider</strong> adds verified Australian identity &amp; hardware-key 3FA into existing corporate Identity Providers.</div>
      </div>
      <span class="msso-badge msso-badge-blue">${IDP_PRESET_SCENARIOS.length} Production IdP Presets</span>
    </div>

    <div class="msso-card" style="margin-bottom:18px; background:var(--blue-soft); border-color:var(--blue-border);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap;">
        <div>
          <strong>How Enterprise IdP Step-Up Works:</strong>
          <div class="msso-muted" style="color:#1e3a8a;">
            1. Employee signs into primary IdP (Entra ID / Okta / Access) → 2. Conditional Access redirects to <code>${escapeHtml(config.authOrigin)}/oidc/authorize</code> with required <code>acr_values</code> → 3. 23Pass returns a signed <code>RS256</code> <code>id_token</code> with <code>kyc_strength</code>, <code>amr</code>, and <code>country=AU</code>.
          </div>
        </div>
        ${
          auth
            ? `<span class="msso-badge msso-badge-green">Last Completed: ${escapeHtml(auth.scenarioLabel)}</span>`
            : `<span class="msso-badge msso-badge-slate">No IdP step-up run yet</span>`
        }
      </div>
    </div>

    <div class="msso-grid-2">
      ${IDP_PRESET_SCENARIOS.map((preset) => {
        const acr = buildAcrValue(preset.defaultStrength, preset.requireHardwareKey);
        const isEamLive = preset.supportsEamIdToken && config.eamConfigured;
        return `
          <div class="msso-card" style="display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
              <div>
                <span class="msso-badge msso-badge-slate">${escapeHtml(preset.category)}</span>
                <h3 style="margin-top:6px;">${escapeHtml(preset.name)}</h3>
              </div>
              <span class="msso-badge msso-badge-${preset.defaultStrength === 'strong' ? 'green' : preset.defaultStrength === 'standard' ? 'blue' : 'amber'}">${escapeHtml(preset.defaultStrength.toUpperCase())}${preset.requireHardwareKey ? ' + HWK' : ''}</span>
            </div>
            <p class="msso-muted" style="margin:0;">${escapeHtml(preset.summary)}</p>
            <div style="background:var(--surface-muted); border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:12px;">
              <div><strong>Conditional Access Rule:</strong> ${escapeHtml(preset.conditionalAccessRule)}</div>
              <div style="margin-top:5px;"><strong>Flow:</strong> <code>${escapeHtml(preset.protocolFlow)}</code></div>
              <div style="margin-top:4px;"><strong>ACR:</strong> <code>${escapeHtml(acr)}</code></div>
              <div style="margin-top:4px;"><strong>Typical Prod Callback:</strong> <code>${escapeHtml(preset.redirectUriTemplate)}</code></div>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:5px;">
              ${preset.claimsMapped.map((c) => `<span class="msso-badge msso-badge-slate"><code>${escapeHtml(c)}</code></span>`).join('')}
            </div>
            <div style="margin-top:auto; padding-top:6px; display:flex; gap:8px; flex-wrap:wrap;">
              <form method="post" action="/auth/login" style="margin:0; flex:1;">
                <input type="hidden" name="preset_id" value="${escapeHtml(preset.id)}" />
                <input type="hidden" name="min_strength" value="${escapeHtml(preset.defaultStrength)}" />
                <input type="hidden" name="require_hwk" value="${preset.requireHardwareKey ? '1' : '0'}" />
                <input type="hidden" name="response_mode" value="${escapeHtml(preset.responseMode)}" />
                <input type="hidden" name="prompt" value="login" />
                <input type="hidden" name="return_to" value="/inspector" />
                <button type="submit" class="msso-btn msso-btn-primary" style="width:100%;">
                  Run ${escapeHtml(preset.shortName)} PKCE Step-Up →
                </button>
              </form>
              ${
                preset.supportsEamIdToken
                  ? `<form method="post" action="/auth/eam/start" style="margin:0;">
                      <input type="hidden" name="min_strength" value="${escapeHtml(preset.defaultStrength)}" />
                      <input type="hidden" name="prompt" value="login" />
                      <input type="hidden" name="return_to" value="/inspector" />
                      <button type="submit" class="msso-btn msso-btn-dark" title="${isEamLive ? 'Launch response_type=id_token + form_post Entra EAM flow' : 'Falls back to PKCE form_post when dedicated EAM client is not configured'}">
                        Entra EAM <code>id_token</code> ${isEamLive ? 'Live' : '(Optional)'}
                      </button>
                    </form>`
                  : ''
              }
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderWorkspacePage(
  _config: DemoEnterpriseSsoConfig,
  session: DemoSsoSessionState,
): string {
  const auth = session.auth;
  const nowSec = Math.floor(Date.now() / 1000);
  const authTime = typeof auth?.claims.auth_time === 'number' ? auth.claims.auth_time : null;
  const authAgeSec = auth && authTime !== null && authTime > 0 ? Math.max(0, nowSec - authTime) : null;
  const persona = findPersonaById(session.boundPersonaId);

  return `
    <div class="msso-section-head" style="margin-top:0;">
      <div>
        <h2 style="font-size:22px;">Assurance-Gated Enterprise Workspace</h2>
        <div class="msso-muted">Every action below is enforced server-side against your cryptographically verified 23Pass <code>RS256</code> OIDC claims (<code>kyc_strength</code>, <code>hardware_key_verified</code>, and <code>auth_time</code>).</div>
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        ${
          authAgeSec !== null
            ? `<span class="msso-badge msso-badge-slate">Auth age: ${authAgeSec}s</span>`
            : '<span class="msso-badge msso-badge-amber">Sign in to unlock actions</span>'
        }
      </div>
    </div>

    <div class="msso-grid-2">
      ${WORKSPACE_ACTIONS.map((action) => {
        const strengthOk = Boolean(auth && satisfiesStrengthTier(auth.claims.kyc_strength, action.requiredStrength));
        const hwkOk = Boolean(auth && (!action.requireHardwareKey || auth.claims.hardware_key_verified));
        const freshOk = Boolean(
          auth &&
            (action.requireFreshAuthSeconds === null ||
              (authAgeSec !== null && authAgeSec <= action.requireFreshAuthSeconds)),
        );
        const ready = strengthOk && hwkOk && freshOk;
        const acr = buildAcrValue(action.requiredStrength, action.requireHardwareKey);

        let blockReason = '';
        if (!auth) {
          blockReason = `Sign in via 23Pass Login (${action.requiredStrength.toUpperCase()}${action.requireHardwareKey ? ' + Hardware Key' : ''}).`;
        } else if (!strengthOk) {
          blockReason = `Current session is ${auth.claims.kyc_strength.toUpperCase()}; requires ${action.requiredStrength.toUpperCase()}.`;
        } else if (!hwkOk) {
          blockReason = 'Requires FIDO2 / YubiKey hardware security key (amr includes hwk).';
        } else if (!freshOk) {
          blockReason = `Requires fresh authentication within ${action.requireFreshAuthSeconds}s (current age: ${authAgeSec}s).`;
        }

        return `
          <div class="msso-card" style="display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div>
                <span class="msso-badge msso-badge-slate">${escapeHtml(action.category)}</span>
                <h3 style="margin-top:6px;">${escapeHtml(action.title)}</h3>
              </div>
              <span class="msso-badge msso-badge-${ready ? 'green' : 'amber'}">${ready ? 'Authorized' : 'Step-Up Required'}</span>
            </div>
            <p class="msso-muted" style="margin:0;">${escapeHtml(action.description)}</p>
            <div style="background:var(--surface-muted); border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:12px;">
              <div><strong>Policy:</strong> <code>${escapeHtml(acr)}</code>${action.requireFreshAuthSeconds ? ` · <code>max_age=${action.requireFreshAuthSeconds}</code>` : ''}</div>
              <div style="margin-top:4px;"><strong>Compliance:</strong> ${escapeHtml(action.complianceTag)}</div>
              ${Object.entries(action.samplePayload)
                .map(
                  ([k, v]) =>
                    `<div style="margin-top:3px;"><span class="msso-muted">${escapeHtml(k)}:</span> <code>${escapeHtml(v)}</code></div>`,
                )
                .join('')}
            </div>
            ${
              !ready
                ? `<div style="font-size:12px; color:var(--amber); font-weight:600;">${escapeHtml(blockReason)}</div>`
                : ''
            }
            <div style="margin-top:auto; display:flex; gap:8px; flex-wrap:wrap;">
              <button
                type="button"
                class="msso-btn ${ready ? 'msso-btn-dark' : ''} js-exec-action"
                data-action-id="${escapeHtml(action.id)}"
              >
                ${ready ? 'Execute Approved Action' : 'Test Server Enforcement (403)'}
              </button>
              <form method="post" action="/auth/login" style="margin:0;">
                <input type="hidden" name="min_strength" value="${escapeHtml(action.requiredStrength)}" />
                <input type="hidden" name="require_hwk" value="${action.requireHardwareKey ? '1' : '0'}" />
                <input type="hidden" name="prompt" value="${action.requireFreshAuthSeconds ? 'login' : ''}" />
                <input type="hidden" name="max_age" value="${action.requireFreshAuthSeconds ? '0' : ''}" />
                <input type="hidden" name="action_id" value="${escapeHtml(action.id)}" />
                <input type="hidden" name="return_to" value="/workspace" />
                <button type="submit" class="msso-btn msso-btn-primary">
                  ${ready ? 'Re-Authenticate' : 'Step Up with 23Pass™ →'}
                </button>
              </form>
            </div>
            <div class="js-action-result" data-action-result="${escapeHtml(action.id)}" style="font-size:12px;"></div>
          </div>
        `;
      }).join('')}
    </div>

    <div class="msso-section-head">
      <h2>Approved Actions Ledger (This Browser Session)</h2>
      <span class="msso-muted">${persona ? `Acting as ${escapeHtml(persona.email)}` : 'Pairwise anonymous enterprise subject'}</span>
    </div>

    <div class="msso-card">
      ${
        session.approvals.length > 0
          ? `<div class="msso-table-wrap">
              <table class="msso-table">
                <thead>
                  <tr>
                    <th>Time (UTC)</th>
                    <th>Operation</th>
                    <th>Pairwise <code>sub</code></th>
                    <th>Staff Profile</th>
                    <th>Verified ACR</th>
                  </tr>
                </thead>
                <tbody>
                  ${session.approvals
                    .map(
                      (a) => `<tr>
                        <td><code>${escapeHtml(a.approvedAtIso)}</code></td>
                        <td><strong>${escapeHtml(a.actionTitle)}</strong></td>
                        <td><code>${escapeHtml(maskSub(a.sub))}</code></td>
                        <td>${a.personaEmail ? `<code>${escapeHtml(a.personaEmail)}</code>` : '—'}</td>
                        <td><span class="msso-badge msso-badge-green"><code>${escapeHtml(a.acr)}</code></span></td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : '<p class="msso-muted" style="margin:0;">No workspace actions executed yet. Sign in with 23Pass™ and click <strong>Execute Approved Action</strong> on any unlocked card above.</p>'
      }
    </div>

    <div class="msso-section-head">
      <h2>Corporate Directory Snapshot (Tier 1 · Lite Gate)</h2>
    </div>
    <div class="msso-card">
      ${
        auth
          ? `<div class="msso-table-wrap">
              <table class="msso-table">
                <thead>
                  <tr><th>Name</th><th>Role</th><th>Office</th><th>Assurance Tier</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${DIRECTORY_SNAPSHOT.map(
                    (row) => `<tr>
                      <td><strong>${escapeHtml(row.name)}</strong></td>
                      <td>${escapeHtml(row.role)}</td>
                      <td>${escapeHtml(row.office)}</td>
                      <td><code>${escapeHtml(row.assurance)}</code></td>
                      <td><span class="msso-badge msso-badge-green">${escapeHtml(row.status)}</span></td>
                    </tr>`,
                  ).join('')}
                </tbody>
              </table>
            </div>`
          : '<p class="msso-muted" style="margin:0;">Locked — complete <strong>Lite</strong> (or higher) 23Pass Login to unlock the Meridian Australia staff directory.</p>'
      }
    </div>
  `;
}

export function renderInspectorPage(
  config: DemoEnterpriseSsoConfig,
  session: DemoSsoSessionState,
  discovery: OidcDiscoverySnapshot,
): string {
  const auth = session.auth;

  return `
    <div class="msso-section-head" style="margin-top:0;">
      <div>
        <h2 style="font-size:22px;">Live OIDC Token, JWKS &amp; UserInfo Inspector</h2>
        <div class="msso-muted">Cryptographic proof of every RS256 <code>id_token</code>, live <code>GET /oidc/userinfo</code> response, and <code>/.well-known/openid-configuration</code> discovery check.</div>
      </div>
      <button type="button" class="msso-btn msso-btn-sm" id="btn-refresh-discovery">Refresh Live Discovery</button>
    </div>

    <div class="msso-grid-2">
      <div class="msso-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <h3 style="margin:0;">Verified RS256 <code>id_token</code> Claims</h3>
          ${
            auth
              ? '<span class="msso-badge msso-badge-green">RS256 Signature Verified</span>'
              : '<span class="msso-badge msso-badge-slate">No Active Token</span>'
          }
        </div>
        ${
          auth
            ? `
              <p class="msso-muted" style="margin-top:6px;">Verified locally via <code>verifyPass23LoginIdToken()</code> against <code>${escapeHtml(config.authOrigin)}/.well-known/oidc-jwks.json</code>.</p>
              <div style="font-size:12px; font-weight:700; margin-top:10px;">JWT Header</div>
              ${jsonBlock(auth.decodedIdToken?.header ?? { alg: 'RS256', typ: 'JWT' })}
              <div style="font-size:12px; font-weight:700; margin-top:12px;">Verified Claims</div>
              ${jsonBlock(auth.claims)}
            `
            : `<p class="msso-muted">Complete a <a href="/login">23Pass Login</a> or <a href="/idp-3fa">Enterprise IdP Step-Up</a> flow to inspect your live RS256 <code>id_token</code>.</p>`
        }
      </div>

      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="msso-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h3 style="margin:0;">Live <code>GET /oidc/userinfo</code> Call</h3>
            <button type="button" class="msso-btn msso-btn-sm msso-btn-primary" id="btn-call-userinfo" ${auth?.accessToken ? '' : 'disabled'}>
              Call /oidc/userinfo
            </button>
          </div>
          <p class="msso-muted" style="margin-top:6px;">
            Calls <code>${escapeHtml(config.authOrigin)}/oidc/userinfo</code> server-side using the session&rsquo;s Bearer <code>access_token</code> (token stays strictly HttpOnly/server-side).
          </p>
          <div id="userinfo-output">
            ${
              auth?.lastUserInfo
                ? `<div class="msso-muted" style="font-size:11.5px;">Last fetched ${escapeHtml(auth.lastUserInfoAtIso)} (${auth.lastUserInfoLatencyMs ?? 1} ms)</div>${jsonBlock(auth.lastUserInfo)}`
                : '<p class="msso-muted" style="margin:0;">No <code>/oidc/userinfo</code> call yet. (Available after Authorization Code + PKCE login.)</p>'
            }
          </div>
        </div>

        <div class="msso-card">
          <h3>Verify Any <code>id_token</code> Locally (RS256 JWKS)</h3>
          <p class="msso-muted" style="margin-top:0;">Paste an RS256 <code>id_token</code> issued for this client to run live cryptographic verification via <code>@23pass/node</code>.</p>
          <textarea class="msso-textarea" id="verify-token-input" placeholder="eyJhbGciOiJSUzI1NiIs...">${escapeHtml(auth?.idToken ?? '')}</textarea>
          <div style="display:flex; gap:8px; margin-top:8px;">
            <button type="button" class="msso-btn msso-btn-dark msso-btn-sm" id="btn-verify-token">Verify Signature &amp; Claims</button>
          </div>
          <div id="verify-token-output" style="margin-top:10px;"></div>
        </div>
      </div>
    </div>

    <div class="msso-section-head">
      <h2>Live Discovery &amp; RS256 JWKS Metadata</h2>
    </div>
    <div class="msso-card" id="discovery-output">
      ${jsonBlock(discovery)}
    </div>

    <div class="msso-section-head">
      <h2>Session OIDC Audit Timeline</h2>
    </div>
    <div class="msso-card">
      ${
        session.auditTrail.length > 0
          ? `<div class="msso-table-wrap">
              <table class="msso-table">
                <thead>
                  <tr><th>Timestamp (UTC)</th><th>Event</th><th>Summary</th><th>Details</th></tr>
                </thead>
                <tbody>
                  ${session.auditTrail
                    .map(
                      (ev) => `<tr>
                        <td><code>${escapeHtml(ev.atIso)}</code></td>
                        <td><span class="msso-badge msso-badge-${ev.kind === 'error' ? 'red' : ev.kind.includes('verified') || ev.kind.includes('allowed') ? 'green' : 'blue'}"><code>${escapeHtml(ev.kind)}</code></span></td>
                        <td><strong>${escapeHtml(ev.summary)}</strong></td>
                        <td class="msso-muted">${escapeHtml(ev.detail ?? '—')}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : '<p class="msso-muted" style="margin:0;">No OIDC events yet in this browser session.</p>'
      }
    </div>
  `;
}

export function renderSetupPage(
  config: DemoEnterpriseSsoConfig,
  discovery: OidcDiscoverySnapshot,
): string {
  const callbackUri = `${config.publicOrigin}${OIDC_CALLBACK_PATH}`;
  const eamCallbackUri = `${config.publicOrigin}${EAM_CALLBACK_PATH}`;

  const nodeSnippet = `import {
  createPass23LoginRequest,
  exchangePass23LoginCode,
  fetchPass23LoginUserInfo,
} from '@23pass/node';

// 1. Start passwordless 23Pass Login / OIDC 3FA (PKCE S256)
const req = await createPass23LoginRequest({
  clientId: process.env.PASS23_OIDC_CLIENT_ID!,
  redirectUri: '${callbackUri}',
  authOrigin: '${config.authOrigin}',
  minStrength: 'standard', // 'lite' | 'standard' | 'strong'
});
// Store req.state, req.nonce, req.codeVerifier in an HttpOnly session cookie, then redirect to req.authorizeUrl

// 2. Exchange authorization code & verify RS256 id_token against /.well-known/oidc-jwks.json
const tokens = await exchangePass23LoginCode({
  clientId: process.env.PASS23_OIDC_CLIENT_ID!,
  clientSecret: process.env.PASS23_OIDC_CLIENT_SECRET, // omit for public PKCE clients
  code,
  redirectUri: '${callbackUri}',
  codeVerifier,
  expectedNonce: nonce,
  minStrength: 'standard',
  authOrigin: '${config.authOrigin}',
});
console.log(tokens.claims.sub, tokens.claims.kyc_strength, tokens.claims.amr);`;

  return `
    <div class="msso-section-head" style="margin-top:0;">
      <div>
        <h2 style="font-size:22px;">Architecture &amp; Integration Setup</h2>
        <div class="msso-muted">Australian enterprise OIDC Relying Party hosted in Sydney (<code>${escapeHtml(config.runtime.region)}</code>) behind Cloudflare Workers.</div>
      </div>
    </div>

    ${renderEnterpriseSsoDiagram({
      hostname: config.hostname,
      authOrigin: config.authOrigin,
    })}

    <div class="msso-grid-2">
      <div class="msso-card">
        <h3>Runtime &amp; OIDC Wiring Status</h3>
        <dl class="msso-kv" style="margin-top:10px;">
          <dt>Public Hostname</dt><dd><code>${escapeHtml(config.hostname)}</code></dd>
          <dt>Public Origin</dt><dd><code>${escapeHtml(config.publicOrigin)}</code></dd>
          <dt>OIDC Issuer</dt><dd><code>${escapeHtml(config.authOrigin)}</code></dd>
          <dt>23Pass Dashboard</dt><dd><a href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer"><code>${escapeHtml(config.appOrigin)}/admin/login</code></a></dd>
          <dt>PKCE Callback URI</dt><dd><code>${escapeHtml(callbackUri)}</code></dd>
          <dt>Entra EAM Callback URI</dt><dd><code>${escapeHtml(eamCallbackUri)}</code></dd>
          <dt>PKCE Client ID</dt><dd>${config.isConfigured ? `<code>${escapeHtml(config.oidcClientId)}</code>` : '<span class="msso-badge msso-badge-amber">Not configured yet</span>'}</dd>
          <dt>Client Auth Mode</dt><dd>${config.oidcClientSecret ? 'Confidential (<code>client_secret_basic</code> + PKCE S256)' : 'Public PKCE S256 (<code>none</code>)'}</dd>
          <dt>Entra EAM Client ID</dt><dd>${config.eamConfigured ? `<code>${escapeHtml(config.eamClientId)}</code>` : '<span class="msso-badge msso-badge-slate">Optional</span>'}</dd>
          <dt>Region</dt><dd><code>${escapeHtml(config.runtime.region)}</code></dd>
          <dt>Discovery Status</dt><dd>${discovery.ok ? `<span class="msso-badge msso-badge-green">Reachable (${discovery.latencyMs} ms · ${discovery.jwksKeyCount} RS256 keys)</span>` : `<span class="msso-badge msso-badge-amber">${escapeHtml(discovery.error ?? 'Standby')}</span>`}</dd>
        </dl>
      </div>

      <div class="msso-card">
        <h3>Isolated Security Boundary</h3>
        <ul style="margin:8px 0 0; padding-left:18px; font-size:13px; color:var(--muted); line-height:1.7;">
          <li><strong>Least-Privilege Isolation:</strong> Runs as an independent Relying Party with zero access to Cloud SQL or Auth Portal signing keys.</li>
          <li><strong>Per-Browser Session Isolation:</strong> HMAC-SHA256 signed <code>__Host-demo_sso_sid</code> cookies (<code>HttpOnly; SameSite=Lax; Secure</code>) rotated on login and sign-out keep every visitor&rsquo;s OIDC state, tokens, and audit ledger isolated.</li>
          <li><strong>Server-Side Token Hygiene:</strong> OAuth <code>access_token</code> values remain strictly server-side; <code>id_token</code> RS256 signatures, issuer, audience, nonce, <code>auth_time</code>, and <code>acr</code>/<code>kyc_strength</code> are verified cryptographically with <code>@23pass/node</code>.</li>
          <li><strong>Strict CSP &amp; Edge Hardening:</strong> Served behind Cloudflare Workers with HSTS, strict <code>script-src 'self'</code> CSP (zero inline scripts), and same-origin CSRF protection.</li>
        </ul>
      </div>
    </div>

    <div class="msso-section-head">
      <h2>Drop-In <code>@23pass/node</code> Integration Code</h2>
    </div>
    <div class="msso-card">
      <pre class="msso-pre">${escapeHtml(nodeSnippet)}</pre>
    </div>

    <div class="msso-section-head">
      <h2>Explore All 6 Live 23Pass Demos</h2>
    </div>
    <div class="msso-card">
      <div class="msso-table-wrap">
        <table class="msso-table">
          <thead>
            <tr><th>Demo</th><th>Integration Pattern</th><th>Live URL</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Banking SDK</strong> (Southern Cross Bank)</td><td>Application SDK (<code>@23pass/node</code>), Verify Desk &amp; Doc Vault</td><td><a href="${escapeHtml(config.bankDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.bankDemoOrigin)} ↗</a></td></tr>
            <tr><td><strong>NGINX Sidecar</strong> (OpsDeck AU)</td><td>Zero-SDK reverse proxy (<code>auth_request</code> + <code>23pass-authd</code>)</td><td><a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.authdDemoOrigin)} ↗</a></td></tr>
            <tr><td><strong>Cloudflare Edge</strong> (Outback Supply Co.)</td><td>Zero-SDK Worker Route Guard (<code>@23pass/edge</code>)</td><td><a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.cloudflareDemoOrigin)} ↗</a></td></tr>
            <tr><td><strong>Enterprise SSO</strong> (Meridian Australia · Here)</td><td>Passwordless 23Pass Login &amp; Enterprise IdP 3FA (Entra EAM, Okta, Tailscale)</td><td><code>${escapeHtml(config.publicOrigin)}</code></td></tr>
            <tr><td><strong>Login Edge</strong> (Harbour Cloud)</td><td>Stateless Edge OIDC PKCE <code>S256</code> on Cloudflare Workers</td><td><a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.loginDemoOrigin)} ↗</a></td></tr>
            <tr><td><strong>OIDC Playground</strong></td><td>Interactive OIDC 1.0 debugger &amp; RS256 JWKS verifier</td><td><a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(config.playgroundOidcOrigin)} ↗</a></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}
