export const PLAYGROUND_CLIENT_JS = `(() => {
  'use strict';

  const stateEl = document.getElementById('playground-state');
  const BOOT = stateEl ? JSON.parse(stateEl.textContent || '{}') : {};

  function el(id) {
    return document.getElementById(id);
  }

  function escHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function prettyJson(val) {
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  }

  async function copyText(text, btn) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = orig;
        }, 1400);
      }
    } catch {
      // Clipboard blocked
    }
  }

  // Global copy buttons
  document.addEventListener('click', (ev) => {
    const target = ev.target instanceof Element ? ev.target.closest('[data-copy-target],[data-copy-text]') : null;
    if (!target) return;
    const direct = target.getAttribute('data-copy-text');
    if (direct !== null) {
      void copyText(direct, target);
      return;
    }
    const targetId = target.getAttribute('data-copy-target');
    if (targetId) {
      const node = el(targetId);
      if (node) void copyText(node.textContent || '', target);
    }
  });

  // Inspector Tabs
  const tabButtons = Array.from(document.querySelectorAll('[data-pg-tab]'));
  const tabPanels = Array.from(document.querySelectorAll('[data-pg-panel]'));
  function activateTab(name) {
    for (const btn of tabButtons) {
      btn.classList.toggle('active', btn.getAttribute('data-pg-tab') === name);
    }
    for (const panel of tabPanels) {
      panel.classList.toggle('active', panel.getAttribute('data-pg-panel') === name);
    }
  }
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-pg-tab');
      if (tab) activateTab(tab);
    });
  }

  // Snippet sub-tabs
  const snipButtons = Array.from(document.querySelectorAll('[data-snip-tab]'));
  const snipPanels = Array.from(document.querySelectorAll('[data-snip-panel]'));
  function activateSnip(name) {
    for (const btn of snipButtons) {
      btn.classList.toggle('active', btn.getAttribute('data-snip-tab') === name);
    }
    for (const panel of snipPanels) {
      panel.classList.toggle('pg-hidden', panel.getAttribute('data-snip-panel') !== name);
    }
  }
  for (const btn of snipButtons) {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-snip-tab');
      if (tab) activateSnip(tab);
    });
  }

  // Builder form controls
  let clientMode = BOOT.defaultClientConfigured ? 'default' : 'custom';
  let activePresetId = BOOT.initialPresetId || 'login_lite';

  const btnModeDefault = el('btn-mode-default');
  const btnModeCustom = el('btn-mode-custom');
  const defaultClientInfo = el('default-client-info');
  const customClientFields = el('custom-client-fields');
  const inpClientId = el('inp-client-id');
  const selTokenAuth = el('sel-token-auth');
  const selResponseType = el('sel-response-type');
  const selResponseMode = el('sel-response-mode');
  const selAcr = el('sel-acr');
  const inpAcrCustom = el('inp-acr-custom');
  const inpScope = el('inp-scope');
  const selPrompt = el('sel-prompt');
  const inpMaxAge = el('inp-max-age');
  const chkPkce = el('chk-pkce');
  const scopeCheckboxes = Array.from(document.querySelectorAll('[data-scope-tok]'));
  const presetButtons = Array.from(document.querySelectorAll('[data-preset-id]'));

  function setClientMode(nextMode) {
    if (nextMode === 'default' && !BOOT.defaultClientConfigured) {
      nextMode = 'custom';
    }
    clientMode = nextMode;
    if (btnModeDefault) btnModeDefault.classList.toggle('active', clientMode === 'default');
    if (btnModeCustom) btnModeCustom.classList.toggle('active', clientMode === 'custom');
    if (defaultClientInfo) defaultClientInfo.classList.toggle('pg-hidden', clientMode !== 'default');
    if (customClientFields) customClientFields.classList.toggle('pg-hidden', clientMode !== 'custom');
    if (selTokenAuth) {
      if (clientMode === 'default') {
        selTokenAuth.disabled = false;
        selTokenAuth.value = BOOT.defaultPublicClient ? 'none' : 'client_secret_basic';
      } else {
        selTokenAuth.value = 'none';
        selTokenAuth.disabled = true;
      }
    }
    schedulePreview();
  }

  if (btnModeDefault) btnModeDefault.addEventListener('click', () => setClientMode('default'));
  if (btnModeCustom) btnModeCustom.addEventListener('click', () => setClientMode('custom'));

  function syncScopeCheckboxesFromInput() {
    if (!inpScope) return;
    const tokens = new Set(inpScope.value.trim().split(/\\s+/).filter(Boolean));
    for (const cb of scopeCheckboxes) {
      cb.checked = tokens.has(cb.getAttribute('data-scope-tok'));
    }
  }

  for (const cb of scopeCheckboxes) {
    cb.addEventListener('change', () => {
      if (!inpScope) return;
      const tok = cb.getAttribute('data-scope-tok');
      const current = inpScope.value.trim().split(/\\s+/).filter(Boolean);
      const set = new Set(current);
      if (cb.checked) set.add(tok);
      else set.delete(tok);
      inpScope.value = Array.from(set).join(' ');
      schedulePreview();
    });
  }

  function applyPreset(presetId) {
    const preset = (BOOT.presets || []).find((p) => p.id === presetId);
    if (!preset) return;
    activePresetId = preset.id;
    for (const b of presetButtons) {
      b.classList.toggle('active', b.getAttribute('data-preset-id') === preset.id);
    }
    if (selResponseType) selResponseType.value = preset.responseType;
    if (selResponseMode) selResponseMode.value = preset.responseMode;
    if (inpScope) inpScope.value = preset.scope;
    syncScopeCheckboxesFromInput();
    if (selAcr) {
      const hasOption = Array.from(selAcr.options).some((o) => o.value === preset.acrValues);
      selAcr.value = hasOption ? preset.acrValues : '__custom__';
    }
    if (inpAcrCustom) {
      inpAcrCustom.value = preset.acrValues;
      inpAcrCustom.classList.toggle('pg-hidden', selAcr && selAcr.value !== '__custom__');
    }
    if (selPrompt) selPrompt.value = preset.prompt || '';
    if (inpMaxAge) inpMaxAge.value = preset.maxAge || '';
    if (chkPkce) {
      chkPkce.checked = Boolean(preset.usePkce);
      chkPkce.disabled = preset.responseType === 'id_token';
    }
    const presetNote = el('preset-note');
    if (presetNote) {
      if (preset.note) {
        presetNote.textContent = preset.note;
        presetNote.classList.remove('pg-hidden');
      } else {
        presetNote.textContent = '';
        presetNote.classList.add('pg-hidden');
      }
    }
    schedulePreview();
  }

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-preset-id');
      if (id) applyPreset(id);
    });
  }

  if (selResponseType) {
    selResponseType.addEventListener('change', () => {
      const isIdToken = selResponseType.value === 'id_token';
      if (chkPkce) {
        if (isIdToken) chkPkce.checked = false;
        chkPkce.disabled = isIdToken;
      }
      if (isIdToken && selResponseMode && selResponseMode.value === 'query') {
        selResponseMode.value = 'form_post';
      }
      schedulePreview();
    });
  }

  if (selAcr) {
    selAcr.addEventListener('change', () => {
      const custom = selAcr.value === '__custom__';
      if (inpAcrCustom) {
        inpAcrCustom.classList.toggle('pg-hidden', !custom);
        if (!custom) inpAcrCustom.value = selAcr.value;
      }
      schedulePreview();
    });
  }

  for (const input of [
    inpClientId,
    selTokenAuth,
    selResponseMode,
    inpAcrCustom,
    inpScope,
    selPrompt,
    inpMaxAge,
    chkPkce,
  ]) {
    if (!input) continue;
    input.addEventListener('input', schedulePreview);
    input.addEventListener('change', schedulePreview);
  }

  function collectBuilderPayload() {
    const acrValues =
      selAcr && selAcr.value === '__custom__'
        ? (inpAcrCustom ? inpAcrCustom.value.trim() : '')
        : (selAcr ? selAcr.value : '');
    return {
      client_mode: clientMode,
      client_id: inpClientId ? inpClientId.value.trim() : '',
      token_auth_method: clientMode === 'custom' ? 'none' : (selTokenAuth ? selTokenAuth.value : 'client_secret_basic'),
      response_type: selResponseType ? selResponseType.value : 'code',
      response_mode: selResponseMode ? selResponseMode.value : 'query',
      scope: inpScope ? inpScope.value.trim() : 'openid profile pass23:assurance',
      acr_values: acrValues,
      prompt: selPrompt ? selPrompt.value : '',
      max_age: inpMaxAge ? inpMaxAge.value.trim() : '',
      use_pkce: chkPkce ? Boolean(chkPkce.checked) : true,
      preset_id: activePresetId,
    };
  }

  let previewTimer = null;
  function schedulePreview() {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      void refreshBuildPreview();
    }, 140);
  }

  async function refreshBuildPreview() {
    const errBox = el('builder-error');
    const warnBox = el('builder-warnings');
    const urlBox = el('preview-authorize-url');
    const paramsBody = el('preview-params-body');
    const payload = collectBuilderPayload();
    try {
      const res = await fetch('/api/oidc/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (errBox) {
          errBox.textContent = json.error || 'Unable to build OIDC authorization request.';
          errBox.classList.remove('pg-hidden');
        }
        return;
      }
      if (errBox) errBox.classList.add('pg-hidden');
      if (urlBox) urlBox.textContent = json.authorizeUrl || '';
      if (paramsBody && Array.isArray(json.queryParams)) {
        paramsBody.innerHTML = json.queryParams
          .map(
            (row) =>
              '<tr><td><code>' +
              escHtml(row.key) +
              '</code></td><td><code>' +
              escHtml(row.value) +
              '</code></td><td class="pg-muted">' +
              escHtml(row.note) +
              '</td></tr>',
          )
          .join('');
      }
      if (warnBox) {
        if (Array.isArray(json.warnings) && json.warnings.length > 0) {
          warnBox.innerHTML = json.warnings.map((w) => '<div>' + escHtml(w) + '</div>').join('');
          warnBox.classList.remove('pg-hidden');
        } else {
          warnBox.innerHTML = '';
          warnBox.classList.add('pg-hidden');
        }
      }
      if (json.snippets) {
        const sNode = el('snip-node');
        const sNext = el('snip-nextauth');
        const sCurlToken = el('snip-curl-token');
        const sCurlUi = el('snip-curl-userinfo');
        if (sNode) sNode.textContent = json.snippets.nodeSdk || '';
        if (sNext) sNext.textContent = json.snippets.nextAuth || '';
        if (sCurlToken) sCurlToken.textContent = json.snippets.curlToken || '';
        if (sCurlUi) sCurlUi.textContent = json.snippets.curlUserInfo || '';
      }
    } catch (err) {
      if (errBox) {
        errBox.textContent = err instanceof Error ? err.message : 'Preview request failed.';
        errBox.classList.remove('pg-hidden');
      }
    }
  }

  const btnRefreshPreview = el('btn-refresh-preview');
  if (btnRefreshPreview) {
    btnRefreshPreview.addEventListener('click', () => void refreshBuildPreview());
  }

  // Launch Live OIDC Flow
  const btnLaunch = el('btn-launch-oidc');
  if (btnLaunch) {
    btnLaunch.addEventListener('click', async () => {
      const errBox = el('builder-error');
      const payload = collectBuilderPayload();
      btnLaunch.disabled = true;
      const origText = btnLaunch.textContent;
      btnLaunch.textContent = 'Sealing PKCE & Redirecting to auth.23pass.com…';
      try {
        const res = await fetch('/api/oidc/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || !json.authorizeUrl) {
          if (errBox) {
            errBox.textContent = json.error || 'Failed to start OIDC flow.';
            errBox.classList.remove('pg-hidden');
          }
          btnLaunch.disabled = false;
          btnLaunch.textContent = origText;
          return;
        }
        let parsedAuthorizeOrigin = '';
        let expectedAuthOrigin = '';
        try {
          parsedAuthorizeOrigin = new URL(json.authorizeUrl).origin;
          expectedAuthOrigin = new URL(BOOT.authOrigin).origin;
        } catch {
          parsedAuthorizeOrigin = '';
        }
        if (!parsedAuthorizeOrigin || parsedAuthorizeOrigin !== expectedAuthOrigin) {
          if (errBox) {
            errBox.textContent = 'Refused redirect: authorization URL origin did not match configured 23Pass issuer.';
            errBox.classList.remove('pg-hidden');
          }
          btnLaunch.disabled = false;
          btnLaunch.textContent = origText;
          return;
        }
        window.location.assign(json.authorizeUrl);
      } catch (err) {
        if (errBox) {
          errBox.textContent = err instanceof Error ? err.message : 'Network error starting OIDC flow.';
          errBox.classList.remove('pg-hidden');
        }
        btnLaunch.disabled = false;
        btnLaunch.textContent = origText;
      }
    });
  }

  // Live Discovery & JWKS Loader
  function renderChecksHtml(checks) {
    if (!Array.isArray(checks) || checks.length === 0) return '';
    return (
      '<ul class="pg-checklist">' +
      checks
        .map((c) => {
          const safeStatus =
            c.status === 'pass' || c.status === 'fail' || c.status === 'warn' || c.status === 'info'
              ? c.status
              : 'info';
          const badgeClass =
            safeStatus === 'pass'
              ? 'pg-badge-green'
              : safeStatus === 'fail'
                ? 'pg-badge-red'
                : safeStatus === 'warn'
                  ? 'pg-badge-amber'
                  : 'pg-badge-blue';
          return (
            '<li class="pg-check-item ' +
            safeStatus +
            '"><div><div class="pg-check-item-title">' +
            escHtml(c.label) +
            '</div><div class="pg-check-item-detail">' +
            escHtml(c.detail) +
            '</div></div><span class="pg-badge ' +
            badgeClass +
            '">' +
            escHtml(safeStatus.toUpperCase()) +
            '</span></li>'
          );
        })
        .join('') +
      '</ul>'
    );
  }

  async function loadDiscovery(force) {
    const statusPill = el('discovery-status-pill');
    const checksHost = el('discovery-checks');
    const jwkBody = el('discovery-jwks-table');
    const rawDisc = el('discovery-raw-json');
    const rawJwks = el('jwks-raw-json');
    try {
      const res = await fetch('/api/discovery' + (force ? '?refresh=1' : ''), {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (statusPill) {
        const ok = data.discoveryStatus === 200 && data.jwksStatus === 200;
        statusPill.className = 'pg-badge ' + (ok ? 'pg-badge-green' : 'pg-badge-red');
        statusPill.textContent = ok
          ? 'Discovery + RS256 JWKS OK (' + data.discoveryLatencyMs + 'ms)'
          : 'Discovery Error (HTTP ' + (data.discoveryStatus || 0) + ')';
      }
      if (checksHost) checksHost.innerHTML = renderChecksHtml(data.checks || []);
      if (jwkBody) {
        const rows = Array.isArray(data.jwkSummaries) ? data.jwkSummaries : [];
        jwkBody.innerHTML =
          rows.length > 0
            ? rows
                .map(
                  (k) =>
                    '<tr><td><code>' +
                    escHtml(k.kid) +
                    '</code></td><td>' +
                    escHtml(k.kty) +
                    (k.rsaBits ? ' (' + escHtml(k.rsaBits) + '-bit)' : '') +
                    '</td><td><code>' +
                    escHtml(k.alg) +
                    '</code></td><td><code>' +
                    escHtml(k.thumbprintS256 || '—') +
                    '</code></td></tr>',
                )
                .join('')
            : '<tr><td colspan="4" class="pg-muted">No RS256 keys loaded.</td></tr>';
      }
      if (rawDisc) rawDisc.textContent = prettyJson(data.discovery || { error: data.discoveryError });
      if (rawJwks) rawJwks.textContent = prettyJson(data.jwks || { error: data.jwksError });
    } catch (err) {
      if (statusPill) {
        statusPill.className = 'pg-badge pg-badge-red';
        statusPill.textContent = 'Discovery Fetch Failed';
      }
      if (rawDisc) rawDisc.textContent = err instanceof Error ? err.message : String(err);
    }
  }

  const btnReloadDiscovery = el('btn-reload-discovery');
  if (btnReloadDiscovery) {
    btnReloadDiscovery.addEventListener('click', () => void loadDiscovery(true));
  }

  // Live UserInfo re-fetch buttons
  async function runUserInfo(method) {
    const out = el('userinfo-raw-json');
    const meta = el('userinfo-meta');
    if (meta) meta.textContent = 'Calling ' + method + ' /oidc/userinfo…';
    try {
      const res = await fetch('/api/oidc/userinfo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ method }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (meta) meta.textContent = data.error || 'UserInfo request failed.';
        return;
      }
      if (meta) {
        meta.textContent =
          data.method + ' /oidc/userinfo -> HTTP ' + data.status + ' (' + data.latencyMs + ' ms)';
      }
      if (out) out.textContent = prettyJson(data.responseBody || { error: data.error });
    } catch (err) {
      if (meta) meta.textContent = err instanceof Error ? err.message : 'UserInfo error';
    }
  }

  const btnUiGet = el('btn-userinfo-get');
  const btnUiPost = el('btn-userinfo-post');
  if (btnUiGet) btnUiGet.addEventListener('click', () => void runUserInfo('GET'));
  if (btnUiPost) btnUiPost.addEventListener('click', () => void runUserInfo('POST'));

  // Standalone JWT Debugger
  const btnVerifyJwt = el('btn-verify-jwt');
  if (btnVerifyJwt) {
    btnVerifyJwt.addEventListener('click', async () => {
      const tokenEl = el('dbg-jwt-input');
      const cidEl = el('dbg-jwt-client-id');
      const nonceEl = el('dbg-jwt-nonce');
      const acrEl = el('dbg-jwt-acr');
      const resultHost = el('dbg-jwt-result');
      if (!tokenEl || !resultHost) return;
      btnVerifyJwt.disabled = true;
      resultHost.innerHTML = '<div class="pg-muted">Verifying RS256 signature against live JWKS…</div>';
      try {
        const res = await fetch('/api/oidc/verify-jwt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            id_token: tokenEl.value.trim(),
            client_id: cidEl ? cidEl.value.trim() : '',
            expected_nonce: nonceEl ? nonceEl.value.trim() : '',
            requested_acr: acrEl ? acrEl.value.trim() : '',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          resultHost.innerHTML =
            '<div class="pg-banner pg-banner-error">' + escHtml(data.error || 'Verification failed') + '</div>';
          return;
        }
        const statusBanner = data.valid
          ? '<div class="pg-banner pg-banner-success"><strong>RS256 Signature &amp; Claims Verified</strong><span class="pg-badge pg-badge-green">' +
            (data.verifiedViaSdk ? '@23pass/node SDK OK' : 'JWKS Verified') +
            '</span></div>'
          : '<div class="pg-banner pg-banner-error"><strong>Verification Failed</strong><span>' +
            escHtml(data.sdkError || 'One or more checks failed below.') +
            '</span></div>';
        resultHost.innerHTML =
          statusBanner +
          '<div class="pg-stack">' +
          renderChecksHtml(data.checks || []) +
          '<div class="pg-split-2">' +
          '<div><div class="pg-code-head"><span class="pg-code-title">Decoded Header</span></div><pre class="pg-code">' +
          escHtml(prettyJson(data.decoded && data.decoded.header ? data.decoded.header : {})) +
          '</pre></div>' +
          '<div><div class="pg-code-head"><span class="pg-code-title">Decoded Payload</span></div><pre class="pg-code">' +
          escHtml(prettyJson(data.decoded && data.decoded.payload ? data.decoded.payload : {})) +
          '</pre></div>' +
          '</div></div>';
      } catch (err) {
        resultHost.innerHTML =
          '<div class="pg-banner pg-banner-error">' +
          escHtml(err instanceof Error ? err.message : String(err)) +
          '</div>';
      } finally {
        btnVerifyJwt.disabled = false;
      }
    });
  }

  // Send latest ID token straight into JWT debugger
  const btnLoadInDebugger = el('btn-send-to-jwt-debugger');
  if (btnLoadInDebugger) {
    btnLoadInDebugger.addEventListener('click', () => {
      const rawJwt = el('latest-raw-jwt');
      const dbgInput = el('dbg-jwt-input');
      const dbgCid = el('dbg-jwt-client-id');
      if (rawJwt && dbgInput) {
        dbgInput.value = (rawJwt.textContent || '').trim();
      }
      if (dbgCid && BOOT.latestClientId) {
        dbgCid.value = BOOT.latestClientId;
      }
      activateTab('jwt');
      if (btnVerifyJwt) btnVerifyJwt.click();
    });
  }

  // Reset playground session
  const btnReset = el('btn-reset-session');
  if (btnReset) {
    btnReset.addEventListener('click', async () => {
      btnReset.disabled = true;
      try {
        await fetch('/api/oidc/reset', { method: 'POST' });
        window.location.assign('/');
      } catch {
        btnReset.disabled = false;
      }
    });
  }

  // Initial boot
  syncScopeCheckboxesFromInput();
  setClientMode(clientMode);
  if (BOOT.initialTab) {
    activateTab(BOOT.initialTab);
  }
  void loadDiscovery(false);
})();
`;
