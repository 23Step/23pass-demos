import { escapeHtml } from './layout.js';

export interface PortalDiagramOptions {
  hostname: string;
  authOrigin: string;
  verifyOrigin: string;
  vaultOrigin: string;
}

/**
 * Pure inline SVG onboarding architecture diagram for Harbour Conveyancing & Advisory
 * (`@23pass/node` Route Guard + `/sdk.js` Action Guard + 23Pass Identity + 23Verify + 23Vault).
 * Zero external scripts, strict-CSP safe, fully responsive via viewBox.
 */
export function renderPortalArchitectureDiagram(opts: PortalDiagramOptions): string {
  const authHost = escapeHtml(opts.authOrigin.replace(/^https?:\/\//, ''));
  const verifyHost = escapeHtml(opts.verifyOrigin.replace(/^https?:\/\//, ''));
  const vaultHost = escapeHtml(opts.vaultOrigin.replace(/^https?:\/\//, ''));
  const appHost = escapeHtml(opts.hostname);

  return `
  <section class="scb-card scb-diagram-card" aria-labelledby="scb-arch-heading">
    <div class="scb-card-head">
      <div>
        <span class="scb-badge scb-badge-blue">DEVELOPER ONBOARDING · HOW IT WORKS</span>
        <h2 id="scb-arch-heading" style="margin-top:6px;">In-App SDK Architecture (Route Guard + Action Guard + Identity + Verify &amp; Vault)</h2>
        <p style="margin:0;">How <code>${appHost}</code> protects client portals and settlement routes in &lt;0.1 ms locally and calls 23Pass only for one-time verification, single-use action checks, or Identity/Verify/Vault APIs.</p>
      </div>
      <a class="scb-btn scb-btn-sm scb-btn-outline" href="/setup">View Code &amp; Policy Blueprint →</a>
    </div>

    <div class="scb-diagram-wrap">
      <svg class="scb-diagram-svg" viewBox="0 0 960 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Architecture diagram showing Client Browser sending HTTPS requests to Your App running @23pass/node Route Guard middleware for sub-0.1 millisecond offline cookie and AU domestic fast-path checks, calling auth.23pass.com only on challenge or step-up, and calling 23verify.com.au and 23vault.com.au for caller/BSB anti-BEC checks and encrypted settlement document drops.">
        <defs>
          <marker id="portal-arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#475569" />
          </marker>
          <marker id="portal-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#15803d" />
          </marker>
          <marker id="portal-arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#ea580c" />
          </marker>
          <marker id="portal-arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#1d4ed8" />
          </marker>
        </defs>

        <!-- Background Trust Zone: Your App Server -->
        <rect x="252" y="14" width="400" height="304" rx="14" fill="#ffffff" stroke="#0b2239" stroke-width="1.5" stroke-dasharray="6 4" />
        <rect x="266" y="4" width="276" height="22" rx="11" fill="#0b2239" />
        <text x="404" y="19" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">YOUR PORTAL SERVER · ZERO DNS CUTOVER</text>

        <!-- Background Trust Zone: 23Pass Services -->
        <rect x="712" y="14" width="234" height="304" rx="14" fill="#fff7ed" stroke="#ea580c" stroke-width="1.5" stroke-dasharray="6 4" />
        <rect x="726" y="4" width="206" height="22" rx="11" fill="#ea580c" />
        <text x="829" y="19" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">23PASS SOVEREIGN (SYDNEY AU)</text>

        <!-- Column 1: Client Browser -->
        <rect x="14" y="46" width="176" height="248" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect x="14" y="46" width="176" height="40" rx="12" fill="#0b2239" />
        <rect x="14" y="74" width="176" height="12" fill="#0b2239" />
        <text x="102" y="65" text-anchor="middle" fill="#ffffff" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Client / Staff Browser</text>
        <text x="102" y="80" text-anchor="middle" fill="#93c5fd" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">AU Client · FIRB Buyer · Staff</text>

        <rect x="26" y="100" width="152" height="48" rx="8" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="102" y="119" text-anchor="middle" fill="#15803d" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">__Host-23pass_session</text>
        <text x="102" y="136" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">AES-256-GCM HttpOnly cookie</text>

        <rect x="26" y="160" width="152" height="48" rx="8" fill="#eff6ff" stroke="#bfdbfe" />
        <text x="102" y="179" text-anchor="middle" fill="#1d4ed8" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">/sdk.js Action Guard</text>
        <text x="102" y="196" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Mints single-use jti token</text>

        <rect x="26" y="220" width="152" height="58" rx="8" fill="#fff7ed" stroke="#fed7aa" />
        <text x="102" y="239" text-anchor="middle" fill="#c2410c" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">One-Time Verification</text>
        <text x="102" y="254" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Only when offshore, VPN,</text>
        <text x="102" y="268" text-anchor="middle" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">FIRB passport, or step-up</text>

        <!-- Column 2 Top: @23pass/node Route Guard -->
        <rect x="270" y="42" width="364" height="114" rx="11" fill="#f8fafc" stroke="#15803d" stroke-width="1.6" />
        <text x="284" y="64" fill="#0b2239" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">1. @23pass/node Route Guard</text>
        <rect x="526" y="50" width="96" height="19" rx="9.5" fill="#ecfdf5" stroke="#86efac" />
        <text x="574" y="63" text-anchor="middle" fill="#15803d" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">&lt; 0.1 ms LOCAL</text>
        <text x="284" y="85" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Decrypts session cookie offline &amp; checks AU geo / VPN</text>
        <text x="284" y="103" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Enforces tier: AU fast · lite · standard · strong · biometric</text>
        <text x="284" y="121" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Seals ML-DSA-87 callback at /__23pass/callback</text>
        <text x="284" y="139" fill="#15803d" font-size="10.5" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Attaches req.pass23 (verified, strength, lane, userId)</text>

        <!-- Arrow inside Your App: Middleware -> Handlers -->
        <line x1="452" y1="156" x2="452" y2="192" stroke="#15803d" stroke-width="2" marker-end="url(#portal-arr-green)" />
        <rect x="356" y="164" width="192" height="18" rx="9" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="452" y="176.5" text-anchor="middle" fill="#15803d" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Allowed · Verified or AU Fast-Path</text>

        <!-- Column 2 Bottom: Your Portal Handlers -->
        <rect x="270" y="196" width="364" height="106" rx="11" fill="#ffffff" stroke="#1d4ed8" stroke-width="1.5" />
        <text x="284" y="218" fill="#0b2239" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">2. Client Portal Routes &amp; Practice APIs</text>
        <text x="284" y="238" fill="#334155" font-size="10.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Matters · Tax · PEXA Trust · FIRB · Staff Email Lock</text>
        <text x="284" y="256" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Action Guard: verifyPass23Token() (atomic single-use jti)</text>
        <text x="284" y="274" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Identity &amp; 23Verify: ARNECC VOI, caller &amp; BSB anti-BEC</text>
        <text x="284" y="292" fill="#334155" font-size="11" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• 23Vault: watermarked settlement PDFs &amp; tax intake</text>

        <!-- Column 3 Boxes: 23Pass Services -->
        <rect x="728" y="42" width="202" height="114" rx="10" fill="#ffffff" stroke="#ea580c" stroke-width="1.5" />
        <text x="740" y="63" fill="#c2410c" font-size="12" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${authHost}</text>
        <text x="740" y="81" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Hosted VOI, Passports &amp; Passkey</text>
        <text x="740" y="98" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• GET /api/v1/policy (60s ETag)</text>
        <text x="740" y="115" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• POST /api/v1/verify (jti check)</text>
        <text x="740" y="132" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• ML-DSA-87 JWKS public keys</text>

        <rect x="728" y="170" width="202" height="58" rx="10" fill="#ffffff" stroke="#1d4ed8" stroke-width="1.3" />
        <text x="740" y="191" fill="#1d4ed8" font-size="11.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${verifyHost}</text>
        <text x="740" y="208" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">POST /api/v1/requests</text>
        <text x="740" y="221" fill="#64748b" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Bearer sk_verify_...</text>

        <rect x="728" y="242" width="202" height="60" rx="10" fill="#ffffff" stroke="#1d4ed8" stroke-width="1.3" />
        <text x="740" y="263" fill="#1d4ed8" font-size="11.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${vaultHost}</text>
        <text x="740" y="280" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">POST /api/v1/vault/links</text>
        <text x="740" y="294" fill="#64748b" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Bearer sk_vault_...</text>

        <!-- Cross-Column Arrows: Browser <-> Your App -->
        <line x1="190" y1="84" x2="268" y2="84" stroke="#475569" stroke-width="1.9" marker-end="url(#portal-arr-slate)" />
        <text x="229" y="77" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">HTTPS</text>

        <line x1="268" y1="126" x2="192" y2="126" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#portal-arr-orange)" />
        <text x="230" y="119" text-anchor="middle" fill="#c2410c" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">302 / 401</text>

        <line x1="190" y1="234" x2="268" y2="234" stroke="#1d4ed8" stroke-width="1.8" marker-end="url(#portal-arr-blue)" />
        <text x="229" y="227" text-anchor="middle" fill="#1d4ed8" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">POST + jti</text>

        <!-- Cross-Column Arrows: Your App <-> 23Pass -->
        <line x1="634" y1="74" x2="726" y2="74" stroke="#1d4ed8" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#portal-arr-blue)" marker-start="url(#portal-arr-blue)" />
        <text x="680" y="67" text-anchor="middle" fill="#1d4ed8" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">60s Sync</text>

        <line x1="634" y1="122" x2="726" y2="122" stroke="#ea580c" stroke-width="1.8" marker-end="url(#portal-arr-orange)" marker-start="url(#portal-arr-orange)" />
        <text x="680" y="115" text-anchor="middle" fill="#c2410c" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Verify / jti</text>

        <line x1="634" y1="210" x2="726" y2="199" stroke="#1d4ed8" stroke-width="1.7" marker-end="url(#portal-arr-blue)" />
        <text x="680" y="196" text-anchor="middle" fill="#1d4ed8" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">sk_verify</text>

        <line x1="634" y1="272" x2="726" y2="272" stroke="#1d4ed8" stroke-width="1.7" marker-end="url(#portal-arr-blue)" />
        <text x="680" y="265" text-anchor="middle" fill="#1d4ed8" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">sk_vault</text>

        <!-- Legend Bar -->
        <g font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="10.5" fill="#475569">
          <line x1="20" y1="340" x2="44" y2="340" stroke="#15803d" stroke-width="2.2" />
          <text x="50" y="344">Fast Path (&lt;0.1 ms local cookie / AU domestic)</text>

          <line x1="316" y1="340" x2="340" y2="340" stroke="#ea580c" stroke-width="2" stroke-dasharray="4 3" />
          <text x="346" y="344">Challenge / Step-Up (one-time redirect to 23Pass)</text>

          <line x1="636" y1="340" x2="660" y2="340" stroke="#1d4ed8" stroke-width="2" />
          <text x="666" y="344">Scoped Server API (Policy · Identity · Verify · Vault)</text>
        </g>
      </svg>
    </div>

    <div class="scb-diagram-notes">
      <div class="scb-diagram-note">
        <strong>Built for real AU professional portals</strong>
        <span>Conveyancing, legal, accounting, and mortgage portals get bank-grade identity, anti-BEC BSB checks, and zero-ID-storage document drops without an internal security team.</span>
      </div>
      <div class="scb-diagram-note">
        <strong>Why it stays fast (&lt;0.1 ms)</strong>
        <span>Policy syncs in the background every 60s. Everyday AU clients and returning sealed cookies never make a synchronous network hop to 23Pass.</span>
      </div>
      <div class="scb-diagram-note">
        <strong>Minimal onboarding surface</strong>
        <span>Install <code>@23pass/node</code>, mount <code>createHonoMiddleware()</code> (or Express/Next), and read <code>pass23.strength</code> &amp; <code>pass23.verified</code>.</span>
      </div>
    </div>
  </section>`;
}
