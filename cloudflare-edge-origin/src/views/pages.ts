import { buildCloudflareConfigSnippets } from '../cf-configs.js';
import {
  RECOMMENDED_CLOUDFLARE_BYPASS_PATHS,
  RECOMMENDED_CLOUDFLARE_ROUTES,
  type DemoCloudflareOriginConfig,
  type EdgeIdentityContext,
} from '../config.js';
import {
  CATALOG_PRODUCTS,
  LIMITED_DROPS,
  SYNTHETIC_CUSTOMERS,
  formatAud,
  type StoreOrderRecord,
} from '../store-data.js';
import { escapeHtml, maskUserId } from './layout.js';
import { renderCloudflareArchitectureDiagram } from './diagrams.js';

export interface CartLine {
  sku: string;
  name: string;
  priceAud: number;
  memberPriceAud: number;
  qty: number;
}

export interface DropReservationRecord {
  reservationCode: string;
  dropId: string;
  dropName: string;
  sku: string;
  priceAud: number;
  reservedAt: string;
  verifiedLane: string;
  cfColo: string;
}

export function renderHomePage(
  config: DemoCloudflareOriginConfig,
  edge: EdgeIdentityContext,
): string {
  const routeCards = [
    {
      href: '/catalog',
      tier: 'Public · 0 ms',
      badge: 'slate',
      title: 'Expedition Gear Catalog',
      pattern: 'GET /catalog (unmatched)',
      desc: 'Unmatched public storefront pages stream directly through the Worker with zero friction for shoppers & search crawlers.',
      cta: 'Browse Catalog',
    },
    {
      href: '/shop/cart',
      tier: 'AU Fast-Path · foreign_only',
      badge: 'blue',
      title: 'Member Store & Cart',
      pattern: 'GET /shop/*',
      desc: 'Reads native request.cf.country & request.cf.asn at the Cloudflare PoP. Clean Australians pass in <0.1 ms; offshore & AU-VPN traffic redirects at the edge.',
      cta: 'Open Member Cart',
    },
    {
      href: '/drops/limited',
      tier: 'Lite AU · all_traffic',
      badge: 'orange',
      title: 'AU-Only Limited Drops',
      pattern: 'GET/POST /drops/*',
      desc: 'Stops scalper bots & offshore resellers before Cloud Run wakes up. Requires Lite AU verification (SMS or 1-Tap Passkey) for every visitor.',
      cta: 'Enter Limited Drops',
    },
    {
      href: '/checkout/review',
      tier: 'Standard AU + 18+ Age',
      badge: 'green',
      title: 'Express & 18+ Age-Gated Checkout',
      pattern: 'GET/POST /checkout/*',
      desc: 'Protects high-value checkout, card-testing endpoints, and 18+ age-restricted gear with Standard AU identity and zero-DOB age:18+ proofs at the edge.',
      cta: 'Open 18+ Checkout',
    },
    {
      href: '/merchant-admin/console',
      tier: 'Strong 3FA · all_traffic',
      badge: 'red',
      title: 'Merchant Ops & Refunds',
      pattern: 'ALL /merchant-admin/*',
      desc: 'High-trust merchant console for refunds and customer PII exports (block_403). Requires Strong 3-Factor or Admin Break-Glass pass.',
      cta: 'Open Merchant Admin',
    },
    {
      href: '/inspector',
      tier: 'Live Proof · Spoof Test',
      badge: 'amber',
      title: 'Edge Signal & Header Inspector',
      pattern: 'request.cf + X-23Pass-*',
      desc: 'Inspect live Cloudflare PoP telemetry (colo, ASN, TLS, bot category) and run a 1-click Header Spoofing Attack Test against the proxy.',
      cta: 'Inspect Live Headers',
    },
  ];

  return `
    <section class="osc-hero">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="osc-badge osc-badge-orange">Cloudflare Workers Edge Route Guard</span>
        <span class="osc-badge osc-badge-green">Zero-SDK Cloud Run Origin</span>
        <span class="osc-badge osc-badge-blue">Native request.cf · No nodejs_compat</span>
      </div>
      <h1>Protect any origin at the Cloudflare Edge — zero app SDK required.</h1>
      <p>
        <strong>Outback Supply Co.</strong> is an unmodified Node.js storefront running on scale-to-zero Google Cloud Run in Sydney with <strong>zero <code>@23pass/*</code> packages installed</strong>.
        Every request to <code>${escapeHtml(config.hostname)}</code> is evaluated first by a customer-owned Cloudflare Worker using <code>createCloudflareWorkerHandler</code> — blocking bots, offshore scalpers, and unverified traffic at 300+ edge PoPs before Cloud Run ever wakes up.
      </p>
      <div class="osc-hero-actions">
        <a class="osc-btn osc-btn-primary" href="/drops/limited">Try Lite AU Drop Gate</a>
        <a class="osc-btn osc-btn-ghost-light" href="/inspector">Inspect Live request.cf &amp; Spoof Test</a>
        <a class="osc-btn osc-btn-ghost-light" href="/setup">Copy Cloudflare Worker Config</a>
      </div>

      <div class="osc-flow">
        <div class="osc-flow-step">
          <div class="osc-flow-step-num">1 · Edge Request (${escapeHtml(edge.cfColo || 'LOCAL')})</div>
          <div class="osc-flow-step-title">Cloudflare Worker Proxy</div>
          <div class="osc-flow-step-desc">Runs <code>createCloudflareWorkerHandler</code> directly on <code>${escapeHtml(config.hostname)}</code>. Reads native <code>request.cf.country</code>, <code>asn</code> &amp; <code>verifiedBotCategory</code> in &lt;0.1 ms.</div>
        </div>
        <div class="osc-flow-step">
          <div class="osc-flow-step-num">2 · Cryptographic Edge Gate</div>
          <div class="osc-flow-step-title">AES-256-GCM + ML-DSA-87</div>
          <div class="osc-flow-step-desc">Verifies local <code>__Host-23pass_session</code> cookies at the PoP, refreshes policy via <code>ctx.waitUntil()</code>, and intercepts unauthorized requests with 302 / 401 / 403 at zero origin cost.</div>
        </div>
        <div class="osc-flow-step">
          <div class="osc-flow-step-num">3 · Spoof Strip &amp; Origin Auth</div>
          <div class="osc-flow-step-title">Verified Context Forwarding</div>
          <div class="osc-flow-step-desc">Strips every incoming client <code>X-23Pass-*</code> header, injects verified identity headers + <code>X-23Pass-Origin-Secret</code>, and streams the request to Sydney Cloud Run.</div>
        </div>
        <div class="osc-flow-step">
          <div class="osc-flow-step-num">4 · Zero-SDK Origin</div>
          <div class="osc-flow-step-title">Outback Supply Co. (Cloud Run)</div>
          <div class="osc-flow-step-desc">Rejects direct <code>*.run.app</code> hits without the shared secret, trusts edge-verified <code>X-23Pass-*</code> headers, and scales to zero when idle.</div>
        </div>
      </div>
    </section>

    <div class="osc-grid osc-grid-4" style="margin-bottom:22px;">
      <div class="osc-card">
        <div class="osc-stat">${escapeHtml(edge.cfColo || 'LOCAL')}</div>
        <div class="osc-stat-label">Active Cloudflare Edge PoP (<code>request.cf.colo</code>)</div>
      </div>
      <div class="osc-card">
        <div class="osc-stat">${escapeHtml(edge.edgeGuardMs ? `${edge.edgeGuardMs} ms` : '0.0 ms')}</div>
        <div class="osc-stat-label">Measured Edge Route Guard Latency</div>
      </div>
      <div class="osc-card">
        <div class="osc-stat">${escapeHtml(edge.cfCountry || 'XX')}${edge.cfAsn ? ` · AS${escapeHtml(edge.cfAsn)}` : ''}</div>
        <div class="osc-stat-label">Native Edge Country &amp; ASN Signal</div>
      </div>
      <div class="osc-card">
        <div class="osc-stat">0 SDKs</div>
        <div class="osc-stat-label"><code>@23pass/*</code> packages inside Cloud Run origin</div>
      </div>
    </div>

    ${renderCloudflareArchitectureDiagram({
      hostname: config.hostname,
      authOrigin: config.authOrigin,
      cfColo: edge.cfColo || 'SYD',
    })}

    <div class="osc-section-title">
      <h2>Explore Every Cloudflare Edge Protection Tier</h2>
      <span>Each route tests a distinct policy enforced at the Cloudflare Worker before reaching Cloud Run</span>
    </div>

    <div class="osc-grid osc-grid-3">
      ${routeCards
        .map(
          (card) => `
        <div class="osc-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
          <div>
            <div class="osc-card-head">
              <span class="osc-badge osc-badge-${card.badge}">${escapeHtml(card.tier)}</span>
              <code style="font-size:11px;color:var(--muted);">${escapeHtml(card.pattern)}</code>
            </div>
            <h3>${escapeHtml(card.title)}</h3>
            <p style="margin-bottom:0;">${escapeHtml(card.desc)}</p>
          </div>
          <div>
            <a class="osc-btn osc-btn-outline osc-btn-sm" href="${card.href}">${escapeHtml(card.cta)} &rarr;</a>
          </div>
        </div>`,
        )
        .join('')}
    </div>

    <div class="osc-section-title">
      <h2>Compare All Six 23Pass™ Live Production Demos</h2>
      <span>Same sovereign Australian identity layer — explore every zero-DNS integration track</span>
    </div>

    <div class="osc-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Demo Domain</th>
            <th>Integration Track</th>
            <th>Where 23Pass Runs</th>
            <th>App Code Changes</th>
            <th>Geo &amp; Identity Signals</th>
          </tr>
        </thead>
        <tbody>
          <tr style="background:var(--cf-orange-soft);">
            <td><strong>${escapeHtml(config.hostname)}</strong> <span class="osc-badge osc-badge-orange">You Are Here</span></td>
            <td><strong>Cloudflare Worker Edge Proxy</strong> (<code>createCloudflareWorkerHandler</code>)</td>
            <td>Customer Cloudflare Worker PoP (in front of Sydney Cloud Run)</td>
            <td><strong>Zero SDK in origin</strong> (reads <code>X-23Pass-*</code>)</td>
            <td>Native <code>request.cf</code> (0 ms, zero GeoIP lookup)</td>
          </tr>
          <tr>
            <td><a href="${escapeHtml(config.authdDemoOrigin)}" target="_blank" rel="noopener noreferrer"><strong>demo-authd.23pass.com.au</strong> ↗</a></td>
            <td>Reverse Proxy Sidecar (<code>23pass-authd</code> + NGINX <code>auth_request</code>)</td>
            <td>Loopback sidecar container next to NGINX / Traefik / Caddy / Envoy</td>
            <td><strong>Zero SDK in origin</strong> (reads <code>X-23Pass-*</code>)</td>
            <td>Truncated <code>/24</code> Geo lookup + trusted CDN headers</td>
          </tr>
          <tr>
            <td><a href="${escapeHtml(config.sdkDemoOrigin)}" target="_blank" rel="noopener noreferrer"><strong>demo.23pass.com.au</strong> ↗</a></td>
            <td>In-App SDK (<code>@23pass/node</code> + Action Guard + Verify + Vault)</td>
            <td>Inside Hono/Express/Next.js app middleware</td>
            <td>Middleware mount + Action Guard HTML</td>
            <td>CDN headers or truncated <code>/24</code> Geo lookup</td>
          </tr>
          <tr>
            <td><a href="${escapeHtml(config.ssoDemoOrigin)}" target="_blank" rel="noopener noreferrer"><strong>demo-enterprise-sso.23pass.com.au</strong> ↗</a></td>
            <td>Enterprise SSO &amp; OIDC 3FA Provider (Entra EAM, Okta, CF Access)</td>
            <td>Standard OIDC 1.0 + PKCE <code>S256</code> + <code>form_post</code></td>
            <td>Standard OIDC Relying Party / EAM</td>
            <td>RS256 <code>id_token</code> (<code>acr</code>, <code>amr</code>, <code>hwk</code>)</td>
          </tr>
          <tr>
            <td><a href="${escapeHtml(config.loginDemoOrigin)}" target="_blank" rel="noopener noreferrer"><strong>demo-login.23pass.com.au</strong> ↗</a></td>
            <td>Passwordless 23Pass™ Login Edge Demo (Harbour Cloud)</td>
            <td>Pure Cloudflare Workers Web Crypto OIDC client</td>
            <td>Zero origin server; pure Web Crypto PKCE</td>
            <td>Pairwise <code>sub</code> + live assurance step-up</td>
          </tr>
          <tr>
            <td><a href="${escapeHtml(config.playgroundOidcOrigin)}" target="_blank" rel="noopener noreferrer"><strong>playground-oidc.23pass.com.au</strong> ↗</a></td>
            <td>Interactive OIDC 1.0 Playground &amp; RS256 Debugger</td>
            <td>Scale-to-zero Cloud Run developer workbench</td>
            <td>Live parameter builder &amp; JWKS inspector</td>
            <td>Live Discovery, PKCE <code>S256</code>, <code>/oidc/userinfo</code></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

export function renderCatalogPage(cartCount: number): string {
  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-slate">Public Route · 0 ms Edge Passthrough</span>
          <h2 style="margin-top:8px;">Outback Supply Co. — Public Expedition Catalog</h2>
          <p style="margin-bottom:0;">
            <code>/catalog</code> is intentionally unmatched in Route Guard policy so shoppers and verified search crawlers browse at full edge speed with zero verification redirects. Add gear to your cart, then proceed to <code>/shop/cart</code> (<code>foreign_only</code>) or <code>/checkout/review</code> (<code>standard</code>).
          </p>
        </div>
        <a class="osc-btn osc-btn-primary" href="/shop/cart">View Member Cart (${cartCount}) &rarr;</a>
      </div>
    </div>

    <div class="osc-grid osc-grid-3">
      ${CATALOG_PRODUCTS.map(
        (p) => `
        <article class="osc-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
          <div>
            <div class="osc-card-head">
              <span class="osc-badge osc-badge-slate">${escapeHtml(p.category)}</span>
              <span class="osc-badge osc-badge-green">${escapeHtml(p.originTag)}</span>
            </div>
            <h3>${escapeHtml(p.name)}</h3>
            <p>${escapeHtml(p.summary)}</p>
            <div style="display:flex;align-items:baseline;gap:10px;margin-top:8px;">
              <span style="font-size:20px;font-weight:800;">${escapeHtml(formatAud(p.priceAud))}</span>
              <span style="font-size:12px;color:var(--eucalyptus);font-weight:700;">AU Member: ${escapeHtml(formatAud(p.memberPriceAud))}</span>
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:4px;">
              SKU: <code>${escapeHtml(p.sku)}</code> · ${p.weightKg} kg · ${p.stockCount} in Sydney warehouse
            </div>
          </div>
          <div>
            <button type="button" class="osc-btn osc-btn-dark osc-btn-sm" data-action="add-to-cart" data-sku="${escapeHtml(p.sku)}">Add to Cart</button>
          </div>
        </article>`,
      ).join('')}
    </div>
  `;
}

export function renderShopCartPage(
  edge: EdgeIdentityContext,
  cartLines: readonly CartLine[],
): string {
  const retailSubtotal = cartLines.reduce((sum, l) => sum + l.priceAud * l.qty, 0);
  const memberSubtotal = cartLines.reduce((sum, l) => sum + l.memberPriceAud * l.qty, 0);
  const savings = retailSubtotal - memberSubtotal;

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-blue">Route Guard: GET /shop/* · foreign_only (AU Domestic Fast-Path)</span>
          <h2 style="margin-top:8px;">Australian Member Store &amp; Cart</h2>
          <p style="margin-bottom:0;">
            Protected at the Cloudflare edge via native <code>request.cf.country</code> &amp; <code>request.cf.asn</code>.
            Clean Australian residential/mobile visitors enter immediately with zero friction (<code>domestic_fastpath</code>); offshore visitors or commercial AU VPNs are redirected to <code>auth.23pass.com</code> before reaching Cloud Run.
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a class="osc-btn osc-btn-outline osc-btn-sm" href="/catalog">+ Add More Gear</a>
          <a class="osc-btn osc-btn-primary osc-btn-sm" href="/checkout/review">Proceed to Standard Checkout &rarr;</a>
        </div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);padding-top:8px;border-top:1px solid var(--border);">
        <span>Edge Decision: <code>${escapeHtml(edge.decision)}</code></span>
        <span>CF PoP: <code>${escapeHtml(edge.cfColo || 'local')}</code></span>
        <span>CF Country: <code>${escapeHtml(edge.cfCountry)}</code></span>
        <span>CF ASN: <code>${escapeHtml(edge.cfAsn ? `AS${edge.cfAsn}` : '—')}</code></span>
      </div>
    </div>

    <div class="osc-grid osc-grid-2">
      <div class="osc-card">
        <h3>Active Cart Items</h3>
        ${
          cartLines.length === 0
            ? `<p>Your demo cart is empty. Browse the <a href="/catalog">public expedition catalog</a> to add gear.</p>`
            : `<div class="osc-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Qty</th>
                      <th>AU Member Price</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${cartLines
                      .map(
                        (line) => `
                      <tr>
                        <td><strong>${escapeHtml(line.name)}</strong><br/><code style="font-size:11px;color:var(--muted);">${escapeHtml(line.sku)}</code></td>
                        <td>${line.qty}</td>
                        <td>
                          <strong>${escapeHtml(formatAud(line.memberPriceAud * line.qty))}</strong>
                          <span style="font-size:11px;color:var(--muted);text-decoration:line-through;margin-left:5px;">${escapeHtml(formatAud(line.priceAud * line.qty))}</span>
                        </td>
                        <td><button type="button" class="osc-btn osc-btn-outline osc-btn-sm" data-action="remove-from-cart" data-sku="${escapeHtml(line.sku)}">Remove</button></td>
                      </tr>`,
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>

      <div class="osc-card osc-card-muted">
        <h3>Australian Member Pricing Summary</h3>
        <p>Regional AUD member discounts are protected by <code>/shop/*</code> and <code>GET /api/shop/pricing</code> so offshore scrapers cannot harvest wholesale rates.</p>
        <div style="display:grid;gap:8px;font-size:14px;margin:14px 0;">
          <div style="display:flex;justify-content:space-between;"><span>Standard Retail</span><span>${escapeHtml(formatAud(retailSubtotal))}</span></div>
          <div style="display:flex;justify-content:space-between;color:var(--eucalyptus);font-weight:700;"><span>AU Member Discount</span><span>-${escapeHtml(formatAud(savings))}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:17px;font-weight:800;padding-top:8px;border-top:1px solid var(--border);"><span>Total (incl. GST)</span><span>${escapeHtml(formatAud(memberSubtotal))}</span></div>
        </div>
        <a class="osc-btn osc-btn-primary" style="width:100%;" href="/checkout/review">Continue to Standard AU Checkout &rarr;</a>
      </div>
    </div>
  `;
}

export function renderDropsPage(
  edge: EdgeIdentityContext,
  reservations: readonly DropReservationRecord[],
): string {
  const reservedByDrop = new Map<string, number>();
  for (const r of reservations) {
    reservedByDrop.set(r.dropId, (reservedByDrop.get(r.dropId) ?? 0) + 1);
  }

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-orange">Route Guard: /drops/* · all_traffic · min_identity_strength: lite</span>
          <h2 style="margin-top:8px;">AU-Only Limited Gear Drops (Anti-Scalper Edge Gate)</h2>
          <p style="margin-bottom:0;">
            Every visitor — including Australian IPs — must hold a verified <strong>Lite AU</strong> edge cookie (Australian SMS or 1-Tap Passkey) before the Cloudflare Worker proxies <code>/drops/*</code> or <code>POST /api/drops/reserve</code> to Cloud Run. Automated botnets and offshore resellers are stopped at the PoP with zero origin load.
          </p>
        </div>
        <span class="osc-badge osc-badge-green">Verified Tier: ${escapeHtml(edge.verified ? (edge.strength || 'lite').toUpperCase() : 'UNCONFIGURED / DIRECT')}</span>
      </div>
      <div id="drop-action-status" class="osc-alert osc-hidden"></div>
    </div>

    <div class="osc-grid osc-grid-3" style="margin-bottom:22px;">
      ${LIMITED_DROPS.map((drop) => {
        const claimed = reservedByDrop.get(drop.id) ?? 0;
        const left = Math.max(0, drop.remainingUnits - claimed);
        return `
          <div class="osc-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
            <div>
              <div class="osc-card-head">
                <span class="osc-badge osc-badge-orange">${escapeHtml(drop.batchLabel)}</span>
                <span class="osc-badge osc-badge-green">${left} left</span>
              </div>
              <h3>${escapeHtml(drop.name)}</h3>
              <p>${escapeHtml(drop.summary)}</p>
              <div style="font-size:20px;font-weight:800;margin-bottom:4px;">${escapeHtml(formatAud(drop.priceAud))}</div>
              <div style="font-size:11px;color:var(--muted);">${escapeHtml(drop.antiScalperPolicy)}</div>
            </div>
            <div>
              <button type="button" class="osc-btn osc-btn-primary osc-btn-sm" data-action="reserve-drop" data-drop-id="${escapeHtml(drop.id)}" ${claimed > 0 ? 'disabled' : ''}>
                ${claimed > 0 ? 'Allocation Reserved (1/1)' : 'Reserve AU Allocation'}
              </button>
            </div>
          </div>`;
      }).join('')}
    </div>

    <div class="osc-card">
      <h3>Your Session Drop Reservations (${reservations.length})</h3>
      ${
        reservations.length === 0
          ? `<p style="margin-bottom:0;">No limited drop allocations reserved in this browser session yet. Click <strong>Reserve AU Allocation</strong> above to fire <code>POST /api/drops/reserve</code> through the Cloudflare edge.</p>`
          : `<div class="osc-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Reservation Code</th>
                    <th>Drop Item</th>
                    <th>Price</th>
                    <th>Edge Verified Lane</th>
                    <th>CF PoP</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  ${reservations
                    .map(
                      (r) => `
                    <tr>
                      <td><code>${escapeHtml(r.reservationCode)}</code></td>
                      <td><strong>${escapeHtml(r.dropName)}</strong></td>
                      <td>${escapeHtml(formatAud(r.priceAud))}</td>
                      <td><span class="osc-badge osc-badge-green">${escapeHtml(r.verifiedLane)}</span></td>
                      <td><code>${escapeHtml(r.cfColo)}</code></td>
                      <td>${escapeHtml(r.reservedAt)}</td>
                    </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;
}

export function renderCheckoutPage(
  edge: EdgeIdentityContext,
  cartLines: readonly CartLine[],
  orders: readonly StoreOrderRecord[],
): string {
  const subtotal = cartLines.reduce((sum, l) => sum + l.memberPriceAud * l.qty, 0);

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-green">Route Guard: /checkout/* &amp; POST /api/checkout/* · all_traffic · Standard AU</span>
          <h2 style="margin-top:8px;">Express Checkout — Verified Australian Human Gate</h2>
          <p style="margin-bottom:0;">
            Prevents card testing, stolen-credential checkout fraud, and automated order abuse by requiring <strong>Standard AU</strong> identity (Photo ID, AU bank check, or 1-Tap returning Passkey) at the Cloudflare edge before Cloud Run ever accepts an order.
          </p>
        </div>
        <span class="osc-badge osc-badge-green">Edge User: ${escapeHtml(maskUserId(edge.userId))}</span>
      </div>
    </div>

    <div class="osc-grid osc-grid-2" style="margin-bottom:22px;">
      <div class="osc-card">
        <h3>Place Synthetic Demo Order</h3>
        <p>Submits <code>POST /api/checkout/orders</code> through the Cloudflare Worker. The zero-SDK Cloud Run origin stamps the order with the edge-verified <code>X-23Pass-*</code> headers.</p>
        <form id="checkout-order-form">
          <div class="osc-field">
            <label for="shipping-name">Recipient Name (Synthetic)</label>
            <input id="shipping-name" class="osc-input" type="text" value="A. Mitchell (Demo)" maxlength="80" required />
          </div>
          <div class="osc-field">
            <label for="shipping-region">Australian Delivery Postcode</label>
            <select id="shipping-region" class="osc-select">
              <option value="Sydney, NSW 2000">Sydney, NSW 2000 (AusPost Express)</option>
              <option value="Melbourne, VIC 3000">Melbourne, VIC 3000 (AusPost Express)</option>
              <option value="Brisbane, QLD 4000">Brisbane, QLD 4000 (AusPost Express)</option>
              <option value="Perth, WA 6000">Perth, WA 6000 (StarTrack Air)</option>
              <option value="Adelaide, SA 5000">Adelaide, SA 5000 (Local Dispatch)</option>
              <option value="Hobart, TAS 7000">Hobart, TAS 7000 (AusPost Express)</option>
            </select>
          </div>
          <div class="osc-age-box">
            <label class="osc-age-toggle">
              <input id="checkout-age-18" type="checkbox" checked />
              <span>
                <strong>Include 18+ Restricted Expedition Gear (+A$89 Camp Hatchet &amp; Fuel)</strong><br />
                <span class="osc-age-note">Enforces <code>min_age: 18</code> + <code>age_require_id: true</code> at the Cloudflare edge — stamps <code>age:18+</code> with <strong>0 bytes DOB stored</strong> on origin.</span>
              </span>
            </label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--surface-muted);border-radius:8px;border:1px solid var(--border);margin-bottom:14px;font-size:13px;">
            <span>Cart Items (${cartLines.reduce((n, l) => n + l.qty, 0)} units)</span>
            <strong>${escapeHtml(formatAud(subtotal > 0 ? subtotal : 479))}</strong>
          </div>
          <button type="submit" class="osc-btn osc-btn-primary" style="width:100%;">Submit Edge-Verified Order</button>
        </form>
        <div id="checkout-order-status" class="osc-alert osc-hidden"></div>
      </div>

      <div class="osc-card osc-card-muted">
        <h3>Edge Identity Receipt Forwarded to Origin</h3>
        <p>Cloud Run received these verified HTTP headers directly from <code>createCloudflareWorkerHandler</code> — zero cryptography or SDK code executed on the origin:</p>
        <div class="osc-table-wrap">
          <table>
            <tbody>
              <tr><th>X-23Pass-Verified</th><td><code>${edge.verified ? '1' : '0'}</code></td></tr>
              <tr><th>X-23Pass-Decision</th><td><code>${escapeHtml(edge.decision)}</code></td></tr>
              <tr><th>X-23Pass-Strength</th><td><code>${escapeHtml(edge.strength || '—')}</code></td></tr>
              <tr><th>X-23Pass-Lane</th><td><code>${escapeHtml(edge.lane || '—')}</code></td></tr>
              <tr><th>X-23Pass-User-Id</th><td><code>${escapeHtml(maskUserId(edge.userId))}</code></td></tr>
              <tr><th>X-CF-Edge-Colo</th><td><code>${escapeHtml(edge.cfColo || 'local')}</code></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="osc-card">
      <h3>Recent Verified Orders (${orders.length})</h3>
      <div class="osc-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Items</th>
              <th>Total</th>
              <th>Delivery</th>
              <th>Edge Verification</th>
              <th>PoP</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map(
                (o) => `
              <tr>
                <td><code>${escapeHtml(o.orderId)}</code></td>
                <td>${escapeHtml(o.itemsSummary)}</td>
                <td><strong>${escapeHtml(formatAud(o.totalAud))}</strong></td>
                <td>${escapeHtml(o.shippingRegion)}</td>
                <td><span class="osc-badge osc-badge-green">${escapeHtml(o.verifiedTier)}</span></td>
                <td><code>${escapeHtml(o.cfColo)}</code></td>
                <td><span class="osc-badge ${o.status === 'Refunded' ? 'osc-badge-red' : 'osc-badge-blue'}">${escapeHtml(o.status)}</span></td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderMerchantAdminPage(
  edge: EdgeIdentityContext,
  orders: readonly StoreOrderRecord[],
): string {
  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-red">Route Guard: /merchant-admin/* · all_traffic · Strong 3FA</span>
          <h2 style="margin-top:8px;">Merchant Operations, Refunds &amp; Customer Export Lock</h2>
          <p style="margin-bottom:0;">
            High-impact merchant tools require <strong>Strong 3-Factor</strong> verification (Photo ID + AU Bank + Passkey/SMS) or a time-limited Admin Break-Glass pass at the Cloudflare edge. The bulk export endpoint <code>POST /api/admin/export-customers</code> enforces <code>unauth_action: "block_403"</code>.
          </p>
        </div>
        <span class="osc-badge osc-badge-green">Hardware Key: ${edge.hardwareKey ? 'YES (FIDO2)' : 'Standard Passkey'}</span>
      </div>
      <div id="merchant-admin-status" class="osc-alert osc-hidden"></div>
    </div>

    <div class="osc-grid osc-grid-2" style="margin-bottom:22px;">
      <div class="osc-card">
        <h3>Issue Order Refunds</h3>
        <p>Click <strong>Refund</strong> on any order to invoke <code>POST /api/merchant/refund</code> through the Strong 3FA edge gate.</p>
        <div class="osc-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${orders
                .map(
                  (o) => `
                <tr>
                  <td><code>${escapeHtml(o.orderId)}</code><br/><span style="font-size:11px;color:var(--muted);">${escapeHtml(o.shippingRegion)}</span></td>
                  <td><strong>${escapeHtml(formatAud(o.totalAud))}</strong></td>
                  <td><span class="osc-badge ${o.status === 'Refunded' ? 'osc-badge-red' : 'osc-badge-green'}">${escapeHtml(o.status)}</span></td>
                  <td>
                    <button type="button" class="osc-btn osc-btn-danger osc-btn-sm" data-action="refund-order" data-order-id="${escapeHtml(o.orderId)}" ${o.status === 'Refunded' ? 'disabled' : ''}>
                      ${o.status === 'Refunded' ? 'Refunded' : 'Issue Refund'}
                    </button>
                  </td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="osc-card">
        <h3>Customer PII Export (<code>block_403</code>)</h3>
        <p>
          Unlike browser redirect routes, <code>POST /api/admin/export-customers</code> is configured with <code>unauth_action: "block_403"</code> so unverified or under-privileged sessions receive an immediate hard <code>403 Forbidden</code> at the Cloudflare edge.
        </p>
        <div class="osc-table-wrap" style="margin-bottom:14px;">
          <table>
            <thead>
              <tr><th>Customer</th><th>State</th><th>Tier</th><th>Lifetime</th></tr>
            </thead>
            <tbody>
              ${SYNTHETIC_CUSTOMERS.map(
                (c) => `<tr><td>${escapeHtml(c.name)}</td><td>${escapeHtml(c.state)}</td><td>${escapeHtml(c.tier)}</td><td>${escapeHtml(formatAud(c.lifetimeSpendAud))}</td></tr>`,
              ).join('')}
            </tbody>
          </table>
        </div>
        <button type="button" class="osc-btn osc-btn-dark" data-action="export-customers">Run POST /api/admin/export-customers</button>
        <pre id="merchant-export-output" class="osc-output osc-hidden"></pre>
      </div>
    </div>
  `;
}

export function renderInspectorPage(
  config: DemoCloudflareOriginConfig,
  edge: EdgeIdentityContext,
): string {
  const cfRows: Array<[string, string, string]> = [
    ['request.cf.colo', edge.cfColo || '—', 'Cloudflare data centre serving this request (e.g. SYD, MEL, BNE, PER)'],
    ['request.cf.country', edge.cfCountry || '—', 'Native edge ISO-2 country code read with 0 ms lookup latency'],
    ['request.cf.city / region', [edge.cfCity, edge.cfRegion].filter(Boolean).join(', ') || '—', 'Sanitized Cloudflare edge city & region metadata'],
    ['request.cf.asn', edge.cfAsn ? `AS${edge.cfAsn}` : '—', 'Autonomous System Number used for instant AU commercial VPN blocking'],
    ['request.cf.asOrganization', edge.cfAsOrg || '—', 'Network / ISP organization reported by Cloudflare edge'],
    ['request.cf.verifiedBotCategory', edge.cfBotCategory || 'None (human/standard client)', 'Native Cloudflare verified crawler category (allow_verified_bots)'],
    ['request.cf.tlsVersion / httpProtocol', [edge.cfTlsVersion, edge.cfHttpProtocol].filter(Boolean).join(' · ') || '—', 'Edge TLS and HTTP protocol negotiated at Cloudflare PoP'],
    ['Edge Route Guard Latency', edge.edgeGuardMs ? `${edge.edgeGuardMs} ms` : '—', 'Time spent inside createCloudflareWorkerHandler before proxying to Cloud Run'],
    ['Edge Request ID', edge.edgeRequestId || '—', 'CF-Ray correlation ID linking Cloudflare Worker logs to Cloud Run traces'],
  ];

  const forwardedEntries = Object.entries(edge.rawForwardedHeaders);

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-amber">Live Edge-to-Origin Telemetry</span>
          <h2 style="margin-top:8px;">Cloudflare Edge Signal &amp; Header Inspector</h2>
          <p style="margin-bottom:0;">
            Every signal below was captured by <code>${escapeHtml(edge.edgeWorkerName)}</code> on Cloudflare's network and forwarded with <code>X-23Pass-Origin-Secret</code> to this unmodified Cloud Run origin (<code>${escapeHtml(config.runtime.serviceName)}</code>).
          </p>
        </div>
        <span class="osc-badge ${config.enforceOriginSecret ? 'osc-badge-green' : 'osc-badge-amber'}">
          Origin Secret Lock: ${config.enforceOriginSecret ? 'ENFORCED (403 on direct *.run.app)' : 'OPTIONAL (Local Dev)'}
        </span>
      </div>
    </div>

    <div class="osc-grid osc-grid-2" style="margin-bottom:22px;">
      <div class="osc-card">
        <h3>Native Cloudflare <code>request.cf</code> Signals</h3>
        <p>Read directly inside the Cloudflare Worker — zero external GeoIP database calls and zero <code>nodejs_compat</code> flags.</p>
        <div class="osc-table-wrap">
          <table>
            <thead><tr><th>Signal</th><th>Live Value</th><th>Role</th></tr></thead>
            <tbody>
              ${cfRows
                .map(
                  ([k, v, desc]) => `
                <tr>
                  <td><code>${escapeHtml(k)}</code></td>
                  <td><strong>${escapeHtml(v)}</strong></td>
                  <td style="font-size:12px;color:var(--muted);">${escapeHtml(desc)}</td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="osc-card">
        <h3>Live Header Spoofing Attack Test</h3>
        <p>
          What if an attacker sends forged <code>X-23Pass-Verified: 1</code>, <code>X-23Pass-Strength: strong</code>, and <code>X-23Pass-User-Id: usr_spoofed_attacker</code> headers directly to <code>${escapeHtml(config.hostname)}</code>?
          Click below to send those exact forged headers from your browser and inspect what Cloud Run actually receives after the Cloudflare Worker strips and replaces them.
        </p>
        <button type="button" class="osc-btn osc-btn-danger" data-action="spoof-test">Launch Live Header Spoof Test</button>
        <pre id="spoof-test-output" class="osc-output">Click "Launch Live Header Spoof Test" to verify that createCloudflareWorkerHandler strips all forged X-23Pass-* headers before forwarding to Cloud Run.</pre>
      </div>
    </div>

    <div class="osc-card">
      <h3>Exact Verified Headers Received by Zero-SDK Origin (${forwardedEntries.length})</h3>
      <p>The Cloud Run origin receives ONLY clean, edge-injected headers (plus <code>X-23Pass-Origin-Secret</code>, which is verified in constant time and never echoed back).</p>
      <div class="osc-table-wrap">
        <table>
          <thead><tr><th>Header Name</th><th>Value Seen by Cloud Run</th></tr></thead>
          <tbody>
            ${
              forwardedEntries.length === 0
                ? `<tr><td colspan="2" style="color:var(--muted);">No edge-injected headers detected (request hit origin directly without the Cloudflare Worker proxy).</td></tr>`
                : forwardedEntries
                    .map(([k, v]) => `<tr><td><code>${escapeHtml(k)}</code></td><td><code>${escapeHtml(v)}</code></td></tr>`)
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderApiLabPage(): string {
  const probes = [
    {
      label: 'GET /api/shop/pricing',
      method: 'GET',
      endpoint: '/api/shop/pricing',
      badge: 'blue',
      tier: 'foreign_only · json_401',
      desc: 'Returns AUD wholesale pricing for clean AU visitors; returns 401 JSON at Cloudflare edge for offshore/VPN callers.',
    },
    {
      label: 'POST /api/drops/reserve',
      method: 'POST',
      endpoint: '/api/drops/reserve',
      badge: 'orange',
      tier: 'all_traffic · lite · json_401',
      desc: 'Blocks unverified scalper scripts with 401 JSON at the Cloudflare PoP before Cloud Run wakes up.',
    },
    {
      label: 'POST /api/checkout/orders',
      method: 'POST',
      endpoint: '/api/checkout/orders',
      badge: 'green',
      tier: 'all_traffic · standard · json_401',
      desc: 'Requires Standard AU session cookie or X-23Pass-Token header.',
    },
    {
      label: 'POST /api/admin/export-customers',
      method: 'POST',
      endpoint: '/api/admin/export-customers',
      badge: 'red',
      tier: 'all_traffic · strong · block_403',
      desc: 'Hard 403 Forbidden at the Cloudflare edge unless Strong 3FA verified.',
    },
    {
      label: 'POST /api/webhooks/shipping',
      method: 'POST',
      endpoint: '/api/webhooks/shipping',
      badge: 'slate',
      tier: 'bypass_paths · 200',
      desc: 'Carrier webhook path bypasses 23Pass edge verification so AusPost/StarTrack HMAC payloads pass straight to origin.',
    },
  ];

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <span class="osc-badge osc-badge-blue">Interactive Edge API Tester</span>
      <h2 style="margin-top:8px;">Test Edge 401 / 403 Enforcement &amp; Header Token Auth</h2>
      <p>
        Fire live requests through the Cloudflare Worker proxy and inspect HTTP status codes, <code>Server-Timing</code> edge latency, <code>X-CF-Edge-Colo</code>, and response JSON. Optionally paste a sealed <code>X-23Pass-Token</code> to test non-browser API authentication.
      </p>
      <div class="osc-field" style="max-width:560px;margin-bottom:0;">
        <label for="api-lab-token">Optional <code>X-23Pass-Token</code> Header (for machine/API testing)</label>
        <input id="api-lab-token" class="osc-input" type="text" placeholder="v2pqc.eyJ... (leave empty to test browser cookie or unauthenticated block)" />
      </div>
    </div>

    <div class="osc-grid osc-grid-2">
      <div class="osc-card">
        <h3>Edge API Endpoints</h3>
        <div style="display:grid;gap:12px;">
          ${probes
            .map(
              (p) => `
            <div style="padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-muted);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <code style="font-weight:700;">${escapeHtml(p.label)}</code>
                <span class="osc-badge osc-badge-${p.badge}">${escapeHtml(p.tier)}</span>
              </div>
              <p style="font-size:12px;margin-bottom:10px;">${escapeHtml(p.desc)}</p>
              <button type="button" class="osc-btn osc-btn-dark osc-btn-sm" data-action="run-api-probe" data-method="${escapeHtml(p.method)}" data-endpoint="${escapeHtml(p.endpoint)}" data-output="api-lab-output">
                Send ${escapeHtml(p.method)} Request
              </button>
            </div>`,
            )
            .join('')}
        </div>
      </div>

      <div class="osc-card">
        <h3>Live Response &amp; Edge Headers</h3>
        <p>Responses with <code>x-23pass-edge-enforced: 1</code> were terminated right at the Cloudflare PoP — Cloud Run was never invoked.</p>
        <pre id="api-lab-output" class="osc-output">Click any endpoint on the left to test live Cloudflare Worker enforcement.</pre>
      </div>
    </div>
  `;
}

export function renderSetupPage(
  config: DemoCloudflareOriginConfig,
  edge: EdgeIdentityContext,
): string {
  const snippets = buildCloudflareConfigSnippets(config);
  const policyJson = JSON.stringify(
    {
      hostname: config.hostname,
      display_name: 'Outback Supply Co. (23Pass Cloudflare Edge Proxy Demo)',
      mode: 'enforce',
      route_strategy: 'protect_listed',
      gate_policy: 'foreign_only',
      min_identity_strength: 'standard',
      block_au_vpns: true,
      allow_verified_bots: true,
      allowed_bot_categories: ['Search Engine Crawler'],
      bypass_paths: RECOMMENDED_CLOUDFLARE_BYPASS_PATHS,
      protected_routes: RECOMMENDED_CLOUDFLARE_ROUTES.map((r) => ({
        pattern: r.pattern,
        methods: r.methods,
        gate_policy: r.gate_policy,
        ...(r.min_identity_strength ? { min_identity_strength: r.min_identity_strength } : {}),
        unauth_action: r.unauth_action,
      })),
    },
    null,
    2,
  );

  return `
    <div class="osc-card" style="margin-bottom:20px;">
      <div class="osc-card-head">
        <div>
          <span class="osc-badge osc-badge-orange">Production Cloudflare Configurations</span>
          <h2 style="margin-top:8px;">Drop-In Cloudflare Workers, Pages &amp; Hono Proxy Setup</h2>
          <p style="margin-bottom:0;">
            Copy the exact <code>createCloudflareWorkerHandler</code> proxy powering <code>${escapeHtml(config.hostname)}</code>, or adapt it for Cloudflare Pages Functions, Hono on Workers, and zero-SDK origin lock verification.
          </p>
        </div>
        <span class="osc-badge ${edge.edgeConfigured ? 'osc-badge-green' : 'osc-badge-amber'}">
          Worker Guard: ${edge.edgeConfigured ? 'LIVE & ENFORCING' : 'AWAITING TENANT KEYS'}
        </span>
      </div>
    </div>

    ${renderCloudflareArchitectureDiagram({
      hostname: config.hostname,
      authOrigin: config.authOrigin,
      cfColo: edge.cfColo || 'SYD',
    })}

    <div class="osc-card" style="margin-bottom:22px;">
      <div class="osc-tabs" role="tablist">
        ${snippets
          .map(
            (s, i) => `
          <button type="button" class="osc-tab ${i === 0 ? 'active' : ''}" data-action="switch-tab" data-tab="${escapeHtml(s.id)}">
            ${escapeHtml(s.label)}
            <span class="osc-badge osc-badge-orange" style="font-size:10px;padding:1px 6px;">${escapeHtml(s.badge)}</span>
          </button>`,
          )
          .join('')}
      </div>

      ${snippets
        .map(
          (s, i) => `
        <div class="osc-tab-panel ${i === 0 ? 'active' : ''}" data-panel="${escapeHtml(s.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div>
              <h3 style="margin-bottom:4px;">${escapeHtml(s.label)} — <code>${escapeHtml(s.filename)}</code></h3>
              <p style="margin-bottom:0;">${escapeHtml(s.summary)}</p>
            </div>
            <button type="button" class="osc-btn osc-btn-outline osc-btn-sm" data-action="copy-code" data-copy-target="code-${escapeHtml(s.id)}">Copy Snippet</button>
          </div>
          <pre id="code-${escapeHtml(s.id)}" class="osc-code">${escapeHtml(s.code)}</pre>
        </div>`,
        )
        .join('')}
    </div>

    <div class="osc-grid osc-grid-2">
      <div class="osc-card">
        <div class="osc-card-head">
          <h3>Recommended 23Pass Dashboard Route Policy</h3>
          <button type="button" class="osc-btn osc-btn-outline osc-btn-sm" data-action="copy-code" data-copy-target="policy-json">Copy Policy JSON</button>
        </div>
        <p>Configure tenant <code>${escapeHtml(config.hostname)}</code> in <code>https://app.23pass.com.au</code> with these route rules — the Cloudflare Worker syncs them automatically every 60s via <code>ctx.waitUntil()</code>.</p>
        <pre id="policy-json" class="osc-code">${escapeHtml(policyJson)}</pre>
      </div>

      <div class="osc-card">
        <h3>Route Enforcement Matrix</h3>
        <p>Summary of how each Outback Supply Co. path behaves at the Cloudflare edge.</p>
        <div class="osc-table-wrap">
          <table>
            <thead>
              <tr><th>Pattern</th><th>Policy</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${RECOMMENDED_CLOUDFLARE_ROUTES.map(
                (r) => `
                <tr>
                  <td><code>${escapeHtml(r.pattern)}</code><br/><span style="font-size:11px;color:var(--muted);">${escapeHtml(r.areaLabel)}</span></td>
                  <td>
                    <code>${escapeHtml(r.gate_policy)}</code>
                    ${r.min_identity_strength ? `<br/><span class="osc-badge osc-badge-orange" style="margin-top:3px;">${escapeHtml(r.min_identity_strength)}</span>` : ''}
                  </td>
                  <td><code>${escapeHtml(r.unauth_action)}</code></td>
                </tr>`,
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
