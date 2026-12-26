export const CLIENT_SCRIPT_JS = `(function () {
  'use strict';

  function setStatus(el, ok, msg) {
    if (!el) return;
    el.classList.remove('osc-hidden', 'osc-alert-green', 'osc-alert-red', 'osc-alert-blue');
    el.classList.add(ok ? 'osc-alert-green' : 'osc-alert-red');
    el.textContent = msg;
  }

  // 1. Clear 23Pass Session & Demo Cart
  document.addEventListener('click', async function (event) {
    var target = event.target.closest('[data-action]');
    if (!target) return;
    var action = target.getAttribute('data-action');

    if (action === 'reset-session') {
      target.disabled = true;
      var orig = target.textContent;
      target.textContent = 'Clearing...';
      try {
        await fetch('/api/demo/reset-session', { method: 'POST' });
        window.location.reload();
      } catch (err) {
        target.disabled = false;
        target.textContent = orig;
      }
      return;
    }

    if (action === 'add-to-cart') {
      var sku = target.getAttribute('data-sku');
      if (!sku) return;
      target.disabled = true;
      var label = target.textContent;
      target.textContent = 'Adding...';
      try {
        var res = await fetch('/api/cart/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sku: sku, qty: 1 }),
        });
        var data = await res.json().catch(function () { return {}; });
        if (res.ok) {
          target.textContent = 'Added to Cart (' + (data.cart_count || 1) + ')';
          setTimeout(function () { window.location.reload(); }, 550);
        } else {
          target.textContent = data.error || 'Error';
          target.disabled = false;
        }
      } catch (_err) {
        target.textContent = label;
        target.disabled = false;
      }
      return;
    }

    if (action === 'remove-from-cart') {
      var removeSku = target.getAttribute('data-sku');
      if (!removeSku) return;
      target.disabled = true;
      try {
        await fetch('/api/cart/items/' + encodeURIComponent(removeSku), { method: 'DELETE' });
        window.location.reload();
      } catch (_err) {
        target.disabled = false;
      }
      return;
    }

    if (action === 'reserve-drop') {
      var dropId = target.getAttribute('data-drop-id');
      var statusEl = document.getElementById('drop-action-status');
      if (!dropId) return;
      target.disabled = true;
      var dropOrig = target.textContent;
      target.textContent = 'Reserving...';
      try {
        var dropRes = await fetch('/api/drops/reserve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ drop_id: dropId }),
        });
        var dropJson = await dropRes.json().catch(function () { return {}; });
        if (dropRes.ok) {
          setStatus(statusEl, true, 'Reserved allocation ' + (dropJson.reservation_code || '') + ' via Cloudflare edge (' + (dropJson.edge_decision || 'verified') + ').');
          setTimeout(function () { window.location.reload(); }, 900);
        } else {
          setStatus(statusEl, false, 'HTTP ' + dropRes.status + ': ' + (dropJson.message || dropJson.error || 'Blocked at Cloudflare edge'));
          target.disabled = false;
          target.textContent = dropOrig;
        }
      } catch (err) {
        setStatus(statusEl, false, 'Network error: ' + err.message);
        target.disabled = false;
        target.textContent = dropOrig;
      }
      return;
    }

    if (action === 'refund-order') {
      var orderId = target.getAttribute('data-order-id');
      var adminStatus = document.getElementById('merchant-admin-status');
      if (!orderId) return;
      target.disabled = true;
      try {
        var refRes = await fetch('/api/merchant/refund', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: orderId }),
        });
        var refJson = await refRes.json().catch(function () { return {}; });
        if (refRes.ok) {
          setStatus(adminStatus, true, 'Refund issued for ' + orderId + ' (authorized via ' + (refJson.verified_strength || 'edge header') + ').');
          setTimeout(function () { window.location.reload(); }, 800);
        } else {
          setStatus(adminStatus, false, 'HTTP ' + refRes.status + ': ' + (refJson.message || refJson.error || 'Denied'));
          target.disabled = false;
        }
      } catch (err) {
        setStatus(adminStatus, false, 'Error: ' + err.message);
        target.disabled = false;
      }
      return;
    }

    if (action === 'export-customers') {
      var exportOut = document.getElementById('merchant-export-output');
      target.disabled = true;
      try {
        var expRes = await fetch('/api/admin/export-customers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ format: 'json', scope: 'synthetic_demo' }),
        });
        var expText = await expRes.text();
        var expParsed = expText;
        try { expParsed = JSON.stringify(JSON.parse(expText), null, 2); } catch (_e) {}
        if (exportOut) {
          exportOut.classList.remove('osc-hidden');
          exportOut.textContent =
            'HTTP ' + expRes.status +
            ' | Edge-Worker: ' + (expRes.headers.get('X-23Pass-Edge-Worker') || 'direct') +
            ' | CF-Colo: ' + (expRes.headers.get('X-CF-Edge-Colo') || 'local') +
            '\\n\\n' + expParsed;
        }
      } catch (err) {
        if (exportOut) {
          exportOut.classList.remove('osc-hidden');
          exportOut.textContent = 'Request failed: ' + err.message;
        }
      } finally {
        target.disabled = false;
      }
      return;
    }

    if (action === 'spoof-test') {
      var spoofOut = document.getElementById('spoof-test-output');
      target.disabled = true;
      if (spoofOut) spoofOut.textContent = 'Sending forged X-23Pass-Verified: 1, X-23Pass-Strength: strong, X-23Pass-User-Id: usr_spoofed_attacker...';
      try {
        var spRes = await fetch('/api/inspector/echo', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-23Pass-Verified': '1',
            'X-23Pass-Strength': 'strong',
            'X-23Pass-User-Id': 'usr_spoofed_attacker',
            'X-23Pass-Decision': 'verified_cookie',
          },
          body: JSON.stringify({ test: 'header_spoof_attempt' }),
        });
        var spJson = await spRes.json().catch(function () { return {}; });
        if (spoofOut) {
          spoofOut.textContent = JSON.stringify(
            {
              http_status: spRes.status,
              edge_worker: spRes.headers.get('X-23Pass-Edge-Worker') || 'direct',
              server_timing: spRes.headers.get('Server-Timing') || null,
              spoof_headers_sent_by_browser: [
                'X-23Pass-Verified: 1',
                'X-23Pass-Strength: strong',
                'X-23Pass-User-Id: usr_spoofed_attacker',
                'X-23Pass-Decision: verified_cookie',
              ],
              origin_actually_received: spJson,
            },
            null,
            2,
          );
        }
      } catch (err) {
        if (spoofOut) spoofOut.textContent = 'Spoof test failed: ' + err.message;
      } finally {
        target.disabled = false;
      }
      return;
    }

    if (action === 'run-api-probe') {
      var endpoint = target.getAttribute('data-endpoint');
      var method = target.getAttribute('data-method') || 'GET';
      var outId = target.getAttribute('data-output') || 'api-lab-output';
      var outEl = document.getElementById(outId);
      if (!endpoint) return;
      target.disabled = true;
      if (outEl) outEl.textContent = method + ' ' + endpoint + ' ...';
      try {
        var reqHeaders = {};
        var reqBody;
        if (method === 'POST') {
          reqHeaders['Content-Type'] = 'application/json';
          if (endpoint === '/api/webhooks/shipping') {
            reqHeaders['X-Carrier-Event'] = 'parcel.dispatched';
            reqBody = JSON.stringify({ consignment_id: 'AUS-2026-99412', carrier: 'AusPost Express', status: 'in_transit' });
          } else if (endpoint === '/api/drops/reserve') {
            reqBody = JSON.stringify({ drop_id: 'drop-uluru-swag' });
          } else if (endpoint === '/api/checkout/orders') {
            reqBody = JSON.stringify({ shipping_name: 'API Lab Probe', shipping_region: 'Sydney, NSW 2000' });
          } else {
            reqBody = JSON.stringify({ probe: true });
          }
        }
        var tokenInput = document.getElementById('api-lab-token');
        if (tokenInput && tokenInput.value && tokenInput.value.trim()) {
          reqHeaders['X-23Pass-Token'] = tokenInput.value.trim();
        }
        var t0 = performance.now();
        var probeRes = await fetch(endpoint, {
          method: method,
          headers: reqHeaders,
          body: reqBody,
        });
        var elapsed = (performance.now() - t0).toFixed(1);
        var rawText = await probeRes.text();
        var parsedBody = rawText;
        try { parsedBody = JSON.parse(rawText); } catch (_e) {}
        if (outEl) {
          outEl.textContent = JSON.stringify(
            {
              request: method + ' ' + endpoint,
              status: probeRes.status,
              round_trip_ms: Number(elapsed),
              headers: {
                'x-23pass-edge-worker': probeRes.headers.get('X-23Pass-Edge-Worker'),
                'x-cf-edge-colo': probeRes.headers.get('X-CF-Edge-Colo'),
                'x-23pass-edge-enforced': probeRes.headers.get('X-23Pass-Edge-Enforced'),
                'server-timing': probeRes.headers.get('Server-Timing'),
              },
              body: parsedBody,
            },
            null,
            2,
          );
        }
      } catch (err) {
        if (outEl) outEl.textContent = 'Request error: ' + err.message;
      } finally {
        target.disabled = false;
      }
      return;
    }

    if (action === 'switch-tab') {
      var tabId = target.getAttribute('data-tab');
      if (!tabId) return;
      document.querySelectorAll('.osc-tab[data-action="switch-tab"]').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
      });
      document.querySelectorAll('.osc-tab-panel').forEach(function (panel) {
        panel.classList.toggle('active', panel.getAttribute('data-panel') === tabId);
      });
      return;
    }

    if (action === 'copy-code') {
      var targetId = target.getAttribute('data-copy-target');
      var codeEl = targetId ? document.getElementById(targetId) : null;
      if (!codeEl) return;
      var text = codeEl.textContent || '';
      var prev = target.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          target.textContent = 'Copied!';
          setTimeout(function () { target.textContent = prev; }, 1400);
        }).catch(function () {});
      }
      return;
    }
  });

  // 2. Express Checkout form submission
  var checkoutForm = document.getElementById('checkout-order-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var submitBtn = checkoutForm.querySelector('button[type="submit"]');
      var statusEl = document.getElementById('checkout-order-status');
      var nameInput = document.getElementById('shipping-name');
      var regionInput = document.getElementById('shipping-region');
      var ageInput = document.getElementById('checkout-age-18');
      if (submitBtn) submitBtn.disabled = true;
      try {
        var res = await fetch('/api/checkout/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shipping_name: nameInput ? nameInput.value : 'Demo Shopper',
            shipping_region: regionInput ? regionInput.value : 'Melbourne, VIC 3000',
            age_restricted_18_plus: Boolean(ageInput && ageInput.checked),
          }),
        });
        var data = await res.json().catch(function () { return {}; });
        if (res.ok) {
          var ageNote = data.age_gate ? ' · age:18+ verified (0 B DOB)' : '';
          setStatus(
            statusEl,
            true,
            'Order ' + (data.order && data.order.orderId ? data.order.orderId : '') + ' placed! Verified by Cloudflare Edge (' + (data.edge_decision || 'standard') + ')' + ageNote + '.',
          );
          setTimeout(function () { window.location.reload(); }, 950);
        } else {
          setStatus(statusEl, false, 'HTTP ' + res.status + ': ' + (data.message || data.error || 'Verification required'));
          if (submitBtn) submitBtn.disabled = false;
        }
      } catch (err) {
        setStatus(statusEl, false, 'Checkout error: ' + err.message);
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
`;
