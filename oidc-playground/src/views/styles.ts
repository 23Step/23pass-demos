export const PLAYGROUND_CSS = `:root {
  --navy: #0b1f3a;
  --navy-2: #122d52;
  --navy-soft: #e9eff7;
  --bg: #f4f7fb;
  --surface: #ffffff;
  --surface-muted: #f8fafc;
  --code-bg: #0f172a;
  --code-ink: #e2e8f0;
  --ink: #0f172a;
  --muted: #475569;
  --border: #dde5f0;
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
  --jwt-head: #f87171;
  --jwt-body: #c084fc;
  --jwt-sig: #38bdf8;
  --radius: 12px;
  --shadow: 0 1px 3px rgba(11, 31, 58, 0.06), 0 4px 16px rgba(11, 31, 58, 0.04);
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
}

* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--blue); text-decoration: none; }
a:hover { text-decoration: underline; }
code, pre { font-family: var(--mono); }

.pg-container { max-width: 1380px; margin: 0 auto; padding: 0 20px; }

/* Header */
.pg-header {
  background: var(--navy);
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  position: sticky;
  top: 0;
  z-index: 40;
}
.pg-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding-top: 12px;
  padding-bottom: 12px;
  flex-wrap: wrap;
}
.pg-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  color: #fff;
  text-decoration: none;
}
.pg-brand:hover { text-decoration: none; opacity: 0.96; }
.pg-brand-mark {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: linear-gradient(135deg, #f97316, #ea580c);
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 14px;
  color: #fff;
  box-shadow: 0 2px 8px rgba(234, 88, 12, 0.35);
  flex-shrink: 0;
}
.pg-brand-title { font-weight: 700; font-size: 15.5px; letter-spacing: -0.01em; line-height: 1.15; }
.pg-brand-sub { font-size: 11.5px; color: #94a3b8; font-weight: 500; }
.pg-header-links { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pg-pill-dark {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.09);
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.15);
  text-decoration: none;
}
.pg-pill-dark:hover { background: rgba(255, 255, 255, 0.16); color: #fff; text-decoration: none; }
.pg-live-dot { width: 7px; height: 7px; border-radius: 999px; background: #34d399; display: inline-block; }

/* Telemetry bar */
.pg-bar {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}
.pg-bar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 9px;
  padding-bottom: 9px;
  flex-wrap: wrap;
}
.pg-bar-items { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.pg-kv { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
.pg-kv code {
  background: var(--surface-muted);
  border: 1px solid var(--border);
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--ink);
}

/* Main Layout */
main { padding: 22px 0 60px; }

.pg-hero {
  background: linear-gradient(135deg, var(--navy) 0%, #15345e 60%, #1b4376 100%);
  color: #fff;
  border-radius: 14px;
  padding: 22px 24px;
  margin-bottom: 18px;
  box-shadow: var(--shadow);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.pg-hero h1 {
  margin: 4px 0 6px;
  font-size: clamp(20px, 2.5vw, 27px);
  line-height: 1.18;
  letter-spacing: -0.02em;
}
.pg-hero p { margin: 0; color: #dbeafe; font-size: 13.5px; max-width: 780px; }
.pg-hero-meta { display: flex; gap: 8px; flex-wrap: wrap; }

.pg-banner {
  border-radius: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border: 1px solid var(--border);
}
.pg-banner-warn { background: var(--amber-soft); border-color: var(--amber-border); color: #78350f; }
.pg-banner-info { background: var(--blue-soft); border-color: var(--blue-border); color: #1e3a8a; }
.pg-banner-error { background: var(--red-soft); border-color: var(--red-border); color: #7f1d1d; }
.pg-banner-success { background: var(--green-soft); border-color: var(--green-border); color: #065f46; }

/* Workspace Grid */
.pg-grid {
  display: grid;
  grid-template-columns: minmax(360px, 500px) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}
.pg-grid > * { min-width: 0; }
@media (max-width: 1040px) {
  .pg-grid { grid-template-columns: minmax(0, 1fr); }
}

.pg-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.pg-card + .pg-card { margin-top: 16px; }
.pg-card-head {
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
  background: var(--surface-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.pg-card-head h2, .pg-card-head h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.pg-card-body { padding: 16px 18px; }

/* Presets */
.pg-presets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 8px;
  margin-bottom: 16px;
}
.pg-preset-btn {
  text-align: left;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 9px 11px;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
  font-family: inherit;
  color: var(--ink);
}
.pg-preset-btn:hover { border-color: #94a3b8; background: #fff; }
.pg-preset-btn.active {
  border-color: var(--orange);
  background: var(--orange-soft);
  box-shadow: 0 0 0 2px rgba(234, 88, 12, 0.14);
}
.pg-preset-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
.pg-preset-name { font-size: 12.5px; font-weight: 700; line-height: 1.25; }
.pg-preset-desc { font-size: 11px; color: var(--muted); line-height: 1.35; }

/* Forms */
.pg-field { margin-bottom: 13px; }
.pg-field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (max-width: 520px) { .pg-field-row { grid-template-columns: 1fr; } }
.pg-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 5px;
}
.pg-label-hint { font-weight: 500; color: var(--muted); font-size: 11px; }
.pg-input, .pg-select, .pg-textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: inherit;
  color: var(--ink);
  background: #fff;
}
.pg-input-mono, .pg-textarea { font-family: var(--mono); font-size: 12px; }
.pg-textarea { min-height: 110px; resize: vertical; }
.pg-input:focus, .pg-select:focus, .pg-textarea:focus {
  outline: none;
  border-color: var(--orange);
  box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.14);
}

.pg-checks-row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
.pg-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
}
.pg-seg {
  display: inline-flex;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
  width: 100%;
}
.pg-seg button {
  flex: 1;
  border: none;
  background: transparent;
  padding: 7px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  cursor: pointer;
  font-family: inherit;
}
.pg-seg button.active {
  background: var(--navy);
  color: #fff;
}
.pg-seg button:disabled { opacity: 0.48; cursor: not-allowed; }

/* Buttons */
.pg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid transparent;
  border-radius: 9px;
  padding: 9px 14px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.14s, border-color 0.14s, transform 0.1s;
  font-family: inherit;
}
.pg-btn:hover { text-decoration: none; }
.pg-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.pg-btn-primary { background: var(--orange); color: #fff; }
.pg-btn-primary:hover:not(:disabled) { background: var(--orange-hover); color: #fff; }
.pg-btn-dark { background: var(--navy); color: #fff; }
.pg-btn-dark:hover:not(:disabled) { background: var(--navy-2); color: #fff; }
.pg-btn-outline { background: #fff; color: var(--ink); border-color: var(--border); }
.pg-btn-outline:hover:not(:disabled) { background: var(--surface-muted); border-color: #94a3b8; }
.pg-btn-danger { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
.pg-btn-danger:hover:not(:disabled) { background: #fee2e2; }
.pg-btn-sm { padding: 5px 9px; font-size: 11.5px; border-radius: 7px; }
.pg-btn-lg { padding: 11px 18px; font-size: 14px; width: 100%; }

/* Badges */
.pg-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid transparent;
  white-space: nowrap;
}
.pg-badge-green { background: var(--green-soft); color: var(--green); border-color: var(--green-border); }
.pg-badge-red { background: var(--red-soft); color: var(--red); border-color: var(--red-border); }
.pg-badge-amber { background: var(--amber-soft); color: var(--amber); border-color: var(--amber-border); }
.pg-badge-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--blue-border); }
.pg-badge-orange { background: var(--orange-soft); color: var(--orange); border-color: var(--orange-border); }
.pg-badge-slate { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }

/* Tabs */
.pg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 14px;
  background: var(--surface-muted);
  border-bottom: 1px solid var(--border);
}
.pg-tab {
  border: 1px solid transparent;
  background: transparent;
  padding: 7px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
  cursor: pointer;
  white-space: nowrap;
  font-family: inherit;
  transition: background 0.14s, color 0.14s, border-color 0.14s;
}
.pg-tab:hover { color: var(--ink); background: rgba(11, 31, 58, 0.05); }
.pg-tab.active {
  background: var(--surface);
  color: var(--navy);
  border-color: var(--border);
  box-shadow: 0 1px 2px rgba(11, 31, 58, 0.06);
}
.pg-tab-panel { display: none; padding: 18px; }
.pg-tab-panel.active { display: block; }

/* Code & JSON blocks */
.pg-code {
  background: var(--code-bg);
  color: var(--code-ink);
  border-radius: 9px;
  padding: 12px 14px;
  font-size: 12px;
  line-height: 1.5;
  overflow-x: auto;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
}
.pg-code-wrap { position: relative; }
.pg-code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.pg-code-title { font-size: 12px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.03em; }

.pg-jwt-box {
  background: var(--code-bg);
  border-radius: 9px;
  padding: 12px 14px;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.55;
  word-break: break-all;
}
.pg-jwt-h { color: var(--jwt-head); }
.pg-jwt-p { color: var(--jwt-body); }
.pg-jwt-s { color: var(--jwt-sig); }
.pg-jwt-dot { color: #94a3b8; font-weight: 700; }

/* Tables & Checklists */
.pg-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.pg-table th, .pg-table td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.pg-table th {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--muted);
  background: var(--surface-muted);
}
.pg-table td code { word-break: break-all; font-size: 11.5px; }

.pg-checklist {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pg-check-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  font-size: 12.5px;
}
.pg-check-item.pass { border-color: var(--green-border); background: var(--green-soft); }
.pg-check-item.fail { border-color: var(--red-border); background: var(--red-soft); }
.pg-check-item.warn { border-color: var(--amber-border); background: var(--amber-soft); }
.pg-check-item-title { font-weight: 700; color: var(--ink); }
.pg-check-item-detail { font-size: 11.5px; color: var(--muted); font-family: var(--mono); word-break: break-word; margin-top: 2px; }

/* Summary Stat Cards */
.pg-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}
.pg-stat {
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px 12px;
  background: var(--surface-muted);
}
.pg-stat-k { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.03em; }
.pg-stat-v { font-size: 13.5px; font-weight: 700; color: var(--ink); font-family: var(--mono); margin-top: 3px; word-break: break-all; }

.pg-split-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (max-width: 780px) { .pg-split-2 { grid-template-columns: 1fr; } }

.pg-stack { display: flex; flex-direction: column; gap: 14px; }
.pg-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pg-row-between { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pg-muted { color: var(--muted); font-size: 12.5px; }
.pg-hidden { display: none !important; }

.pg-empty {
  text-align: center;
  padding: 36px 20px;
  border: 1.5px dashed var(--border);
  border-radius: 10px;
  background: var(--surface-muted);
}
.pg-empty h3 { margin: 0 0 6px; font-size: 15px; }
.pg-empty p { margin: 0 auto 14px; max-width: 460px; font-size: 13px; color: var(--muted); }

.pg-footer {
  border-top: 1px solid var(--border);
  background: var(--surface);
  padding: 16px 0;
  font-size: 12px;
  color: var(--muted);
}
.pg-footer-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

/* 23Pass Live Demo Suite Switcher */
.pg-suite-bar {
  background: rgba(5, 14, 28, 0.55);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11.5px;
}
.pg-suite-inner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 6px;
  padding-bottom: 6px;
}
.pg-suite-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #94a3b8;
  margin-right: 4px;
  flex-shrink: 0;
  white-space: nowrap;
}
.pg-suite-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  text-decoration: none;
  flex-shrink: 0;
  white-space: nowrap;
  transition: background 0.12s, color 0.12s, border-color 0.12s;
}
.pg-suite-link:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  text-decoration: none;
}
.pg-suite-link.active {
  background: rgba(234, 88, 12, 0.22);
  border-color: rgba(249, 115, 22, 0.65);
  color: #fff;
}
.pg-suite-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #fb923c;
  display: inline-block;
}
.pg-footer-demos {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 11.5px;
}
.pg-footer-demos-label {
  font-weight: 700;
  color: var(--ink);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-size: 10.5px;
}
.pg-footer-demo-active {
  font-weight: 700;
  color: var(--orange);
}

.pg-center { justify-content: center; }
.pg-mb-4 { margin-bottom: 4px; }
.pg-mb-6 { margin-bottom: 6px; }
.pg-mb-14 { margin-bottom: 14px; }
.pg-mt-6 { margin-top: 6px; }
.pg-scroll-x { overflow-x: auto; }
.pg-align-end { display: flex; align-items: flex-end; padding-bottom: 6px; }

/* Onboarding Protocol Diagram */
.pg-diagram-card {
  margin-bottom: 18px;
}
.pg-diagram-summary {
  list-style: none;
  cursor: pointer;
  padding: 13px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  background: var(--surface-muted);
  border-bottom: 1px solid transparent;
  user-select: none;
}
.pg-diagram-summary::-webkit-details-marker { display: none; }
.pg-diagram-card[open] .pg-diagram-summary {
  border-bottom-color: var(--border);
}
.pg-diagram-summary-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.pg-diagram-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--navy);
}
.pg-diagram-toggle {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.pg-diagram-body {
  padding: 14px 18px 16px;
}
.pg-diagram-wrap {
  overflow-x: auto;
  background: #f8fafc;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px;
}
.pg-diagram-svg {
  width: 100%;
  min-width: 680px;
  height: auto;
  display: block;
}
.pg-diagram-notes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.pg-diagram-note {
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--muted);
}
.pg-diagram-note strong {
  color: var(--navy);
  font-size: 12.5px;
}

.pg-suite-cta {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.pg-suite-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}
.pg-suite-btn-orange {
  background: var(--orange);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.16);
}
.pg-suite-btn-orange:hover {
  background: #c2410c;
  color: #fff;
  text-decoration: none;
}
.pg-suite-btn-ghost {
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.18);
}
.pg-suite-btn-ghost:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  text-decoration: none;
}
.pg-suite-label-gap {
  margin-left: 6px;
}
.pg-conv-strip {
  margin-top: 24px;
  background: linear-gradient(135deg, #0b1f3a 0%, #163763 100%);
  color: #fff;
  border-radius: 14px;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  border: 1px solid rgba(234, 88, 12, 0.36);
}
.pg-conv-strip h3 {
  margin: 0 0 4px;
  font-size: 16.5px;
  color: #fff;
}
.pg-conv-strip p {
  margin: 0;
  font-size: 13px;
  color: #dbeafe;
  max-width: 650px;
}
.pg-conv-actions {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
}
.pg-conv-btn-ghost {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  border-color: rgba(255, 255, 255, 0.24);
}
.pg-conv-btn-ghost:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

@media (max-width: 900px) {
  .pg-header { position: static; }
}
`;
