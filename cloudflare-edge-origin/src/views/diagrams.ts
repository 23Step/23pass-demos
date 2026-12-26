import { escapeHtml } from './layout.js';

export interface CloudflareDiagramOptions {
  hostname: string;
  authOrigin: string;
  cfColo: string;
}

/**
 * Pure inline SVG onboarding architecture diagram for Outback Supply Co.
 * (Cloudflare Worker PoP Edge Enforcement -> Zero-SDK Cloud Run Origin).
 * Zero `@23pass/*` dependencies, zero external scripts, strict-CSP safe.
 */
export function renderCloudflareArchitectureDiagram(opts: CloudflareDiagramOptions): string {
  const authHost = escapeHtml(opts.authOrigin.replace(/^https?:\/\//, ''));
  const appHost = escapeHtml(opts.hostname);
  const colo = escapeHtml(opts.cfColo || 'SYD');

  return `
  <section class="osc-card osc-diagram-card" aria-labelledby="osc-arch-heading">
    <div class="osc-card-head">
      <div>
        <span class="osc-badge osc-badge-orange">DEVELOPER ONBOARDING · HOW EDGE ENFORCEMENT WORKS</span>
        <h2 id="osc-arch-heading" style="margin-top:6px;">Cloudflare Worker PoP Gate → Zero-SDK Cloud Run Origin</h2>
        <p style="margin:4px 0 0;">Bots, offshore scalpers, and unverified API calls are stopped at the Cloudflare PoP (<code>${colo}</code>) before your origin on <code>${appHost}</code> ever wakes up.</p>
      </div>
      <a class="osc-btn osc-btn-sm osc-btn-outline" href="/setup">Copy Worker &amp; Origin Lock Config →</a>
    </div>

    <div class="osc-diagram-wrap">
      <svg class="osc-diagram-svg" viewBox="0 0 960 364" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Architecture diagram showing a Shopper or Bot hitting a Cloudflare Worker at the nearest edge PoP running createCloudflareWorkerHandler with native request.cf geo and ASN signals plus offline AES-256-GCM cookie verification. Unauthorized traffic is blocked at the edge with 302, 401, or 403 at zero origin cost. Authorized traffic has client X-23Pass headers and session cookies stripped, trusted X-23Pass headers plus X-23Pass-Origin-Secret injected, and is streamed to the scale-to-zero Cloud Run origin with zero 23Pass SDK installed.">
        <defs>
          <marker id="cf-arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#475569" />
          </marker>
          <marker id="cf-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#059669" />
          </marker>
          <marker id="cf-arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#ea580c" />
          </marker>
          <marker id="cf-arr-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#dc2626" />
          </marker>
          <marker id="cf-arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#1d4ed8" />
          </marker>
        </defs>

        <!-- Trust Zone 1: Cloudflare Edge PoP -->
        <rect x="218" y="14" width="380" height="222" rx="14" fill="#fff7ed" stroke="#f38020" stroke-width="1.7" stroke-dasharray="6 4" />
        <rect x="234" y="4" width="290" height="22" rx="11" fill="#f38020" />
        <text x="379" y="19" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">CLOUDFLARE EDGE PoP (${colo}) · &lt;0.1 ms</text>

        <!-- Trust Zone 2: Origin Cloud Run -->
        <rect x="668" y="14" width="278" height="222" rx="14" fill="#ecfdf5" stroke="#059669" stroke-width="1.6" stroke-dasharray="6 4" />
        <rect x="684" y="4" width="246" height="22" rx="11" fill="#059669" />
        <text x="807" y="19" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">SYDNEY CLOUD RUN · ZERO SDK</text>

        <!-- Column 1: Shopper / Bot / Scalper -->
        <rect x="14" y="38" width="150" height="198" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect x="14" y="38" width="150" height="40" rx="12" fill="#0f172a" />
        <rect x="14" y="66" width="150" height="12" fill="#0f172a" />
        <text x="89" y="57" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Visitor / Bot</text>
        <text x="89" y="72" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">300+ Global PoPs</text>

        <rect x="24" y="92" width="130" height="42" rx="8" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="89" y="110" text-anchor="middle" fill="#047857" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Clean AU Shopper</text>
        <text x="89" y="124" text-anchor="middle" fill="#475569" font-size="9.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">0 ms fast-path / cookie</text>

        <rect x="24" y="144" width="130" height="42" rx="8" fill="#fef2f2" stroke="#fecaca" />
        <text x="89" y="162" text-anchor="middle" fill="#b91c1c" font-size="10" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Scalper / Offshore</text>
        <text x="89" y="176" text-anchor="middle" fill="#b91c1c" font-size="9.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Blocked at PoP ($0 origin)</text>

        <rect x="24" y="196" width="130" height="28" rx="7" fill="#eff6ff" stroke="#bfdbfe" />
        <text x="89" y="214" text-anchor="middle" fill="#1d4ed8" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Googlebot · Verified</text>

        <!-- Column 2: Customer Cloudflare Worker -->
        <rect x="234" y="38" width="348" height="122" rx="11" fill="#ffffff" stroke="#ea580c" stroke-width="1.6" />
        <text x="248" y="59" fill="#0f172a" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Customer Worker (createCloudflareWorkerHandler)</text>
        <text x="248" y="79" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">1. Reads native request.cf (country, asn, bot category)</text>
        <text x="248" y="96" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">2. Verifies __Host-23pass_session locally (AES-256-GCM)</text>
        <text x="248" y="113" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">3. Strips forged X-23Pass-* &amp; strips session cookie</text>
        <text x="248" y="130" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">4. Injects trusted X-23Pass-* + X-23Pass-Origin-Secret</text>
        <text x="248" y="148" fill="#c2410c" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Pure Web Crypto · No nodejs_compat needed</text>

        <!-- Early Edge Block Callout inside Cloudflare PoP -->
        <rect x="234" y="172" width="348" height="50" rx="9" fill="#fef2f2" stroke="#fca5a5" stroke-width="1.3" />
        <text x="248" y="191" fill="#b91c1c" font-size="11" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Unverified / VPN / API Gate → Stopped at Edge PoP</text>
        <text x="248" y="209" fill="#7f1d1d" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">302 → ${authHost} or 401/403 JSON · Origin stays at 0</text>

        <!-- Column 3: Zero-SDK Origin -->
        <rect x="684" y="38" width="246" height="184" rx="11" fill="#ffffff" stroke="#059669" stroke-width="1.6" />
        <text x="698" y="60" fill="#0f172a" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Outback Supply Co. Origin</text>
        <text x="698" y="77" fill="#047857" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">0 @23pass/* packages installed</text>
        <text x="698" y="98" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Rejects direct *.run.app hits</text>
        <text x="698" y="114" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">  lacking X-23Pass-Origin-Secret</text>
        <text x="698" y="134" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Trusts edge identity headers:</text>
        <rect x="696" y="144" width="222" height="64" rx="8" fill="#f8fafc" stroke="#cbd5e1" />
        <text x="706" y="161" fill="#0f172a" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">X-23Pass-Verified: 1</text>
        <text x="706" y="176" fill="#0f172a" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">X-23Pass-Strength: strong</text>
        <text x="706" y="191" fill="#0f172a" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">X-23Pass-Decision: verified_cookie</text>
        <text x="706" y="203" fill="#64748b" font-size="9" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">+ Scales to zero when idle</text>

        <!-- Bottom Bar: 23Pass Control Plane (Async + Callback) -->
        <rect x="218" y="268" width="728" height="58" rx="11" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.5" />
        <text x="236" y="290" fill="#1e3a8a" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">23Pass Auth Control Plane (${authHost}) — Off the Hot Path</text>
        <text x="236" y="310" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• ctx.waitUntil() syncs signed policy &amp; ML-DSA-87 JWKS asynchronously   • One-time verify seals cookie at /__23pass/callback</text>

        <!-- Arrows -->
        <line x1="164" y1="92" x2="232" y2="92" stroke="#475569" stroke-width="2" marker-end="url(#cf-arr-slate)" />
        <text x="198" y="84" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">HTTPS</text>

        <line x1="232" y1="196" x2="166" y2="196" stroke="#dc2626" stroke-width="1.9" stroke-dasharray="4 3" marker-end="url(#cf-arr-red)" />
        <text x="199" y="189" text-anchor="middle" fill="#b91c1c" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">302/401/403</text>

        <line x1="582" y1="100" x2="682" y2="100" stroke="#059669" stroke-width="2.2" marker-end="url(#cf-arr-green)" />
        <text x="632" y="90" text-anchor="middle" fill="#047857" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Allowed</text>
        <text x="632" y="114" text-anchor="middle" fill="#047857" font-size="8.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">+Origin-Secret</text>

        <!-- Vertical async arrow Worker <-> 23Pass Control Plane -->
        <line x1="408" y1="222" x2="408" y2="266" stroke="#1d4ed8" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#cf-arr-blue)" marker-start="url(#cf-arr-blue)" />
        <rect x="420" y="238" width="224" height="19" rx="9" fill="#ffffff" stroke="#bfdbfe" />
        <text x="532" y="251" text-anchor="middle" fill="#1d4ed8" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">ctx.waitUntil() Policy + Callback Verify</text>

        <!-- Legend -->
        <g font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="10.5" fill="#475569">
          <line x1="20" y1="348" x2="44" y2="348" stroke="#059669" stroke-width="2.2" />
          <text x="50" y="352">Verified / AU Fast-Path → Forwarded with Origin Secret</text>

          <line x1="364" y1="348" x2="388" y2="348" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 3" />
          <text x="394" y="352">Blocked at Cloudflare PoP (0 origin hits)</text>

          <line x1="654" y1="348" x2="678" y2="348" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="4 3" />
          <text x="684" y="352">Async Policy &amp; JWKS Sync</text>
        </g>
      </svg>
    </div>

    <div class="osc-diagram-notes">
      <div class="osc-diagram-note">
        <strong>When to choose this track</strong>
        <span>Domains already on Cloudflare (or protecting scale-to-zero / e-commerce / legacy origins) where you want bots &amp; offshore traffic stopped before hitting your backend.</span>
      </div>
      <div class="osc-diagram-note">
        <strong>Why direct origin bypass is impossible</strong>
        <span>The origin checks <code>X-23Pass-Origin-Secret</code> on every request, rejecting anyone who tries to call the raw Cloud Run / origin IP directly.</span>
      </div>
      <div class="osc-diagram-note">
        <strong>Minimal onboarding surface</strong>
        <span>Deploy one ~25-line Cloudflare Worker calling <code>createCloudflareWorkerHandler()</code> from <code>@23pass/node/edge</code> and keep your origin 100% SDK-free.</span>
      </div>
    </div>
  </section>`;
}
