import { escapeHtml } from './layout.js';

export interface AuthdDiagramOptions {
  hostname: string;
  authOrigin: string;
  loopbackMs: number | null;
}

/**
 * Pure inline SVG onboarding architecture diagram for OpsDeck AU
 * (NGINX `auth_request` -> `23pass-authd` loopback sidecar -> zero-SDK upstream).
 * Zero `@23pass/*` dependencies, zero external scripts, strict-CSP safe.
 */
export function renderAuthdArchitectureDiagram(opts: AuthdDiagramOptions): string {
  const authHost = escapeHtml(opts.authOrigin.replace(/^https?:\/\//, ''));
  const appHost = escapeHtml(opts.hostname);
  const latencyLabel = opts.loopbackMs !== null ? `~${opts.loopbackMs.toFixed(1)} ms` : '~0.3 ms';

  return `
  <section class="ops-card ops-diagram-card" aria-labelledby="ops-arch-heading">
    <div class="ops-card-head">
      <div>
        <span class="ops-badge ops-badge-blue">DEVELOPER ONBOARDING · HOW THE SIDECAR WORKS</span>
        <h2 id="ops-arch-heading" style="margin-top:6px;">NGINX <code>auth_request</code> + <code>23pass-authd</code> Loopback Topology</h2>
        <p style="margin:4px 0 0;">Every request to <code>${appHost}</code> is pre-checked by NGINX against the local sidecar on <code>127.0.0.1:2323</code> before your unmodified app ever sees it.</p>
      </div>
      <a class="ops-btn ops-btn-sm ops-btn-outline" href="/setup">Copy NGINX / Traefik / Caddy Config →</a>
    </div>

    <div class="ops-diagram-wrap">
      <svg class="ops-diagram-svg" viewBox="0 0 960 356" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Architecture diagram showing a Browser or API client connecting over HTTPS to NGINX on port 8080 inside a shared pod, which sends an auth_request subrequest to the 23pass-authd sidecar on 127.0.0.1:2323. Verified requests are proxied with trusted X-23Pass headers and forged client headers stripped to the zero-SDK upstream app on 127.0.0.1:8081. Unverified requests receive a 302 redirect to auth.23pass.com and seal a local cookie at /__23pass/callback.">
        <defs>
          <marker id="authd-arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#475569" />
          </marker>
          <marker id="authd-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#059669" />
          </marker>
          <marker id="authd-arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#ea580c" />
          </marker>
          <marker id="authd-arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1.5 L8.5 5 L1 8.5 z" fill="#1d4ed8" />
          </marker>
        </defs>

        <!-- Shared Container / Pod Trust Boundary -->
        <rect x="220" y="14" width="510" height="304" rx="14" fill="#ffffff" stroke="#0b1120" stroke-width="1.6" stroke-dasharray="6 4" />
        <rect x="236" y="4" width="352" height="22" rx="11" fill="#0b1120" />
        <text x="412" y="19" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">SINGLE POD / VM / CONTAINER · SHARED LOOPBACK (127.0.0.1)</text>

        <!-- Column 1: Browser / API Client -->
        <rect x="14" y="54" width="154" height="206" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect x="14" y="54" width="154" height="40" rx="12" fill="#0b1120" />
        <rect x="14" y="82" width="154" height="12" fill="#0b1120" />
        <text x="91" y="73" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Engineer / API</text>
        <text x="91" y="88" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Browser · curl · CI</text>

        <rect x="24" y="108" width="134" height="44" rx="8" fill="#f8fafc" stroke="#cbd5e1" />
        <text x="91" y="126" text-anchor="middle" fill="#0f172a" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Cookie / Token</text>
        <text x="91" y="141" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">__Host-23pass_session</text>

        <rect x="24" y="164" width="134" height="46" rx="8" fill="#fef2f2" stroke="#fecaca" />
        <text x="91" y="182" text-anchor="middle" fill="#b91c1c" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Spoofed X-23Pass-*?</text>
        <text x="91" y="197" text-anchor="middle" fill="#b91c1c" font-size="9.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Always stripped by NGINX</text>

        <rect x="24" y="220" width="134" height="28" rx="7" fill="#fff7ed" stroke="#fed7aa" />
        <text x="91" y="238" text-anchor="middle" fill="#c2410c" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">/__23pass/callback</text>

        <!-- Pod Node 1: NGINX Reverse Proxy -->
        <rect x="238" y="48" width="196" height="128" rx="11" fill="#f8fafc" stroke="#1d4ed8" stroke-width="1.6" />
        <text x="252" y="69" fill="#0b1120" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">NGINX Proxy (:8080)</text>
        <text x="252" y="88" fill="#1d4ed8" font-size="10" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">auth_request /_23pass_auth</text>
        <text x="252" y="107" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Pins trusted Host &amp; IP</text>
        <text x="252" y="124" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Overwrites all X-23Pass-*</text>
        <text x="252" y="141" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Maps 401 → 302 verify</text>
        <text x="252" y="158" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Routes callback to sidecar</text>

        <!-- Pod Node 2: 23pass-authd Sidecar -->
        <rect x="238" y="218" width="232" height="86" rx="11" fill="#fff7ed" stroke="#ea580c" stroke-width="1.6" />
        <text x="252" y="239" fill="#9a3412" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">23pass-authd (127.0.0.1:2323)</text>
        <text x="252" y="257" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Offline AES-256-GCM + ML-DSA-87</text>
        <text x="252" y="274" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• AU geo/VPN &amp; Lite/Std/Strong rules</text>
        <text x="252" y="291" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Returns 200 + headers, or 401/403</text>

        <!-- Pod Node 3: Zero-SDK Upstream App -->
        <rect x="498" y="48" width="214" height="150" rx="11" fill="#ecfdf5" stroke="#059669" stroke-width="1.6" />
        <rect x="512" y="58" width="128" height="19" rx="9.5" fill="#059669" />
        <text x="576" y="71" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">ZERO 23PASS SDK / KEYS</text>
        <text x="512" y="96" fill="#0b1120" font-size="12.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Unmodified Upstream</text>
        <text x="512" y="112" fill="#475569" font-size="10.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">127.0.0.1:8081</text>
        <text x="512" y="131" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Grafana · Jenkins · pgAdmin ·</text>
        <text x="512" y="146" fill="#334155" font-size="10.5" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">SSH Bastion · Python / Go / Java</text>
        <rect x="510" y="156" width="190" height="32" rx="7" fill="#ffffff" stroke="#a7f3d0" />
        <text x="605" y="170" text-anchor="middle" fill="#047857" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Reads X-23Pass-Verified</text>
        <text x="605" y="182" text-anchor="middle" fill="#047857" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Strength · User-Id · Country</text>

        <!-- Column 3: 23Pass Auth -->
        <rect x="772" y="54" width="174" height="250" rx="12" fill="#fff7ed" stroke="#ea580c" stroke-width="1.6" />
        <rect x="772" y="54" width="174" height="40" rx="12" fill="#ea580c" />
        <rect x="772" y="82" width="174" height="12" fill="#ea580c" />
        <text x="859" y="73" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">23Pass Auth</text>
        <text x="859" y="88" text-anchor="middle" fill="#ffedd5" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${authHost}</text>

        <text x="786" y="116" fill="#334155" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">One-Time Challenge</text>
        <text x="786" y="133" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• 1-Tap Passkey / SMS</text>
        <text x="786" y="149" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• Ephemeral AU Photo ID</text>
        <text x="786" y="165" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">• APRA Bank 3FA / HWK</text>

        <line x1="786" y1="184" x2="932" y2="184" stroke="#fed7aa" />
        <text x="786" y="204" fill="#334155" font-size="10.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Background Sync</text>
        <text x="786" y="221" fill="#475569" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">GET /api/v1/policy</text>
        <text x="786" y="238" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">ML-DSA-87 JWKS keys</text>
        <text x="786" y="255" fill="#475569" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">60s ETag polling</text>
        <text x="786" y="286" fill="#9a3412" font-size="9.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">Never in hot-path latency</text>

        <!-- Arrows: Client <-> NGINX -->
        <line x1="168" y1="92" x2="236" y2="92" stroke="#475569" stroke-width="1.9" marker-end="url(#authd-arr-slate)" />
        <text x="202" y="85" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">HTTPS</text>

        <line x1="236" y1="138" x2="170" y2="138" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#authd-arr-orange)" />
        <text x="203" y="131" text-anchor="middle" fill="#c2410c" font-size="9" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">302 / 403</text>

        <!-- Arrows: NGINX <-> Sidecar -->
        <line x1="296" y1="176" x2="296" y2="216" stroke="#1d4ed8" stroke-width="1.9" marker-end="url(#authd-arr-blue)" />
        <text x="288" y="200" text-anchor="end" fill="#1d4ed8" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">① ${latencyLabel}</text>

        <line x1="382" y1="216" x2="382" y2="178" stroke="#059669" stroke-width="1.9" marker-end="url(#authd-arr-green)" />
        <text x="390" y="200" text-anchor="start" fill="#059669" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">② 200 / 401</text>

        <!-- Arrow: NGINX -> Upstream -->
        <line x1="434" y1="112" x2="496" y2="112" stroke="#059669" stroke-width="2" marker-end="url(#authd-arr-green)" />
        <text x="465" y="104" text-anchor="middle" fill="#059669" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">③ Proxy</text>
        <text x="465" y="126" text-anchor="middle" fill="#047857" font-size="8.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">X-23Pass-*</text>

        <!-- Arrows: Sidecar <-> 23Pass Auth (cleanly routed underneath Upstream) -->
        <line x1="470" y1="246" x2="770" y2="246" stroke="#1d4ed8" stroke-width="1.7" stroke-dasharray="4 3" marker-end="url(#authd-arr-blue)" marker-start="url(#authd-arr-blue)" />
        <rect x="556" y="235" width="136" height="19" rx="9" fill="#eff6ff" stroke="#bfdbfe" />
        <text x="624" y="248" text-anchor="middle" fill="#1d4ed8" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">60s Policy + JWKS Sync</text>

        <line x1="470" y1="284" x2="770" y2="284" stroke="#ea580c" stroke-width="1.8" marker-end="url(#authd-arr-orange)" marker-start="url(#authd-arr-orange)" />
        <rect x="546" y="273" width="156" height="19" rx="9" fill="#fff7ed" stroke="#fed7aa" />
        <text x="624" y="286" text-anchor="middle" fill="#c2410c" font-size="9.5" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">One-Time Verify &amp; Seal</text>

        <!-- Legend Bar -->
        <g font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="10.5" fill="#475569">
          <line x1="20" y1="340" x2="44" y2="340" stroke="#059669" stroke-width="2.2" />
          <text x="50" y="344">Verified / AU Fast-Path (upstream gets trusted headers)</text>

          <line x1="358" y1="340" x2="382" y2="340" stroke="#1d4ed8" stroke-width="2" />
          <text x="388" y="344">Loopback auth_request &amp; 60s Policy Sync</text>

          <line x1="640" y1="340" x2="664" y2="340" stroke="#ea580c" stroke-width="2" stroke-dasharray="4 3" />
          <text x="670" y="344">Unverified Challenge → 23Pass Verify</text>
        </g>
      </svg>
    </div>

    <div class="ops-diagram-notes">
      <div class="ops-diagram-note">
        <strong>When to choose this track</strong>
        <span>Self-hosted off-the-shelf tools (Grafana, Jenkins, pgAdmin, Metabase) or polyglot backends (Python, Go, Java, Ruby) where you cannot add a Node SDK.</span>
      </div>
      <div class="ops-diagram-note">
        <strong>Why spoofed headers fail</strong>
        <span>NGINX always overwrites every <code>X-23Pass-*</code> header with values from the <code>auth_request</code> subrequest before proxying upstream.</span>
      </div>
      <div class="ops-diagram-note">
        <strong>Minimal onboarding surface</strong>
        <span>Start <code>23pass-authd</code> next to NGINX / Traefik / Caddy / Envoy, paste the ~12-line proxy block from <a href="/setup">/setup</a>, and ship.</span>
      </div>
    </div>
  </section>`;
}
