import type { DemoEnterpriseSsoConfig } from '../config.js';
import { findPersonaById } from '../enterprise-data.js';
import type { OidcDiscoverySnapshot } from '../oidc-client.js';
import type { DemoSsoSessionState } from '../types.js';

export type ActiveNavId = 'home' | 'login' | 'idp-3fa' | 'workspace' | 'inspector' | 'setup';

export interface PageRenderOptions {
  title: string;
  activeNav: ActiveNavId;
  config: DemoEnterpriseSsoConfig;
  session: DemoSsoSessionState;
  discovery: OidcDiscoverySnapshot;
  bodyHtml: string;
  includeClientScript?: boolean;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskSub(sub?: string | null): string {
  if (!sub) return '—';
  if (sub.length <= 16) return sub;
  return `${sub.slice(0, 10)}…${sub.slice(-4)}`;
}

export function formatStrengthBadge(strength: string | null | undefined): {
  label: string;
  tone: 'green' | 'blue' | 'amber' | 'slate';
} {
  switch (strength) {
    case 'strong':
      return { label: 'STRONG · 3-Factor', tone: 'green' };
    case 'standard':
      return { label: 'STANDARD · +ID & Selfie', tone: 'blue' };
    case 'lite':
      return { label: 'LITE · AU SMS / Bank', tone: 'amber' };
    default:
      return { label: 'Not Verified', tone: 'slate' };
  }
}

export function renderLayout(opts: PageRenderOptions): string {
  const { config, session, discovery } = opts;
  const auth = session.auth;
  const persona = findPersonaById(session.boundPersonaId);
  const strengthMeta = formatStrengthBadge(auth?.claims.kyc_strength);

  const navItems: Array<{ id: ActiveNavId; href: string; label: string; tag?: string }> = [
    { id: 'home', href: '/', label: 'Overview' },
    { id: 'login', href: '/login', label: '23Pass Login', tag: 'PKCE' },
    { id: 'idp-3fa', href: '/idp-3fa', label: 'Enterprise IdP 3FA', tag: 'Entra · Okta' },
    { id: 'workspace', href: '/workspace', label: 'Gated Workspace', tag: 'Step-Up' },
    { id: 'inspector', href: '/inspector', label: 'OIDC Inspector', tag: 'RS256' },
    { id: 'setup', href: '/setup', label: 'Architecture & Setup' },
  ];

  const unconfiguredBanner = !config.isConfigured
    ? `<div class="msso-banner msso-banner-warn">
        <div class="msso-container msso-banner-inner">
          <div>
            <strong>OIDC Client ID pending:</strong> Register <code>${escapeHtml(config.publicOrigin)}/auth/callback</code> in
            <a href="${escapeHtml(config.appOrigin)}/admin/login" target="_blank" rel="noopener noreferrer">${escapeHtml(config.appOrigin)}/admin/login</a>
            to activate live sign-in redirects against <code>${escapeHtml(config.authOrigin)}</code>. Live Discovery &amp; RS256 JWKS inspection is active now.
          </div>
          <a class="msso-btn msso-btn-sm msso-btn-dark" href="/setup">View Setup Steps</a>
        </div>
      </div>`
    : '';

  const noticeBanner = session.lastNotice
    ? `<div class="msso-container" style="margin-top: 16px;">
        <div class="msso-alert msso-alert-${escapeHtml(session.lastNotice.tone)}">
          <div>
            <strong>${escapeHtml(session.lastNotice.title)}</strong>
            <div class="msso-alert-msg">${escapeHtml(session.lastNotice.message)}</div>
          </div>
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${opts.activeNav === 'home' ? 'Meridian Australia · 23Pass™ Enterprise SSO & OIDC 3FA Demo' : `${escapeHtml(opts.title)} · Meridian Australia (23Pass™ Demo)`}</title>
  <meta name="description" content="Live Australian enterprise workforce demonstration of 23Pass™ Login (Passwordless PKCE OIDC) and 23Pass™ OIDC 3FA Provider (Microsoft Entra ID EAM, Okta, Cloudflare Access, Tailscale, AWS Cognito, Auth0, Keycloak) on scale-to-zero Google Cloud Run." />
  <style>
    :root {
      --obsidian: #0c1424;
      --obsidian-2: #15223b;
      --bg: #f3f6fb;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --ink: #0f172a;
      --muted: #475569;
      --border: #dce4f0;
      --orange: #ea580c;
      --orange-hover: #c2410c;
      --orange-soft: #fff7ed;
      --orange-border: #fed7aa;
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
      --radius: 12px;
      --shadow: 0 1px 3px rgba(12, 20, 36, 0.06), 0 6px 20px rgba(12, 20, 36, 0.05);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    }

    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); line-height: 1.5; -webkit-font-smoothing: antialiased; }
    a { color: var(--blue); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code, pre { font-family: var(--mono); }

    .msso-container { max-width: 1200px; margin: 0 auto; padding: 0 20px; }

    /* Header */
    .msso-header { background: var(--obsidian); color: #fff; border-bottom: 1px solid rgba(255,255,255,0.1); position: sticky; top: 0; z-index: 40; }
    .msso-header-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; flex-wrap: wrap; }
    .msso-brand { display: flex; align-items: center; gap: 11px; color: #fff; text-decoration: none; }
    .msso-brand:hover { text-decoration: none; opacity: 0.95; }
    .msso-brand-mark { width: 34px; height: 34px; border-radius: 9px; background: linear-gradient(135deg, #f97316, #ea580c); display: grid; place-items: center; font-weight: 800; font-size: 13px; color: #fff; box-shadow: 0 2px 10px rgba(234,88,12,0.4); flex-shrink: 0; letter-spacing: -0.02em; }
    .msso-brand-title { font-weight: 700; font-size: 15px; letter-spacing: -0.01em; line-height: 1.15; }
    .msso-brand-sub { font-size: 11px; color: #94a3b8; font-weight: 500; }
    .msso-header-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .msso-pill-dark { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.09); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.14); text-decoration: none; }
    .msso-pill-dark:hover { background: rgba(255,255,255,0.16); text-decoration: none; color: #fff; }
    .msso-dot { width: 7px; height: 7px; border-radius: 999px; display: inline-block; }
    .msso-dot-green { background: #34d399; }
    .msso-dot-amber { background: #fbbf24; }

    /* Nav */
    .msso-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; padding-bottom: 10px; }
    .msso-nav a { display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 8px; font-size: 12.5px; font-weight: 600; color: #cbd5e1; white-space: nowrap; transition: background 0.15s, color 0.15s; text-decoration: none; }
    .msso-nav a:hover { background: rgba(255,255,255,0.09); color: #fff; text-decoration: none; }
    .msso-nav a.active { background: #fff; color: var(--obsidian); }
    .msso-nav-tag { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: rgba(255,255,255,0.14); color: #f8fafc; }
    .msso-nav a.active .msso-nav-tag { background: var(--orange-soft); color: var(--orange); }

    /* Live OIDC Status Bar */
    .msso-status-bar { background: var(--surface); border-bottom: 1px solid var(--border); font-size: 12px; }
    .msso-status-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 9px; padding-bottom: 9px; flex-wrap: wrap; }
    .msso-status-items { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .msso-status-item { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
    .msso-status-item strong { color: var(--ink); font-weight: 600; }

    /* Banners & Alerts */
    .msso-banner { font-size: 12.5px; border-bottom: 1px solid var(--amber-border); }
    .msso-banner-warn { background: var(--amber-soft); color: #78350f; }
    .msso-banner-inner { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-top: 10px; padding-bottom: 10px; flex-wrap: wrap; }
    .msso-alert { border-radius: 10px; padding: 12px 15px; border: 1px solid var(--border); font-size: 13px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .msso-alert-msg { margin-top: 2px; opacity: 0.92; }
    .msso-alert-green { background: var(--green-soft); border-color: var(--green-border); color: #065f46; }
    .msso-alert-blue { background: var(--blue-soft); border-color: var(--blue-border); color: #1e3a8a; }
    .msso-alert-amber { background: var(--amber-soft); border-color: var(--amber-border); color: #78350f; }
    .msso-alert-red { background: var(--red-soft); border-color: var(--red-border); color: #991b1b; }

    /* Badges */
    .msso-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; border: 1px solid transparent; white-space: nowrap; }
    .msso-badge-green { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
    .msso-badge-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
    .msso-badge-amber { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
    .msso-badge-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
    .msso-badge-purple { background: var(--purple-soft); color: var(--purple); border-color: var(--purple-border); }
    .msso-badge-orange { background: var(--orange-soft); color: var(--orange); border-color: var(--orange-border); }
    .msso-badge-slate { background: var(--surface-muted); color: var(--muted); border-color: var(--border); }

    /* Buttons */
    .msso-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 9px 15px; border-radius: 9px; font-size: 13px; font-weight: 600; border: 1px solid var(--border); background: var(--surface); color: var(--ink); cursor: pointer; text-decoration: none; transition: all 0.15s ease; }
    .msso-btn:hover { background: var(--surface-muted); text-decoration: none; }
    .msso-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .msso-btn-primary { background: var(--orange); border-color: var(--orange); color: #fff; box-shadow: 0 2px 8px rgba(234,88,12,0.25); }
    .msso-btn-primary:hover { background: var(--orange-hover); border-color: var(--orange-hover); color: #fff; }
    .msso-btn-dark { background: var(--obsidian); border-color: var(--obsidian); color: #fff; }
    .msso-btn-dark:hover { background: var(--obsidian-2); color: #fff; }
    .msso-btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 7px; }
    .msso-btn-lg { padding: 12px 20px; font-size: 14px; border-radius: 10px; }

    /* Main & Cards */
    .msso-main { padding: 24px 0 56px; }
    .msso-hero { background: linear-gradient(135deg, var(--obsidian) 0%, #172747 65%, #1e325c 100%); color: #fff; border-radius: 16px; padding: 28px; box-shadow: var(--shadow); margin-bottom: 22px; position: relative; overflow: hidden; }
    .msso-hero h1 { margin: 8px 0 10px; font-size: clamp(24px, 3vw, 32px); line-height: 1.18; letter-spacing: -0.02em; }
    .msso-hero p { margin: 0 0 18px; color: #cbd5e1; max-width: 780px; font-size: 14.5px; }
    .msso-hero-actions { display: flex; gap: 10px; flex-wrap: wrap; }

    .msso-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .msso-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .msso-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    @media (max-width: 960px) { .msso-grid-3, .msso-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 680px) { .msso-grid-2, .msso-grid-3, .msso-grid-4 { grid-template-columns: 1fr; } }

    .msso-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; box-shadow: var(--shadow); }
    .msso-card h2 { margin: 0 0 6px; font-size: 17px; letter-spacing: -0.01em; }
    .msso-card h3 { margin: 0 0 6px; font-size: 15px; letter-spacing: -0.01em; }
    .msso-muted { color: var(--muted); font-size: 13px; }
    .msso-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin: 26px 0 12px; flex-wrap: wrap; }
    .msso-section-head h2 { margin: 0; font-size: 19px; letter-spacing: -0.015em; }

    /* Forms & Tables */
    .msso-field { margin-bottom: 13px; }
    .msso-field label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 5px; color: var(--ink); }
    .msso-input, .msso-select, .msso-textarea { width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid var(--border); background: #fff; color: var(--ink); font-size: 13.5px; font-family: inherit; }
    .msso-textarea { font-family: var(--mono); font-size: 12px; min-height: 92px; }
    .msso-checkbox { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; user-select: none; }
    .msso-pre { background: #0f172a; color: #e2e8f0; border-radius: 10px; padding: 13px 15px; font-size: 12px; line-height: 1.55; overflow-x: auto; margin: 8px 0 0; }
    .msso-kv { display: grid; grid-template-columns: 170px 1fr; gap: 6px 12px; font-size: 12.5px; }
    .msso-kv dt { color: var(--muted); font-weight: 600; }
    .msso-kv dd { margin: 0; word-break: break-all; }
    @media (max-width: 600px) { .msso-kv { grid-template-columns: 1fr; } }

    .msso-table-wrap { overflow-x: auto; }
    .msso-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .msso-table th, .msso-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    .msso-table th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); background: var(--surface-muted); }

    .msso-tier-card { border: 1.5px solid var(--border); border-radius: 11px; padding: 14px; background: var(--surface); display: flex; flex-direction: column; gap: 8px; }
    .msso-tier-card.active { border-color: var(--orange); background: var(--orange-soft); }

    /* Onboarding Architecture Diagram */
    .msso-diagram-card { margin-bottom: 22px; }
    .msso-diagram-wrap { overflow-x: auto; background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-top: 8px; }
    .msso-diagram-svg { width: 100%; min-width: 680px; height: auto; display: block; }
    .msso-diagram-notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 14px; }
    .msso-diagram-note { background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
    .msso-diagram-note strong { color: var(--obsidian); font-size: 12.5px; }

    /* 23Pass Live Demo Suite Switcher */
    .msso-suite-bar { background: rgba(5, 10, 20, 0.62); border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; }
    .msso-suite-inner { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; padding-bottom: 6px; }
    .msso-suite-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #94a3b8; margin-right: 4px; flex-shrink: 0; white-space: nowrap; }
    .msso-suite-link { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; color: #cbd5e1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); text-decoration: none; flex-shrink: 0; white-space: nowrap; }
    .msso-suite-link:hover { background: rgba(255,255,255,0.15); color: #fff; text-decoration: none; }
    .msso-suite-link.active { background: rgba(234,88,12,0.26); border-color: rgba(234,88,12,0.72); color: #fff; }
    .msso-suite-dot { width: 6px; height: 6px; border-radius: 999px; background: #fb923c; display: inline-block; }
    .msso-suite-sep { width: 1px; height: 14px; background: rgba(255,255,255,0.16); margin: 0 4px; flex-shrink: 0; }
    .msso-suite-cta { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .msso-suite-btn { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; text-decoration: none; white-space: nowrap; }
    .msso-suite-btn-orange { background: var(--orange); color: #fff; border: 1px solid rgba(255,255,255,0.14); }
    .msso-suite-btn-orange:hover { background: var(--orange-hover); color: #fff; text-decoration: none; }
    .msso-suite-btn-ghost { background: rgba(255,255,255,0.08); color: #f8fafc; border: 1px solid rgba(255,255,255,0.18); }
    .msso-suite-btn-ghost:hover { background: rgba(255,255,255,0.16); color: #fff; text-decoration: none; }

    /* MSP Client Branding Preview & Compliance Pack */
    .msso-brand-tabs { display: flex; gap: 7px; flex-wrap: wrap; margin: 10px 0 14px; }
    .msso-brand-tab { padding: 6px 11px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-muted); color: var(--ink); font-size: 12px; font-weight: 600; cursor: pointer; font-family: inherit; }
    .msso-brand-tab.active { background: var(--obsidian); color: #fff; border-color: var(--obsidian); }
    .msso-brand-preview { border: 1.5px solid var(--border); border-radius: 12px; padding: 16px; background: var(--surface-muted); }
    .msso-brand-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding-bottom: 11px; margin-bottom: 11px; border-bottom: 1px solid var(--border); }
    .msso-brand-preview-id { display: flex; align-items: center; gap: 10px; }
    .msso-brand-avatar { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; font-weight: 800; font-size: 12px; color: #fff; background: #ea580c; flex-shrink: 0; }
    .msso-brand-avatar--law { background: #1e3a8a; }
    .msso-brand-avatar--health { background: #047857; }
    .msso-brand-avatar--tax { background: #6d28d9; }
    .msso-conv-strip { margin-top: 26px; background: linear-gradient(135deg, var(--obsidian) 0%, #192b4d 100%); color: #fff; border-radius: 14px; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; border: 1px solid rgba(234,88,12,0.35); }
    .msso-conv-strip h3 { margin: 0 0 4px; font-size: 17px; color: #fff; }
    .msso-conv-strip p { margin: 0; font-size: 13px; color: #cbd5e1; max-width: 660px; }
    .msso-conv-actions { display: flex; gap: 9px; flex-wrap: wrap; }
    .msso-btn-conv-ghost { background: rgba(255,255,255,0.1); color: #fff; border-color: rgba(255,255,255,0.22); }
    .msso-btn-conv-ghost:hover { background: rgba(255,255,255,0.2); color: #fff; }
    .msso-btn-conv-subtle { background: rgba(255,255,255,0.06); color: #e2e8f0; border-color: rgba(255,255,255,0.18); }
    .msso-btn-conv-subtle:hover { background: rgba(255,255,255,0.15); color: #fff; }
    .msso-msp-grid { margin-bottom: 22px; }
    .msso-card-top-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .msso-card-top-row h3 { margin: 0; }
    .msso-mt-6 { margin-top: 6px; }
    .msso-brand-name { font-weight: 700; font-size: 14px; }
    .msso-brand-meta { font-size: 11.5px; }
    .msso-brand-prompt { font-size: 12.5px; color: var(--ink); margin-bottom: 8px; }
    .msso-brand-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--muted); }

    .msso-footer { border-top: 1px solid var(--border); background: var(--surface); padding: 20px 0; color: var(--muted); font-size: 12px; }
    .msso-footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .msso-footer-demos { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 10px; margin-top: 12px; border-top: 1px solid var(--border); font-size: 11.5px; }
    .msso-footer-demos-label { font-weight: 700; color: var(--ink); text-transform: uppercase; letter-spacing: 0.04em; font-size: 10.5px; }
    .msso-footer-demo-active { font-weight: 700; color: var(--orange); }

    @media (max-width: 900px) {
      .msso-header { position: static; }
    }
  </style>
</head>
<body>
  <header class="msso-header">
    <nav class="msso-suite-bar" aria-label="23Pass live demos">
      <div class="msso-container msso-suite-inner">
        <span class="msso-suite-label">Buyer Demos</span>
        <a class="msso-suite-link" href="${escapeHtml(config.siteOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <span class="msso-suite-link active" aria-current="page"><span class="msso-suite-dot"></span>Enterprise SSO &amp; MSP</span>
        <a class="msso-suite-link" href="${escapeHtml(config.bankDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <a class="msso-suite-link" href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <a class="msso-suite-link" href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <div class="msso-suite-cta">
          <a class="msso-suite-btn msso-suite-btn-ghost" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing</a>
          <a class="msso-suite-btn msso-suite-btn-orange" href="${escapeHtml(config.appOrigin)}/admin/login?view=oidc_3fa" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
        </div>
      </div>
    </nav>
    <div class="msso-container">
      <div class="msso-header-top">
        <a class="msso-brand" href="/">
          <div class="msso-brand-mark">M·AU</div>
          <div>
            <div class="msso-brand-title">Meridian Australia · Enterprise SSO Portal</div>
            <div class="msso-brand-sub">23Pass™ Login &amp; OIDC 3FA Provider Live Demo · ${escapeHtml(config.hostname)}</div>
          </div>
        </a>
        <div class="msso-header-badges">
          <span class="msso-pill-dark">
            <span class="msso-dot ${discovery.ok ? 'msso-dot-green' : 'msso-dot-amber'}"></span>
            OIDC Discovery ${discovery.ok ? `OK (${discovery.jwksKeyCount} RS256 key${discovery.jwksKeyCount === 1 ? '' : 's'})` : 'Standby'}
          </span>
          <a class="msso-pill-dark" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">
            Pricing &amp; MSP Plans ↗
          </a>
          <a class="msso-pill-dark" href="${escapeHtml(config.appOrigin)}/docs#oidc-3fa" target="_blank" rel="noopener noreferrer">
            23Pass Docs ↗
          </a>
        </div>
      </div>
      <nav class="msso-nav" aria-label="Enterprise Demo Navigation">
        ${navItems
          .map(
            (item) =>
              `<a href="${item.href}" class="${opts.activeNav === item.id ? 'active' : ''}">${escapeHtml(item.label)}${
                item.tag ? `<span class="msso-nav-tag">${escapeHtml(item.tag)}</span>` : ''
              }</a>`,
          )
          .join('')}
      </nav>
    </div>
  </header>

  <div class="msso-status-bar">
    <div class="msso-container msso-status-inner">
      <div class="msso-status-items">
        <span class="msso-badge msso-badge-${auth ? strengthMeta.tone : 'slate'}">
          ${auth ? `Verified · ${escapeHtml(strengthMeta.label)}` : 'Signed Out · No Active OIDC Session'}
        </span>
        ${
          auth?.claims.hardware_key_verified
            ? '<span class="msso-badge msso-badge-purple">FIDO2 Hardware Key (AAL3)</span>'
            : ''
        }
        <span class="msso-status-item">Pairwise <code>sub</code>: <strong><code>${escapeHtml(maskSub(auth?.claims.sub))}</code></strong></span>
        <span class="msso-status-item">Flow: <strong>${escapeHtml(auth?.scenarioLabel ?? 'None yet')}</strong></span>
        ${
          persona
            ? `<span class="msso-status-item">Bound Staff: <strong>${escapeHtml(persona.email)}</strong></span>`
            : ''
        }
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        ${
          auth
            ? `<form method="post" action="/auth/logout" style="margin:0;">
                 <button type="submit" class="msso-btn msso-btn-sm">Sign Out</button>
               </form>`
            : `<a class="msso-btn msso-btn-sm msso-btn-primary" href="/login">Continue with 23Pass™</a>`
        }
        <form method="post" action="/api/demo/reset-session" style="margin:0;">
          <button type="submit" class="msso-btn msso-btn-sm" title="Clear local demo session and audit timeline">Reset</button>
        </form>
      </div>
    </div>
  </div>

  ${unconfiguredBanner}
  ${noticeBanner}

  <main class="msso-main">
    <div class="msso-container">
      ${opts.bodyHtml}
      <section class="msso-conv-strip" aria-label="Deploy 23Pass for your organisation or MSP clients">
        <div>
          <h3>Deploy Branded Entra ID 3FA &amp; Passwordless Login in 5 Minutes</h3>
          <p>
            Start free with 25 new onboardings/mo &amp; unlimited A$0 returning Passkeys, or roll out
            across 15 client workspaces with <strong>Agency / MSP (A$749/mo annual)</strong> and
            <strong>Business (A$479/mo annual)</strong>.
          </p>
        </div>
        <div class="msso-conv-actions">
          <a class="msso-btn msso-btn-primary" href="${escapeHtml(config.appOrigin)}/admin/login?view=oidc_3fa" target="_blank" rel="noopener noreferrer">Start Free Sandbox →</a>
          <a class="msso-btn msso-btn-conv-ghost" href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">View AUD Pricing</a>
          <a class="msso-btn msso-btn-conv-subtle" href="${escapeHtml(config.siteOrigin)}/pricing#enterprise" target="_blank" rel="noopener noreferrer">Book Entra EAM Call</a>
        </div>
      </section>
    </div>
  </main>

  <footer class="msso-footer">
    <div class="msso-container">
      <div class="msso-footer-inner">
        <div>
          <strong>Meridian Australia</strong> is a fictional ASX-200 enterprise demonstration hosted in Sydney (<code>${escapeHtml(config.runtime.region)}</code>) behind Cloudflare Workers.
        </div>
        <div>
          <a href="${escapeHtml(config.siteOrigin)}/pricing" target="_blank" rel="noopener noreferrer">AUD Pricing</a> ·
          <a href="${escapeHtml(config.appOrigin)}/admin/login?view=oidc_3fa" target="_blank" rel="noopener noreferrer">Free Sandbox</a> ·
          Issuer: <code>${escapeHtml(config.authOrigin)}</code> · RS256 OIDC + PKCE S256
        </div>
      </div>
      <div class="msso-footer-demos" aria-label="All 23Pass live demos">
        <span class="msso-footer-demos-label">Buyer Demos:</span>
        <a href="${escapeHtml(config.siteOrigin)}/identity#live-demo" target="_blank" rel="noopener noreferrer">Identity &amp; Age ↗</a>
        <span>·</span>
        <span class="msso-footer-demo-active">Enterprise SSO &amp; MSP (Here)</span>
        <span>·</span>
        <a href="${escapeHtml(config.bankDemoOrigin)}" target="_blank" rel="noopener noreferrer">Banking SDK ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.cloudflareDemoOrigin)}" target="_blank" rel="noopener noreferrer">Cloudflare Edge ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer">Login Edge ↗</a>
        <span>|</span>
        <span class="msso-footer-demos-label">Dev Tools:</span>
        <a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer">NGINX Sidecar ↗</a>
        <span>·</span>
        <a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer">OIDC Playground ↗</a>
      </div>
    </div>
  </footer>
  ${opts.includeClientScript ? '<script src="/assets/demo-sso.js" defer></script>' : ''}
</body>
</html>`;
}
