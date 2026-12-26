import { escapeHtml } from './layout.js';

export interface EnterpriseSsoDiagramOptions {
  hostname: string;
  authOrigin: string;
}

/**
 * Pure inline SVG onboarding architecture diagram for Meridian Australia
 * (Track A: Direct Workforce OIDC + PKCE S256, Track B: Entra ID EAM / Okta 3FA Step-Up).
 * Zero external scripts, strict `script-src 'self'` CSP safe.
 */
export function renderEnterpriseSsoDiagram(opts: EnterpriseSsoDiagramOptions): string {
  const authHost = escapeHtml(opts.authOrigin.replace(/^https?:\/\//, ''));
  const appHost = escapeHtml(opts.hostname);

  return `
  <section class="msso-card msso-diagram-card" aria-labelledby="msso-arch-heading">
    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
      <div>
        <span class="msso-badge msso-badge-blue">DEVELOPER ONBOARDING · TWO STANDARD OIDC TRACKS</span>
        <h2 id="msso-arch-heading" style="margin-top:6px;">How 23Pass™ Powers Workforce SSO &amp; Enterprise IdP 3FA Step-Up</h2>
        <div class="msso-muted">Both tracks speak standard OpenID Connect 1.0 against <code>${authHost}</code> — verify RS256 <code>id_token</code> claims locally via JWKS with zero stored ID documents.</div>
      </div>
      <a class="msso-btn msso-btn-sm" href="/setup">View OIDC Code &amp; Discovery →</a>
    </div>

    <div class="msso-diagram-wrap">
      <svg class="msso-diagram-svg" viewBox="0 0 960 368" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two-track architecture diagram for Meridian Australia Enterprise SSO. Track A shows direct Workforce OIDC with PKCE S256: Employee Browser posts to Meridian App, redirects to auth.23pass.com/oidc/authorize with acr_values, exchanges code and code_verifier at POST /oidc/token, and verifies the RS256 id_token against /.well-known/oidc-jwks.json to unlock workspace tiers. Track B shows Enterprise IdP 3FA Step-Up: Primary IdP such as Entra ID or Okta delegates Australian 3FA or FIDO2 hardware key verification to auth.23pass.com and receives a signed RS256 id_token via form_post to satisfy Conditional Access.">
        <defs>
          <marker id="sso-arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#475569" />
          </marker>
          <marker id="sso-arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#ea580c" />
          </marker>
          <marker id="sso-arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#1d4ed8" />
          </marker>
          <marker id="sso-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#15803d" />
          </marker>
          <marker id="sso-arr-purple" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#6d28d9" />
          </marker>
        </defs>

        <!-- TRACK A CONTAINER -->
        <rect x="14" y="16" width="932" height="148" rx="13" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
        <rect x="26" y="6" width="332" height="21" rx="10.5" fill="#0f172a" />
        <text x="192" y="20" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">TRACK A · DIRECT WORKFORCE LOGIN (OIDC + PKCE S256)</text>

        <!-- Track A Node 1: Employee -->
        <rect x="30" y="42" width="160" height="104" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.3" />
        <text x="110" y="63" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Employee Browser</text>
        <text x="110" y="81" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">1-Tap Passkey · AU ID</text>
        <text x="110" y="96" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">3FA Bank · FIDO2 Key</text>
        <rect x="44" y="108" width="132" height="24" rx="6" fill="#fff7ed" stroke="#fed7aa" />
        <text x="110" y="124" text-anchor="middle" fill="#c2410c" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Zero Passwords</text>

        <!-- Track A Node 2: Meridian RP -->
        <rect x="268" y="42" width="214" height="104" rx="10" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.5" />
        <text x="375" y="63" text-anchor="middle" fill="#1e3a8a" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Relying Party (${appHost.split('.')[0]})</text>
        <text x="282" y="81" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• POST /auth/login → seals</text>
        <text x="282" y="95" fill="#1d4ed8" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">  state + nonce + code_verifier</text>
        <text x="282" y="112" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• /auth/callback exchanges code</text>
        <text x="282" y="128" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Verifies RS256 JWT via JWKS</text>

        <!-- Track A Node 3: 23Pass OIDC -->
        <rect x="560" y="42" width="180" height="104" rx="10" fill="#fff7ed" stroke="#ea580c" stroke-width="1.6" />
        <text x="650" y="63" text-anchor="middle" fill="#c2410c" font-size="12" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${authHost}</text>
        <text x="572" y="81" fill="#334155" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">/oidc/authorize</text>
        <text x="572" y="96" fill="#334155" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">POST /oidc/token</text>
        <text x="572" y="111" fill="#334155" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">/.well-known/oidc-jwks</text>
        <text x="572" y="128" fill="#9a3412" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Enforces acr_values tier</text>

        <!-- Track A Node 4: Verified Workspace -->
        <rect x="786" y="42" width="144" height="104" rx="10" fill="#ecfdf5" stroke="#15803d" stroke-width="1.5" />
        <text x="858" y="63" text-anchor="middle" fill="#15803d" font-size="11.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Gated Workspace</text>
        <text x="798" y="81" fill="#065f46" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">sub: p23_pairwise</text>
        <text x="798" y="96" fill="#065f46" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">kyc_strength</text>
        <text x="798" y="111" fill="#065f46" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">hardware_key</text>
        <text x="798" y="128" fill="#15803d" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Lite → Std → AAL3</text>

        <!-- Track A Arrows -->
        <line x1="190" y1="74" x2="266" y2="74" stroke="#475569" stroke-width="1.8" marker-end="url(#sso-arr-slate)" />
        <text x="228" y="67" text-anchor="middle" fill="#334155" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">① Login</text>

        <line x1="266" y1="112" x2="192" y2="112" stroke="#1d4ed8" stroke-width="1.7" stroke-dasharray="4 3" marker-end="url(#sso-arr-blue)" />
        <text x="229" y="105" text-anchor="middle" fill="#1d4ed8" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">302 PKCE</text>

        <line x1="482" y1="74" x2="558" y2="74" stroke="#ea580c" stroke-width="1.8" marker-end="url(#sso-arr-orange)" />
        <text x="520" y="67" text-anchor="middle" fill="#c2410c" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">② Token</text>

        <line x1="558" y1="112" x2="484" y2="112" stroke="#15803d" stroke-width="1.8" marker-end="url(#sso-arr-green)" />
        <text x="521" y="105" text-anchor="middle" fill="#15803d" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">RS256 JWT</text>

        <line x1="740" y1="94" x2="784" y2="94" stroke="#15803d" stroke-width="2" marker-end="url(#sso-arr-green)" />

        <!-- TRACK B CONTAINER -->
        <rect x="14" y="186" width="932" height="142" rx="13" fill="#ffffff" stroke="#ddd6fe" stroke-width="1.5" />
        <rect x="26" y="176" width="388" height="21" rx="10.5" fill="#6d28d9" />
        <text x="220" y="190" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">TRACK B · ENTERPRISE IdP 3FA STEP-UP (ENTRA EAM · OKTA · CF ACCESS)</text>

        <!-- Track B Node 1: Primary IdP -->
        <rect x="30" y="212" width="224" height="98" rx="10" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.5" />
        <text x="142" y="233" text-anchor="middle" fill="#5b21b6" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Primary Enterprise IdP</text>
        <text x="44" y="252" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Microsoft Entra ID (EAM)</text>
        <text x="44" y="268" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Okta · Cloudflare Access</text>
        <text x="44" y="284" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Tailscale · Cognito · Keycloak</text>
        <text x="44" y="300" fill="#6d28d9" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Triggers Conditional Access MFA</text>

        <!-- Track B Node 2: 23Pass External MFA -->
        <rect x="348" y="212" width="262" height="98" rx="10" fill="#fff7ed" stroke="#ea580c" stroke-width="1.6" />
        <text x="479" y="233" text-anchor="middle" fill="#c2410c" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">23Pass™ Sovereign 3FA / AAL3</text>
        <text x="362" y="252" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Verifies AU Identity + Passkey / FIDO2 Key</text>
        <text x="362" y="268" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Signs RS256 id_token with amr &amp; acr</text>
        <text x="362" y="284" fill="#9a3412" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">  acr: urn:23pass:aal:3 / strong:hwk</text>
        <text x="362" y="300" fill="#334155" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Posts token via form_post (never URL hash)</text>

        <!-- Track B Node 3: High-Risk Enterprise Action -->
        <rect x="704" y="212" width="226" height="98" rx="10" fill="#ecfdf5" stroke="#15803d" stroke-width="1.5" />
        <text x="817" y="233" text-anchor="middle" fill="#15803d" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Verified Privileged Access</text>
        <text x="718" y="252" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• BSB Vendor Change Approval</text>
        <text x="718" y="268" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Cloud IAM / Break-Glass PAM</text>
        <text x="718" y="284" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• HSM Code Signing &amp; VPN Auth</text>
        <text x="718" y="300" fill="#15803d" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Fresh auth_time verified server-side</text>

        <!-- Track B Arrows -->
        <line x1="254" y1="244" x2="346" y2="244" stroke="#6d28d9" stroke-width="1.9" marker-end="url(#sso-arr-purple)" />
        <text x="300" y="237" text-anchor="middle" fill="#6d28d9" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Step-Up EAM</text>

        <line x1="346" y1="280" x2="256" y2="280" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#sso-arr-orange)" />
        <text x="301" y="273" text-anchor="middle" fill="#c2410c" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">POST form_post</text>

        <line x1="610" y1="261" x2="702" y2="261" stroke="#15803d" stroke-width="2" marker-end="url(#sso-arr-green)" />
        <text x="656" y="253" text-anchor="middle" fill="#15803d" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">MFA Satisfied</text>

        <!-- Legend -->
        <g font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="10.5" fill="#475569">
          <line x1="20" y1="352" x2="44" y2="352" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="4 3" />
          <text x="50" y="356">OIDC PKCE S256 Authorize</text>

          <line x1="234" y1="352" x2="258" y2="352" stroke="#6d28d9" stroke-width="2" />
          <text x="264" y="356">IdP External MFA Delegation</text>

          <line x1="464" y1="352" x2="488" y2="352" stroke="#ea580c" stroke-width="2" />
          <text x="494" y="356">23Pass Token / form_post</text>

          <line x1="674" y1="352" x2="698" y2="352" stroke="#15803d" stroke-width="2.2" />
          <text x="704" y="356">JWKS Verified → Action Unlocked</text>
        </g>
      </svg>
    </div>

    <div class="msso-diagram-notes">
      <div class="msso-diagram-note">
        <strong>When to choose this track</strong>
        <span>Workforce portals, SaaS admin apps, or enterprises using Microsoft Entra ID, Okta, Cloudflare Access, or Tailscale that need phishing-resistant Australian 3FA.</span>
      </div>
      <div class="msso-diagram-note">
        <strong>Progressive assurance via <code>acr_values</code></strong>
        <span>Start low-friction on <code>lite</code>, then step up inline to <code>standard</code>, <code>strong</code>, or <code>strong:hwk</code> (FIDO2 USB/NFC key) only on sensitive actions.</span>
      </div>
      <div class="msso-diagram-note">
        <strong>Standard OIDC — zero lock-in</strong>
        <span>Point any OIDC library at <code>/.well-known/openid-configuration</code> or use <code>createPass23LoginRequest()</code> + <code>exchangePass23LoginCode()</code> in <code>@23pass/node</code>.</span>
      </div>
    </div>
  </section>`;
}
