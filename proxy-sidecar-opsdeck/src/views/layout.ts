import type { DemoAuthdConfig, ProxyIdentityContext } from '../config.js';

export interface SidecarHealthSummary {
  reachable: boolean;
  standby: boolean;
  policySynced: boolean;
  loopbackMs: number | null;
  service: string;
  checkedAtIso: string;
}

export interface PageRenderOptions {
  title: string;
  activeNav:
    | 'home'
    | 'grafana'
    | 'jenkins'
    | 'pgadmin'
    | 'bastion'
    | 'inspector'
    | 'api-lab'
    | 'setup';
  config: DemoAuthdConfig;
  proxyIdentity: ProxyIdentityContext;
  sidecarHealth: SidecarHealthSummary;
  bodyHtml: string;
  extraScripts?: string;
  cspNonce?: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskUserId(userId?: string): string {
  if (!userId) return '—';
  if (userId.length <= 14) return userId;
  return `${userId.slice(0, 8)}…${userId.slice(-4)}`;
}

export function maskBreakGlassCode(code?: string): string {
  if (!code) return '';
  if (code.length <= 4) return '••••';
  return `${code.slice(0, 3)}…${code.slice(-2)}`;
}

function decisionBadge(
  identity: ProxyIdentityContext,
  sidecarStandby: boolean,
): { label: string; tone: 'green' | 'blue' | 'amber' | 'slate' } {
  if (sidecarStandby || identity.decision === 'standby_unconfigured') {
    return { label: 'Sidecar Standby (Awaiting Keys)', tone: 'amber' };
  }
  switch (identity.decision) {
    case 'verified_cookie':
      return { label: 'Verified Cookie via 23pass-authd', tone: 'green' };
    case 'verified_token':
      return { label: 'Verified X-23Pass-Token via 23pass-authd', tone: 'green' };
    case 'domestic_fastpath':
      return { label: 'AU Domestic Fast-Path (<0.3 ms loopback)', tone: 'blue' };
    case 'bypass_path':
      return { label: 'Bypass Path', tone: 'slate' };
    case 'ip_allowlist':
      return { label: 'IP Allowlist', tone: 'blue' };
    case 'verified_bot':
      return { label: 'Verified Bot', tone: 'blue' };
    case 'monitor_would_gate':
      return { label: 'Monitor Mode (Would Gate)', tone: 'amber' };
    case 'fail_open':
      return { label: 'Fail-Open Standby', tone: 'amber' };
    case 'unmatched_passthrough':
      return { label: 'Public Route (NGINX Passthrough)', tone: 'slate' };
    default:
      return { label: identity.decision || 'Passthrough', tone: 'slate' };
  }
}

export function renderLayout(opts: PageRenderOptions): string {
  const { config, proxyIdentity, sidecarHealth } = opts;
  const nonceAttr = opts.cspNonce ? ` nonce="${escapeHtml(opts.cspNonce)}"` : '';
  const stampedExtraScripts =
    opts.extraScripts && nonceAttr
      ? opts.extraScripts.replace(/<script(\s|>)/gi, `<script${nonceAttr}$1`)
      : (opts.extraScripts ?? '');
  const badge = decisionBadge(proxyIdentity, config.sidecarStandby);
  const countryLabel =
    proxyIdentity.country && proxyIdentity.country !== 'XX' ? proxyIdentity.country : 'Unknown';
  const strengthLabel = proxyIdentity.verified
    ? `${(proxyIdentity.strength || 'standard').toUpperCase()} · ${proxyIdentity.lane || 'verified'}`
    : 'Not verified yet';
  const sidecarLabel = sidecarHealth.standby
    ? 'Standby (keys pending)'
    : sidecarHealth.reachable
      ? sidecarHealth.policySynced
        ? `Synced${sidecarHealth.loopbackMs !== null ? ` · ${sidecarHealth.loopbackMs.toFixed(1)} ms loopback` : ''}`
        : 'Reachable · Policy syncing'
      : 'Unreachable';

  const navItems: Array<{
    id: PageRenderOptions['activeNav'];
    href: string;
    label: string;
    tag?: string;
    tagTone?: string;
  }> = [
    { id: 'home', href: '/', label: 'Overview' },
    { id: 'grafana', href: '/grafana/cluster', label: 'Grafana', tag: 'AU Fast', tagTone: 'blue' },
    { id: 'jenkins', href: '/jenkins/pipelines', label: 'Jenkins', tag: 'Lite', tagTone: 'amber' },
    { id: 'pgadmin', href: '/pgadmin/console', label: 'pgAdmin', tag: 'Standard', tagTone: 'orange' },
    { id: 'bastion', href: '/bastion/access', label: 'Bastion', tag: 'Strong', tagTone: 'green' },
    { id: 'inspector', href: '/inspector', label: 'Header Inspector', tag: 'Spoof Test' },
    { id: 'api-lab', href: '/api-lab', label: 'API & Token Lab', tag: '401/403' },
    { id: 'setup', href: '/setup', label: 'Proxy Configs' },
  ];

  const standbyBanner = config.sidecarStandby
    ? `<div class="ops-banner ops-banner-warn">
        <div class="ops-container ops-banner-inner">
          <div>
            <strong>23pass-authd sidecar in standby:</strong> Protected tool routes are closed while 23Pass tenant keys for <code>${escapeHtml(config.hostname)}</code> are pending. Overview, Inspector, and Proxy Config blueprints remain available.
          </div>
          <a class="ops-btn ops-btn-sm ops-btn-dark" href="/setup">View Setup Steps</a>
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${opts.activeNav === 'home' ? 'OpsDeck AU · 23Pass™ Proxy Sidecar Demo (NGINX + 23pass-authd)' : `${escapeHtml(opts.title)} · OpsDeck AU (23Pass™ Proxy Demo)`}</title>
  <meta name="description" content="Live zero-code self-hosted DevOps suite (Grafana, Jenkins, pgAdmin, SSH Bastion) protected by NGINX auth_request and 23pass-authd sidecar with zero 23Pass SDK code in the upstream application." />
  <style${nonceAttr}>
    :root {
      --obsidian: #0b1120;
      --obsidian-2: #111c33;
      --obsidian-3: #1e293b;
      --bg: #f1f5f9;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --ink: #0f172a;
      --muted: #475569;
      --border: #dbe3ee;
      --orange: #ea580c;
      --orange-soft: #fff7ed;
      --orange-border: #fed7aa;
      --green: #047857;
      --green-soft: #ecfdf5;
      --green-border: #a7f3d0;
      --blue: #1d4ed8;
      --blue-soft: #eff6ff;
      --blue-border: #bfdbfe;
      --indigo: #4338ca;
      --indigo-soft: #eef2ff;
      --indigo-border: #c7d2fe;
      --amber: #b45309;
      --amber-soft: #fffbeb;
      --amber-border: #fde68a;
      --red: #b91c1c;
      --red-soft: #fef2f2;
      --red-border: #fecaca;
      --radius: 12px;
      --shadow: 0 1px 3px rgba(11, 17, 32, 0.06), 0 6px 20px rgba(11, 17, 32, 0.04);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    }

    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); line-height: 1.5; -webkit-font-smoothing: antialiased; }
    a { color: var(--blue); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code, pre { font-family: var(--mono); }
    code { background: #eef2f7; padding: 1px 6px; border-radius: 5px; font-size: 0.87em; color: #0f172a; }
    pre { margin: 0; background: #0b1120; color: #e2e8f0; padding: 16px; border-radius: 10px; overflow-x: auto; font-size: 12.5px; line-height: 1.55; border: 1px solid rgba(148, 163, 184, 0.16); }
    pre code { background: transparent; padding: 0; color: inherit; font-size: inherit; }

    .ops-container { max-width: 1200px; margin: 0 auto; padding: 0 20px; }

    /* Header */
    .ops-header {
      background: linear-gradient(135deg, var(--obsidian) 0%, var(--obsidian-2) 65%, #172554 100%);
      color: #fff;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ops-header-top {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 15px 0 12px; flex-wrap: wrap;
    }
    .ops-brand { display: flex; align-items: center; gap: 12px; color: #fff; text-decoration: none; }
    .ops-brand:hover { text-decoration: none; opacity: 0.96; }
    .ops-brand-mark {
      width: 40px; height: 40px; border-radius: 10px;
      background: linear-gradient(135deg, #f97316, #ea580c);
      display: inline-flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 16px; letter-spacing: -0.02em; color: #fff;
      box-shadow: 0 4px 14px rgba(234, 88, 12, 0.42);
    }
    .ops-brand-name { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.15; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .ops-brand-sub { font-size: 12px; color: rgba(226, 232, 240, 0.78); margin-top: 2px; }
    .ops-header-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .ops-pill {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 5px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
      background: rgba(255, 255, 255, 0.09); border: 1px solid rgba(255, 255, 255, 0.16); color: #f8fafc;
    }
    .ops-pill-accent { background: rgba(234, 88, 12, 0.2); border-color: rgba(251, 146, 60, 0.5); color: #ffedd5; }
    .ops-pill-green { background: rgba(16, 185, 129, 0.2); border-color: rgba(52, 211, 153, 0.5); color: #d1fae5; }

    /* Nav */
    .ops-nav {
      display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px;
      padding-bottom: 12px;
    }
    .ops-nav a {
      display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
      padding: 6px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 600;
      color: rgba(226, 232, 240, 0.85); text-decoration: none; transition: background 0.15s, color 0.15s;
    }
    .ops-nav a:hover { background: rgba(255, 255, 255, 0.1); color: #fff; text-decoration: none; }
    .ops-nav a.active { background: #fff; color: var(--obsidian); }
    .ops-nav-tag {
      font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
      padding: 1px 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); color: #e2e8f0;
    }
    .ops-nav a.active .ops-nav-tag { background: var(--orange-soft); color: var(--orange); }

    /* Telemetry Strip */
    .ops-telemetry { background: #fff; border-bottom: 1px solid var(--border); font-size: 12px; }
    .ops-telemetry-inner {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding-top: 9px; padding-bottom: 9px; flex-wrap: wrap;
    }
    .ops-telemetry-items { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .ops-kv { color: var(--muted); display: inline-flex; align-items: center; gap: 4px; }
    .ops-kv strong { color: var(--ink); font-weight: 600; }

    /* Badges */
    .ops-badge {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700;
      border: 1px solid transparent; white-space: nowrap;
    }
    .ops-badge-green { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
    .ops-badge-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .ops-badge-indigo { background: var(--indigo-soft); color: var(--indigo); border-color: var(--indigo-border); }
    .ops-badge-amber { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
    .ops-badge-orange { background: var(--orange-soft); color: var(--orange); border-color: var(--orange-border); }
    .ops-badge-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .ops-badge-slate { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }

    /* Banners */
    .ops-banner { padding: 12px 0; font-size: 13px; border-bottom: 1px solid var(--border); }
    .ops-banner-warn { background: var(--amber-soft); color: #78350f; border-bottom-color: var(--amber-border); }
    .ops-banner-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

    /* Layout & Cards */
    .ops-main { padding: 26px 0 56px; }
    .ops-hero {
      background: linear-gradient(135deg, #0b1120 0%, #15223d 60%, #1e293b 100%);
      color: #fff; border-radius: 16px; padding: 28px 30px; margin-bottom: 22px;
      box-shadow: var(--shadow); border: 1px solid rgba(148, 163, 184, 0.18);
    }
    .ops-hero h1 { margin: 0 0 10px; font-size: clamp(24px, 3vw, 32px); letter-spacing: -0.025em; line-height: 1.18; }
    .ops-hero p { margin: 0 0 18px; color: rgba(226, 232, 240, 0.88); max-width: 780px; font-size: 14.5px; }
    .ops-hero-actions { display: flex; gap: 10px; flex-wrap: wrap; }

    .ops-grid { display: grid; gap: 16px; }
    .ops-grid-2 { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
    .ops-grid-3 { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .ops-grid-4 { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }

    .ops-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
      padding: 20px; box-shadow: var(--shadow);
    }
    .ops-card-head {
      display: flex; align-items: flex-start; justify-content: space-between;
      gap: 10px; margin-bottom: 12px; flex-wrap: wrap;
    }
    .ops-card h2 { margin: 0; font-size: 17px; letter-spacing: -0.015em; }
    .ops-card h3 { margin: 0 0 6px; font-size: 15px; letter-spacing: -0.01em; }
    .ops-card p { margin: 0 0 12px; color: var(--muted); font-size: 13.5px; }
    .ops-card p:last-child { margin-bottom: 0; }

    /* Flow Diagram */
    .ops-flow {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
      gap: 12px; margin-top: 16px;
    }
    .ops-flow-node {
      background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 10px; padding: 13px 14px;
    }
    .ops-flow-step {
      font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      color: #fdba74; margin-bottom: 4px;
    }
    .ops-flow-title { font-size: 14px; font-weight: 700; color: #fff; margin-bottom: 4px; }
    .ops-flow-desc { font-size: 12px; color: rgba(226, 232, 240, 0.8); line-height: 1.45; }

    /* Onboarding Architecture Diagram */
    .ops-diagram-card { margin-bottom: 22px; }
    .ops-diagram-wrap { overflow-x: auto; background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-top: 6px; }
    .ops-diagram-svg { width: 100%; min-width: 680px; height: auto; display: block; }
    .ops-diagram-notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 14px; }
    .ops-diagram-note { background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
    .ops-diagram-note strong { color: var(--obsidian); font-size: 12.5px; }

    /* Buttons */
    .ops-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 9px 15px; border-radius: 8px; font-size: 13.5px; font-weight: 600;
      border: 1px solid transparent; cursor: pointer; text-decoration: none;
      transition: transform 0.1s, opacity 0.15s, background 0.15s;
    }
    .ops-btn:hover { text-decoration: none; opacity: 0.94; }
    .ops-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .ops-btn-sm { padding: 6px 11px; font-size: 12px; }
    .ops-btn-primary { background: var(--orange); color: #fff; }
    .ops-btn-dark { background: var(--obsidian); color: #fff; }
    .ops-btn-outline { background: #fff; color: var(--ink); border-color: var(--border); }
    .ops-btn-outline:hover { background: #f8fafc; }
    .ops-btn-ghost { background: rgba(255, 255, 255, 0.1); color: #fff; border-color: rgba(255, 255, 255, 0.22); }
    .ops-btn-danger { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }

    /* Tables */
    .ops-table-wrap { overflow-x: auto; }
    table.ops-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    table.ops-table th {
      text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;
      color: var(--muted); padding: 9px 10px; border-bottom: 1px solid var(--border); background: var(--surface-muted);
    }
    table.ops-table td { padding: 10px; border-bottom: 1px solid #edf2f7; vertical-align: middle; }
    table.ops-table tr:last-child td { border-bottom: none; }

    /* Metrics */
    .ops-metric-val { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; color: var(--ink); font-family: var(--mono); }
    .ops-metric-lbl { font-size: 12px; color: var(--muted); margin-top: 2px; }
    .ops-bar { height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-top: 6px; }
    .ops-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--blue); }

    /* Forms & Inputs */
    .ops-field { margin-bottom: 14px; }
    .ops-field label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 5px; color: var(--ink); }
    .ops-input, .ops-select, .ops-textarea {
      width: 100%; padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px;
      font-size: 13.5px; font-family: inherit; background: #fff; color: var(--ink);
    }
    .ops-textarea { font-family: var(--mono); font-size: 12.5px; min-height: 82px; resize: vertical; }
    .ops-input:focus, .ops-select:focus, .ops-textarea:focus {
      outline: 2px solid rgba(234, 88, 12, 0.25); border-color: var(--orange);
    }

    /* Tabs */
    .ops-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
    .ops-tab {
      padding: 7px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 600;
      border: 1px solid var(--border); background: #fff; color: var(--muted); cursor: pointer;
    }
    .ops-tab.active { background: var(--obsidian); color: #fff; border-color: var(--obsidian); }
    .ops-tab-panel { display: none; }
    .ops-tab-panel.active { display: block; }

    /* Status / Output boxes */
    .ops-out {
      margin-top: 12px; padding: 12px 14px; border-radius: 10px;
      font-size: 12.5px; border: 1px solid var(--border); background: var(--surface-muted);
    }
    .ops-out-ok { background: var(--green-soft); border-color: var(--green-border); color: #064e3b; }
    .ops-out-err { background: var(--red-soft); border-color: var(--red-border); color: #7f1d1d; }
    .ops-out-warn { background: var(--amber-soft); border-color: var(--amber-border); color: #78350f; }

    /* 23Pass Live Demo Suite Switcher */
    .ops-suite-bar { background: rgba(5, 10, 20, 0.62); border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; }
    .ops-suite-inner { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; padding-bottom: 6px; }
    .ops-suite-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #94a3b8; margin-right: 4px; flex-shrink: 0; white-space: nowrap; }
    .ops-suite-link { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; color: #cbd5e1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); text-decoration: none; flex-shrink: 0; white-space: nowrap; }
    .ops-suite-link:hover { background: rgba(255,255,255,0.15); color: #fff; text-decoration: none; }
    .ops-suite-link.active { background: rgba(234,88,12,0.26); border-color: rgba(234,88,12,0.72); color: #fff; }
    .ops-suite-dot { width: 6px; height: 6px; border-radius: 999px; background: #fb923c; display: inline-block; }
    .ops-suite-cta { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .ops-suite-btn { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; text-decoration: none; white-space: nowrap; }
    .ops-suite-btn-orange { background: var(--orange); color: #fff; border: 1px solid rgba(255,255,255,0.16); }
    .ops-suite-btn-orange:hover { background: #c2410c; color: #fff; text-decoration: none; }
    .ops-suite-btn-ghost { background: rgba(255,255,255,0.08); color: #f8fafc; border: 1px solid rgba(255,255,255,0.18); }
    .ops-suite-btn-ghost:hover { background: rgba(255,255,255,0.16); color: #fff; text-decoration: none; }
    .ops-conv-strip { margin-top: 26px; background: linear-gradient(135deg, var(--obsidian) 0%, #172554 100%); color: #fff; border-radius: 14px; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; border: 1px solid rgba(234,88,12,0.36); }
    .ops-conv-strip h3 { margin: 0 0 4px; font-size: 17px; color: #fff; }
    .ops-conv-strip p { margin: 0; font-size: 13px; color: #cbd5e1; max-width: 650px; }
    .ops-conv-actions { display: flex; gap: 9px; flex-wrap: wrap; }
    .ops-suite-label-gap { margin-left: 6px; }

    /* Footer */
    .ops-footer {
      border-top: 1px solid var(--border); background: #fff; padding: 20px 0;
      font-size: 12.5px; color: var(--muted);
    }
    .ops-footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
    .ops-footer-demos { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 10px; margin-top: 12px; border-top: 1px solid var(--border); font-size: 11.5px; }
    .ops-footer-demos-label { font-weight: 700; color: var(--ink); text-transform: uppercase; letter-spacing: 0.04em; font-size: 10.5px; }
    .ops-footer-demo-active { font-weight: 700; color: var(--orange); }
  </style>
</head>
<body>
  <header class="ops-header">
    <nav class="ops-suite-bar" aria-label="23Pass live demos">
      <div class="ops-container ops-suite-inner">
        <span class="ops-suite-label">Dev Tool</span>
        <span class="ops-suite-link active" aria-current="page"><span class="ops-suite-dot"></span>NGINX Sidecar</span>
        <a class="ops-suite-link" href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
        <span class="ops-suite-label ops-suite-label-gap">Buyer Demos</span>
        <a class="ops-suite-link" href="${escapeHtml(config.docsOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <a class="ops-suite-link" href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO ↗</a>
        <a class="ops-suite-link" href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <a class="ops-suite-link" href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <div class="ops-suite-cta">
          <a class="ops-suite-btn ops-suite-btn-ghost" href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing</a>
          <a class="ops-suite-btn ops-suite-btn-orange" href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
        </div>
      </div>
    </nav>
    <div class="ops-container">
      <div class="ops-header-top">
        <a class="ops-brand" href="/">
          <span class="ops-brand-mark">OD</span>
          <div>
            <div class="ops-brand-name">
              OpsDeck AU
              <span class="ops-pill ops-pill-accent">Zero App SDK</span>
              <span class="ops-pill ops-pill-green">NGINX + 23pass-authd</span>
            </div>
            <div class="ops-brand-sub">Self-Hosted DevOps Suite (Grafana · Jenkins · pgAdmin · SSH Bastion) · 23Pass™ Proxy Sidecar Engineering Demo</div>
          </div>
        </a>
        <div class="ops-header-pills">
          <a class="ops-pill" href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing ↗</a>
          <a class="ops-pill" href="${escapeHtml(config.docsOrigin)}/docs#proxy-sidecar" target="_blank" rel="noopener noreferrer">Sidecar Docs ↗</a>
        </div>
      </div>
      <nav class="ops-nav" aria-label="OpsDeck tools">
        ${navItems
          .map(
            (item) =>
              `<a href="${item.href}" class="${opts.activeNav === item.id ? 'active' : ''}">${escapeHtml(item.label)}${
                item.tag ? `<span class="ops-nav-tag">${escapeHtml(item.tag)}</span>` : ''
              }</a>`,
          )
          .join('')}
      </nav>
    </div>
  </header>

  <section class="ops-telemetry" aria-label="Live reverse proxy headers received by upstream">
    <div class="ops-container ops-telemetry-inner">
      <div class="ops-telemetry-items">
        <span class="ops-badge ops-badge-${badge.tone}">${escapeHtml(badge.label)}</span>
        <span class="ops-kv">Proxy: <code>${escapeHtml(proxyIdentity.proxyEngine)}</code></span>
        <span class="ops-kv">Sidecar: <strong>${escapeHtml(sidecarLabel)}</strong></span>
        <span class="ops-kv">Geo: <strong>${escapeHtml(countryLabel)}</strong></span>
        <span class="ops-kv">Identity: <strong>${escapeHtml(strengthLabel)}</strong></span>
        ${proxyIdentity.userId ? `<span class="ops-kv">User: <code>${escapeHtml(maskUserId(proxyIdentity.userId))}</code></span>` : ''}
        ${proxyIdentity.breakGlassCode ? `<span class="ops-badge ops-badge-red">Break-Glass: ${escapeHtml(maskBreakGlassCode(proxyIdentity.breakGlassCode))}</span>` : ''}
      </div>
      <div class="ops-telemetry-items">
        <a class="ops-btn ops-btn-sm ops-btn-outline" href="/inspector">Inspect Headers</a>
        ${
          proxyIdentity.verified
            ? `<button type="button" class="ops-btn ops-btn-sm ops-btn-danger" id="ops-reset-session-btn">Clear Session Cookie</button>`
            : ''
        }
      </div>
    </div>
  </section>

  ${standbyBanner}

  <main class="ops-main">
    <div class="ops-container">
      ${opts.bodyHtml}
      <section class="ops-conv-strip" aria-label="Deploy 23pass-authd sidecar">
        <div>
          <h3>Protect Self-Hosted NGINX, Traefik, Caddy &amp; Envoy Apps Without Touching App Code</h3>
          <p>
            Launch <code>23pass-authd</code> in Monitor Mode free (25 new onboardings/mo + unlimited A$0 returning 1-Tap Passkeys) and manage route rules live from the 23Pass Dashboard.
          </p>
        </div>
        <div class="ops-conv-actions">
          <a class="ops-btn ops-btn-primary" href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
          <a class="ops-btn ops-btn-ghost" href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">View AUD Pricing</a>
          <a class="ops-btn ops-btn-ghost" href="${escapeHtml(config.docsOrigin)}/docs#proxy-sidecar" target="_blank" rel="noopener noreferrer">Sidecar Docs ↗</a>
        </div>
      </section>
    </div>
  </main>

  <footer class="ops-footer">
    <div class="ops-container">
      <div class="ops-footer-inner">
        <div>
          <strong>OpsDeck AU</strong> (<code>${escapeHtml(config.hostname)}</code>) · Upstream package has <strong>0 23Pass SDK dependencies</strong> and <strong>0 23Pass secret keys</strong>. All authentication is enforced externally by NGINX <code>auth_request</code> + <code>23pass-authd</code> over loopback.
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;">
          <a href="${escapeHtml(config.docsOrigin)}" target="_blank" rel="noopener noreferrer">23Pass™ Home ↗</a>
          <a href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing ↗</a>
          <a href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Free Sandbox ↗</a>
          <a href="/health">Health JSON</a>
          <a href="/setup">NGINX / Traefik / Caddy / Envoy</a>
        </div>
      </div>
      <div class="ops-footer-demos" aria-label="All 23Pass live demos">
        <span class="ops-footer-demos-label">Dev Tools:</span>
        <span class="ops-footer-demo-active">NGINX Sidecar (Here)</span>
        <span>·</span>
        <a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
        <span>|</span>
        <span class="ops-footer-demos-label">Buyer Demos:</span>
        <a href="${escapeHtml(config.docsOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
      </div>
    </div>
  </footer>

  <script${nonceAttr}>
    (function () {
      var resetBtn = document.getElementById('ops-reset-session-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          resetBtn.disabled = true;
          resetBtn.textContent = 'Clearing...';
          fetch('/api/demo/reset-session', { method: 'POST' })
            .then(function () { window.location.href = '/'; })
            .catch(function () { resetBtn.disabled = false; resetBtn.textContent = 'Clear Session Cookie'; });
        });
      }
    })();
  </script>
  ${stampedExtraScripts}
</body>
</html>`;
}
