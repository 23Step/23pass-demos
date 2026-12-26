import type { DemoCloudflareOriginConfig, EdgeIdentityContext } from '../config.js';

export interface PageRenderOptions {
  title: string;
  activeNav:
    | 'home'
    | 'catalog'
    | 'shop'
    | 'drops'
    | 'checkout'
    | 'merchant-admin'
    | 'inspector'
    | 'api-lab'
    | 'setup';
  config: DemoCloudflareOriginConfig;
  edge: EdgeIdentityContext;
  cartCount: number;
  bodyHtml: string;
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
  if (userId.length <= 12) return userId;
  return `${userId.slice(0, 6)}…${userId.slice(-4)}`;
}

function decisionMeta(edge: EdgeIdentityContext): {
  label: string;
  tone: 'green' | 'blue' | 'amber' | 'slate' | 'orange';
} {
  if (!edge.viaEdgeWorker) {
    return { label: 'Direct Origin (Local / Dev)', tone: 'slate' };
  }
  if (!edge.edgeConfigured) {
    return { label: 'Cloudflare Edge Connected · Awaiting 23Pass Keys', tone: 'amber' };
  }
  switch (edge.decision) {
    case 'verified_cookie':
      return { label: 'Verified Edge Cookie (<0.1 ms AES-256-GCM)', tone: 'green' };
    case 'domestic_fastpath':
      return { label: 'Native request.cf AU Fast-Path (<0.1 ms)', tone: 'blue' };
    case 'bypass_path':
      return { label: 'Edge Bypass Path', tone: 'slate' };
    case 'ip_allowlist':
      return { label: 'IP Allowlist (Edge)', tone: 'blue' };
    case 'verified_bot':
      return { label: 'Verified Crawler (request.cf.verifiedBotCategory)', tone: 'blue' };
    case 'monitor_would_gate':
      return { label: 'Monitor Mode (Would Gate at Edge)', tone: 'amber' };
    case 'fail_open':
      return { label: 'Fail-Open Standby', tone: 'amber' };
    case 'unmatched_passthrough':
    default:
      return { label: 'Public Storefront (0 ms Edge Passthrough)', tone: 'orange' };
  }
}

export function renderLayout(opts: PageRenderOptions): string {
  const { config, edge, cartCount } = opts;
  const meta = decisionMeta(edge);
  const coloLabel = edge.cfColo || 'LOCAL';
  const countryLabel = edge.cfCountry && edge.cfCountry !== 'XX' ? edge.cfCountry : 'Unknown';
  const asnLabel = edge.cfAsn ? `AS${edge.cfAsn}` : 'ASN —';
  const guardMsLabel = edge.edgeGuardMs ? `${edge.edgeGuardMs} ms` : '—';
  const strengthLabel = edge.verified
    ? `${(edge.strength || 'standard').toUpperCase()} · ${edge.lane || 'verified'}`
    : 'No active session cookie';

  const navItems: Array<{
    id: PageRenderOptions['activeNav'];
    href: string;
    label: string;
    tag?: string;
  }> = [
    { id: 'home', href: '/', label: 'Overview' },
    { id: 'catalog', href: '/catalog', label: 'Catalog', tag: 'Public' },
    {
      id: 'shop',
      href: '/shop/cart',
      label: cartCount > 0 ? `Member Cart (${cartCount})` : 'Member Cart',
      tag: 'AU Fast',
    },
    { id: 'drops', href: '/drops/limited', label: 'AU Drops', tag: 'Lite' },
    { id: 'checkout', href: '/checkout/review', label: 'Checkout', tag: 'Standard' },
    { id: 'merchant-admin', href: '/merchant-admin/console', label: 'Merchant Admin', tag: 'Strong' },
    { id: 'inspector', href: '/inspector', label: 'Edge Inspector' },
    { id: 'api-lab', href: '/api-lab', label: 'API Lab' },
    { id: 'setup', href: '/setup', label: 'CF Configs' },
  ];

  const unconfiguredBanner =
    edge.viaEdgeWorker && !edge.edgeConfigured
      ? `<div class="osc-banner osc-banner-warn">
          <div class="osc-container osc-banner-inner">
            <div>
              <strong>Cloudflare Worker proxy is live — 23Pass tenant keys pending:</strong>
              Set <code>PASS23_SITE_KEY</code> (wrangler var) and <code>PASS23_SECRET_KEY</code> (<code>wrangler secret put</code>) on Worker <code>${escapeHtml(edge.edgeWorkerName)}</code> for tenant <code>${escapeHtml(config.hostname)}</code> to activate live Route Guard enforcement against <code>${escapeHtml(config.authOrigin)}</code>.
            </div>
            <a class="osc-btn osc-btn-sm osc-btn-dark" href="/setup">View Setup Steps</a>
          </div>
        </div>`
      : '';

  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${opts.activeNav === 'home' ? 'Outback Supply Co. · 23Pass™ Cloudflare Edge Proxy Demo' : `${escapeHtml(opts.title)} · Outback Supply Co. (23Pass™ Cloudflare Demo)`}</title>
  <meta name="description" content="Live demonstration of 23Pass™ Cloudflare Worker Edge Route Guard (createCloudflareWorkerHandler) fronting an unmodified zero-SDK scale-to-zero Sydney Cloud Run origin." />
  <style>
    :root {
      --obsidian: #111827;
      --obsidian-2: #1f2937;
      --sand-bg: #f6f4ef;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --ink: #0f172a;
      --muted: #475569;
      --border: #e2dfd7;
      --cf-orange: #f38020;
      --cf-orange-dark: #c2570a;
      --cf-orange-soft: #fff7ed;
      --cf-orange-border: #fed7aa;
      --eucalyptus: #047857;
      --eucalyptus-soft: #ecfdf5;
      --eucalyptus-border: #a7f3d0;
      --blue: #1d4ed8;
      --blue-soft: #eff6ff;
      --blue-border: #bfdbfe;
      --amber: #b45309;
      --amber-soft: #fffbeb;
      --amber-border: #fde68a;
      --red: #b91c1c;
      --red-soft: #fef2f2;
      --red-border: #fecaca;
      --radius: 12px;
      --shadow: 0 1px 3px rgba(17, 24, 39, 0.06), 0 6px 20px rgba(17, 24, 39, 0.04);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    }

    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--sand-bg); color: var(--ink); font-family: var(--sans); line-height: 1.5; -webkit-font-smoothing: antialiased; }
    a { color: var(--cf-orange-dark); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code, pre { font-family: var(--mono); }

    .osc-container { max-width: 1220px; margin: 0 auto; padding: 0 20px; }

    /* Header */
    .osc-header { background: linear-gradient(180deg, #0d1321 0%, #151e30 100%); color: #fff; border-bottom: 1px solid rgba(255,255,255,0.1); position: sticky; top: 0; z-index: 40; }
    .osc-header-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; flex-wrap: wrap; }
    .osc-brand { display: flex; align-items: center; gap: 12px; color: #fff; text-decoration: none; }
    .osc-brand:hover { text-decoration: none; opacity: 0.96; }
    .osc-brand-mark { width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(135deg, #f38020 0%, #ea580c 100%); display: grid; place-items: center; font-weight: 800; font-size: 13px; color: #fff; box-shadow: 0 3px 10px rgba(243,128,32,0.38); flex-shrink: 0; letter-spacing: -0.02em; }
    .osc-brand-title { font-weight: 750; font-size: 15px; letter-spacing: -0.015em; line-height: 1.15; }
    .osc-brand-sub { font-size: 11px; color: #cbd5e1; font-weight: 500; }
    .osc-header-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .osc-pill-dark { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.09); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.14); }
    .osc-pill-cf { background: rgba(243,128,32,0.18); border-color: rgba(243,128,32,0.45); color: #ffedd5; }
    .osc-pill-dot { width: 7px; height: 7px; border-radius: 999px; background: #34d399; display: inline-block; }

    /* Nav */
    .osc-nav-wrap { border-top: 1px solid rgba(255,255,255,0.08); background: rgba(0,0,0,0.18); }
    .osc-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px; padding: 7px 0; }
    .osc-nav a { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 8px; color: #cbd5e1; font-size: 12.5px; font-weight: 600; white-space: nowrap; transition: background 0.15s, color 0.15s; text-decoration: none; }
    .osc-nav a:hover { background: rgba(255,255,255,0.1); color: #fff; text-decoration: none; }
    .osc-nav a.active { background: #fff; color: var(--obsidian); }
    .osc-nav-tag { font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 999px; background: rgba(255,255,255,0.14); color: #f1f5f9; text-transform: uppercase; letter-spacing: 0.03em; }
    .osc-nav a.active .osc-nav-tag { background: var(--cf-orange-soft); color: var(--cf-orange-dark); }

    /* Telemetry Strip */
    .osc-telemetry { background: #fff; border-bottom: 1px solid var(--border); font-size: 12px; }
    .osc-telemetry-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 9px; padding-bottom: 9px; flex-wrap: wrap; }
    .osc-telemetry-items { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .osc-kv { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
    .osc-kv strong { color: var(--ink); font-weight: 600; }
    .osc-kv code { background: var(--surface-muted); border: 1px solid var(--border); padding: 1px 6px; border-radius: 5px; font-size: 11px; color: var(--ink); }

    /* Badges */
    .osc-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.01em; border: 1px solid transparent; white-space: nowrap; }
    .osc-badge-green { background: var(--eucalyptus-soft); color: var(--eucalyptus); border-color: var(--eucalyptus-border); }
    .osc-badge-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .osc-badge-amber { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
    .osc-badge-orange { background: var(--cf-orange-soft); color: var(--cf-orange-dark); border-color: var(--cf-orange-border); }
    .osc-badge-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .osc-badge-slate { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }

    /* Banners */
    .osc-banner { padding: 11px 0; font-size: 13px; border-bottom: 1px solid var(--border); }
    .osc-banner-warn { background: var(--amber-soft); color: #78350f; border-bottom-color: var(--amber-border); }
    .osc-banner-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

    /* Main */
    main { padding: 28px 0 64px; }
    .osc-hero { background: linear-gradient(135deg, #111827 0%, #1d293f 58%, #3c2214 100%); color: #fff; border-radius: 16px; padding: 28px 30px; box-shadow: var(--shadow); margin-bottom: 24px; position: relative; overflow: hidden; border: 1px solid rgba(243,128,32,0.22); }
    .osc-hero h1 { margin: 10px 0 10px; font-size: clamp(24px, 3.2vw, 34px); line-height: 1.15; letter-spacing: -0.02em; }
    .osc-hero p { margin: 0; max-width: 780px; color: #e2e8f0; font-size: 15px; }
    .osc-hero-actions { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; }

    .osc-grid { display: grid; gap: 18px; }
    .osc-grid-2 { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
    .osc-grid-3 { grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); }
    .osc-grid-4 { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }

    .osc-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow); }
    .osc-card-muted { background: var(--surface-muted); }
    .osc-card h2 { margin: 0 0 8px; font-size: 18px; letter-spacing: -0.015em; }
    .osc-card h3 { margin: 0 0 6px; font-size: 15px; letter-spacing: -0.01em; }
    .osc-card p { margin: 0 0 12px; color: var(--muted); font-size: 14px; }
    .osc-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }

    .osc-section-title { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 28px 0 14px; flex-wrap: wrap; }
    .osc-section-title h2 { margin: 0; font-size: 20px; letter-spacing: -0.015em; }
    .osc-section-title span { font-size: 13px; color: var(--muted); }

    /* Buttons */
    .osc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid transparent; border-radius: 9px; padding: 9px 15px; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; transition: all 0.15s; font-family: inherit; }
    .osc-btn:hover { text-decoration: none; transform: translateY(-1px); }
    .osc-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
    .osc-btn-primary { background: var(--cf-orange); color: #fff; }
    .osc-btn-primary:hover { background: var(--cf-orange-dark); color: #fff; }
    .osc-btn-dark { background: var(--obsidian); color: #fff; }
    .osc-btn-dark:hover { background: var(--obsidian-2); color: #fff; }
    .osc-btn-outline { background: #fff; color: var(--ink); border-color: var(--border); }
    .osc-btn-outline:hover { background: var(--surface-muted); border-color: #94a3b8; }
    .osc-btn-ghost-light { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.24); }
    .osc-btn-ghost-light:hover { background: rgba(255,255,255,0.2); color: #fff; }
    .osc-btn-danger { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .osc-btn-danger:hover { background: #fee2e2; }
    .osc-btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 7px; }

    /* Flow Diagram */
    .osc-flow { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 16px; }
    .osc-flow-step { background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.14); border-radius: 11px; padding: 14px; }
    .osc-flow-step-num { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #fdba74; margin-bottom: 4px; }
    .osc-flow-step-title { font-size: 14px; font-weight: 700; color: #fff; margin-bottom: 4px; }
    .osc-flow-step-desc { font-size: 12px; color: #cbd5e1; line-height: 1.45; }

    /* Onboarding Architecture Diagram */
    .osc-diagram-card { margin-bottom: 22px; }
    .osc-diagram-wrap { overflow-x: auto; background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-top: 8px; }
    .osc-diagram-svg { width: 100%; min-width: 680px; height: auto; display: block; }
    .osc-diagram-notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 14px; }
    .osc-diagram-note { background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
    .osc-diagram-note strong { color: var(--obsidian); font-size: 12.5px; }

    /* Tables & Lists */
    .osc-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; background: #fff; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: var(--surface-muted); color: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    tr:last-child td { border-bottom: none; }

    /* Forms */
    .osc-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .osc-field label { font-size: 12px; font-weight: 600; color: var(--ink); }
    .osc-input, .osc-select { border: 1px solid var(--border); border-radius: 8px; padding: 9px 11px; font-size: 14px; font-family: inherit; background: #fff; color: var(--ink); }
    .osc-input:focus, .osc-select:focus { outline: 2px solid rgba(243,128,32,0.28); border-color: var(--cf-orange); }

    /* Code blocks & Tabs */
    .osc-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
    .osc-tab { border: 1px solid var(--border); background: #fff; color: var(--muted); border-radius: 9px; padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; font-family: inherit; }
    .osc-tab.active { background: var(--obsidian); color: #fff; border-color: var(--obsidian); }
    .osc-tab-panel { display: none; }
    .osc-tab-panel.active { display: block; }
    .osc-code { background: #0d1321; color: #e2e8f0; border-radius: 10px; padding: 14px 16px; overflow-x: auto; font-size: 12px; line-height: 1.55; margin: 10px 0 0; border: 1px solid #1e293b; }
    .osc-output { background: #0d1321; color: #e2e8f0; border-radius: 10px; padding: 12px 14px; font-family: var(--mono); font-size: 12px; white-space: pre-wrap; word-break: break-word; min-height: 84px; margin-top: 10px; }
    .osc-stat { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; color: var(--ink); line-height: 1.15; }
    .osc-stat-label { font-size: 12px; color: var(--muted); margin-top: 3px; }
    .osc-alert { border-radius: 10px; padding: 12px 14px; font-size: 13px; border: 1px solid var(--border); margin-top: 12px; }
    .osc-alert-green { background: var(--eucalyptus-soft); border-color: var(--eucalyptus-border); color: #065f46; }
    .osc-alert-red { background: var(--red-soft); border-color: var(--red-border); color: #991b1b; }
    .osc-alert-blue { background: var(--blue-soft); border-color: var(--blue-border); color: #1e40af; }
    .osc-hidden { display: none !important; }

    /* 23Pass Live Demo Suite Switcher */
    .osc-suite-bar { background: rgba(5, 10, 20, 0.58); border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; }
    .osc-suite-inner { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; padding-bottom: 6px; }
    .osc-suite-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #94a3b8; margin-right: 4px; flex-shrink: 0; white-space: nowrap; }
    .osc-suite-link { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; color: #cbd5e1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); text-decoration: none; flex-shrink: 0; white-space: nowrap; }
    .osc-suite-link:hover { background: rgba(255,255,255,0.15); color: #fff; text-decoration: none; }
    .osc-suite-link.active { background: rgba(243,128,32,0.24); border-color: rgba(243,128,32,0.7); color: #fff; }
    .osc-suite-dot { width: 6px; height: 6px; border-radius: 999px; background: #fb923c; display: inline-block; }
    .osc-suite-cta { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .osc-suite-btn { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; text-decoration: none; white-space: nowrap; }
    .osc-suite-btn-orange { background: var(--cf-orange); color: #fff; border: 1px solid rgba(255,255,255,0.16); }
    .osc-suite-btn-orange:hover { background: var(--cf-orange-dark); color: #fff; text-decoration: none; }
    .osc-suite-btn-ghost { background: rgba(255,255,255,0.08); color: #f8fafc; border: 1px solid rgba(255,255,255,0.18); }
    .osc-suite-btn-ghost:hover { background: rgba(255,255,255,0.16); color: #fff; text-decoration: none; }
    .osc-conv-strip { margin-top: 28px; background: linear-gradient(135deg, #111827 0%, #3c2214 100%); color: #fff; border-radius: 14px; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; border: 1px solid rgba(243,128,32,0.35); }
    .osc-conv-strip h3 { margin: 0 0 4px; font-size: 17px; color: #fff; }
    .osc-conv-strip p { margin: 0; font-size: 13px; color: #e2e8f0; max-width: 660px; }
    .osc-conv-actions { display: flex; gap: 9px; flex-wrap: wrap; }
    .osc-age-box { border: 1.5px solid var(--cf-orange-border); background: var(--cf-orange-soft); border-radius: 10px; padding: 11px 13px; margin-bottom: 13px; }
    .osc-age-toggle { display: flex; align-items: flex-start; gap: 9px; cursor: pointer; font-size: 12.5px; color: var(--ink); }
    .osc-age-toggle input { margin-top: 3px; }
    .osc-age-note { color: var(--muted); font-size: 11.5px; }

    /* Footer */
    .osc-footer { border-top: 1px solid var(--border); background: #fff; padding: 22px 0; font-size: 12px; color: var(--muted); }
    .osc-footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
    .osc-footer-links { display: flex; gap: 16px; flex-wrap: wrap; }
    .osc-footer-demos { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 10px; margin-top: 12px; border-top: 1px solid var(--border); font-size: 11.5px; }
    .osc-footer-demos-label { font-weight: 700; color: var(--ink); text-transform: uppercase; letter-spacing: 0.04em; font-size: 10.5px; }
    .osc-footer-demo-active { font-weight: 700; color: var(--cf-orange-dark); }

    @media (max-width: 900px) {
      .osc-header { position: static; }
    }
  </style>
</head>
<body>
  <header class="osc-header">
    <nav class="osc-suite-bar" aria-label="23Pass live demos">
      <div class="osc-container osc-suite-inner">
        <span class="osc-suite-label">Buyer Demos</span>
        <a class="osc-suite-link" href="${escapeHtml(config.docsOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <a class="osc-suite-link" href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO &amp; MSP ↗</a>
        <a class="osc-suite-link" href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <span class="osc-suite-link active" aria-current="page"><span class="osc-suite-dot"></span>Cloudflare Edge</span>
        <a class="osc-suite-link" href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <div class="osc-suite-cta">
          <a class="osc-suite-btn osc-suite-btn-ghost" href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing</a>
          <a class="osc-suite-btn osc-suite-btn-orange" href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
        </div>
      </div>
    </nav>
    <div class="osc-container">
      <div class="osc-header-top">
        <a class="osc-brand" href="/">
          <span class="osc-brand-mark">OSC</span>
          <div>
            <div class="osc-brand-title">Outback Supply Co.</div>
            <div class="osc-brand-sub">Zero-SDK Cloud Run Origin · Protected by 23Pass™ Cloudflare Worker Edge Proxy</div>
          </div>
        </a>
        <div class="osc-header-badges">
          <span class="osc-pill-dark osc-pill-cf">
            <span class="osc-pill-dot"></span>
            CF Edge PoP: ${escapeHtml(coloLabel)}
          </span>
          <span class="osc-pill-dark">Guard: ${escapeHtml(guardMsLabel)}</span>
          <span class="osc-pill-dark">Origin SDK: 0 packages</span>
          <span class="osc-pill-dark">${escapeHtml(config.runtime.region)}</span>
        </div>
      </div>
    </div>
    <div class="osc-nav-wrap">
      <div class="osc-container">
        <nav class="osc-nav" aria-label="Primary navigation">
          ${navItems
            .map(
              (item) => `<a href="${item.href}" class="${opts.activeNav === item.id ? 'active' : ''}">${escapeHtml(item.label)}${item.tag ? `<span class="osc-nav-tag">${escapeHtml(item.tag)}</span>` : ''}</a>`,
            )
            .join('')}
        </nav>
      </div>
    </div>
  </header>

  <div class="osc-telemetry">
    <div class="osc-container osc-telemetry-inner">
      <div class="osc-telemetry-items">
        <span class="osc-badge osc-badge-${meta.tone}">${escapeHtml(meta.label)}</span>
        <span class="osc-kv">Geo: <strong>${escapeHtml(countryLabel)}</strong> <code>${escapeHtml(asnLabel)}</code></span>
        <span class="osc-kv">Route: <code>${escapeHtml(edge.route)}</code></span>
        <span class="osc-kv">Identity: <strong>${escapeHtml(strengthLabel)}</strong></span>
        ${edge.userId ? `<span class="osc-kv">User: <code>${escapeHtml(maskUserId(edge.userId))}</code></span>` : ''}
      </div>
      <div class="osc-telemetry-items">
        <button type="button" class="osc-btn osc-btn-sm osc-btn-outline" data-action="reset-session">Clear 23Pass Session</button>
      </div>
    </div>
  </div>

  ${unconfiguredBanner}

  <main>
    <div class="osc-container">
      ${opts.bodyHtml}
      <section class="osc-conv-strip" aria-label="Deploy 23Pass on your Cloudflare Worker">
        <div>
          <h3>Shield Your E-Commerce Store &amp; 18+ Checkout at the Cloudflare Edge</h3>
          <p>
            Block scalper bots, card testing, and underage checkouts before your origin wakes up — with <strong>25 free sandbox onboardings/mo</strong> and <strong>unlimited A$0 returning 1-Tap Passkeys</strong>.
          </p>
        </div>
        <div class="osc-conv-actions">
          <a class="osc-btn osc-btn-primary" href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
          <a class="osc-btn osc-btn-ghost-light" href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">View AUD Pricing</a>
          <a class="osc-btn osc-btn-ghost-light" href="${escapeHtml(config.docsOrigin)}/compare/cloudflare-turnstile" target="_blank" rel="noopener noreferrer">23Pass vs Turnstile</a>
        </div>
      </section>
    </div>
  </main>

  <footer class="osc-footer">
    <div class="osc-container">
      <div class="osc-footer-inner">
        <div>
          <strong>Outback Supply Co.</strong> is a synthetic storefront running zero 23Pass SDK code on scale-to-zero Cloud Run (<code>${escapeHtml(config.runtime.serviceName)}</code>), fronted by <code>createCloudflareWorkerHandler</code> on <code>${escapeHtml(config.hostname)}</code>.
        </div>
        <div class="osc-footer-links">
          <a href="${escapeHtml(config.appOrigin)}/admin" target="_blank" rel="noopener noreferrer">Free Sandbox ↗</a>
          <a href="${escapeHtml(config.docsOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing ↗</a>
          <a href="${escapeHtml(config.docsOrigin)}/docs" target="_blank" rel="noopener noreferrer">23Pass Docs ↗</a>
          <a href="${escapeHtml(config.docsOrigin)}/compare/cloudflare-turnstile" target="_blank" rel="noopener noreferrer">23Pass vs Turnstile ↗</a>
        </div>
      </div>
      <div class="osc-footer-demos">
        <span class="osc-footer-demos-label">Buyer Demos:</span>
        <a href="${escapeHtml(config.docsOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a> ·
        <a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO &amp; MSP ↗</a> ·
        <a href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a> ·
        <span class="osc-footer-demo-active">Cloudflare Edge (Current)</span> ·
        <a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <span>|</span>
        <span class="osc-footer-demos-label">Dev Tools:</span>
        <a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">NGINX Sidecar ↗</a> ·
        <a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
      </div>
    </div>
  </footer>

  <script src="/assets/demo-cf.js" defer></script>
</body>
</html>`;
}
