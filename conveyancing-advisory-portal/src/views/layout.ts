import type { Pass23RequestContext } from '@23pass/node';
import type { DemoPortalConfig } from '../config.js';

export interface PolicySummaryView {
  synced: boolean;
  mode: string | null;
  routeStrategy: string | null;
  gatePolicy: string | null;
  minIdentityStrength: string | null;
  sessionTtlDays: number | null;
  blockAuVpns: boolean | null;
  protectedRoutesCount: number;
  bypassPathsCount: number;
  jwksKeyCount: number;
  geoLookupEnabled: boolean;
  etag: string | null;
  updatedAt: string | null;
}

export interface PageRenderOptions {
  title: string;
  activeNav:
    | 'home'
    | 'banking'
    | 'statements'
    | 'transfers'
    | 'vault'
    | 'biometric'
    | 'biometric-standard'
    | 'email-locked'
    | 'identity'
    | 'actions'
    | 'api-lab'
    | 'setup';
  config: DemoPortalConfig;
  pass23: Pass23RequestContext | null;
  policySummary: PolicySummaryView;
  bodyHtml: string;
  extraHead?: string;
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
  if (userId.length <= 12) return userId;
  return `${userId.slice(0, 6)}…${userId.slice(-4)}`;
}

function decisionMeta(
  pass23: Pass23RequestContext | null,
  isConfigured: boolean,
): { label: string; tone: 'green' | 'blue' | 'amber' | 'slate' } {
  if (!isConfigured) {
    return { label: 'Awaiting 23Pass Keys', tone: 'amber' };
  }
  if (!pass23) {
    return { label: 'Public Passthrough', tone: 'slate' };
  }
  switch (pass23.decision) {
    case 'verified_cookie':
      return { label: 'Verified Cookie (<0.1 ms AES-256-GCM)', tone: 'green' };
    case 'domestic_fastpath':
      return { label: 'Domestic AU Fast-Path (<0.1 ms)', tone: 'blue' };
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
    default:
      return { label: 'Public Route (0 ms Passthrough)', tone: 'slate' };
  }
}

export function renderLayout(opts: PageRenderOptions): string {
  const { config, pass23, policySummary } = opts;
  const nonceAttr = opts.cspNonce ? ` nonce="${escapeHtml(opts.cspNonce)}"` : '';
  const stampedExtraHead =
    opts.extraHead && nonceAttr
      ? opts.extraHead.replace(/<script(\s|>)/gi, `<script${nonceAttr}$1`)
      : (opts.extraHead ?? '');
  const stampedExtraScripts =
    opts.extraScripts && nonceAttr
      ? opts.extraScripts.replace(/<script(\s|>)/gi, `<script${nonceAttr}$1`)
      : (opts.extraScripts ?? '');
  const meta = decisionMeta(pass23, config.isConfigured);
  const countryLabel = pass23?.country && pass23.country !== 'XX' ? pass23.country : 'Unknown';
  const asnLabel = pass23?.asn ? `AS${pass23.asn}` : 'ASN —';
  const routeLabel = pass23?.route ?? 'public';
  const strengthLabel = pass23?.verified
    ? `${(pass23.strength ?? 'standard').toUpperCase()} · ${pass23.lane ?? 'verified'}`
    : 'No active session cookie';

  const navItems: Array<{ id: PageRenderOptions['activeNav']; href: string; label: string; tag?: string }> = [
    { id: 'home', href: '/', label: 'Overview' },
    { id: 'banking', href: '/banking/accounts', label: 'Client Matters', tag: 'AU Fast' },
    { id: 'statements', href: '/statements/tax', label: 'Tax & Statements', tag: 'Lite' },
    { id: 'transfers', href: '/transfers/wire', label: 'PEXA Trust Desk', tag: 'Standard' },
    { id: 'vault', href: '/vault/treasury', label: 'Partner Escrow', tag: 'Strong' },
    { id: 'biometric', href: '/biometric/passports', label: 'FIRB Passports', tag: 'Biometric' },
    { id: 'biometric-standard', href: '/biometric-standard/onboarding', label: 'Cross-Border', tag: 'Hybrid' },
    { id: 'email-locked', href: '/email-locked/portal', label: 'Practitioners', tag: '@23pass' },
    { id: 'identity', href: '/identity', label: 'VOI & Identity', tag: 'KYC API' },
    { id: 'actions', href: '/actions', label: 'Action Guard', tag: 'SDK' },
    { id: 'api-lab', href: '/api-lab', label: 'API Lab' },
    { id: 'setup', href: '/setup', label: 'Architecture' },
  ];

  const unconfiguredBanner = !config.isConfigured
    ? `<div class="scb-banner scb-banner-warn">
        <div class="scb-container scb-banner-inner">
          <div>
            <strong>Demo credentials pending:</strong> Configure 23Pass tenant credentials for <code>${escapeHtml(config.hostname)}</code> to activate live Route Guard &amp; Action Guard enforcement against <code>${escapeHtml(config.authOrigin)}</code>.
          </div>
          <a class="scb-btn scb-btn-sm scb-btn-dark" href="/setup">View Setup Steps</a>
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${opts.activeNav === 'home' ? 'Harbour Conveyancing & Advisory · 23Pass™ Live Demo' : `${escapeHtml(opts.title)} · Harbour Conveyancing & Advisory (23Pass™ Demo)`}</title>
  <meta name="description" content="Live Australian Conveyancing, Legal & Accounting portal demonstrating 23Pass™ Route Guard (@23pass/node), Action Guard (/sdk.js), and 23Pass Identity (ARNECC VOI & Global Passports)." />
  <style${nonceAttr}>
    :root {
      --navy: #0b2239;
      --navy-2: #12314f;
      --navy-soft: #e8f0f8;
      --bg: #f4f7fa;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --ink: #0f172a;
      --muted: #475569;
      --border: #dce5ef;
      --orange: #d97706;
      --orange-strong: #b45309;
      --orange-soft: #fffbeb;
      --orange-border: #fde68a;
      --green: #047857;
      --green-soft: #ecfdf5;
      --green-border: #a7f3d0;
      --blue: #1d4ed8;
      --blue-soft: #eff6ff;
      --blue-border: #bfdbfe;
      --amber: #b45309;
      --amber-soft: #fffbeb;
      --amber-border: #fde68a;
      --red: #b91c1c;
      --red-soft: #fef2f2;
      --red-border: #fecaca;
      --purple: #6d28d9;
      --purple-soft: #f5f3ff;
      --purple-border: #ddd6fe;
      --teal: #0f766e;
      --teal-soft: #f0fdfa;
      --teal-border: #99f6e4;
      --radius: 12px;
      --shadow: 0 1px 3px rgba(11, 34, 57, 0.06), 0 4px 16px rgba(11, 34, 57, 0.04);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    }

    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); line-height: 1.5; -webkit-font-smoothing: antialiased; }
    a { color: var(--blue); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code, pre { font-family: var(--mono); }

    .scb-container { max-width: 1220px; margin: 0 auto; padding: 0 20px; }

    /* Header */
    .scb-header { background: var(--navy); color: #fff; border-bottom: 1px solid rgba(255,255,255,0.1); position: sticky; top: 0; z-index: 40; }
    .scb-header-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; flex-wrap: wrap; }
    .scb-brand { display: flex; align-items: center; gap: 11px; color: #fff; text-decoration: none; }
    .scb-brand:hover { text-decoration: none; opacity: 0.95; }
    .scb-brand-mark { width: 36px; height: 36px; border-radius: 9px; background: linear-gradient(135deg, #0f766e, #047857); border: 1px solid rgba(255,255,255,0.22); display: grid; place-items: center; font-weight: 800; font-size: 14px; color: #fff; box-shadow: 0 2px 8px rgba(4,120,87,0.35); flex-shrink: 0; letter-spacing: 0.02em; }
    .scb-brand-title { font-weight: 700; font-size: 15px; letter-spacing: -0.01em; line-height: 1.15; }
    .scb-brand-sub { font-size: 11px; color: #94a3b8; font-weight: 500; }
    .scb-header-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .scb-pill-dark { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.1); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.14); }
    .scb-pill-live-dot { width: 7px; height: 7px; border-radius: 999px; background: #34d399; display: inline-block; }

    /* Nav */
    .scb-nav-wrap { border-top: 1px solid rgba(255,255,255,0.08); background: rgba(0,0,0,0.14); }
    .scb-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px; padding: 7px 0; }
    .scb-nav a { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 8px; color: #cbd5e1; font-size: 12.5px; font-weight: 600; white-space: nowrap; transition: background 0.15s, color 0.15s; text-decoration: none; }
    .scb-nav a:hover { background: rgba(255,255,255,0.09); color: #fff; text-decoration: none; }
    .scb-nav a.active { background: #fff; color: var(--navy); }
    .scb-nav-tag { font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 999px; background: rgba(255,255,255,0.14); color: #e2e8f0; text-transform: uppercase; letter-spacing: 0.03em; }
    .scb-nav a.active .scb-nav-tag { background: var(--navy-soft); color: var(--navy); }

    /* Telemetry Strip */
    .scb-telemetry { background: #fff; border-bottom: 1px solid var(--border); font-size: 12px; }
    .scb-telemetry-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 9px; padding-bottom: 9px; flex-wrap: wrap; }
    .scb-telemetry-items { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .scb-kv { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
    .scb-kv strong { color: var(--ink); font-weight: 600; }
    .scb-kv code { background: var(--surface-muted); border: 1px solid var(--border); padding: 1px 6px; border-radius: 5px; font-size: 11px; color: var(--ink); }

    /* Badges */
    .scb-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.01em; border: 1px solid transparent; white-space: nowrap; }
    .scb-badge-green { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
    .scb-badge-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .scb-badge-amber { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
    .scb-badge-orange { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .scb-badge-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .scb-badge-purple { background: var(--purple-soft); color: var(--purple); border-color: var(--purple-border); }
    .scb-badge-teal { background: var(--teal-soft); color: var(--teal); border-color: var(--teal-border); }
    .scb-badge-slate { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }

    /* Banners */
    .scb-banner { padding: 11px 0; font-size: 13px; border-bottom: 1px solid var(--border); }
    .scb-banner-warn { background: var(--amber-soft); color: #78350f; border-bottom-color: var(--amber-border); }
    .scb-banner-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

    /* Main */
    main { padding: 28px 0 64px; }
    .scb-hero { background: linear-gradient(135deg, var(--navy) 0%, #123859 58%, #0f514e 100%); color: #fff; border-radius: 16px; padding: 28px 30px; box-shadow: var(--shadow); margin-bottom: 24px; position: relative; overflow: hidden; }
    .scb-hero h1 { margin: 8px 0 10px; font-size: clamp(24px, 3.2vw, 34px); line-height: 1.15; letter-spacing: -0.02em; }
    .scb-hero p { margin: 0; max-width: 780px; color: #dbeafe; font-size: 15px; }
    .scb-hero-actions { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; }

    .scb-grid { display: grid; gap: 18px; }
    .scb-grid-2 { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
    .scb-grid-3 { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .scb-grid-4 { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }

    .scb-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow); }
    .scb-card-muted { background: var(--surface-muted); }
    .scb-card h2 { margin: 0 0 8px; font-size: 18px; letter-spacing: -0.01em; }
    .scb-card h3 { margin: 0 0 6px; font-size: 15px; letter-spacing: -0.01em; }
    .scb-card p { margin: 0 0 12px; color: var(--muted); font-size: 14px; }
    .scb-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
    .scb-evidence-list { margin: 8px 0 0; padding-left: 18px; color: var(--muted); font-size: 13px; display: flex; flex-direction: column; gap: 5px; }
    .scb-evidence-list strong { color: var(--ink); }

    .scb-section-title { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 28px 0 14px; flex-wrap: wrap; }
    .scb-section-title h2 { margin: 0; font-size: 20px; letter-spacing: -0.015em; }
    .scb-section-title span { font-size: 13px; color: var(--muted); }

    /* Buttons */
    .scb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid transparent; border-radius: 9px; padding: 9px 15px; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; transition: all 0.15s; font-family: inherit; }
    .scb-btn:hover { text-decoration: none; transform: translateY(-1px); }
    .scb-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
    .scb-btn-primary { background: #ea580c; color: #fff; }
    .scb-btn-primary:hover { background: #c2410c; color: #fff; }
    .scb-btn-dark { background: var(--navy); color: #fff; }
    .scb-btn-dark:hover { background: var(--navy-2); color: #fff; }
    .scb-btn-outline { background: #fff; color: var(--ink); border-color: var(--border); }
    .scb-btn-outline:hover { background: var(--surface-muted); border-color: #94a3b8; }
    .scb-btn-ghost-light { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.22); }
    .scb-btn-ghost-light:hover { background: rgba(255,255,255,0.2); color: #fff; }
    .scb-btn-danger { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .scb-btn-danger:hover { background: #fee2e2; }
    .scb-btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 7px; }

    /* Tables */
    .scb-table-wrap { overflow-x: auto; }
    table.scb-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    table.scb-table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); padding: 10px 12px; border-bottom: 1px solid var(--border); background: var(--surface-muted); }
    table.scb-table td { padding: 11px 12px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    table.scb-table tr:last-child td { border-bottom: none; }
    .scb-num { text-align: right; font-variant-numeric: tabular-nums; font-family: var(--mono); font-weight: 600; }
    .scb-credit { color: var(--green); }
    .scb-debit { color: var(--ink); }

    /* Forms */
    .scb-form { display: grid; gap: 14px; }
    .scb-field-row { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .scb-field { display: flex; flex-direction: column; gap: 5px; }
    .scb-field label { font-size: 12px; font-weight: 600; color: var(--ink); }
    .scb-field input, .scb-field select, .scb-field textarea {
      width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px;
      font-size: 13px; font-family: inherit; color: var(--ink); background: #fff;
    }
    .scb-field input:focus, .scb-field select:focus, .scb-field textarea:focus {
      outline: 2px solid rgba(29, 78, 216, 0.25); border-color: var(--blue);
    }

    /* Code / JSON output */
    .scb-pre { background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 10px; font-size: 12px; line-height: 1.55; overflow-x: auto; margin: 10px 0 0; }
    .scb-receipt { margin-top: 14px; border-radius: 10px; padding: 14px 16px; border: 1px solid var(--border); background: var(--surface-muted); display: none; }
    .scb-receipt.show { display: block; }
    .scb-receipt.ok { border-color: var(--green-border); background: var(--green-soft); }
    .scb-receipt.err { border-color: var(--red-border); background: var(--red-soft); }
    .scb-receipt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; font-weight: 700; font-size: 13px; }

    /* Big metric */
    .scb-balance { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; margin: 6px 0 2px; color: var(--navy); }
    .scb-submeta { font-size: 12px; color: var(--muted); }

    /* Verify Desk & Vault Feed / Presets */
    .scb-code-pill { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 8px; background: var(--navy); color: #fff; font-family: var(--mono); font-size: 13px; font-weight: 800; letter-spacing: 0.08em; }
    .scb-preset-row { display: flex; flex-wrap: wrap; gap: 7px; margin: 0 0 14px; }
    .scb-preset-btn { border: 1px solid var(--border); background: var(--surface-muted); color: var(--ink); border-radius: 8px; padding: 6px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit; transition: all 0.15s; }
    .scb-preset-btn:hover { transform: translateY(-1px); border-color: #94a3b8; }
    .scb-preset-green { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
    .scb-preset-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .scb-preset-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .scb-feed-item { border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; background: var(--surface-muted); }
    .scb-feed-item-verified { border-color: var(--green-border); background: var(--green-soft); }
    .scb-feed-item-blocked { border-color: var(--red-border); background: var(--red-soft); }

    /* Onboarding Architecture Diagram */
    .scb-diagram-card { margin-bottom: 24px; }
    .scb-diagram-wrap { overflow-x: auto; background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-top: 6px; }
    .scb-diagram-svg { width: 100%; min-width: 680px; height: auto; display: block; }
    .scb-diagram-notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 14px; }
    .scb-diagram-note { background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
    .scb-diagram-note strong { color: var(--navy); font-size: 12.5px; }

    /* 23Pass Live Demo Suite Switcher */
    .scb-suite-bar { background: rgba(5, 14, 28, 0.56); border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; }
    .scb-suite-inner { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; padding-bottom: 6px; }
    .scb-suite-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #94a3b8; margin-right: 4px; flex-shrink: 0; white-space: nowrap; }
    .scb-suite-link { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; color: #cbd5e1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); text-decoration: none; flex-shrink: 0; white-space: nowrap; }
    .scb-suite-link:hover { background: rgba(255,255,255,0.15); color: #fff; text-decoration: none; }
    .scb-suite-link.active { background: rgba(15,118,110,0.45); border-color: rgba(52,211,153,0.72); color: #fff; }
    .scb-suite-dot { width: 6px; height: 6px; border-radius: 999px; background: #34d399; display: inline-block; }

    /* Footer */
    .scb-footer { border-top: 1px solid var(--border); background: #fff; padding: 22px 0; font-size: 12px; color: var(--muted); }
    .scb-footer-inner { display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; align-items: center; }
    .scb-footer-demos { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 10px; margin-top: 12px; border-top: 1px solid var(--border); font-size: 11.5px; }
    .scb-footer-demos-label { font-weight: 700; color: var(--ink); text-transform: uppercase; letter-spacing: 0.04em; font-size: 10.5px; }
    .scb-footer-demo-active { font-weight: 700; color: var(--teal); }

    /* Help Tooltip */
    .scb-checkbox-help-row { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .scb-checkbox-help-label { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink); cursor: pointer; }
    .scb-tip-wrap { position: relative; display: inline-flex; align-items: center; }
    .scb-tip-trigger {
      display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0;
      border: 1px solid var(--border); border-radius: 999px; background: var(--surface-muted); color: var(--muted);
      font-size: 11px; font-weight: 700; line-height: 1; cursor: pointer; font-family: inherit;
      transition: color 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
    }
    .scb-tip-trigger:hover, .scb-tip-wrap.is-open .scb-tip-trigger { color: var(--blue); border-color: var(--blue-border); background: var(--blue-soft); }
    .scb-tip-trigger:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
    .scb-tip-popover {
      display: none; position: absolute; left: 0; bottom: calc(100% + 9px); z-index: 60;
      width: min(360px, calc(100vw - 32px)); padding: 12px 14px 13px; border-radius: 10px;
      background: #fff; border: 1px solid #cbd5e1; border-top: 3px solid var(--blue);
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14), 0 3px 8px rgba(15, 23, 42, 0.06);
      font-size: 12px; line-height: 1.5; color: var(--muted); text-align: left; white-space: normal;
    }
    .scb-tip-wrap:hover .scb-tip-popover,
    .scb-tip-wrap:focus-within .scb-tip-popover,
    .scb-tip-wrap.is-open .scb-tip-popover { display: block; }
    .scb-tip-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; font-size: 12.5px; font-weight: 700; color: var(--navy); }
    .scb-tip-pill { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; background: var(--blue-soft); border: 1px solid var(--blue-border); color: var(--blue); font-size: 10.5px; font-weight: 600; }
    .scb-tip-popover p { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
    .scb-tip-popover p + p { margin-top: 6px; }
    .scb-tip-example { margin-top: 8px; padding: 6px 8px; border-radius: 6px; background: var(--surface-muted); border: 1px solid var(--border); font-size: 11px; color: var(--muted); }
    .scb-tip-example span { display: block; font-weight: 600; color: var(--ink); margin-bottom: 3px; }
    .scb-tip-example code { display: block; font-size: 10.5px; color: var(--navy); overflow-wrap: anywhere; }

    /* Privacy Spectrum Identity Configurator (Concept 05) */
    .scb-ps-stack { display: flex; flex-direction: column; gap: 18px; margin-bottom: 22px; }
    .scb-ps-spectrum-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
    .scb-ps-stop {
      position: relative; text-align: left; padding: 12px 13px; border-radius: 10px;
      border: 1.5px solid var(--border); background: var(--surface-muted); color: var(--ink);
      cursor: pointer; font-family: inherit; transition: border-color 0.15s, background 0.15s, box-shadow 0.15s, transform 0.12s;
      display: flex; flex-direction: column; gap: 4px;
    }
    .scb-ps-stop:hover { border-color: #94a3b8; transform: translateY(-1px); }
    .scb-ps-stop.is-active {
      border-color: var(--teal); background: var(--teal-soft);
      box-shadow: 0 0 0 2px rgba(15, 118, 110, 0.14);
    }
    .scb-ps-stop[data-ps-level="0"].is-active {
      border-color: var(--green); background: var(--green-soft);
      box-shadow: 0 0 0 2px rgba(4, 120, 87, 0.14);
    }
    .scb-ps-stop[data-ps-level="2"].is-active {
      border-color: var(--amber); background: var(--amber-soft);
      box-shadow: 0 0 0 2px rgba(180, 83, 9, 0.14);
    }
    .scb-ps-stop[data-ps-level="3"].is-active {
      border-color: var(--red); background: var(--red-soft);
      box-shadow: 0 0 0 2px rgba(185, 28, 28, 0.14);
    }
    .scb-ps-stop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .scb-ps-stop-title { font-size: 12.5px; font-weight: 800; color: var(--navy); letter-spacing: -0.01em; }
    .scb-ps-stop-dot {
      width: 9px; height: 9px; border-radius: 999px; border: 2px solid #cbd5e1;
      background: #fff; flex-shrink: 0; transition: all 0.15s;
    }
    .scb-ps-stop.is-active .scb-ps-stop-dot { border-color: var(--teal); background: var(--teal); }
    .scb-ps-stop[data-ps-level="0"].is-active .scb-ps-stop-dot { border-color: var(--green); background: var(--green); }
    .scb-ps-stop[data-ps-level="2"].is-active .scb-ps-stop-dot { border-color: var(--amber); background: var(--amber); }
    .scb-ps-stop[data-ps-level="3"].is-active .scb-ps-stop-dot { border-color: var(--red); background: var(--red); }
    .scb-ps-stop-sub { font-size: 11.5px; color: var(--muted); line-height: 1.35; }
    .scb-ps-meter {
      height: 6px; border-radius: 999px; background: var(--border); overflow: hidden; margin-top: 12px;
    }
    .scb-ps-meter-fill {
      height: 100%; width: 12%; border-radius: 999px; background: var(--green);
      transition: width 0.22s ease, background-color 0.22s ease;
    }
    .scb-ps-presets-bar {
      margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border);
      display: flex; flex-direction: column; gap: 8px;
    }
    .scb-ps-presets-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .scb-ps-presets-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
    .scb-preset-btn.is-active {
      background: var(--navy); color: #fff; border-color: var(--navy);
      box-shadow: 0 2px 6px rgba(11, 34, 57, 0.18);
    }

    .scb-ps-matrix { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start; }
    .scb-ps-axis { display: flex; flex-direction: column; gap: 12px; }
    .scb-ps-axis-private { border-top: 3px solid var(--green); }
    .scb-ps-axis-disclosed { border-top: 3px solid var(--amber); }
    .scb-ps-group-label {
      font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      color: var(--muted); margin-top: 2px;
    }

    /* Accessible pure-CSS toggle switch rows */
    .scb-ps-toggle-list { display: flex; flex-direction: column; gap: 8px; }
    .scb-ps-toggle {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border);
      background: var(--surface-muted); cursor: pointer; margin: 0;
      transition: border-color 0.14s, background-color 0.14s;
    }
    .scb-ps-toggle:hover { border-color: #94a3b8; background: #fff; }
    .scb-ps-toggle:has(input:checked) { border-color: var(--teal-border); background: var(--teal-soft); }
    .scb-ps-toggle-private:has(input:checked) { border-color: var(--green-border); background: var(--green-soft); }
    .scb-ps-toggle-warn:has(input:checked) { border-color: var(--amber-border); background: var(--amber-soft); }
    .scb-ps-toggle-body { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .scb-ps-toggle-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12.5px; font-weight: 700; color: var(--ink); }
    .scb-ps-toggle-desc { font-size: 11.5px; color: var(--muted); line-height: 1.35; }
    .scb-ps-switch { position: relative; width: 38px; height: 22px; flex-shrink: 0; }
    .scb-ps-switch input {
      position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer;
    }
    .scb-ps-switch-track {
      display: block; width: 38px; height: 22px; border-radius: 999px;
      background: #cbd5e1; transition: background-color 0.16s ease; position: relative;
    }
    .scb-ps-switch-track::after {
      content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px;
      border-radius: 999px; background: #fff; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
      transition: transform 0.16s ease;
    }
    .scb-ps-switch input:checked + .scb-ps-switch-track { background: var(--teal); }
    .scb-ps-toggle-private .scb-ps-switch input:checked + .scb-ps-switch-track { background: var(--green); }
    .scb-ps-toggle-warn .scb-ps-switch input:checked + .scb-ps-switch-track { background: var(--amber); }
    .scb-ps-switch input:checked + .scb-ps-switch-track::after { transform: translateX(16px); }
    .scb-ps-switch input:focus-visible + .scb-ps-switch-track { outline: 2px solid var(--blue); outline-offset: 2px; }

    /* Privacy Firewall Pipeline (V1) + Collapsed Tabbed Advanced Drawer */
    .scb-pipe-quickbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 10px 0 12px; border-bottom: 1px solid var(--border); margin-bottom: 14px;
    }
    .scb-pipe-quick-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .scb-pipe-quick-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); margin-right: 2px; }
    .scb-pipe-grid {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 3fr) 52px minmax(0, 2.2fr) minmax(0, 2.5fr);
      gap: 10px;
      align-items: stretch;
    }
    .scb-pipe-stage {
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface-muted);
      padding: 13px;
      display: flex;
      flex-direction: column;
      gap: 7px;
      min-width: 0;
    }
    .scb-pipe-stage-ram {
      border-color: var(--green-border);
      background: var(--green-soft);
    }
    .scb-pipe-stage-head {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin-bottom: 2px;
    }
    .scb-pipe-stage-ram .scb-pipe-stage-head { color: var(--green); }
    .scb-pipe-stage-consent .scb-pipe-stage-head { color: var(--amber); }
    .scb-pipe-stage-jwt .scb-pipe-stage-head { color: var(--blue); }

    .scb-pipe-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      text-align: left;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #fff;
      color: var(--muted);
      font-size: 12px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
      transition: border-color 0.14s, background-color 0.14s, color 0.14s, transform 0.1s;
    }
    .scb-pipe-btn:hover:not(:disabled) { border-color: #94a3b8; color: var(--ink); }
    .scb-pipe-btn:disabled { cursor: default; }
    .scb-pipe-btn.is-on {
      border-color: var(--blue-border);
      background: var(--blue-soft);
      color: var(--navy);
      font-weight: 700;
    }
    .scb-pipe-stage-ram .scb-pipe-btn {
      background: rgba(255, 255, 255, 0.72);
    }
    .scb-pipe-stage-ram .scb-pipe-btn.is-on {
      border-color: var(--green);
      background: #fff;
      color: var(--ink);
      font-weight: 700;
      box-shadow: 0 1px 2px rgba(4, 120, 87, 0.08);
    }
    .scb-pipe-btn-mark { font-size: 12px; flex-shrink: 0; }
    .scb-pipe-ram-foot {
      margin-top: auto;
      padding-top: 4px;
      font-size: 11px;
      color: var(--green);
      font-weight: 600;
    }

    .scb-pipe-firewall {
      border: 1.5px dashed var(--amber-border);
      border-radius: 12px;
      background-image: repeating-linear-gradient(
        -45deg,
        rgba(217, 119, 6, 0.1),
        rgba(217, 119, 6, 0.1) 7px,
        #fffbeb 7px,
        #fffbeb 14px
      );
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 10px 4px;
      text-align: center;
      user-select: none;
    }
    .scb-pipe-firewall-icon { font-size: 15px; line-height: 1; }
    .scb-pipe-firewall-label {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--amber);
      writing-mode: vertical-rl;
      transform: rotate(180deg);
    }

    .scb-pipe-gate-btn {
      width: 100%;
      text-align: left;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #fff;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.14s;
    }
    .scb-pipe-gate-btn:hover { border-color: #94a3b8; color: var(--ink); }
    .scb-pipe-gate-btn.is-active {
      border-color: var(--amber);
      background: var(--amber-soft);
      color: var(--amber);
      font-weight: 700;
      box-shadow: 0 0 0 2px rgba(180, 83, 9, 0.12);
    }
    .scb-pipe-gate-btn[data-pipe-gate="zero"].is-active {
      border-color: var(--green);
      background: var(--green-soft);
      color: var(--green);
      box-shadow: 0 0 0 2px rgba(4, 120, 87, 0.12);
    }
    .scb-pipe-custom-note {
      font-size: 11px;
      font-weight: 700;
      color: var(--blue);
      padding: 4px 8px;
      border-radius: 6px;
      background: var(--blue-soft);
      border: 1px solid var(--blue-border);
    }

    .scb-pipe-claims { display: flex; flex-wrap: wrap; gap: 6px; align-content: flex-start; }
    .scb-pipe-claim {
      display: inline-flex; align-items: center;
      padding: 3px 8px; border-radius: 6px;
      font-family: var(--mono); font-size: 11px; font-weight: 600;
      background: var(--blue-soft); color: var(--blue); border: 1px solid var(--blue-border);
      word-break: break-all;
    }
    .scb-pipe-claim-ok {
      background: var(--green-soft); color: var(--green); border-color: var(--green-border);
    }
    .scb-pipe-claim-warn {
      background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border);
    }
    .scb-pipe-jwt-empty { font-size: 11.5px; color: var(--muted); line-height: 1.4; }

    /* Collapsed-by-default Tabbed Advanced Drawer */
    .scb-adv-box {
      margin-top: 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface-muted);
      overflow: hidden;
    }
    .scb-adv-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 12px 14px;
      border: 0;
      background: transparent;
      color: var(--ink);
      text-align: left;
      font-family: inherit;
      cursor: pointer;
      transition: background-color 0.14s;
    }
    .scb-adv-toggle:hover { background: #fff; }
    .scb-adv-toggle-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .scb-adv-caret {
      width: 24px; height: 24px; border-radius: 6px;
      background: #e2e8f0; color: var(--navy);
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 12px; font-weight: 800; flex-shrink: 0;
    }
    .scb-adv-title { font-size: 13px; font-weight: 700; color: var(--navy); }
    .scb-adv-sub { font-size: 11.5px; color: var(--muted); }
    .scb-adv-toggle-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex-shrink: 0; }
    .scb-adv-action { font-size: 12px; font-weight: 700; color: var(--blue); }

    .scb-adv-body {
      border-top: 1px solid var(--border);
      background: #fff;
      padding: 16px;
    }
    .scb-adv-body[hidden] { display: none; }
    .scb-adv-tabs {
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
      border-bottom: 1px solid var(--border);
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .scb-adv-tab {
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-muted);
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.14s;
    }
    .scb-adv-tab:hover { border-color: #94a3b8; color: var(--ink); }
    .scb-adv-tab.is-active {
      background: var(--navy);
      color: #fff;
      border-color: var(--navy);
    }
    .scb-adv-pane { display: flex; flex-direction: column; gap: 12px; }
    .scb-adv-pane[hidden] { display: none; }
    .scb-adv-warn {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 10px 12px; border-radius: 8px;
      border: 1px solid var(--amber-border); background: var(--amber-soft);
      color: #78350f; font-size: 12px;
    }
    .scb-adv-warn[hidden] { display: none; }

    /* Bottom Launch + API Strip & Unified Input/Output Workspace (Layout #1) */
    .scb-ps-launch-grid { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 18px; align-items: start; }
    .scb-ps-launch-panel {
      display: flex; flex-direction: column; gap: 12px; padding: 16px;
      border-radius: 10px; border: 1px solid var(--border); background: var(--surface-muted);
    }
    .scb-io-workspace {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: stretch;
    }
    .scb-io-panel {
      display: flex; flex-direction: column; gap: 12px; padding: 16px;
      border-radius: 12px; border: 1px solid var(--border); min-width: 0;
    }
    .scb-io-panel-input {
      border-color: var(--blue-border); border-top: 3px solid var(--blue); background: #f8fbff;
    }
    .scb-io-panel-output {
      border-color: var(--border); border-top: 3px solid #64748b; background: var(--surface-muted);
    }
    .scb-io-panel-output.is-pending {
      border-color: var(--amber-border); border-top-color: #ea580c; background: #fffdf8;
    }
    .scb-io-panel-output.is-verified {
      border-color: var(--green-border); border-top-color: var(--green); background: #f7fdf9;
    }
    .scb-io-panel-output.is-redacted {
      border-color: var(--purple-border); border-top-color: var(--purple); background: #fbf9ff;
    }
    .scb-io-panel-output.is-canceled {
      border-color: var(--red-border); border-top-color: var(--red); background: #fffafa;
    }
    .scb-io-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }
    .scb-io-pill {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 6px;
      font-size: 11px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;
      border: 1px solid transparent; white-space: nowrap;
    }
    .scb-io-pill-input { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .scb-io-pill-output { background: #e2e8f0; color: #334155; border-color: #cbd5e1; }
    .scb-io-pill-output.is-pending { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
    .scb-io-pill-output.is-verified { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
    .scb-io-pill-output.is-redacted { background: var(--purple-soft); color: var(--purple); border-color: var(--purple-border); }
    .scb-io-pill-output.is-canceled { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .scb-io-code-wrap {
      border-radius: 10px; overflow: hidden; border: 1px solid #1e293b; background: #0f172a;
    }
    .scb-io-code-wrap-output {
      border-color: #134e4a; background: #091e1a;
    }
    .scb-io-code-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 7px 12px; background: #1e293b; border-bottom: 1px solid #334155;
      font-size: 11.5px; color: #cbd5e1;
    }
    .scb-io-code-wrap-output .scb-io-code-bar {
      background: #0d2b25; border-bottom-color: #115e59; color: #a7f3d0;
    }
    .scb-io-code-bar-left {
      display: flex; align-items: center; gap: 7px; min-width: 0; overflow: hidden;
    }
    .scb-io-code-bar-path {
      font-family: var(--mono); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .scb-io-code-method {
      padding: 1px 6px; border-radius: 4px; font-family: var(--mono); font-size: 10.5px; font-weight: 700;
      background: rgba(59, 130, 246, 0.24); color: #93c5fd; flex-shrink: 0;
    }
    .scb-io-code-wrap-output .scb-io-code-method {
      background: rgba(16, 185, 129, 0.24); color: #6ee7b7;
    }
    .scb-io-code-copy {
      border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.1);
      color: #f8fafc; border-radius: 6px; padding: 3px 9px; font-size: 11.5px; font-weight: 600;
      cursor: pointer; font-family: inherit; flex-shrink: 0; transition: background 0.14s;
    }
    .scb-io-code-copy:hover { background: rgba(255, 255, 255, 0.2); }
    .scb-io-code-wrap .scb-pre { margin: 0; border-radius: 0; max-height: 290px; background: transparent; }
    .scb-io-code-wrap-output .scb-pre { color: #d1fae5; }
    .scb-io-action-box {
      border-radius: 10px; border: 1px solid var(--border); background: #fff;
      padding: 13px; display: flex; flex-direction: column; gap: 10px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .scb-io-action-box.is-ready {
      border: 1.5px solid #fdba74; box-shadow: 0 2px 10px rgba(234, 88, 12, 0.08);
    }
    .scb-io-action-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .scb-io-btn-grow { flex: 1 1 170px; }
    .scb-btn-purple { background: var(--purple-soft); color: var(--purple); border-color: var(--purple-border); }
    .scb-btn-purple:hover { background: #ede9fe; }
    .scb-io-segmented {
      display: inline-flex; padding: 2px; border-radius: 7px; border: 1px solid var(--border);
      background: #fff; gap: 2px;
    }
    .scb-io-seg-btn {
      border: 0; background: transparent; color: var(--muted); border-radius: 5px;
      padding: 3px 9px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit;
    }
    .scb-io-seg-btn.is-active { background: var(--navy); color: #fff; }
    .scb-io-output-card {
      border-radius: 10px; border: 1px solid var(--border); background: #fff;
      padding: 13px; display: flex; flex-direction: column; gap: 10px;
    }
    .scb-io-output-card.is-empty {
      border-style: dashed; background: rgba(255, 255, 255, 0.72); text-align: center; padding: 18px 14px;
    }
    .scb-io-output-card.is-pending { border-color: var(--amber-border); background: var(--amber-soft); }
    .scb-io-output-card.is-verified { border-color: var(--green-border); background: #fff; }
    .scb-io-output-card.is-redacted { border-color: var(--purple-border); background: #fff; }
    .scb-io-proof-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .scb-io-proof-col {
      border-radius: 8px; border: 1px solid var(--border); background: var(--surface-muted);
      padding: 9px 10px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; color: var(--muted);
    }
    .scb-io-proof-col strong { color: var(--navy); font-size: 11.5px; }
    .scb-io-check-ok { color: var(--green); }
    .scb-io-check-withheld { color: var(--muted); }
    .scb-io-guarantees-strip {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
      margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--border);
    }
    .scb-io-dot {
      width: 7px; height: 7px; border-radius: 999px; display: inline-block; background: #10b981; flex-shrink: 0;
    }
    .scb-io-dot.is-amber { background: #f59e0b; }
    .scb-feed-item.is-selected {
      border-color: var(--navy); box-shadow: 0 0 0 1px var(--navy); background: #fff;
    }
    .scb-ps-summary-box {
      padding: 11px 12px; border-radius: 8px; border: 1px solid var(--green-border);
      background: var(--green-soft); font-size: 12px; color: #065f46; line-height: 1.45;
    }
    .scb-ps-summary-box.is-scoped { border-color: var(--teal-border); background: var(--teal-soft); color: #0f514e; }
    .scb-ps-summary-box.is-elevated { border-color: var(--amber-border); background: var(--amber-soft); color: #78350f; }
    .scb-ps-guarantees {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px;
    }
    .scb-ps-guarantee {
      padding: 9px 11px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--surface-muted); font-size: 11.5px; color: var(--muted); line-height: 1.4;
    }
    .scb-ps-guarantee strong { display: block; color: var(--navy); font-size: 12px; margin-bottom: 2px; }

    /* Pagination */
    .scb-pagination {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border);
      font-size: 12px; color: var(--muted);
    }
    .scb-pagination:empty { display: none; margin-top: 0; padding-top: 0; border-top: none; }
    .scb-pagination-controls { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .scb-pagination-select {
      padding: 4px 8px; border: 1px solid var(--border); border-radius: 7px;
      font-size: 12px; font-family: inherit; color: var(--ink); background: #fff;
    }

    @media (max-width: 900px) {
      .scb-header { position: static; }
      .scb-ps-spectrum-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .scb-ps-matrix, .scb-ps-launch-grid, .scb-io-workspace { grid-template-columns: minmax(0, 1fr); }
      .scb-io-guarantees-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .scb-pipe-grid { grid-template-columns: minmax(0, 1fr); }
      .scb-pipe-firewall { flex-direction: row; padding: 8px 12px; }
      .scb-pipe-firewall-label { writing-mode: horizontal-tb; transform: none; }
    }
    @media (max-width: 640px) {
      .scb-hero { padding: 20px; }
      .scb-card { padding: 16px; }
      .scb-tip-popover { left: auto; right: -8px; }
      .scb-ps-spectrum-grid, .scb-ps-guarantees, .scb-io-guarantees-strip, .scb-io-proof-grid { grid-template-columns: minmax(0, 1fr); }
    }
    @media (hover: none) and (pointer: coarse), (max-width: 780px) {
      input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]):not([type="hidden"]):not([type="color"]),
      select,
      textarea {
        font-size: 16px !important;
      }
    }
  </style>
  ${stampedExtraHead}
</head>
<body>
  <header class="scb-header">
    <nav class="scb-suite-bar" aria-label="23Pass live demos">
      <div class="scb-container scb-suite-inner">
        <span class="scb-suite-label">23Pass Live Demos</span>
        <span class="scb-suite-link active" aria-current="page"><span class="scb-suite-dot"></span>Conveyancing &amp; Advisory Portal</span>
        <a class="scb-suite-link" href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">NGINX Sidecar ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.verifyOrigin)}" target="_blank" rel="noopener noreferrer">23Verify™ ↗</a>
        <a class="scb-suite-link" href="${escapeHtml(config.vaultOrigin)}" target="_blank" rel="noopener noreferrer">23Vault™ ↗</a>
      </div>
    </nav>
    <div class="scb-container">
      <div class="scb-header-top">
        <a class="scb-brand" href="/">
          <div class="scb-brand-mark" aria-hidden="true">HC</div>
          <div>
            <div class="scb-brand-title">Harbour Conveyancing &amp; Advisory</div>
            <div class="scb-brand-sub">Law Practice Trust &amp; Tax Portal · 23Pass™ Live Demo (${escapeHtml(config.hostname)})</div>
          </div>
        </a>
        <div class="scb-header-badges">
          <span class="scb-pill-dark"><span class="scb-pill-live-dot"></span>Open Source Demo</span>
          <a class="scb-pill-dark" href="https://github.com/23Step/23pass-demos" target="_blank" rel="noopener noreferrer">GitHub Source ↗</a>
          <a class="scb-pill-dark" href="https://23pass.com.au/docs" target="_blank" rel="noopener noreferrer">23Pass Docs ↗</a>
        </div>
      </div>
    </div>
    <div class="scb-nav-wrap">
      <div class="scb-container">
        <nav class="scb-nav" aria-label="Client portal navigation">
          ${navItems
            .map(
              (item) =>
                `<a href="${item.href}" class="${opts.activeNav === item.id ? 'active' : ''}">${escapeHtml(item.label)}${item.tag ? `<span class="scb-nav-tag">${escapeHtml(item.tag)}</span>` : ''}</a>`,
            )
            .join('')}
        </nav>
      </div>
    </div>
  </header>

  <section class="scb-telemetry" aria-label="Live 23Pass Route Guard status">
    <div class="scb-container scb-telemetry-inner">
      <div class="scb-telemetry-items">
        <span class="scb-badge scb-badge-${meta.tone}">${escapeHtml(meta.label)}</span>
        <span class="scb-kv">Route: <code>${escapeHtml(routeLabel)}</code></span>
        <span class="scb-kv">Geo: <strong>${escapeHtml(countryLabel)}</strong> <code>${escapeHtml(asnLabel)}</code></span>
        <span class="scb-kv">Session: <strong>${escapeHtml(strengthLabel)}</strong></span>
        ${pass23?.userId ? `<span class="scb-kv">User: <code>${escapeHtml(maskUserId(pass23.userId))}</code></span>` : ''}
        <span class="scb-kv">Policy: <code>${policySummary.synced ? `synced · ${policySummary.protectedRoutesCount} routes` : 'unsynced'}</code></span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" id="scb-reset-cookie-btn" class="scb-btn scb-btn-sm scb-btn-outline" title="Clears local __Host-23pass_session cookie so you can re-test Route Guard verification">Clear 23Pass Cookie</button>
      </div>
    </div>
  </section>

  ${unconfiguredBanner}

  <main>
    <div class="scb-container">
      ${opts.bodyHtml}
    </div>
  </main>

  <footer class="scb-footer">
    <div class="scb-container">
      <div class="scb-footer-inner">
        <div>
          <strong>Harbour Conveyancing &amp; Advisory</strong> is a synthetic Australian conveyancing, legal &amp; accounting portal built to showcase
          <a href="https://23pass.com.au" target="_blank" rel="noopener noreferrer">23Pass™</a>
          <strong>Route Guard</strong> (<code>@23pass/node</code>), <strong>Action Guard</strong> (<code>/sdk.js</code>), and
          <strong>23Pass Identity</strong>.
          No real matters, trust funds, or client data are stored.
        </div>
        <div>
          Source: <a href="https://github.com/23Step/23pass-demos" target="_blank" rel="noopener noreferrer">23Step/23pass-demos ↗</a> · Auth: <code>${escapeHtml(config.authOrigin)}</code>
        </div>
      </div>
      <div class="scb-footer-demos" aria-label="All 23Pass live demos">
        <span class="scb-footer-demos-label">Live Demo Suite:</span>
        <span class="scb-footer-demo-active">Conveyancing &amp; Advisory Portal (Here)</span>
        <span>·</span>
        <a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">NGINX Sidecar ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer">Enterprise SSO ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.verifyOrigin)}" target="_blank" rel="noopener noreferrer">23Verify™ ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.vaultOrigin)}" target="_blank" rel="noopener noreferrer">23Vault™ ↗</a>
      </div>
    </div>
  </footer>

  <script${nonceAttr}>
    (function () {
      var resetBtns = document.querySelectorAll('#scb-reset-cookie-btn, [data-reset-23pass-cookie]');
      for (var i = 0; i < resetBtns.length; i++) {
        resetBtns[i].addEventListener('click', function () {
          var btn = this;
          var idleLabel = btn.textContent;
          btn.disabled = true;
          btn.textContent = 'Clearing...';
          fetch('/api/demo/reset-session', { method: 'POST', credentials: 'same-origin' })
            .then(function () { window.location.reload(); })
            .catch(function () {
              btn.disabled = false;
              btn.textContent = idleLabel;
            });
        });
      }
    })();
  </script>
  ${stampedExtraScripts}
</body>
</html>`;
}
