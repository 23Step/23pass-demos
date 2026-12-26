import {
  PLAYGROUND_PRESETS,
  SUPPORTED_ACR_VALUES,
  type PlaygroundOidcConfig,
} from '../config.js';
import { renderOidcProtocolDiagram } from './diagrams.js';
import type {
  IdTokenInspectionResult,
  OidcBuiltAuthorizationPlan,
  TokenExchangeTrace,
  UserInfoTrace,
  VerificationCheck,
} from '../oidc-inspector.js';

export interface FlowTraceSnapshot {
  traceId: string;
  completedAtIso: string;
  callbackMethod: 'GET' | 'POST';
  clientMode: 'default' | 'custom';
  clientId: string;
  presetId?: string;
  responseType: 'code' | 'id_token';
  responseMode: 'query' | 'form_post';
  scope: string;
  acrValues: string;
  prompt: string;
  maxAge: string;
  usePkce: boolean;
  authorizeUrl: string;
  redirectUri: string;
  stateCheck: VerificationCheck;
  pkceCheck: VerificationCheck | null;
  callbackError: { error: string; errorDescription: string } | null;
  codeReceived: boolean;
  codePreview: string | null;
  tokenExchange: TokenExchangeTrace | null;
  idTokenInspection: IdTokenInspectionResult | null;
  userInfo: UserInfoTrace | null;
  hasAccessToken: boolean;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScriptTag(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function renderCheckItem(check: VerificationCheck): string {
  const badgeTone =
    check.status === 'pass'
      ? 'pg-badge-green'
      : check.status === 'fail'
        ? 'pg-badge-red'
        : check.status === 'warn'
          ? 'pg-badge-amber'
          : 'pg-badge-blue';
  return `<li class="pg-check-item ${escapeHtml(check.status)}">
    <div>
      <div class="pg-check-item-title">${escapeHtml(check.label)}</div>
      <div class="pg-check-item-detail">${escapeHtml(check.detail)}</div>
    </div>
    <span class="pg-badge ${badgeTone}">${escapeHtml(check.status.toUpperCase())}</span>
  </li>`;
}

function renderColorJwt(rawToken: string): string {
  const parts = rawToken.split('.');
  if (parts.length !== 3) {
    return `<div class="pg-jwt-box" id="latest-raw-jwt">${escapeHtml(rawToken)}</div>`;
  }
  return `<div class="pg-jwt-box" id="latest-raw-jwt"><span class="pg-jwt-h">${escapeHtml(parts[0])}</span><span class="pg-jwt-dot">.</span><span class="pg-jwt-p">${escapeHtml(parts[1])}</span><span class="pg-jwt-dot">.</span><span class="pg-jwt-s">${escapeHtml(parts[2])}</span></div>`;
}

function renderTracePanel(trace: FlowTraceSnapshot | null, config: PlaygroundOidcConfig): string {
  if (!trace) {
    return `<div class="pg-empty">
      <h3>No OIDC Flow Captured Yet</h3>
      <p>Pick a preset or customize parameters on the left, then click <strong>Launch Live OIDC Flow</strong> to authenticate against <code>${escapeHtml(config.authOrigin)}</code> and inspect the verified RS256 ID Token, PKCE exchange, and UserInfo payload here.</p>
      <div class="pg-row pg-center">
        <span class="pg-badge pg-badge-blue">RS256 JWKS Verification</span>
        <span class="pg-badge pg-badge-orange">PKCE S256 Trace</span>
        <span class="pg-badge pg-badge-green">Live /oidc/userinfo</span>
      </div>
    </div>`;
  }

  const allChecks: VerificationCheck[] = [trace.stateCheck];
  if (trace.pkceCheck) allChecks.push(trace.pkceCheck);
  if (trace.idTokenInspection) {
    allChecks.push(...trace.idTokenInspection.checks);
  }

  const overallOk =
    !trace.callbackError &&
    trace.stateCheck.status === 'pass' &&
    Boolean(trace.idTokenInspection?.valid);

  const claims = trace.idTokenInspection?.claims ?? null;
  const sub = typeof claims?.sub === 'string' ? claims.sub : '—';
  const strength = typeof claims?.kyc_strength === 'string' ? claims.kyc_strength.toUpperCase() : '—';
  const country = typeof claims?.country === 'string' ? claims.country : '—';
  const hwk = claims?.hardware_key_verified === true ? 'YES (AAL3)' : 'No';
  const copStatus = typeof claims?.records_match_status === 'string' ? claims.records_match_status : '—';
  const amrList = Array.isArray(claims?.amr) ? claims.amr.join(', ') : '—';

  const heroBanner = trace.callbackError
    ? `<div class="pg-banner pg-banner-error">
        <div>
          <strong>OIDC Provider Returned Error: <code>${escapeHtml(trace.callbackError.error)}</code></strong>
          <div>${escapeHtml(trace.callbackError.errorDescription || 'No error_description returned.')}</div>
        </div>
        <span class="pg-badge pg-badge-red">${escapeHtml(trace.callbackMethod)} /callback</span>
      </div>`
    : overallOk
      ? `<div class="pg-banner pg-banner-success">
          <div>
            <strong>RS256 ID Token Cryptographically Verified</strong>
            <div>Completed via <code>${escapeHtml(trace.callbackMethod)}</code> (<code>response_type=${escapeHtml(trace.responseType)}</code>, <code>response_mode=${escapeHtml(trace.responseMode)}</code>) at ${escapeHtml(trace.completedAtIso)}</div>
          </div>
          <div class="pg-row">
            <span class="pg-badge pg-badge-green">${trace.idTokenInspection?.verifiedViaSdk ? '@23pass/node Verified' : 'RS256 Verified'}</span>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" id="btn-send-to-jwt-debugger">Open in JWT Verifier</button>
          </div>
        </div>`
      : `<div class="pg-banner pg-banner-error">
          <div>
            <strong>OIDC Flow Completed with Verification Failure</strong>
            <div>${escapeHtml(trace.tokenExchange?.errorDescription || trace.idTokenInspection?.sdkError || 'Inspect failed verification checks below.')}</div>
          </div>
          <span class="pg-badge pg-badge-red">Check Failed</span>
        </div>`;

  const claimsSummary = claims
    ? `<div class="pg-stats">
        <div class="pg-stat">
          <div class="pg-stat-k">Pairwise Subject (sub)</div>
          <div class="pg-stat-v">${escapeHtml(sub)}</div>
        </div>
        <div class="pg-stat">
          <div class="pg-stat-k">Assurance Strength</div>
          <div class="pg-stat-v">${escapeHtml(strength)}</div>
        </div>
        <div class="pg-stat">
          <div class="pg-stat-k">Hardware Key (AAL3)</div>
          <div class="pg-stat-v">${escapeHtml(hwk)}</div>
        </div>
        <div class="pg-stat">
          <div class="pg-stat-k">Country / Bank Match</div>
          <div class="pg-stat-v">${escapeHtml(country)} · ${escapeHtml(copStatus)}</div>
        </div>
        <div class="pg-stat">
          <div class="pg-stat-k">AMR Factors</div>
          <div class="pg-stat-v">${escapeHtml(amrList)}</div>
        </div>
      </div>`
    : '';

  const jwtBlock = trace.idTokenInspection?.decoded.raw
    ? `<div>
        <div class="pg-code-head">
          <span class="pg-code-title">Signed RS256 ID Token (Header · Payload · Signature)</span>
          <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="latest-raw-jwt">Copy Raw JWT</button>
        </div>
        ${renderColorJwt(trace.idTokenInspection.decoded.raw)}
      </div>
      <div class="pg-split-2">
        <div>
          <div class="pg-code-head">
            <span class="pg-code-title">Decoded JWS Header</span>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="latest-jwt-header">Copy</button>
          </div>
          <pre class="pg-code" id="latest-jwt-header">${escapeHtml(JSON.stringify(trace.idTokenInspection.decoded.header ?? {}, null, 2))}</pre>
        </div>
        <div>
          <div class="pg-code-head">
            <span class="pg-code-title">Decoded ID Token Claims</span>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="latest-jwt-payload">Copy</button>
          </div>
          <pre class="pg-code" id="latest-jwt-payload">${escapeHtml(JSON.stringify(trace.idTokenInspection.decoded.payload ?? {}, null, 2))}</pre>
        </div>
      </div>`
    : '';

  const tokenExchangeBlock = trace.tokenExchange
    ? `<div>
        <div class="pg-code-head">
          <span class="pg-code-title">Token Endpoint Exchange (POST /oidc/token · HTTP ${escapeHtml(trace.tokenExchange.status)} · ${escapeHtml(trace.tokenExchange.latencyMs)} ms · ${escapeHtml(trace.tokenExchange.authMethod)})</span>
          <span class="pg-badge ${trace.tokenExchange.ok ? 'pg-badge-green' : 'pg-badge-red'}">${trace.tokenExchange.ok ? '200 OK' : escapeHtml(trace.tokenExchange.errorCode || 'FAILED')}</span>
        </div>
        <div class="pg-split-2">
          <div>
            <div class="pg-code-title pg-mb-4">Redacted Request</div>
            <pre class="pg-code">${escapeHtml(JSON.stringify({ url: trace.tokenExchange.endpoint, headers: trace.tokenExchange.requestHeaders, body: trace.tokenExchange.requestBodyRedacted }, null, 2))}</pre>
          </div>
          <div>
            <div class="pg-code-title pg-mb-4">Raw Token Response</div>
            <pre class="pg-code" id="latest-token-resp">${escapeHtml(JSON.stringify(trace.tokenExchange.responseBody ?? { error: trace.tokenExchange.errorCode, error_description: trace.tokenExchange.errorDescription }, null, 2))}</pre>
          </div>
        </div>
      </div>`
    : '';

  const userInfoBlock = trace.hasAccessToken
    ? `<div>
        <div class="pg-code-head">
          <span class="pg-code-title">Live /oidc/userinfo Inspector</span>
          <div class="pg-row">
            <span class="pg-muted" id="userinfo-meta">${trace.userInfo ? `${escapeHtml(trace.userInfo.method)} /oidc/userinfo -> HTTP ${escapeHtml(trace.userInfo.status)} (${escapeHtml(trace.userInfo.latencyMs)} ms)` : 'Ready'}</span>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" id="btn-userinfo-get">Call GET /oidc/userinfo</button>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" id="btn-userinfo-post">Call POST /oidc/userinfo</button>
          </div>
        </div>
        <pre class="pg-code" id="userinfo-raw-json">${escapeHtml(JSON.stringify(trace.userInfo?.responseBody ?? { info: 'Click Call GET /oidc/userinfo to fetch live claims.' }, null, 2))}</pre>
      </div>`
    : `<div class="pg-banner pg-banner-info">
        <div><strong>No access_token issued for this flow.</strong> Implicit <code>response_type=id_token</code> returns only a signed <code>id_token</code>; use <code>response_type=code</code> to test <code>/oidc/userinfo</code>.</div>
      </div>`;

  return `<div class="pg-stack">
    ${heroBanner}
    ${claimsSummary}
    <div>
      <div class="pg-code-head">
        <span class="pg-code-title">Protocol &amp; Cryptographic Verification Checks (${allChecks.filter((c) => c.status === 'pass').length}/${allChecks.length} Passed)</span>
        <span class="pg-badge pg-badge-slate">Client: ${escapeHtml(trace.clientId)}</span>
      </div>
      <ul class="pg-checklist">
        ${allChecks.map(renderCheckItem).join('')}
      </ul>
    </div>
    ${jwtBlock}
    ${tokenExchangeBlock}
    ${userInfoBlock}
  </div>`;
}

export function renderPlaygroundPage(options: {
  config: PlaygroundOidcConfig;
  publicOrigin: string;
  redirectUri: string;
  initialPlan: OidcBuiltAuthorizationPlan | null;
  latestTrace: FlowTraceSnapshot | null;
  initialTab: 'trace' | 'discovery' | 'jwt' | 'snippets';
  noticeBanner?: { tone: 'warn' | 'info' | 'error' | 'success'; text: string } | null;
}): string {
  const { config, redirectUri, initialPlan, latestTrace, initialTab, noticeBanner } = options;

  const bootState = {
    authOrigin: config.authOrigin,
    appOrigin: config.appOrigin,
    redirectUri,
    defaultClientConfigured: config.isDefaultClientConfigured,
    defaultClientId: config.defaultClientId,
    defaultPublicClient: config.defaultPublicClient,
    initialPresetId: latestTrace?.presetId || 'login_lite',
    initialTab,
    latestClientId: latestTrace?.clientId || config.defaultClientId || '',
    presets: PLAYGROUND_PRESETS,
  };

  const unconfiguredBanner = !config.isDefaultClientConfigured
    ? `<div class="pg-banner pg-banner-info">
        <div>
          <strong>Test Your 23Pass OIDC App:</strong> Create or open an OIDC client in <a href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">${escapeHtml(config.appOrigin)}/admin/login</a>, add <code>${escapeHtml(redirectUri)}</code> to Allowed Redirect URIs, and paste your Client ID below to run live flows.
        </div>
        <button type="button" class="pg-btn pg-btn-dark pg-btn-sm" data-copy-text="${escapeHtml(redirectUri)}">Copy Redirect URI</button>
      </div>`
    : '';

  const extraNotice = noticeBanner
    ? `<div class="pg-banner pg-banner-${escapeHtml(noticeBanner.tone)}"><div>${escapeHtml(noticeBanner.text)}</div></div>`
    : '';

  const demoSuiteLinks = [
    { key: 'demo-bank', label: 'Banking SDK', href: config.demoOrigin, active: false },
    { key: 'demo-authd', label: 'NGINX Sidecar', href: config.demoAuthdOrigin, active: false },
    { key: 'demo-cloudflare', label: 'Cloudflare Edge', href: config.demoCloudflareOrigin, active: false },
    { key: 'demo-enterprise-sso', label: 'Enterprise SSO', href: config.demoSsoOrigin, active: false },
    { key: 'demo-login', label: 'Login Edge', href: config.demoLoginOrigin, active: false },
    { key: 'playground-oidc', label: 'OIDC Playground', href: '/', active: true },
  ];

  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>23Pass™ OIDC Playground &amp; Debugger · ${escapeHtml(config.hostname)}</title>
  <meta name="description" content="Interactive OpenID Connect (OIDC) Playground and Debugger for 23Pass™ Login and 3FA — build authorize URLs, inspect PKCE S256 exchanges, verify RS256 ID Tokens against /.well-known/oidc-jwks.json, and query /oidc/userinfo." />
  <link rel="stylesheet" href="/assets/playground.css" />
</head>
<body>
  <header class="pg-header">
    <nav class="pg-suite-bar" aria-label="23Pass live demos">
      <div class="pg-container pg-suite-inner">
        <span class="pg-suite-label">Dev Tool</span>
        <span class="pg-suite-link active" aria-current="page"><span class="pg-suite-dot"></span>OIDC Playground</span>
        <a class="pg-suite-link" href="${escapeHtml(config.demoAuthdOrigin)}" target="_blank" rel="noopener noreferrer">NGINX Sidecar ↗</a>
        <span class="pg-suite-label pg-suite-label-gap">Buyer Demos</span>
        <a class="pg-suite-link" href="${escapeHtml(config.siteOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <a class="pg-suite-link" href="${escapeHtml(config.demoSsoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO ↗</a>
        <a class="pg-suite-link" href="${escapeHtml(config.demoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <a class="pg-suite-link" href="${escapeHtml(config.demoCloudflareOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <a class="pg-suite-link" href="${escapeHtml(config.demoLoginOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <div class="pg-suite-cta">
          <a class="pg-suite-btn pg-suite-btn-ghost" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing</a>
          <a class="pg-suite-btn pg-suite-btn-orange" href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
        </div>
      </div>
    </nav>
    <div class="pg-container pg-header-inner">
      <a class="pg-brand" href="/">
        <span class="pg-brand-mark">23</span>
        <span>
          <div class="pg-brand-title">23Pass™ OIDC Playground</div>
          <div class="pg-brand-sub">Developer OpenID Connect 1.0 · RS256 · PKCE S256 · AAL3 Debugger</div>
        </span>
      </a>
      <div class="pg-header-links">
        <span class="pg-pill-dark"><span class="pg-live-dot"></span> Sydney (AU) · Live Sandbox</span>
        <a class="pg-pill-dark" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing ↗</a>
        <a class="pg-pill-dark" href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">23Pass Login Console ↗</a>
        <a class="pg-pill-dark" href="${escapeHtml(config.appOrigin)}/admin/login?view=oidc_3fa" target="_blank" rel="noopener noreferrer">OIDC 3FA Clients ↗</a>
      </div>
    </div>
  </header>

  <div class="pg-bar">
    <div class="pg-container pg-bar-inner">
      <div class="pg-bar-items">
        <span class="pg-kv">Issuer <code>${escapeHtml(config.authOrigin)}</code></span>
        <span class="pg-kv">
          Redirect URI <code id="bar-redirect-uri">${escapeHtml(redirectUri)}</code>
          <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="bar-redirect-uri">Copy</button>
        </span>
        <span class="pg-badge pg-badge-slate" id="discovery-status-pill">Checking Discovery…</span>
      </div>
      <div class="pg-row">
        <button type="button" class="pg-btn pg-btn-danger pg-btn-sm" id="btn-reset-session">Reset Session</button>
      </div>
    </div>
  </div>

  <main class="pg-container">
    <section class="pg-hero">
      <div>
        <div class="pg-badge pg-badge-orange pg-mb-6">Developer OIDC Debugger</div>
        <h1>Build, Launch &amp; Inspect Live 23Pass™ OIDC Flows</h1>
        <p>Test Authorization Code + PKCE <code>S256</code>, step-up <code>acr_values</code> (Lite / Standard / Strong / FIDO2 AAL3), <code>prompt=login</code>, <code>max_age</code>, <code>form_post</code>, and Entra ID EAM implicit flows against <code>${escapeHtml(config.authOrigin)}</code> — with full RS256 JWKS signature verification and live <code>/oidc/userinfo</code> inspection.</p>
      </div>
      <div class="pg-hero-meta">
        <span class="pg-pill-dark">RS256 Only JWKS</span>
        <span class="pg-pill-dark">PKCE S256</span>
        <span class="pg-pill-dark">Pairwise sub</span>
        <span class="pg-pill-dark">Zero PII Stored</span>
      </div>
    </section>

    ${unconfiguredBanner}
    ${extraNotice}

    ${renderOidcProtocolDiagram(config)}

    <div class="pg-grid">
      <!-- LEFT COLUMN: Parameter Builder -->
      <div>
        <section class="pg-card">
          <div class="pg-card-head">
            <h2>1. Authorization Request Builder</h2>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" id="btn-refresh-preview">Regenerate PKCE / State</button>
          </div>
          <div class="pg-card-body">
            <div class="pg-label"><span>Quick Presets</span><span class="pg-label-hint">1-click OIDC profiles</span></div>
            <div class="pg-presets">
              ${PLAYGROUND_PRESETS.map(
                (p, idx) => `<button type="button" class="pg-preset-btn${idx === 0 ? ' active' : ''}" data-preset-id="${escapeHtml(p.id)}">
                  <div class="pg-preset-top">
                    <span class="pg-preset-name">${escapeHtml(p.label)}</span>
                    <span class="pg-badge pg-badge-slate">${escapeHtml(p.badge)}</span>
                  </div>
                  <div class="pg-preset-desc">${escapeHtml(p.summary)}</div>
                </button>`,
              ).join('')}
            </div>
            <div id="preset-note" class="pg-banner pg-banner-info pg-hidden pg-mb-14"></div>

            <div class="pg-field">
              <div class="pg-label"><span>OIDC Client</span><span class="pg-label-hint">Built-in demo or your own client</span></div>
              <div class="pg-seg">
                <button type="button" id="btn-mode-default"${config.isDefaultClientConfigured ? ' class="active"' : ' disabled'}>Built-in 23Pass Demo Client</button>
                <button type="button" id="btn-mode-custom"${!config.isDefaultClientConfigured ? ' class="active"' : ''}>Bring Your Own Client ID</button>
              </div>
            </div>

            <div id="default-client-info" class="pg-banner pg-banner-info pg-mb-14${config.isDefaultClientConfigured ? '' : ' pg-hidden'}">
              <div>
                Using the built-in 23Pass demo client <code>${escapeHtml(config.defaultClientId || '—')}</code>
                (${config.defaultPublicClient ? 'Public PKCE client' : 'Confidential PKCE client'}).
              </div>
            </div>

            <div id="custom-client-fields" class="${config.isDefaultClientConfigured ? 'pg-hidden' : ''}">
              <div class="pg-field">
                <label class="pg-label" for="inp-client-id"><span>Public PKCE Client ID (<code>p23oidc_...</code>)</span><span class="pg-label-hint">Register <code>${escapeHtml(redirectUri)}</code></span></label>
                <input id="inp-client-id" class="pg-input pg-input-mono" type="text" placeholder="p23oidc_..." autocomplete="off" />
                <div class="pg-muted pg-mt-6">For your security, Bring-Your-Own testing accepts Public PKCE (<code>S256</code>) Client IDs only — never paste confidential <code>client_secret</code> credentials into a public playground.</div>
              </div>
            </div>

            <div class="pg-field-row">
              <div class="pg-field">
                <label class="pg-label" for="sel-response-type"><span>response_type</span></label>
                <select id="sel-response-type" class="pg-select">
                  <option value="code" selected>code (Authorization Code)</option>
                  <option value="id_token">id_token (Implicit / EAM)</option>
                </select>
              </div>
              <div class="pg-field">
                <label class="pg-label" for="sel-response-mode"><span>response_mode</span></label>
                <select id="sel-response-mode" class="pg-select">
                  <option value="query" selected>query (?code=...)</option>
                  <option value="form_post">form_post (POST /callback)</option>
                </select>
              </div>
            </div>

            <div class="pg-field">
              <label class="pg-label" for="sel-acr"><span>acr_values (Assurance / Step-Up Tier)</span></label>
              <select id="sel-acr" class="pg-select">
                ${SUPPORTED_ACR_VALUES.map(
                  (a) =>
                    `<option value="${escapeHtml(a.value)}"${a.value === 'urn:23pass:strength:lite' ? ' selected' : ''}>${escapeHtml(a.label)}</option>`,
                ).join('')}
                <option value="__custom__">Custom acr_values…</option>
              </select>
              <input id="inp-acr-custom" class="pg-input pg-input-mono pg-hidden pg-mt-6" type="text" placeholder="urn:23pass:strength:standard:hwk" />
            </div>

            <div class="pg-field">
              <div class="pg-label"><span>scope</span><span class="pg-label-hint">openid required</span></div>
              <div class="pg-checks-row pg-mb-6">
                <label class="pg-check"><input type="checkbox" data-scope-tok="openid" checked /> <code>openid</code></label>
                <label class="pg-check"><input type="checkbox" data-scope-tok="profile" checked /> <code>profile</code></label>
                <label class="pg-check"><input type="checkbox" data-scope-tok="email" /> <code>email</code></label>
                <label class="pg-check"><input type="checkbox" data-scope-tok="pass23:assurance" checked /> <code>pass23:assurance</code></label>
              </div>
              <input id="inp-scope" class="pg-input pg-input-mono" type="text" value="openid profile pass23:assurance" />
            </div>

            <div class="pg-field-row">
              <div class="pg-field">
                <label class="pg-label" for="sel-prompt"><span>prompt</span></label>
                <select id="sel-prompt" class="pg-select">
                  <option value="" selected>(omit — reuse valid session)</option>
                  <option value="login">login (force interactive re-verify)</option>
                </select>
              </div>
              <div class="pg-field">
                <label class="pg-label" for="inp-max-age"><span>max_age (seconds)</span></label>
                <input id="inp-max-age" class="pg-input pg-input-mono" type="text" inputmode="numeric" placeholder="e.g. 0, 60, 300" />
              </div>
            </div>

            <div class="pg-field-row">
              <div class="pg-field">
                <label class="pg-label" for="sel-token-auth"><span>Token Endpoint Auth</span></label>
                <select id="sel-token-auth" class="pg-select">
                  <option value="client_secret_basic"${!config.defaultPublicClient ? ' selected' : ''}>client_secret_basic (HTTP Basic)</option>
                  <option value="client_secret_post">client_secret_post (Form body)</option>
                  <option value="none"${config.defaultPublicClient ? ' selected' : ''}>none (Public PKCE Client)</option>
                </select>
              </div>
              <div class="pg-field pg-align-end">
                <label class="pg-check"><input id="chk-pkce" type="checkbox" checked /> Enable PKCE (<code>S256</code>)</label>
              </div>
            </div>

            <div id="builder-warnings" class="pg-banner pg-banner-warn pg-hidden"></div>
            <div id="builder-error" class="pg-banner pg-banner-error pg-hidden"></div>

            <button type="button" class="pg-btn pg-btn-primary pg-btn-lg" id="btn-launch-oidc">
              Launch Live OIDC Flow against ${escapeHtml(new URL(config.authOrigin).host)} →
            </button>
          </div>
        </section>

        <section class="pg-card">
          <div class="pg-card-head">
            <h3>Authorize URL Preview</h3>
            <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="preview-authorize-url">Copy URL</button>
          </div>
          <div class="pg-card-body pg-stack">
            <pre class="pg-code" id="preview-authorize-url">${escapeHtml(initialPlan?.authorizeUrl ?? `${config.authOrigin}/oidc/authorize?...`)}</pre>
            <div class="pg-scroll-x">
              <table class="pg-table">
                <thead>
                  <tr><th>Parameter</th><th>Value</th><th>Role</th></tr>
                </thead>
                <tbody id="preview-params-body">
                  ${(initialPlan?.queryParams ?? [])
                    .map(
                      (row) =>
                        `<tr><td><code>${escapeHtml(row.key)}</code></td><td><code>${escapeHtml(row.value)}</code></td><td class="pg-muted">${escapeHtml(row.note)}</td></tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <!-- RIGHT COLUMN: Inspector Tabs -->
      <div>
        <section class="pg-card">
          <div class="pg-tabs" role="tablist">
            <button type="button" class="pg-tab${initialTab === 'trace' ? ' active' : ''}" data-pg-tab="trace">Flow Trace &amp; ID Token</button>
            <button type="button" class="pg-tab${initialTab === 'discovery' ? ' active' : ''}" data-pg-tab="discovery">Discovery &amp; RS256 JWKS</button>
            <button type="button" class="pg-tab${initialTab === 'jwt' ? ' active' : ''}" data-pg-tab="jwt">RS256 JWT Verifier</button>
            <button type="button" class="pg-tab${initialTab === 'snippets' ? ' active' : ''}" data-pg-tab="snippets">SDK &amp; cURL Snippets</button>
          </div>

          <div class="pg-tab-panel${initialTab === 'trace' ? ' active' : ''}" data-pg-panel="trace">
            ${renderTracePanel(latestTrace, config)}
          </div>

          <div class="pg-tab-panel${initialTab === 'discovery' ? ' active' : ''}" data-pg-panel="discovery">
            <div class="pg-stack">
              <div class="pg-row-between">
                <div>
                  <strong>Live OIDC 1.0 Discovery &amp; Classical RS256 JWKS</strong>
                  <div class="pg-muted">Fetched server-side from <code>${escapeHtml(config.authOrigin)}/.well-known/openid-configuration</code> &amp; <code>/.well-known/oidc-jwks.json</code></div>
                </div>
                <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" id="btn-reload-discovery">Refresh Live</button>
              </div>
              <div id="discovery-checks"></div>
              <div class="pg-scroll-x">
                <table class="pg-table">
                  <thead>
                    <tr><th>Key ID (kid)</th><th>Key Type</th><th>Alg</th><th>RFC 7638 S256 Thumbprint</th></tr>
                  </thead>
                  <tbody id="discovery-jwks-table">
                    <tr><td colspan="4" class="pg-muted">Loading JWKS…</td></tr>
                  </tbody>
                </table>
              </div>
              <div class="pg-split-2">
                <div>
                  <div class="pg-code-head">
                    <span class="pg-code-title">openid-configuration</span>
                    <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="discovery-raw-json">Copy</button>
                  </div>
                  <pre class="pg-code" id="discovery-raw-json">Loading…</pre>
                </div>
                <div>
                  <div class="pg-code-head">
                    <span class="pg-code-title">oidc-jwks.json (RS256 Only)</span>
                    <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="jwks-raw-json">Copy</button>
                  </div>
                  <pre class="pg-code" id="jwks-raw-json">Loading…</pre>
                </div>
              </div>
            </div>
          </div>

          <div class="pg-tab-panel${initialTab === 'jwt' ? ' active' : ''}" data-pg-panel="jwt">
            <div class="pg-stack">
              <div>
                <strong>Standalone 23Pass RS256 ID Token Debugger</strong>
                <div class="pg-muted">Paste any <code>id_token</code> issued by <code>${escapeHtml(config.authOrigin)}</code> to decode claims and verify its cryptographic RS256 signature against live <code>/.well-known/oidc-jwks.json</code>.</div>
              </div>
              <div class="pg-field">
                <label class="pg-label" for="dbg-jwt-input"><span>Raw JWT (<code>header.payload.signature</code>)</span></label>
                <textarea id="dbg-jwt-input" class="pg-textarea" placeholder="eyJhbGciOiJSUzI1NiIsImtpZCI6Ii4uLiJ9..."></textarea>
              </div>
              <div class="pg-field-row">
                <div class="pg-field">
                  <label class="pg-label" for="dbg-jwt-client-id"><span>Expected client_id / aud (optional)</span></label>
                  <input id="dbg-jwt-client-id" class="pg-input pg-input-mono" type="text" value="${escapeHtml(config.defaultClientId)}" placeholder="p23oidc_..." />
                </div>
                <div class="pg-field">
                  <label class="pg-label" for="dbg-jwt-nonce"><span>Expected nonce (optional)</span></label>
                  <input id="dbg-jwt-nonce" class="pg-input pg-input-mono" type="text" placeholder="Optional nonce claim" />
                </div>
              </div>
              <div class="pg-field">
                <label class="pg-label" for="dbg-jwt-acr"><span>Required ACR policy (optional)</span></label>
                <input id="dbg-jwt-acr" class="pg-input pg-input-mono" type="text" placeholder="e.g. urn:23pass:strength:standard:hwk" />
              </div>
              <div>
                <button type="button" class="pg-btn pg-btn-dark" id="btn-verify-jwt">Verify RS256 Signature &amp; Claims Live</button>
              </div>
              <div id="dbg-jwt-result"></div>
            </div>
          </div>

          <div class="pg-tab-panel${initialTab === 'snippets' ? ' active' : ''}" data-pg-panel="snippets">
            <div class="pg-stack">
              <div class="pg-row">
                <button type="button" class="pg-btn pg-btn-outline pg-btn-sm active" data-snip-tab="node">@23pass/node SDK</button>
                <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-snip-tab="nextauth">Auth.js / NextAuth v5</button>
                <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-snip-tab="curl">cURL (Token &amp; UserInfo)</button>
              </div>

              <div data-snip-panel="node">
                <div class="pg-code-head">
                  <span class="pg-code-title">@23pass/node · Full PKCE S256 + RS256 Verification</span>
                  <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="snip-node">Copy</button>
                </div>
                <pre class="pg-code" id="snip-node">${escapeHtml(initialPlan?.snippets.nodeSdk ?? '')}</pre>
              </div>

              <div data-snip-panel="nextauth" class="pg-hidden">
                <div class="pg-code-head">
                  <span class="pg-code-title">Auth.js / NextAuth v5 OIDC Provider</span>
                  <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="snip-nextauth">Copy</button>
                </div>
                <pre class="pg-code" id="snip-nextauth">${escapeHtml(initialPlan?.snippets.nextAuth ?? '')}</pre>
              </div>

              <div data-snip-panel="curl" class="pg-hidden pg-stack">
                <div>
                  <div class="pg-code-head">
                    <span class="pg-code-title">Exchange Code at POST /oidc/token</span>
                    <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="snip-curl-token">Copy</button>
                  </div>
                  <pre class="pg-code" id="snip-curl-token">${escapeHtml(initialPlan?.snippets.curlToken ?? '')}</pre>
                </div>
                <div>
                  <div class="pg-code-head">
                    <span class="pg-code-title">Fetch Claims at GET /oidc/userinfo</span>
                    <button type="button" class="pg-btn pg-btn-outline pg-btn-sm" data-copy-target="snip-curl-userinfo">Copy</button>
                  </div>
                  <pre class="pg-code" id="snip-curl-userinfo">${escapeHtml(initialPlan?.snippets.curlUserInfo ?? '')}</pre>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <section class="pg-conv-strip" aria-label="Create your free 23Pass OIDC client">
      <div>
        <h3>Ready to Connect Your Production OIDC App or Entra ID EAM?</h3>
        <p>
          Register a free sandbox client (25 new onboardings/mo + unlimited A$0 returning 1-Tap Passkeys) — zero per-MAU fees across every plan.
        </p>
      </div>
      <div class="pg-conv-actions">
        <a class="pg-btn pg-btn-primary" href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
        <a class="pg-btn pg-conv-btn-ghost" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">View AUD Pricing</a>
        <a class="pg-btn pg-conv-btn-ghost" href="${escapeHtml(config.demoSsoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO Demo ↗</a>
      </div>
    </section>
  </main>

  <footer class="pg-footer">
    <div class="pg-container">
      <div class="pg-footer-inner">
        <div>
          <strong>23Pass™ OIDC Playground</strong> (<code>${escapeHtml(config.hostname)}</code>) · Stateless AES-256-GCM · Zero PII Stored · Sydney, Australia
        </div>
        <div>
          <a href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing ↗</a> ·
          <a href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">Free Sandbox ↗</a> ·
          <a href="${escapeHtml(config.authOrigin)}/.well-known/openid-configuration" target="_blank" rel="noopener noreferrer">Discovery ↗</a> ·
          <a href="${escapeHtml(config.authOrigin)}/.well-known/oidc-jwks.json" target="_blank" rel="noopener noreferrer">RS256 JWKS ↗</a> ·
          <a href="${escapeHtml(config.appOrigin)}/docs" target="_blank" rel="noopener noreferrer">Docs ↗</a>
        </div>
      </div>
      <div class="pg-footer-demos">
        <span class="pg-footer-demos-label">Dev Tools &amp; Buyer Demos:</span>
        <a href="${escapeHtml(config.siteOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a> ·
        ${demoSuiteLinks
          .map((item) =>
            item.active
              ? `<span class="pg-footer-demo-active">${escapeHtml(item.label)} (Current)</span>`
              : `<a href="${escapeHtml(item.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)} ↗</a>`,
          )
          .join(' · ')}
      </div>
    </div>
  </footer>

  <script type="application/json" id="playground-state">${safeJsonForScriptTag(bootState)}</script>
  <script src="/assets/playground.js" defer></script>
</body>
</html>`;
}
