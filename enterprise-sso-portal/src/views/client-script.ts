export const DEMO_SSO_CLIENT_JS = `(function () {
  'use strict';

  function renderMutedText(container, text) {
    container.textContent = '';
    var p = document.createElement('p');
    p.className = 'msso-muted';
    p.textContent = text;
    container.appendChild(p);
  }

  function renderPreJson(container, data) {
    container.textContent = '';
    var pre = document.createElement('pre');
    pre.className = 'msso-pre';
    pre.textContent = JSON.stringify(data, null, 2);
    container.appendChild(pre);
  }

  function renderAlertBox(container, tone, heading, message) {
    container.textContent = '';
    var box = document.createElement('div');
    box.className = 'msso-alert ' + (tone === 'green' ? 'msso-alert-green' : 'msso-alert-amber');
    box.style.padding = '8px 10px';
    box.style.marginTop = '4px';
    var strong = document.createElement('strong');
    strong.textContent = heading;
    box.appendChild(strong);
    box.appendChild(document.createTextNode(' ' + message));
    container.appendChild(box);
  }

  // 1. Login page live authorization URL preview
  var strengthEl = document.getElementById('min_strength');
  var modeEl = document.getElementById('response_mode');
  var hwkEl = document.getElementById('require_hwk');
  var promptEl = document.getElementById('force_login');
  var previewEl = document.getElementById('msso-auth-preview');
  if (strengthEl && previewEl) {
    var authOrigin = previewEl.getAttribute('data-auth-origin') || '';
    var clientId = previewEl.getAttribute('data-client-id') || 'p23oidc_demo_pending';
    var callbackUri = previewEl.getAttribute('data-callback-uri') || '';
    var updatePreview = function () {
      var acr = 'urn:23pass:strength:' + strengthEl.value + (hwkEl && hwkEl.checked ? ':hwk' : '');
      var params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: callbackUri,
        scope: 'openid profile pass23:assurance',
        code_challenge_method: 'S256',
        acr_values: acr
      });
      if (modeEl && modeEl.value === 'form_post') params.set('response_mode', 'form_post');
      if (promptEl && promptEl.checked) {
        params.set('prompt', 'login');
        params.set('max_age', '0');
      }
      previewEl.textContent = authOrigin + '/oidc/authorize?' + params.toString();
    };
    [strengthEl, modeEl, hwkEl, promptEl].forEach(function (el) {
      if (el) el.addEventListener('change', updatePreview);
    });
    updatePreview();
  }

  // 2. Workspace server-enforced actions
  document.querySelectorAll('.js-exec-action').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var actionId = btn.getAttribute('data-action-id');
      if (!actionId) return;
      var out = null;
      document.querySelectorAll('.js-action-result').forEach(function (el) {
        if (el.getAttribute('data-action-result') === actionId) out = el;
      });
      btn.disabled = true;
      if (out) out.textContent = 'Verifying OIDC session policy server-side…';
      try {
        var res = await fetch('/api/workspace/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ action_id: actionId })
        });
        var data = await res.json();
        if (res.ok && data.ok) {
          if (out) {
            renderAlertBox(
              out,
              'green',
              'Approved (HTTP 200):',
              String(data.message || 'Action recorded') + ' — reloading ledger…'
            );
          }
          window.setTimeout(function () {
            window.location.reload();
          }, 650);
        } else if (out) {
          renderAlertBox(
            out,
            'amber',
            'Blocked (HTTP ' + res.status + ' · ' + String(data.error || 'step_up_required') + '):',
            String(data.message || 'Step-up required')
          );
        }
      } catch (err) {
        if (out) {
          out.textContent = 'Request failed: ' + (err && err.message ? err.message : String(err));
        }
      } finally {
        btn.disabled = false;
      }
    });
  });

  // 3. OIDC Inspector controls
  var userinfoBtn = document.getElementById('btn-call-userinfo');
  var userinfoOut = document.getElementById('userinfo-output');
  if (userinfoBtn && userinfoOut) {
    userinfoBtn.addEventListener('click', async function () {
      userinfoBtn.disabled = true;
      renderMutedText(userinfoOut, 'Calling /oidc/userinfo…');
      try {
        var res = await fetch('/api/sso/userinfo', {
          method: 'POST',
          headers: { Accept: 'application/json' }
        });
        var data = await res.json();
        renderPreJson(userinfoOut, data);
      } catch (err) {
        renderMutedText(userinfoOut, 'Failed: ' + (err && err.message ? err.message : String(err)));
      } finally {
        userinfoBtn.disabled = false;
      }
    });
  }

  var verifyBtn = document.getElementById('btn-verify-token');
  var verifyInput = document.getElementById('verify-token-input');
  var verifyOut = document.getElementById('verify-token-output');
  if (verifyBtn && verifyInput && verifyOut) {
    verifyBtn.addEventListener('click', async function () {
      verifyBtn.disabled = true;
      renderMutedText(verifyOut, 'Verifying RS256 signature against /.well-known/oidc-jwks.json…');
      try {
        var res = await fetch('/api/sso/verify-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id_token: verifyInput.value.trim() })
        });
        var data = await res.json();
        renderPreJson(verifyOut, data);
      } catch (err) {
        renderMutedText(
          verifyOut,
          'Verification failed: ' + (err && err.message ? err.message : String(err))
        );
      } finally {
        verifyBtn.disabled = false;
      }
    });
  }

  var discBtn = document.getElementById('btn-refresh-discovery');
  var discOut = document.getElementById('discovery-output');
  if (discBtn && discOut) {
    discBtn.addEventListener('click', async function () {
      discBtn.disabled = true;
      try {
        var res = await fetch('/api/sso/discovery/refresh', {
          method: 'POST',
          headers: { Accept: 'application/json' }
        });
        var data = await res.json();
        renderPreJson(discOut, data);
      } catch (err) {
        renderMutedText(discOut, 'Refresh failed: ' + (err && err.message ? err.message : String(err)));
      } finally {
        discBtn.disabled = false;
      }
    });
  }

  // 4. MSP Client Trust Branding & Essential Eight Evidence Switcher
  var mspBrands = {
    meridian: {
      initials: 'M·AU',
      avatarClass: 'msso-brand-avatar',
      name: 'Meridian Australia Pty Ltd',
      meta: 'meridian.com.au · Demo ABN 51 824 753 556 · KYB Verified',
      policy: 'Entra ID EAM · Strong + 4FA Key',
      prompt: 'Microsoft 365 Conditional Access: Confirm your identity with a phishing-resistant 23Pass™ 1-Tap Passkey or FIDO2 security key — zero authenticator codes or helpdesk resets.',
      vertical: 'ASX-200 Workforce · Zero per-seat tax',
      maturity: 'ML3 (Phishing-Resistant Passkey + FIDO2 AAL3)',
      idp: 'Microsoft Entra ID External Authentication Method (OIDC)',
      acr: 'urn:23pass:strength:strong:hwk'
    },
    law: {
      initials: 'HLP',
      avatarClass: 'msso-brand-avatar msso-brand-avatar--law',
      name: 'Harbour Law Partners',
      meta: 'harbourlaw.example.com.au · Demo ABN 00 000 000 001 · MSP Managed Client',
      policy: 'Trust Account 3FA · Strong + BSB Guard',
      prompt: 'Harbour Law Partners Client Portal & M365: Approve conveyancing trust disbursements with branded 1-Tap Passkeys — zero stored client driver licences (APP 9).',
      vertical: 'Law Firm (15-client Agency / MSP Fleet · A$49.93/site)',
      maturity: 'ML3 (Phishing-Resistant Passkey + APRA Bank 3FA)',
      idp: 'Microsoft Entra ID EAM + Branded Client Portal',
      acr: 'urn:23pass:strength:strong'
    },
    health: {
      initials: 'SHC',
      avatarClass: 'msso-brand-avatar msso-brand-avatar--health',
      name: 'Southern Cross Health Clinic',
      meta: 'schealth.example.com.au · Demo ABN 00 000 000 002 · MSP Managed Client',
      policy: 'Clinician SSO · Standard + Work Email Filter',
      prompt: 'Southern Cross Health EHR & M365: Clinicians sign in with 1-Tap browser Passkeys (no phone SMS delays on shared ward workstations) with Sydney-only residency.',
      vertical: 'Healthcare Practice · APP 9 Zero-Storage Compliance',
      maturity: 'ML2/ML3 (Phishing-Resistant Passkey · Zero Shared OTPs)',
      idp: 'Microsoft Entra ID EAM + Work-Only Email Filter',
      acr: 'urn:23pass:strength:standard'
    },
    tax: {
      initials: 'KAT',
      avatarClass: 'msso-brand-avatar msso-brand-avatar--tax',
      name: 'Kestrel Advisory & Tax',
      meta: 'kestreltax.example.com.au · Demo ABN 00 000 000 003 · MSP Managed Client',
      policy: 'ATO Agent Portal · Strong 3FA + YubiKey',
      prompt: 'Kestrel Advisory & Tax: Lock offshore bots and credential stuffing out of client tax portals while staff authenticate in 1 tap for Essential Eight & cyber insurance renewal.',
      vertical: 'Accounting Practice · Cyber Insurance Ready',
      maturity: 'ML3 (Phishing-Resistant Passkey + FIDO2 Hardware Key)',
      idp: 'Microsoft Entra ID EAM + Zero-DNS Portal Route Guard',
      acr: 'urn:23pass:strength:strong:hwk'
    }
  };

  var brandBtns = document.querySelectorAll('.js-msp-brand');
  var brandAvatar = document.getElementById('msp-brand-avatar');
  var brandName = document.getElementById('msp-brand-name');
  var brandMeta = document.getElementById('msp-brand-meta');
  var brandPolicy = document.getElementById('msp-brand-policy');
  var brandPrompt = document.getElementById('msp-brand-prompt');
  var brandVertical = document.getElementById('msp-brand-vertical');
  var compliancePre = document.getElementById('msp-compliance-json');
  if (brandBtns.length > 0 && brandName && compliancePre) {
    brandBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-brand-id') || 'meridian';
        var item = mspBrands[id] || mspBrands.meridian;
        brandBtns.forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        if (brandAvatar) {
          brandAvatar.textContent = item.initials;
          brandAvatar.className = item.avatarClass;
        }
        brandName.textContent = item.name;
        if (brandMeta) brandMeta.textContent = item.meta;
        if (brandPolicy) brandPolicy.textContent = item.policy;
        if (brandPrompt) brandPrompt.textContent = item.prompt;
        if (brandVertical) brandVertical.textContent = item.vertical;
        compliancePre.textContent = JSON.stringify({
          attestation_schema: 'au.23pass.essential_eight.v1',
          organisation: item.name,
          essential_eight_mfa: {
            maturity_level: item.maturity,
            verifier_impersonation_resistant: true,
            idp_integration: item.idp,
            active_session_acr: item.acr
          },
          cyber_insurance_controls: {
            privileged_access_4fa: item.acr.indexOf(':hwk') !== -1,
            zero_stored_id_honeypot_app9: true,
            sydney_data_residency: 'australia-southeast1',
            post_quantum_sessions: 'NIST FIPS 204 ML-DSA-87'
          }
        }, null, 2);
      });
    });
  }
})();
`;
