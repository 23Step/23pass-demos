import type { PlaygroundOidcConfig } from '../config.js';
import { escapeHtml } from './page.js';

/**
 * Pure inline SVG onboarding protocol map for the 23Pass OIDC Playground.
 * Shows the 5 live stages tested by the debugger + color-coded JWT anatomy
 * matching the live RS256 ID Token viewer. Zero external scripts, strict-CSP safe.
 */
export function renderOidcProtocolDiagram(config: PlaygroundOidcConfig): string {
  const authHost = escapeHtml(config.authOrigin.replace(/^https?:\/\//, ''));
  const pgHost = escapeHtml(config.hostname);

  return `
  <details class="pg-card pg-diagram-card" open>
    <summary class="pg-diagram-summary">
      <div class="pg-diagram-summary-left">
        <span class="pg-badge pg-badge-blue">DEVELOPER ONBOARDING · PROTOCOL MAP</span>
        <span class="pg-diagram-title">How Every OIDC Flow in This Playground Executes (5 Stages)</span>
      </div>
      <span class="pg-diagram-toggle">Toggle Diagram ▾</span>
    </summary>
    <div class="pg-diagram-body">
      <div class="pg-diagram-wrap">
        <svg class="pg-diagram-svg" viewBox="0 0 960 302" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Five-stage OpenID Connect 1.0 protocol map showing Stage 1 Discovery at /.well-known/openid-configuration, Stage 2 Authorize plus PKCE S256 at /oidc/authorize, Stage 3 Callback with single-use state and RFC 9207 issuer validation, Stage 4 server-side Token Exchange and RS256 JWKS verification, and Stage 5 UserInfo subject binding and Australian assurance claims inspection, plus color-coded JWT Header, Payload, and Signature anatomy.">
          <defs>
            <marker id="oidc-arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#1d4ed8" />
            </marker>
            <marker id="oidc-arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#ea580c" />
            </marker>
            <marker id="oidc-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#15803d" />
            </marker>
          </defs>

          <!-- Top Context Strip -->
          <text x="16" y="20" fill="#475569" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Relying Party: ${pgHost}   ↔   OIDC Provider: ${authHost}</text>
          <rect x="706" y="6" width="240" height="20" rx="10" fill="#ecfdf5" stroke="#a7f3d0" />
          <text x="826" y="19.5" text-anchor="middle" fill="#15803d" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">BYO Clients: Public PKCE S256 Only</text>

          <!-- Stage 1: Discovery -->
          <rect x="14" y="38" width="166" height="156" rx="11" fill="#ffffff" stroke="#1d4ed8" stroke-width="1.5" />
          <rect x="14" y="38" width="166" height="32" rx="11" fill="#1d4ed8" />
          <rect x="14" y="58" width="166" height="12" fill="#1d4ed8" />
          <text x="97" y="58" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">1. Discovery</text>
          <text x="24" y="88" fill="#1e3a8a" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">GET /.well-known/</text>
          <text x="24" y="101" fill="#1e3a8a" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">openid-configuration</text>
          <text x="24" y="122" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Endpoints &amp; issuer</text>
          <text x="24" y="138" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• jwks_uri (exact origin)</text>
          <text x="24" y="154" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• acr_values_supported</text>
          <text x="24" y="182" fill="#64748b" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Tab: Discovery &amp; JWKS</text>

          <!-- Stage 2: Authorize + PKCE -->
          <rect x="206" y="38" width="166" height="156" rx="11" fill="#ffffff" stroke="#ea580c" stroke-width="1.5" />
          <rect x="206" y="38" width="166" height="32" rx="11" fill="#ea580c" />
          <rect x="206" y="58" width="166" height="12" fill="#ea580c" />
          <text x="289" y="58" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">2. Authorize + PKCE</text>
          <text x="216" y="88" fill="#c2410c" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">GET /oidc/authorize</text>
          <text x="216" y="107" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Seals state &amp; nonce in</text>
          <text x="216" y="121" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">  HttpOnly AES-GCM cookie</text>
          <text x="216" y="138" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Sends S256 challenge</text>
          <text x="216" y="154" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Sends acr_values tier</text>
          <text x="216" y="182" fill="#64748b" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Left Panel: Builder</text>

          <!-- Stage 3: Callback & State -->
          <rect x="398" y="38" width="166" height="156" rx="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.5" />
          <rect x="398" y="38" width="166" height="32" rx="11" fill="#0f172a" />
          <rect x="398" y="58" width="166" height="12" fill="#0f172a" />
          <text x="481" y="58" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">3. Callback Check</text>
          <text x="408" y="88" fill="#0f172a" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">GET ?code= / POST</text>
          <text x="408" y="107" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Matches CSRF state</text>
          <text x="408" y="123" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Marks state spent (1x)</text>
          <text x="408" y="139" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Validates RFC 9207 iss</text>
          <text x="408" y="155" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Enforces response_mode</text>
          <text x="408" y="182" fill="#64748b" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">No fragment #hash relay</text>

          <!-- Stage 4: Token & RS256 Verify -->
          <rect x="590" y="38" width="166" height="156" rx="11" fill="#ffffff" stroke="#7c3aed" stroke-width="1.5" />
          <rect x="590" y="38" width="166" height="32" rx="11" fill="#7c3aed" />
          <rect x="590" y="58" width="166" height="12" fill="#7c3aed" />
          <text x="673" y="58" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">4. Token + JWKS</text>
          <text x="600" y="88" fill="#5b21b6" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">POST /oidc/token</text>
          <text x="600" y="107" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Sends code_verifier</text>
          <text x="600" y="123" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Verifies RS256 via kid</text>
          <text x="600" y="139" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Checks iss, aud, azp,</text>
          <text x="600" y="153" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">  nonce, exp, auth_time</text>
          <text x="600" y="182" fill="#64748b" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Tab: JWT Verifier</text>

          <!-- Stage 5: UserInfo & Claims -->
          <rect x="782" y="38" width="164" height="156" rx="11" fill="#ecfdf5" stroke="#15803d" stroke-width="1.5" />
          <rect x="782" y="38" width="164" height="32" rx="11" fill="#15803d" />
          <rect x="782" y="58" width="164" height="12" fill="#15803d" />
          <text x="864" y="58" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">5. UserInfo + Claims</text>
          <text x="792" y="88" fill="#15803d" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">GET /oidc/userinfo</text>
          <text x="792" y="107" fill="#065f46" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Asserts userinfo.sub ===</text>
          <text x="792" y="121" fill="#065f46" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">  id_token.sub</text>
          <text x="792" y="138" fill="#065f46" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Reads kyc_strength,</text>
          <text x="792" y="152" fill="#065f46" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">  amr, hardware_key</text>
          <text x="792" y="182" fill="#15803d" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Tab: Flow Trace</text>

          <!-- Stage Connectors -->
          <line x1="180" y1="116" x2="204" y2="116" stroke="#1d4ed8" stroke-width="2" marker-end="url(#oidc-arr-blue)" />
          <line x1="372" y1="116" x2="396" y2="116" stroke="#ea580c" stroke-width="2" marker-end="url(#oidc-arr-orange)" />
          <line x1="564" y1="116" x2="588" y2="116" stroke="#1d4ed8" stroke-width="2" marker-end="url(#oidc-arr-blue)" />
          <line x1="756" y1="116" x2="780" y2="116" stroke="#15803d" stroke-width="2" marker-end="url(#oidc-arr-green)" />

          <!-- Bottom Anatomy Strip: Color-Coded JWT Structure -->
          <rect x="14" y="214" width="932" height="76" rx="11" fill="#0b1120" stroke="#1e293b" stroke-width="1.2" />
          <text x="28" y="236" fill="#94a3b8" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">ID TOKEN ANATOMY (MATCHES LIVE COLOR-CODED JWT INSPECTOR BELOW)</text>

          <rect x="28" y="246" width="236" height="32" rx="7" fill="rgba(251, 113, 133, 0.14)" stroke="rgba(251, 113, 133, 0.5)" />
          <text x="40" y="261" fill="#fda4af" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">HEADER</text>
          <text x="98" y="261" fill="#e2e8f0" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">alg: "RS256" · kid (JWKS key)</text>
          <text x="40" y="273" fill="#94a3b8" font-size="9" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Pinned to /.well-known/oidc-jwks.json</text>

          <text x="276" y="266" text-anchor="middle" fill="#64748b" font-size="18" font-weight="800" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">.</text>

          <rect x="288" y="246" width="356" height="32" rx="7" fill="rgba(167, 139, 250, 0.15)" stroke="rgba(167, 139, 250, 0.5)" />
          <text x="300" y="261" fill="#c4b5fd" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">PAYLOAD</text>
          <text x="364" y="261" fill="#e2e8f0" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">sub · iss · aud · nonce · acr · amr · kyc_strength</text>
          <text x="300" y="273" fill="#94a3b8" font-size="9" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Pairwise AU identity + assurance claims (zero raw IDs)</text>

          <text x="656" y="266" text-anchor="middle" fill="#64748b" font-size="18" font-weight="800" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">.</text>

          <rect x="668" y="246" width="264" height="32" rx="7" fill="rgba(56, 189, 248, 0.14)" stroke="rgba(56, 189, 248, 0.5)" />
          <text x="680" y="261" fill="#7dd3fc" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">SIGNATURE</text>
          <text x="760" y="261" fill="#e2e8f0" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">RSASSA-PKCS1-v1_5 SHA-256</text>
          <text x="680" y="273" fill="#94a3b8" font-size="9" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Verified cryptographically offline via Web Crypto</text>
        </svg>
      </div>
      <div class="pg-diagram-notes">
        <div class="pg-diagram-note">
          <strong>Start in 1 click</strong>
          <span>Choose any preset on the left (Lite, Standard, Strong 3FA, 4FA Key, or Entra EAM) and click <strong>Launch Live OIDC Flow</strong> to watch all 5 stages execute live.</span>
        </div>
        <div class="pg-diagram-note">
          <strong>Verify your own client safely</strong>
          <span>Switch to <em>Bring Your Own Client ID</em> for Public PKCE testing—confidential <code>client_secret</code> values are intentionally never accepted here.</span>
        </div>
        <div class="pg-diagram-note">
          <strong>Zero guesswork on failure</strong>
          <span>Every cryptographic check (<code>state</code>, PKCE <code>S256</code>, RS256 <code>kid</code>, <code>iss</code>, <code>aud</code>, <code>nonce</code>, <code>exp</code>) reports PASS/FAIL line-by-line.</span>
        </div>
      </div>
    </div>
  </details>`;
}
