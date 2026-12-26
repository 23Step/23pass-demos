import {
  RECOMMENDED_AUTHD_BYPASS_PATHS,
  RECOMMENDED_AUTHD_ROUTES,
  type DemoAuthdConfig,
  type ProxyIdentityContext,
} from '../config.js';
import {
  BASTION_TARGETS,
  GRAFANA_ALERTS,
  GRAFANA_NODES,
  PGADMIN_PRESET_QUERIES,
  SECRET_ROTATION_ITEMS,
  type JenkinsJob,
} from '../devops-data.js';
import { buildProxyConfigSnippets } from '../proxy-configs.js';
import { escapeHtml, maskBreakGlassCode, maskUserId, type SidecarHealthSummary } from './layout.js';
import { renderAuthdArchitectureDiagram } from './diagrams.js';

export interface BastionCertEntry {
  id: string;
  target: string;
  issuedAt: string;
  expiresAt: string;
  principal: string;
  strength: string;
  lane: string;
  hardwareKey: boolean;
  breakGlassCode: string;
  fingerprint: string;
}

export interface PageContext {
  config: DemoAuthdConfig;
  proxyIdentity: ProxyIdentityContext;
  sidecarHealth: SidecarHealthSummary;
}

function renderProxyProofBanner(
  proxyIdentity: ProxyIdentityContext,
  sidecarStandby: boolean,
  routeExpectation: string,
): string {
  const decision = proxyIdentity.decision;
  const tone = sidecarStandby
    ? 'amber'
    : proxyIdentity.verified
      ? 'green'
      : decision === 'domestic_fastpath'
        ? 'blue'
        : 'amber';
  const headline = sidecarStandby
    ? 'Sidecar Standby — Awaiting 23Pass Keys'
    : proxyIdentity.verified
      ? `Unlocked by NGINX + 23pass-authd (${decision === 'verified_token' ? 'X-23Pass-Token' : 'AES-256-GCM Cookie'})`
      : decision === 'domestic_fastpath'
        ? 'Unlocked by NGINX + 23pass-authd (AU Domestic Fast-Path)'
        : 'Proxy Header Telemetry';

  return `<div class="ops-card" style="margin-bottom:20px;border-left:4px solid var(--${tone});">
    <div class="ops-card-head" style="margin-bottom:8px;">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <span class="ops-badge ops-badge-${tone}">${escapeHtml(headline)}</span>
        <span class="ops-badge ops-badge-slate">Zero 23Pass SDK in Upstream</span>
      </div>
      <code style="font-size:12px;color:var(--muted);">${escapeHtml(routeExpectation)}</code>
    </div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);">
      <span><code>X-23Pass-Decision</code>: <strong style="color:var(--ink);">${escapeHtml(decision)}</strong></span>
      <span><code>X-23Pass-Verified</code>: <strong style="color:var(--ink);">${proxyIdentity.verified ? '1' : '0'}</strong></span>
      <span><code>X-23Pass-Country</code>: <strong style="color:var(--ink);">${escapeHtml(proxyIdentity.country)}</strong></span>
      <span><code>X-23Pass-Strength</code>: <strong style="color:var(--ink);">${escapeHtml(proxyIdentity.strength || 'none')}</strong></span>
      <span><code>X-23Pass-User-Id</code>: <strong style="color:var(--ink);">${escapeHtml(maskUserId(proxyIdentity.userId))}</strong></span>
      <span><code>X-23Pass-Route</code>: <strong style="color:var(--ink);">${escapeHtml(proxyIdentity.route)}</strong></span>
    </div>
  </div>`;
}

export function renderHomePage(ctx: PageContext): string {
  const { config, proxyIdentity, sidecarHealth } = ctx;
  const sidecarStatusBadge = sidecarHealth.standby
    ? '<span class="ops-badge ops-badge-amber">Standby · Keys Pending</span>'
    : sidecarHealth.reachable && sidecarHealth.policySynced
      ? `<span class="ops-badge ops-badge-green">Live · Policy Synced${sidecarHealth.loopbackMs !== null ? ` (${sidecarHealth.loopbackMs.toFixed(1)} ms)` : ''}</span>`
      : sidecarHealth.reachable
        ? '<span class="ops-badge ops-badge-amber">Reachable · Syncing</span>'
        : '<span class="ops-badge ops-badge-red">Unreachable</span>';

  return `
  <section class="ops-hero">
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
      <span class="ops-pill ops-pill-accent">Zero-Code Proxy Sidecar Demo</span>
      <span class="ops-pill ops-pill-green">Live NGINX auth_request + 23pass-authd</span>
      <span class="ops-pill">0 23Pass Packages in Upstream App</span>
    </div>
    <h1>Protect Grafana, Jenkins, pgAdmin &amp; Legacy Tools with Zero App Code</h1>
    <p>
      <strong>OpsDeck AU</strong> (<code>${escapeHtml(config.hostname)}</code>) is an unmodified self-hosted DevOps suite running behind a real <strong>NGINX</strong> reverse proxy paired with the <strong><code>23pass-authd</code></strong> loopback sidecar. This upstream application imports <strong>zero</strong> 23Pass SDKs and holds <strong>zero</strong> 23Pass secrets — it simply trusts the <code>X-23Pass-*</code> headers injected by NGINX after every <code>auth_request</code> check.
    </p>
    <div class="ops-hero-actions">
      <a class="ops-btn ops-btn-primary" href="/grafana/cluster">Launch Grafana (AU Fast-Path)</a>
      <a class="ops-btn ops-btn-ghost" href="/pgadmin/console">Launch pgAdmin (Standard 3FA)</a>
      <a class="ops-btn ops-btn-ghost" href="/inspector">Test Header Spoof Stripping</a>
      <a class="ops-btn ops-btn-ghost" href="/setup">NGINX / Traefik / Caddy / Envoy Configs</a>
    </div>

    <div class="ops-flow" aria-label="Live request architecture">
      <div class="ops-flow-node">
        <div class="ops-flow-step">Hop 1 · Public Ingress</div>
        <div class="ops-flow-title">NGINX Reverse Proxy (:8080)</div>
        <div class="ops-flow-desc">Receives browser &amp; API traffic. Routes <code>/__23pass/callback</code> directly to <code>23pass-authd</code> and runs <code>auth_request /_23pass_auth</code> on every other path.</div>
      </div>
      <div class="ops-flow-node">
        <div class="ops-flow-step">Hop 2 · Loopback (~0.3 ms)</div>
        <div class="ops-flow-title">23pass-authd Sidecar (127.0.0.1:2323)</div>
        <div class="ops-flow-desc">Verifies AES-256-GCM cookies &amp; <code>X-23Pass-Token</code> offline, enforces AU geo/VPN &amp; strength tiers, and strips spoofed client <code>X-23Pass-*</code> headers.</div>
      </div>
      <div class="ops-flow-node">
        <div class="ops-flow-step">Hop 3 · Unmodified Upstream</div>
        <div class="ops-flow-title">OpsDeck DevOps Suite (127.0.0.1:8081)</div>
        <div class="ops-flow-desc">Zero <code>@23pass/node</code>, zero keys. Reads trusted <code>X-23Pass-Verified</code>, <code>X-23Pass-User-Id</code>, and <code>X-23Pass-Strength</code> headers injected by NGINX.</div>
      </div>
      <div class="ops-flow-node">
        <div class="ops-flow-step">Hop 4 · One-Time Verify</div>
        <div class="ops-flow-title">23Pass Auth (${escapeHtml(config.authOrigin.replace(/^https?:\/\//, ''))})</div>
        <div class="ops-flow-desc">Only invoked when a visitor is unverified, overseas, on an AU VPN, or stepping up to Lite / Standard / Strong 3FA. Sealed locally at <code>/__23pass/callback</code>.</div>
      </div>
    </div>
  </section>

  ${renderAuthdArchitectureDiagram({
    hostname: config.hostname,
    authOrigin: config.authOrigin,
    loopbackMs: sidecarHealth.loopbackMs,
  })}

  <section class="ops-grid ops-grid-4" style="margin-bottom:22px;">
    <div class="ops-card">
      <div class="ops-card-head">
        <h3>1. Grafana Telemetry</h3>
        <span class="ops-badge ops-badge-blue">foreign_only</span>
      </div>
      <p>Sydney cluster dashboards &amp; Prometheus alerts. Clean AU engineers enter with 0 friction; offshore/VPN traffic gets a 302 redirect from NGINX.</p>
      <div style="margin-top:12px;">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/grafana/cluster">Open <code>/grafana/cluster</code> →</a>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h3>2. Jenkins CI/CD</h3>
        <span class="ops-badge ops-badge-amber">all_traffic · lite</span>
      </div>
      <p>Build pipelines &amp; release triggers. Requires Lite AU verification (SMS or 1-Tap Passkey) on every request — even from clean Australian IPs.</p>
      <div style="margin-top:12px;">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/jenkins/pipelines">Open <code>/jenkins/pipelines</code> →</a>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h3>3. pgAdmin SQL Console</h3>
        <span class="ops-badge ops-badge-orange">all_traffic · standard</span>
      </div>
      <p>Read-replica SQL workbench protected at NGINX with Standard AU identity. Bulk exports on <code>/api/pgadmin/sql-export</code> enforce hard <code>403</code>.</p>
      <div style="margin-top:12px;">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/pgadmin/console">Open <code>/pgadmin/console</code> →</a>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h3>4. SSH Bastion &amp; Vault</h3>
        <span class="ops-badge ops-badge-green">all_traffic · strong</span>
      </div>
      <p>Ephemeral production SSH cert minting &amp; secret rotation gated at Strong 3-Factor (Photo ID + AU Bank + Passkey) or Admin Break-Glass pass.</p>
      <div style="margin-top:12px;">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/bastion/access">Open <code>/bastion/access</code> →</a>
      </div>
    </div>
  </section>

  <section class="ops-grid ops-grid-2" style="margin-bottom:22px;">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Live Sidecar &amp; Upstream Isolation Proof</h2>
        ${sidecarStatusBadge}
      </div>
      <div class="ops-table-wrap">
        <table class="ops-table">
          <tbody>
            <tr><td>Proxy Layer</td><td><code>${escapeHtml(proxyIdentity.proxyEngine)}</code></td></tr>
            <tr><td>Sidecar Loopback</td><td><code>127.0.0.1:2323</code> (${sidecarHealth.loopbackMs !== null ? `${sidecarHealth.loopbackMs.toFixed(2)} ms RTT` : escapeHtml(sidecarHealth.standby ? 'standby' : 'checking')})</td></tr>
            <tr><td>Upstream App Dependencies</td><td><code>hono</code>, <code>@hono/node-server</code> (<strong>0 <code>@23pass/*</code> packages</strong>)</td></tr>
            <tr><td>Upstream 23Pass Secrets in Env</td><td><strong>None</strong> (stripped via <code>env -u PASS23_SITE_KEY -u PASS23_SECRET_KEY</code>)</td></tr>
            <tr><td>Current <code>X-23Pass-Decision</code></td><td><code>${escapeHtml(proxyIdentity.decision)}</code></td></tr>
            <tr><td>Current <code>X-23Pass-Country</code></td><td><code>${escapeHtml(proxyIdentity.country)}</code></td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Compare All 6 Live 23Pass Demos</h2>
        <span class="ops-badge ops-badge-indigo">Every Integration Pattern</span>
      </div>
      <div class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr><th>Demo</th><th>Pattern</th><th>Live Site</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Banking SDK</strong></td><td><code>@23pass/node</code> + Action Guard + Verify + Vault</td><td><a href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer">Open ↗</a></td></tr>
            <tr><td><strong>NGINX Sidecar</strong> (Here)</td><td><code>23pass-authd</code> + NGINX <code>auth_request</code> (0 app SDK)</td><td><code>${escapeHtml(config.hostname)}</code></td></tr>
            <tr><td><strong>Cloudflare Edge</strong></td><td><code>@23pass/edge</code> Worker Route Guard (0 origin SDK)</td><td><a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Open ↗</a></td></tr>
            <tr><td><strong>Enterprise SSO</strong></td><td>23Pass Login &amp; IdP 3FA (Entra EAM, Okta, Tailscale)</td><td><a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Open ↗</a></td></tr>
            <tr><td><strong>Login Edge</strong></td><td>Stateless Edge OIDC PKCE <code>S256</code> on Workers</td><td><a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Open ↗</a></td></tr>
            <tr><td><strong>OIDC Playground</strong></td><td>Interactive OIDC 1.0 Debugger &amp; RS256 JWKS Verifier</td><td><a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">Open ↗</a></td></tr>
          </tbody>
        </table>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/inspector">Header &amp; Spoof Inspector →</a>
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/api-lab">API &amp; X-23Pass-Token Lab →</a>
      </div>
    </div>
  </section>

  <section class="ops-card">
    <div class="ops-card-head">
      <h2>Protected Route Matrix Enforced at NGINX</h2>
      <span class="ops-badge ops-badge-slate">Synced live via 23pass-authd ETag polling</span>
    </div>
    <div class="ops-table-wrap">
      <table class="ops-table">
        <thead>
          <tr><th>Tool / Endpoint</th><th>Pattern</th><th>Methods</th><th>Gate Policy</th><th>Min Strength</th><th>Unauth Action</th></tr>
        </thead>
        <tbody>
          ${RECOMMENDED_AUTHD_ROUTES.map(
            (r) => `<tr>
              <td><strong>${escapeHtml(r.toolLabel)}</strong></td>
              <td><code>${escapeHtml(r.pattern)}</code></td>
              <td><code>${escapeHtml(r.methods.length ? r.methods.join(', ') : 'ALL')}</code></td>
              <td><span class="ops-badge ops-badge-${r.gate_policy === 'foreign_only' ? 'blue' : 'orange'}">${escapeHtml(r.gate_policy)}</span></td>
              <td><code>${escapeHtml(r.min_identity_strength ?? 'any')}</code></td>
              <td><code>${escapeHtml(r.unauth_action)}</code></td>
            </tr>`,
          ).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

export function renderGrafanaPage(ctx: PageContext): string {
  const totalRps = GRAFANA_NODES.reduce((sum, n) => sum + n.rps, 0);
  const avgAuthdMs =
    GRAFANA_NODES.reduce((sum, n) => sum + n.authdLoopbackMs, 0) / GRAFANA_NODES.length;

  return `
  ${renderProxyProofBanner(ctx.proxyIdentity, ctx.config.sidecarStandby, 'GET /grafana/* · foreign_only · redirect')}

  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">Grafana · Sydney Infrastructure &amp; Ingress Telemetry</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Simulated self-hosted Grafana behind NGINX <code>auth_request</code>. Notice <code>GF_AUTH_PROXY_HEADER_NAME=X-23Pass-User-Id</code> maps verified Australians straight into Grafana sessions without modifying Grafana.
      </p>
    </div>
    <span class="ops-badge ops-badge-blue">AU Fast-Path · Offshore/VPN Challenged</span>
  </div>

  <section class="ops-grid ops-grid-4" style="margin-bottom:18px;">
    <div class="ops-card">
      <div class="ops-metric-val">${totalRps.toLocaleString('en-AU')}</div>
      <div class="ops-metric-lbl">Aggregate Ingress RPS (Sydney + Melbourne)</div>
    </div>
    <div class="ops-card">
      <div class="ops-metric-val">${avgAuthdMs.toFixed(2)} ms</div>
      <div class="ops-metric-lbl">Median <code>23pass-authd</code> Loopback Check</div>
    </div>
    <div class="ops-card">
      <div class="ops-metric-val">99.99%</div>
      <div class="ops-metric-lbl">30-Day Ingress Availability</div>
    </div>
    <div class="ops-card">
      <div class="ops-metric-val">412</div>
      <div class="ops-metric-lbl">Offshore Probes Stopped at NGINX (24h)</div>
    </div>
  </section>

  <section class="ops-card" style="margin-bottom:18px;">
    <div class="ops-card-head">
      <h2>Cluster Node Health</h2>
      <span class="ops-badge ops-badge-green">4 / 4 Nodes Healthy</span>
    </div>
    <div class="ops-table-wrap">
      <table class="ops-table">
        <thead>
          <tr><th>Node ID</th><th>Region</th><th>Role</th><th>CPU</th><th>Memory</th><th>RPS</th><th>p99</th><th>authd Loopback</th></tr>
        </thead>
        <tbody>
          ${GRAFANA_NODES.map(
            (n) => `<tr>
              <td><code>${escapeHtml(n.id)}</code></td>
              <td>${escapeHtml(n.region)}</td>
              <td>${escapeHtml(n.role)}</td>
              <td>${n.cpuPct}%<div class="ops-bar"><span style="width:${n.cpuPct}%;"></span></div></td>
              <td>${n.memPct}%<div class="ops-bar"><span style="width:${n.memPct}%;background:var(--indigo);"></span></div></td>
              <td><code>${n.rps}</code></td>
              <td><code>${n.p99Ms} ms</code></td>
              <td><span class="ops-badge ops-badge-green">${n.authdLoopbackMs.toFixed(2)} ms</span></td>
            </tr>`,
          ).join('')}
        </tbody>
      </table>
    </div>
  </section>

  <section class="ops-card">
    <div class="ops-card-head">
      <h2>Prometheus Alert Rules</h2>
      <span class="ops-badge ops-badge-amber">1 Active Security Alert</span>
    </div>
    <div class="ops-table-wrap">
      <table class="ops-table">
        <thead>
          <tr><th>Alert ID</th><th>Rule</th><th>Target</th><th>State</th><th>Summary</th></tr>
        </thead>
        <tbody>
          ${GRAFANA_ALERTS.map(
            (a) => `<tr>
              <td><code>${escapeHtml(a.id)}</code></td>
              <td><strong>${escapeHtml(a.rule)}</strong></td>
              <td><code>${escapeHtml(a.target)}</code></td>
              <td><span class="ops-badge ops-badge-${a.state === 'firing' ? 'amber' : 'green'}">${escapeHtml(a.state)}</span></td>
              <td>${escapeHtml(a.summary)}</td>
            </tr>`,
          ).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

export function renderJenkinsPage(ctx: PageContext, jobs: readonly JenkinsJob[]): string {
  return `
  ${renderProxyProofBanner(ctx.proxyIdentity, ctx.config.sidecarStandby, 'GET /jenkins/* · all_traffic · lite (POST /api/jenkins/* requires standard)')}

  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">Jenkins · Self-Hosted CI/CD Pipelines</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Read-only pipeline status requires <strong>Lite</strong> AU verification (SMS or Passkey) via NGINX. Triggering a live build posts to <code>POST /api/jenkins/trigger</code>, which steps up to <strong>Standard</strong> identity at the reverse proxy and stamps the build audit log with <code>X-23Pass-User-Id</code>.
      </p>
    </div>
    <span class="ops-badge ops-badge-amber">All Traffic · Lite Read / Standard Trigger</span>
  </div>

  <section class="ops-card" style="margin-bottom:18px;">
    <div class="ops-card-head">
      <h2>Active Build Pipelines</h2>
      <span class="ops-badge ops-badge-slate">Session-Isolated Demo Queue</span>
    </div>
    <div class="ops-table-wrap">
      <table class="ops-table">
        <thead>
          <tr><th>Pipeline</th><th>Branch</th><th>Env</th><th>Last Build</th><th>Status</th><th>Triggered By (Proxy Header)</th><th>Action</th></tr>
        </thead>
        <tbody id="jenkins-jobs-body">
          ${jobs
            .map(
              (job) => `<tr>
                <td><strong>${escapeHtml(job.name)}</strong></td>
                <td><code>${escapeHtml(job.branch)}</code></td>
                <td><span class="ops-badge ops-badge-${job.environment === 'production' ? 'orange' : 'blue'}">${escapeHtml(job.environment)}</span></td>
                <td><code>#${job.lastBuildNumber}</code></td>
                <td><span class="ops-badge ops-badge-${job.status === 'SUCCESS' ? 'green' : job.status === 'RUNNING' ? 'blue' : 'amber'}">${escapeHtml(job.status)}</span></td>
                <td><code>${escapeHtml(job.triggeredBy)}</code> <span style="color:var(--muted);font-size:11.5px;">(${escapeHtml(job.updatedAt)})</span></td>
                <td><button type="button" class="ops-btn ops-btn-sm ops-btn-primary js-trigger-build" data-job-id="${escapeHtml(job.id)}">Trigger Build</button></td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
    <div id="jenkins-trigger-result"></div>
  </section>`;
}

export function renderJenkinsScript(): string {
  return `<script>
    (function () {
      var out = document.getElementById('jenkins-trigger-result');
      function esc(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      document.querySelectorAll('.js-trigger-build').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var jobId = btn.getAttribute('data-job-id');
          btn.disabled = true;
          btn.textContent = 'Triggering...';
          fetch('/api/jenkins/trigger', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ jobId: jobId })
          })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
              if (res.status >= 200 && res.status < 300) {
                var buildNum = res.data && res.data.build ? res.data.build.lastBuildNumber : '';
                var headers = (res.data && res.data.proxy_headers) || {};
                out.innerHTML = '<div class="ops-out ops-out-ok"><strong>HTTP ' + Number(res.status) + ' · Build #' + esc(buildNum) + ' queued!</strong> Stamped upstream from proxy header <code>X-23Pass-User-Id: ' + esc(headers['X-23Pass-User-Id'] || '(unverified)') + '</code> (<code>X-23Pass-Strength: ' + esc(headers['X-23Pass-Strength'] || 'none') + '</code>). Refreshing table...</div>';
                setTimeout(function () { window.location.reload(); }, 900);
              } else {
                out.innerHTML = '<div class="ops-out ops-out-warn"><strong>Blocked at NGINX + 23pass-authd (HTTP ' + Number(res.status) + '):</strong> <code>' + esc((res.data && res.data.error) || '23pass_verification_required') + '</code> — Standard identity is required for <code>POST /api/jenkins/trigger</code>. Visit <a href="/pgadmin/console">/pgadmin/console</a> to step up to Standard, then retry.</div>';
                btn.disabled = false;
                btn.textContent = 'Trigger Build';
              }
            })
            .catch(function (err) {
              out.innerHTML = '<div class="ops-out ops-out-err">Request failed: ' + esc(err) + '</div>';
              btn.disabled = false;
              btn.textContent = 'Trigger Build';
            });
        });
      });
    })();
  </script>`;
}

export function renderPgAdminPage(ctx: PageContext): string {
  return `
  ${renderProxyProofBanner(ctx.proxyIdentity, ctx.config.sidecarStandby, 'GET/POST /pgadmin/* · all_traffic · standard · auto')}

  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">pgAdmin 4 · Production Read-Replica SQL Console</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Protected externally at NGINX with <strong>Standard</strong> Australian identity (Photo ID, AU bank check, or returning Passkey). Upstream SQL routes read <code>X-23Pass-User-Id</code> &amp; <code>X-23Pass-Strength</code> directly from reverse-proxy headers.
      </p>
    </div>
    <span class="ops-badge ops-badge-orange">All Traffic · Standard Identity</span>
  </div>

  <section class="ops-grid ops-grid-2">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Read-Only Preset Query Runner</h2>
        <span class="ops-badge ops-badge-indigo">POST /api/pgadmin/query</span>
      </div>
      <div class="ops-field">
        <label for="pg-query-select">Select audited read-only query</label>
        <select id="pg-query-select" class="ops-select">
          ${PGADMIN_PRESET_QUERIES.map(
            (q) => `<option value="${escapeHtml(q.id)}">${escapeHtml(q.title)} (${escapeHtml(q.database)})</option>`,
          ).join('')}
        </select>
      </div>
      <div class="ops-field">
        <label>SQL Preview</label>
        <pre id="pg-sql-preview"><code>${escapeHtml(PGADMIN_PRESET_QUERIES[0]!.sql)}</code></pre>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="ops-btn ops-btn-primary" id="pg-run-btn">Run Query via NGINX</button>
        <button type="button" class="ops-btn ops-btn-danger" id="pg-export-btn">Test Bulk Export (block_403)</button>
      </div>
      <div id="pg-query-status"></div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Query Output &amp; Proxy Audit Trail</h2>
        <span class="ops-badge ops-badge-slate">Zero SDK Upstream</span>
      </div>
      <div id="pg-query-output">
        <p>Run a preset query to inspect the returned rows alongside the exact <code>X-23Pass-*</code> headers delivered by NGINX to the pgAdmin backend.</p>
      </div>
    </div>
  </section>`;
}

export function renderPgAdminScript(): string {
  const sqlMap: Record<string, string> = {};
  for (const q of PGADMIN_PRESET_QUERIES) {
    sqlMap[q.id] = q.sql;
  }
  const safeSqlMapJson = JSON.stringify(sqlMap)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<script>
    (function () {
      var sqlMap = ${safeSqlMapJson};
      var sel = document.getElementById('pg-query-select');
      var preview = document.getElementById('pg-sql-preview');
      var runBtn = document.getElementById('pg-run-btn');
      var exportBtn = document.getElementById('pg-export-btn');
      var statusEl = document.getElementById('pg-query-status');
      var outEl = document.getElementById('pg-query-output');

      function esc(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      if (sel && preview) {
        sel.addEventListener('change', function () {
          preview.innerHTML = '<code>' + esc(sqlMap[sel.value] || '') + '</code>';
        });
      }

      if (runBtn) {
        runBtn.addEventListener('click', function () {
          runBtn.disabled = true;
          runBtn.textContent = 'Executing...';
          fetch('/api/pgadmin/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ queryId: sel.value })
          })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
              runBtn.disabled = false;
              runBtn.textContent = 'Run Query via NGINX';
              if (res.status >= 200 && res.status < 300) {
                statusEl.innerHTML = '<div class="ops-out ops-out-ok"><strong>HTTP ' + res.status + ' OK</strong> · Executed on <code>' + esc(res.data.database) + '</code> in ' + esc(res.data.elapsed_ms) + ' ms.</div>';
                var head = res.data.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('');
                var rows = res.data.rows.map(function (row) {
                  return '<tr>' + row.map(function (cell) { return '<td><code>' + esc(cell) + '</code></td>'; }).join('') + '</tr>';
                }).join('');
                outEl.innerHTML = '<div class="ops-table-wrap"><table class="ops-table"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
                  '<div style="margin-top:12px;"><pre><code>' + esc(JSON.stringify(res.data.proxy_headers, null, 2)) + '</code></pre></div>';
              } else {
                statusEl.innerHTML = '<div class="ops-out ops-out-err"><strong>Blocked at NGINX (HTTP ' + res.status + '):</strong> ' + esc(JSON.stringify(res.data)) + '</div>';
              }
            })
            .catch(function (err) {
              runBtn.disabled = false;
              runBtn.textContent = 'Run Query via NGINX';
              statusEl.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
            });
        });
      }

      if (exportBtn) {
        exportBtn.addEventListener('click', function () {
          exportBtn.disabled = true;
          fetch('/api/pgadmin/sql-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ table: 'customer_pii_dump', format: 'csv' })
          })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
              exportBtn.disabled = false;
              var cls = res.status === 200 ? 'ops-out-ok' : 'ops-out-err';
              statusEl.innerHTML = '<div class="ops-out ' + cls + '"><strong>POST /api/pgadmin/sql-export → HTTP ' + res.status + '</strong><br/><code>' + esc(JSON.stringify(res.data)) + '</code></div>';
            })
            .catch(function (err) {
              exportBtn.disabled = false;
              statusEl.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
            });
        });
      }
    })();
  </script>`;
}

export function renderBastionPage(
  ctx: PageContext,
  certs: readonly BastionCertEntry[],
): string {
  return `
  ${renderProxyProofBanner(ctx.proxyIdentity, ctx.config.sidecarStandby, 'ALL /bastion/* · all_traffic · strong (Photo ID + AU Bank + Passkey)')}

  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">SSH Bastion &amp; Production Secrets Vault</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Highest-assurance proxy tier: <strong>Strong 3-Factor</strong> (Photo ID + AU Bank + Passkey/SMS) or an Owner/Admin <strong>1-Time Break-Glass Pass</strong> (<code>X-23Pass-Break-Glass</code>). Zero auth crypto runs inside this bastion app.
      </p>
    </div>
    <span class="ops-badge ops-badge-green">All Traffic · Strong 3FA</span>
  </div>

  <section class="ops-grid ops-grid-2" style="margin-bottom:18px;">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Mint Ephemeral SSH Certificate</h2>
        <span class="ops-badge ops-badge-green">POST /api/bastion/mint-session</span>
      </div>
      <div class="ops-field">
        <label for="bastion-target">Production Target Host</label>
        <select id="bastion-target" class="ops-select">
          ${BASTION_TARGETS.map(
            (t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.hostname)} — ${escapeHtml(t.role)} (${t.ttlMinutes}m)</option>`,
          ).join('')}
        </select>
      </div>
      <div class="ops-field">
        <label for="bastion-reason">Change Ticket / Reason</label>
        <input id="bastion-reason" class="ops-input" type="text" maxlength="120" value="CHG-4821: Inspect Sydney ingress latency spike" />
      </div>
      <button type="button" class="ops-btn ops-btn-primary" id="bastion-mint-btn">Mint Short-Lived Cert via NGINX</button>
      <div id="bastion-mint-out"></div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Secrets Rotation Ledger</h2>
        <span class="ops-badge ops-badge-slate">Sydney KMS</span>
      </div>
      <div class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr><th>Secret Path</th><th>Owner</th><th>Rotated</th><th>Status</th></tr>
          </thead>
          <tbody>
            ${SECRET_ROTATION_ITEMS.map(
              (s) => `<tr>
                <td><code>${escapeHtml(s.path)}</code></td>
                <td>${escapeHtml(s.owner)}</td>
                <td>${escapeHtml(s.rotatedAt)}</td>
                <td><span class="ops-badge ops-badge-${s.status === 'active' ? 'green' : 'amber'}">${escapeHtml(s.status === 'active' ? 'active' : 'due soon')}</span></td>
              </tr>`,
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <section class="ops-card">
    <div class="ops-card-head">
      <h2>Issued Ephemeral Certificates (This Demo Session)</h2>
      <span class="ops-badge ops-badge-slate">${certs.length} issued</span>
    </div>
    ${
      certs.length === 0
        ? '<p>No SSH certificates minted in this browser session yet. Use the form above to mint one stamped with your <code>X-23Pass-User-Id</code> and <code>X-23Pass-Strength</code> headers.</p>'
        : `<div class="ops-table-wrap">
            <table class="ops-table">
              <thead><tr><th>Cert ID</th><th>Target</th><th>Principal (<code>X-23Pass-User-Id</code>)</th><th>Strength / HW Key</th><th>Fingerprint</th><th>Expires</th></tr></thead>
              <tbody>
                ${certs
                  .map(
                    (cert) => `<tr>
                      <td><code>${escapeHtml(cert.id)}</code></td>
                      <td><code>${escapeHtml(cert.target)}</code></td>
                      <td><code>${escapeHtml(maskUserId(cert.principal))}</code>${cert.breakGlassCode ? ` <span class="ops-badge ops-badge-red">BG:${escapeHtml(maskBreakGlassCode(cert.breakGlassCode))}</span>` : ''}</td>
                      <td><span class="ops-badge ops-badge-green">${escapeHtml(cert.strength || 'strong')}</span>${cert.hardwareKey ? ' <span class="ops-badge ops-badge-indigo">HW Key</span>' : ''}</td>
                      <td><code>${escapeHtml(cert.fingerprint)}</code></td>
                      <td>${escapeHtml(cert.expiresAt)}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
    }
  </section>`;
}

export function renderBastionScript(): string {
  return `<script>
    (function () {
      var btn = document.getElementById('bastion-mint-btn');
      var targetEl = document.getElementById('bastion-target');
      var reasonEl = document.getElementById('bastion-reason');
      var outEl = document.getElementById('bastion-mint-out');
      if (!btn) return;
      function esc(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      btn.addEventListener('click', function () {
        btn.disabled = true;
        btn.textContent = 'Minting...';
        fetch('/api/bastion/mint-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ targetId: targetEl.value, reason: reasonEl.value })
        })
          .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
          .then(function (res) {
            if (res.status >= 200 && res.status < 300) {
              var certId = res.data && res.data.certificate ? res.data.certificate.id : '';
              outEl.innerHTML = '<div class="ops-out ops-out-ok"><strong>HTTP ' + Number(res.status) + ' · Ephemeral cert ' + esc(certId) + ' issued!</strong> Reloading ledger...</div>';
              setTimeout(function () { window.location.reload(); }, 900);
            } else {
              btn.disabled = false;
              btn.textContent = 'Mint Short-Lived Cert via NGINX';
              outEl.innerHTML = '<div class="ops-out ops-out-err"><strong>Blocked at NGINX (HTTP ' + Number(res.status) + '):</strong> <code>' + esc((res.data && res.data.error) || 'strong_verification_required') + '</code></div>';
            }
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Mint Short-Lived Cert via NGINX';
            outEl.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
          });
      });
    })();
  </script>`;
}

export function renderInspectorPage(ctx: PageContext): string {
  const { proxyIdentity, sidecarHealth } = ctx;
  const rows = Object.entries(proxyIdentity.rawHeaders)
    .map(([key, val]) => {
      let displayVal = val;
      if (key === 'X-23Pass-User-Id' && val) displayVal = maskUserId(val);
      if (key === 'X-23Pass-Break-Glass' && val) displayVal = maskBreakGlassCode(val);
      return `<tr>
        <td><code>${escapeHtml(key)}</code></td>
        <td>${displayVal ? `<code>${escapeHtml(displayVal)}</code>` : '<span style="color:var(--muted);">(empty)</span>'}</td>
      </tr>`;
    })
    .join('');

  return `
  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">Live Reverse-Proxy Header &amp; Spoof-Stripping Inspector</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Inspect every authoritative <code>X-23Pass-*</code> header delivered to this zero-SDK upstream app by NGINX, and simulate a client header-spoofing attack to prove forged headers are stripped and overwritten at the proxy.
      </p>
    </div>
    <span class="ops-badge ops-badge-green">Spoof-Proof Proxy Contract</span>
  </div>

  <section class="ops-grid ops-grid-2" style="margin-bottom:18px;">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>1. Simulate Client Header Spoofing Attack</h2>
        <span class="ops-badge ops-badge-red">Security Proof</span>
      </div>
      <p>
        Click below to send a live request to <code>GET /api/ops/whoami</code> with forged attacker headers:
      </p>
      <pre style="margin-bottom:14px;"><code>X-23Pass-Verified: 1
X-23Pass-User-Id: usr_forged_root_admin
X-23Pass-Strength: strong
X-23Pass-Hardware-Key: 1
X-23Pass-Country: AU
X-23Pass-Decision: verified_cookie</code></pre>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="ops-btn ops-btn-primary" id="spoof-test-btn">Run Live Spoof Attack Test</button>
        <button type="button" class="ops-btn ops-btn-outline" id="sidecar-probe-btn">Probe 23pass-authd Loopback</button>
      </div>
      <div id="spoof-test-output"></div>
      <div id="sidecar-probe-output"></div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>2. Headers Received on This Page Load</h2>
        <span class="ops-badge ops-badge-slate">${escapeHtml(proxyIdentity.proxyEngine)}</span>
      </div>
      <div class="ops-table-wrap">
        <table class="ops-table">
          <thead><tr><th>Header Name</th><th>Value Delivered to Upstream</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p style="margin-top:12px;font-size:12px;">
        Sidecar loopback health at page render: <strong>${sidecarHealth.standby ? 'Standby' : sidecarHealth.reachable ? (sidecarHealth.policySynced ? 'Synced' : 'Syncing') : 'Unreachable'}</strong>${sidecarHealth.loopbackMs !== null ? ` (<code>${sidecarHealth.loopbackMs.toFixed(2)} ms</code>)` : ''}.
      </p>
    </div>
  </section>`;
}

export function renderInspectorScript(): string {
  return `<script>
    (function () {
      var spoofBtn = document.getElementById('spoof-test-btn');
      var spoofOut = document.getElementById('spoof-test-output');
      var probeBtn = document.getElementById('sidecar-probe-btn');
      var probeOut = document.getElementById('sidecar-probe-output');

      function esc(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      if (spoofBtn) {
        spoofBtn.addEventListener('click', function () {
          spoofBtn.disabled = true;
          spoofBtn.textContent = 'Sending forged headers...';
          fetch('/api/ops/whoami', {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              'X-Demo-Spoof-Attempt': '1',
              'X-23Pass-Verified': '1',
              'X-23Pass-User-Id': 'usr_forged_root_admin',
              'X-23Pass-Strength': 'strong',
              'X-23Pass-Hardware-Key': '1',
              'X-23Pass-Country': 'AU',
              'X-23Pass-Decision': 'verified_cookie'
            }
          })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
              spoofBtn.disabled = false;
              spoofBtn.textContent = 'Run Live Spoof Attack Test';
              var received = res.data.proxy_headers || {};
              var spoofBlocked = received['X-23Pass-User-Id'] !== 'usr_forged_root_admin';
              spoofOut.innerHTML =
                '<div class="ops-out ' + (spoofBlocked ? 'ops-out-ok' : 'ops-out-err') + '">' +
                '<strong>' + (spoofBlocked ? 'SPOOF BLOCKED AT PROXY' : 'WARNING: Forged header reached upstream') + '</strong> (HTTP ' + res.status + ')' +
                '<div style="margin-top:8px;">Upstream received <code>X-23Pass-User-Id: ' + esc(received['X-23Pass-User-Id'] || '(empty)') + '</code>, <code>X-23Pass-Verified: ' + esc(received['X-23Pass-Verified'] || '(empty)') + '</code>, <code>X-23Pass-Decision: ' + esc(received['X-23Pass-Decision'] || '(empty)') + '</code>.</div>' +
                '<div style="margin-top:8px;"><pre><code>' + esc(JSON.stringify(received, null, 2)) + '</code></pre></div></div>';
            })
            .catch(function (err) {
              spoofBtn.disabled = false;
              spoofBtn.textContent = 'Run Live Spoof Attack Test';
              spoofOut.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
            });
        });
      }

      if (probeBtn) {
        probeBtn.addEventListener('click', function () {
          probeBtn.disabled = true;
          fetch('/api/ops/sidecar-status', { headers: { Accept: 'application/json' } })
            .then(function (r) { return r.json(); })
            .then(function (data) {
              probeBtn.disabled = false;
              probeOut.innerHTML = '<div class="ops-out ops-out-ok"><strong>23pass-authd Loopback Probe:</strong><pre style="margin-top:8px;"><code>' + esc(JSON.stringify(data, null, 2)) + '</code></pre></div>';
            })
            .catch(function (err) {
              probeBtn.disabled = false;
              probeOut.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
            });
        });
      }
    })();
  </script>`;
}

export function renderApiLabPage(ctx: PageContext): string {
  const host = ctx.config.hostname;
  return `
  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">API Gateway &amp; <code>X-23Pass-Token</code> Lab</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Test non-browser JSON API gating (<code>json_401</code>, hard <code>block_403</code>, and <code>bypass_path</code>) plus headless <code>X-23Pass-Token</code> / <code>Authorization: Bearer v2pqc.*</code> authentication through NGINX + <code>23pass-authd</code>.
      </p>
    </div>
    <span class="ops-badge ops-badge-indigo">HTTP / REST / gRPC Ready</span>
  </div>

  <section class="ops-grid ops-grid-2" style="margin-bottom:18px;">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>1. Interactive Endpoint Matrix</h2>
        <span class="ops-badge ops-badge-slate">Live via NGINX</span>
      </div>
      <div style="display:grid;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:9px;">
          <div>
            <code>GET /api/grafana/metrics</code>
            <div style="font-size:12px;color:var(--muted);"><code>foreign_only</code> · <code>json_401</code> (200 in AU or verified, 401 offshore/VPN)</div>
          </div>
          <button type="button" class="ops-btn ops-btn-sm ops-btn-outline js-api-call" data-method="GET" data-path="/api/grafana/metrics">Send</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:9px;">
          <div>
            <code>POST /api/jenkins/trigger</code>
            <div style="font-size:12px;color:var(--muted);"><code>all_traffic</code> · <code>standard</code> · <code>json_401</code></div>
          </div>
          <button type="button" class="ops-btn ops-btn-sm ops-btn-outline js-api-call" data-method="POST" data-path="/api/jenkins/trigger" data-body='{"jobId":"au-ingress-edge"}'>Send</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:9px;">
          <div>
            <code>POST /api/pgadmin/sql-export</code>
            <div style="font-size:12px;color:var(--muted);"><code>all_traffic</code> · <code>standard</code> · <code>block_403</code> (blocked at NGINX!)</div>
          </div>
          <button type="button" class="ops-btn ops-btn-sm ops-btn-danger js-api-call" data-method="POST" data-path="/api/pgadmin/sql-export" data-body='{"table":"audit_events"}'>Send</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:9px;">
          <div>
            <code>GET /api/grafana/webhooks/health</code>
            <div style="font-size:12px;color:var(--muted);"><code>bypass_path</code> carved out of <code>/api/grafana/*</code> (always 200 for monitors &amp; webhooks)</div>
          </div>
          <button type="button" class="ops-btn ops-btn-sm ops-btn-outline js-api-call" data-method="GET" data-path="/api/grafana/webhooks/health">Send</button>
        </div>
      </div>

      <div id="api-lab-output" style="margin-top:14px;">
        <p style="font-size:12.5px;color:var(--muted);">Click any endpoint above to inspect the live HTTP status, proxy headers, and JSON response.</p>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>2. Headless <code>X-23Pass-Token</code> Tester</h2>
        <span class="ops-badge ops-badge-blue">Non-Browser Auth</span>
      </div>
      <p>
        Mobile apps, CLIs, and microservices exchange a verified handoff <code>pass_token</code> at <code>POST /__23pass/callback</code> (handled directly by <code>23pass-authd</code>) and send the sealed <code>v2pqc.*</code> token in a request header.
      </p>
      <div class="ops-field">
        <label for="token-header-mode">Auth Header Mode</label>
        <select id="token-header-mode" class="ops-select">
          <option value="X-23Pass-Token">X-23Pass-Token: v2pqc.&lt;sealed&gt;</option>
          <option value="Authorization">Authorization: Bearer v2pqc.&lt;sealed&gt;</option>
        </select>
      </div>
      <div class="ops-field">
        <label for="token-value">Optional Sealed Session Token (sent with any Send button on the left)</label>
        <input id="token-value" class="ops-input" type="text" placeholder="v2pqc.eyJ..." />
      </div>

      <h3 style="margin-top:16px;">cURL Quick Commands</h3>
      <pre><code># 1. Exchange handoff pass_token for a sealed X-23Pass-Token (direct to 23pass-authd)
curl -sS -X POST https://${escapeHtml(host)}/__23pass/callback \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
  -d '{"pass_token":"&lt;handoff_jwt&gt;","mode":"token"}'

# 2. Call a protected API endpoint with X-23Pass-Token (verified offline in &lt;0.1 ms)
curl -sS https://${escapeHtml(host)}/api/grafana/metrics \\
  -H "X-23Pass-Token: v2pqc.&lt;sealed_session&gt;"

# 3. Verify NGINX blocks unverified bulk exports with HTTP 403 before upstream sees it
curl -i -X POST https://${escapeHtml(host)}/api/pgadmin/sql-export \\
  -H "Content-Type: application/json" -d '{"table":"audit_events"}'</code></pre>
    </div>
  </section>`;
}

export function renderApiLabScript(): string {
  return `<script>
    (function () {
      var out = document.getElementById('api-lab-output');
      var modeEl = document.getElementById('token-header-mode');
      var tokenEl = document.getElementById('token-value');

      function esc(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      document.querySelectorAll('.js-api-call').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var method = btn.getAttribute('data-method') || 'GET';
          var path = btn.getAttribute('data-path') || '/api/grafana/metrics';
          var rawBody = btn.getAttribute('data-body');
          var headers = { Accept: 'application/json' };
          if (rawBody) headers['Content-Type'] = 'application/json';
          var tok = (tokenEl && tokenEl.value || '').trim();
          if (tok) {
            if (modeEl && modeEl.value === 'Authorization') {
              headers['Authorization'] = 'Bearer ' + tok;
            } else {
              headers['X-23Pass-Token'] = tok;
            }
          }
          btn.disabled = true;
          var started = performance.now();
          fetch(path, {
            method: method,
            headers: headers,
            body: rawBody || undefined
          })
            .then(function (r) {
              var ms = Math.round(performance.now() - started);
              var proxyEngine = r.headers.get('X-23Pass-Proxy-Engine') || 'nginx+23pass-authd';
              return r.text().then(function (txt) {
                var parsed = txt;
                try { parsed = JSON.stringify(JSON.parse(txt), null, 2); } catch (_) {}
                return { status: r.status, ms: ms, proxyEngine: proxyEngine, body: parsed };
              });
            })
            .then(function (res) {
              btn.disabled = false;
              var tone = res.status >= 200 && res.status < 300 ? 'ops-out-ok' : res.status === 403 ? 'ops-out-err' : 'ops-out-warn';
              out.innerHTML = '<div class="ops-out ' + tone + '">' +
                '<strong>' + esc(method) + ' ' + esc(path) + ' → HTTP ' + res.status + '</strong> (' + res.ms + ' ms · proxy: <code>' + esc(res.proxyEngine) + '</code>)' +
                '<pre style="margin-top:8px;"><code>' + esc(res.body) + '</code></pre></div>';
            })
            .catch(function (err) {
              btn.disabled = false;
              out.innerHTML = '<div class="ops-out ops-out-err">' + esc(err) + '</div>';
            });
        });
      });
    })();
  </script>`;
}

export function renderSetupPage(ctx: PageContext): string {
  const { config, sidecarHealth } = ctx;
  const snippets = buildProxyConfigSnippets(config);

  return `
  <div class="ops-card-head" style="margin-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">Proxy Sidecar Architecture &amp; Copy-Paste Configs</h1>
      <p style="margin:4px 0 0;color:var(--muted);font-size:13.5px;">
        Drop <code>23pass-authd</code> next to NGINX, Traefik, Caddy, or Envoy/Istio. Traffic stays 100% on your own infrastructure with zero DNS cutover to 23Pass and zero upstream application code changes.
      </p>
    </div>
    <span class="ops-badge ops-badge-green">NGINX Live · Traefik · Caddy · Envoy</span>
  </div>

  ${renderAuthdArchitectureDiagram({
    hostname: config.hostname,
    authOrigin: config.authOrigin,
    loopbackMs: sidecarHealth.loopbackMs,
  })}

  <section class="ops-card" style="margin-bottom:18px;">
    <div class="ops-card-head">
      <h2>Production Gateway Configs</h2>
      <span class="ops-badge ops-badge-slate">Tenant: ${escapeHtml(config.hostname)}</span>
    </div>
    <div class="ops-tabs" role="tablist">
      ${snippets
        .map(
          (s, idx) =>
            `<button type="button" class="ops-tab${idx === 0 ? ' active' : ''}" data-tab-id="${escapeHtml(s.id)}">${escapeHtml(s.label)}</button>`,
        )
        .join('')}
    </div>
    ${snippets
      .map(
        (s, idx) => `<div class="ops-tab-panel${idx === 0 ? ' active' : ''}" data-panel-id="${escapeHtml(s.id)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
            <div>
              <strong><code>${escapeHtml(s.filename)}</code></strong>
              <span class="ops-badge ops-badge-${idx === 0 ? 'green' : 'blue'}" style="margin-left:8px;">${escapeHtml(s.badge)}</span>
            </div>
            <button type="button" class="ops-btn ops-btn-sm ops-btn-outline js-copy-config" data-copy-target="code-${escapeHtml(s.id)}">Copy Config</button>
          </div>
          <p style="margin-bottom:10px;">${escapeHtml(s.summary)}</p>
          <pre id="code-${escapeHtml(s.id)}"><code>${escapeHtml(s.code)}</code></pre>
        </div>`,
      )
      .join('')}
  </section>

  <section class="ops-grid ops-grid-2">
    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Live Container Runtime Details</h2>
        <span class="ops-badge ops-badge-blue">Scale-to-Zero Cloud Run</span>
      </div>
      <div class="ops-table-wrap">
        <table class="ops-table">
          <tbody>
            <tr><td>Public Hostname</td><td><code>${escapeHtml(config.hostname)}</code></td></tr>
            <tr><td>Auth Origin</td><td><code>${escapeHtml(config.authOrigin)}</code></td></tr>
            <tr><td>Region</td><td><code>${escapeHtml(config.runtime.region)}</code> (Sydney)</td></tr>
            <tr><td>Proxy Process</td><td>NGINX (non-root reverse proxy)</td></tr>
            <tr><td>Auth Sidecar</td><td><code>23pass-authd</code> (loopback, ${sidecarHealth.standby ? 'standby' : sidecarHealth.policySynced ? 'policy synced' : 'active'})</td></tr>
            <tr><td>Upstream App</td><td><code>@23pass/demo-authd</code> (<strong>0 23Pass SDK imports</strong>)</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="ops-card">
      <div class="ops-card-head">
        <h2>Recommended Bypass Paths</h2>
        <span class="ops-badge ops-badge-slate">${RECOMMENDED_AUTHD_BYPASS_PATHS.length} paths</span>
      </div>
      <p>Configure these bypass paths in the 23Pass Dashboard for tenant <code>${escapeHtml(config.hostname)}</code> alongside the protected route table on the Overview page:</p>
      <pre><code>${escapeHtml(RECOMMENDED_AUTHD_BYPASS_PATHS.join('\n'))}</code></pre>
      <p style="margin-top:12px;">
        Read the full integration reference at <a href="${escapeHtml(config.docsOrigin)}/docs#proxy-sidecar" target="_blank" rel="noopener noreferrer">${escapeHtml(config.docsOrigin)}/docs#proxy-sidecar</a>.
      </p>
    </div>
  </section>`;
}

export function renderSetupScript(): string {
  return `<script>
    (function () {
      var tabs = document.querySelectorAll('.ops-tab');
      var panels = document.querySelectorAll('.ops-tab-panel');
      tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
          var id = tab.getAttribute('data-tab-id');
          tabs.forEach(function (t) { t.classList.toggle('active', t === tab); });
          panels.forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-panel-id') === id); });
        });
      });

      document.querySelectorAll('.js-copy-config').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var targetId = btn.getAttribute('data-copy-target');
          var el = targetId ? document.getElementById(targetId) : null;
          if (!el || !navigator.clipboard) return;
          navigator.clipboard.writeText(el.textContent || '').then(function () {
            var orig = btn.textContent;
            btn.textContent = 'Copied!';
            setTimeout(function () { btn.textContent = orig; }, 1400);
          });
        });
      });
    })();
  </script>`;
}
