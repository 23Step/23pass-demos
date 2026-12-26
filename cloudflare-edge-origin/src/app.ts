import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import {
  parseEdgeProxyContext,
  RECOMMENDED_CLOUDFLARE_BYPASS_PATHS,
  RECOMMENDED_CLOUDFLARE_ROUTES,
  type DemoCloudflareOriginConfig,
  type EdgeIdentityContext,
} from './config.js';
import {
  CATALOG_PRODUCTS,
  INITIAL_ORDERS,
  LIMITED_DROPS,
  SYNTHETIC_CUSTOMERS,
  type StoreOrderRecord,
} from './store-data.js';
import { CLIENT_SCRIPT_JS } from './views/client-script.js';
import { maskUserId, renderLayout } from './views/layout.js';
import {
  renderApiLabPage,
  renderCatalogPage,
  renderCheckoutPage,
  renderDropsPage,
  renderHomePage,
  renderInspectorPage,
  renderMerchantAdminPage,
  renderSetupPage,
  renderShopCartPage,
  type CartLine,
  type DropReservationRecord,
} from './views/pages.js';

interface DemoStoreSessionState {
  cart: Map<string, number>;
  reservations: DropReservationRecord[];
  orders: StoreOrderRecord[];
}

type OriginVariables = {
  edge: EdgeIdentityContext;
  demoSession: DemoStoreSessionState;
};

const MAX_DEMO_SESSIONS = 500;
const MAX_JSON_BODY_BYTES = 32 * 1024;
const API_RATE_WINDOW_MS = 60_000;
const API_RATE_PER_IP = 90;
const API_RATE_GLOBAL = 400;
const PROD_DEMO_SID_COOKIE = '__Host-cf_demo_sid';
const DEV_DEMO_SID_COOKIE = 'cf_demo_sid';
const PROD_23PASS_COOKIE = '__Host-23pass_session';
const DEV_23PASS_COOKIE = '23pass_session';

const DEFAULT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function parseCookieHeader(headerVal: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!headerVal) return out;
  for (const part of headerVal.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) out.set(name, val);
  }
  return out;
}

function isRequestHttps(c: Context): boolean {
  const proto = (c.req.header('X-Forwarded-Proto') ?? '').split(',').pop()?.trim().toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function createInitialSessionState(): DemoStoreSessionState {
  return {
    cart: new Map<string, number>([['OSC-SWAG-1100', 1]]),
    reservations: [],
    orders: INITIAL_ORDERS.map((o) => ({ ...o })),
  };
}

function buildCartLines(cart: Map<string, number>): CartLine[] {
  const lines: CartLine[] = [];
  for (const [sku, qty] of cart.entries()) {
    if (qty <= 0) continue;
    const product = CATALOG_PRODUCTS.find((p) => p.sku === sku);
    if (!product) continue;
    lines.push({
      sku: product.sku,
      name: product.name,
      priceAud: product.priceAud,
      memberPriceAud: product.memberPriceAud,
      qty,
    });
  }
  return lines;
}

function countCartUnits(cart: Map<string, number>): number {
  let total = 0;
  for (const qty of cart.values()) {
    if (qty > 0) total += qty;
  }
  return total;
}

async function readBoundedJson(c: Context): Promise<Record<string, unknown> | null> {
  const contentLength = Number.parseInt(c.req.header('Content-Length') ?? '', 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return null;
  }
  const reader = c.req.raw.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  if (total === 0) return {};
  try {
    const raw = Buffer.concat(
      chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
    ).toString('utf8');
    if (!raw.trim()) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeText(raw: unknown, fallback: string, maxLen = 80): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[\r\n\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
  return clean || fallback;
}

export function createDemoCloudflareOriginApp(
  config: DemoCloudflareOriginConfig,
): Hono<{ Variables: OriginVariables }> {
  const app = new Hono<{ Variables: OriginVariables }>();
  const sessions = new Map<string, DemoStoreSessionState>();
  const sidHmacKey = crypto
    .createHash('sha256')
    .update(config.originSharedSecret || crypto.randomBytes(32).toString('hex'))
    .update(':cf-demo-sid:v1')
    .digest();
  const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();
  let globalApiRate = { count: 0, resetAt: 0 };

  function applySecurityHeaders(c: Context): void {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    c.header('X-23Pass-Origin-SDK', 'none');
    if (isRequestHttps(c) && !c.res.headers.has('Strict-Transport-Security')) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (!c.res.headers.has('Content-Security-Policy')) {
      c.header('Content-Security-Policy', DEFAULT_CSP);
    }
    if (!c.res.headers.has('Cache-Control')) {
      c.header('Cache-Control', 'no-store');
    }
  }

  function signSid(rawSid: string): string {
    const mac = crypto.createHmac('sha256', sidHmacKey).update(rawSid).digest('base64url').slice(0, 22);
    return `${rawSid}.${mac}`;
  }

  function verifySignedSid(token: string | undefined): string | null {
    if (!token) return null;
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const rawSid = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!/^[A-Za-z0-9_-]{16,48}$/.test(rawSid) || !/^[A-Za-z0-9_-]{22}$/.test(sig)) return null;
    const expected = crypto.createHmac('sha256', sidHmacKey).update(rawSid).digest('base64url').slice(0, 22);
    return timingSafeSecretMatch(sig, expected) ? rawSid : null;
  }

  function checkApiRateLimit(c: Context): boolean {
    const now = Date.now();
    if (now >= globalApiRate.resetAt) {
      globalApiRate = { count: 0, resetAt: now + API_RATE_WINDOW_MS };
    }
    globalApiRate.count += 1;
    if (globalApiRate.count > API_RATE_GLOBAL) return false;

    const ip =
      (c.req.header('CF-Connecting-IP') ?? '').trim() ||
      (c.req.header('X-Forwarded-For') ?? '').split(',').pop()?.trim() ||
      'local';
    const entry = apiRateBuckets.get(ip);
    if (!entry || now >= entry.resetAt) {
      if (apiRateBuckets.size >= 1024) {
        const oldest = apiRateBuckets.keys().next().value;
        if (oldest !== undefined) apiRateBuckets.delete(oldest);
      }
      apiRateBuckets.set(ip, { count: 1, resetAt: now + API_RATE_WINDOW_MS });
      return true;
    }
    entry.count += 1;
    return entry.count <= API_RATE_PER_IP;
  }

  function readExistingSession(c: Context): { sid: string | null; state: DemoStoreSessionState } {
    const cookies = parseCookieHeader(c.req.header('Cookie'));
    const https = isRequestHttps(c);
    // Over HTTPS, NEVER fall back to non-__Host- dev cookie (blocks sibling subdomain cookie tossing)
    const rawToken = https ? cookies.get(PROD_DEMO_SID_COOKIE) : cookies.get(DEV_DEMO_SID_COOKIE);
    const verifiedSid = verifySignedSid(rawToken);
    if (verifiedSid) {
      const existing = sessions.get(verifiedSid);
      if (existing) {
        sessions.delete(verifiedSid);
        sessions.set(verifiedSid, existing);
        return { sid: verifiedSid, state: existing };
      }
    }
    return { sid: null, state: createInitialSessionState() };
  }

  function getOrCreateSession(c: Context): { sid: string; state: DemoStoreSessionState; isNew: boolean } {
    const existing = readExistingSession(c);
    if (existing.sid) {
      return { sid: existing.sid, state: existing.state, isNew: false };
    }

    const sid = crypto.randomBytes(18).toString('base64url');
    const state = createInitialSessionState();
    sessions.set(sid, state);
    while (sessions.size > MAX_DEMO_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (oldest === undefined) break;
      sessions.delete(oldest);
    }
    setSessionCookie(c, signSid(sid));
    return { sid, state, isNew: true };
  }

  function setSessionCookie(c: Context, signedValue: string): void {
    const https = isRequestHttps(c);
    if (https) {
      c.header(
        'Set-Cookie',
        `${PROD_DEMO_SID_COOKIE}=${signedValue}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure`,
        { append: true },
      );
    } else {
      c.header(
        'Set-Cookie',
        `${DEV_DEMO_SID_COOKIE}=${signedValue}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax`,
        { append: true },
      );
    }
  }

  // 1. Strict Origin Authentication Lock (fail-closed: blocks direct *.run.app access bypassing Cloudflare Worker)
  app.use('*', async (c, next) => {
    const path = c.req.path;
    if (config.enforceOriginSecret && path !== '/health' && path !== '/api/health') {
      if (!config.originSharedSecret) {
        applySecurityHeaders(c);
        return c.json(
          {
            ok: false,
            error: 'origin_auth_misconfigured',
            message: 'Origin authentication secret is required when origin enforcement is enabled.',
          },
          503,
        );
      }
      const provided = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
      if (!provided || !timingSafeSecretMatch(provided, config.originSharedSecret)) {
        applySecurityHeaders(c);
        return c.json(
          {
            ok: false,
            error: 'direct_origin_blocked',
            message: `Direct origin requests are blocked. Access this demo through https://${config.hostname} so Cloudflare Worker Route Guard enforces policy.`,
          },
          403,
        );
      }
    }
    await next();
  });

  // 2. Security headers, CSRF check on browser mutations, and edge context parsing
  app.use('*', async (c, next) => {
    const method = c.req.method.toUpperCase();
    const path = c.req.path;

    // CSRF protection for browser-initiated state-changing routes (exempt machine webhook endpoint)
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      path !== '/api/webhooks/shipping'
    ) {
      const secFetchSite = (c.req.header('Sec-Fetch-Site') ?? '').trim().toLowerCase();
      if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
      }

      const allowedOrigins = new Set<string>([`https://${config.hostname}`]);
      if (!config.isProduction) {
        try {
          const reqOrigin = new URL(c.req.url).origin.toLowerCase();
          allowedOrigins.add(reqOrigin);
        } catch {
          // ignore
        }
        allowedOrigins.add(`http://${config.hostname}`);
      }

      const originHdr = (c.req.header('Origin') ?? '').trim();
      const refererHdr = (c.req.header('Referer') ?? '').trim();
      const isAllowedOriginUrl = (raw: string): boolean => {
        try {
          const u = new URL(raw);
          if (allowedOrigins.has(u.origin.toLowerCase())) return true;
          if (
            !config.isProduction &&
            (u.hostname === 'localhost' || u.hostname === '127.0.0.1') &&
            (u.protocol === 'http:' || u.protocol === 'https:')
          ) {
            return true;
          }
          return false;
        } catch {
          return false;
        }
      };

      if (originHdr) {
        if (!isAllowedOriginUrl(originHdr)) {
          applySecurityHeaders(c);
          return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
        }
      } else if (refererHdr) {
        if (!isAllowedOriginUrl(refererHdr)) {
          applySecurityHeaders(c);
          return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
        }
      } else if (
        c.req.header('Cookie') &&
        /^mozilla\//i.test(c.req.header('User-Agent') ?? '')
      ) {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'csrf_origin_required' }, 403);
      }
    }

    if (path.startsWith('/api/') && path !== '/api/health') {
      if (!checkApiRateLimit(c)) {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'rate_limit_exceeded' }, 429);
      }
    }

    const edge = parseEdgeProxyContext((name) => c.req.header(name));
    c.set('edge', edge);

    // Never allocate a new Map entry on read-only GETs, webhooks, or inspector echo (prevents LRU eviction DoS)
    const isReadOnlyOrStateless =
      method === 'GET' ||
      method === 'HEAD' ||
      path === '/api/webhooks/shipping' ||
      path === '/api/inspector/echo' ||
      path === '/api/demo/reset-session';
    if (path !== '/health' && path !== '/api/health' && path !== '/assets/demo-cf.js' && path !== '/robots.txt') {
      if (isReadOnlyOrStateless) {
        c.set('demoSession', readExistingSession(c).state);
      } else {
        c.set('demoSession', getOrCreateSession(c).state);
      }
    }

    await next();
    applySecurityHeaders(c);
  });

  // 3. Health, static asset & robots endpoints (trimmed public metadata)
  app.get('/health', (c) =>
    c.json({
      ok: true,
      app: 'outback-supply-co',
      role: 'zero-sdk-origin',
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      origin_secret_enforced: config.enforceOriginSecret,
      sdk_packages_installed: 0,
      scale_to_zero: config.runtime.scaleToZero,
    }),
  );

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      role: 'zero-sdk-origin',
      origin_secret_enforced: config.enforceOriginSecret,
      sdk_packages_installed: 0,
    }),
  );

  app.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text(
      `User-agent: *\nAllow: /\nAllow: /catalog\nAllow: /setup\nAllow: /inspector\nAllow: /api-lab\nDisallow: /merchant-admin/\n`,
    );
  });
  app.get('/favicon.ico', (c) => c.body(null, 204));

  app.get('/assets/demo-cf.js', (c) => {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(CLIENT_SCRIPT_JS);
  });

  // 4. Session reset bypass endpoint (clears 23Pass edge session cookie + demo cart/orders)
  app.post('/api/demo/reset-session', (c) => {
    const cookies = parseCookieHeader(c.req.header('Cookie'));
    const existingProd = verifySignedSid(cookies.get(PROD_DEMO_SID_COOKIE));
    const existingDev = verifySignedSid(cookies.get(DEV_DEMO_SID_COOKIE));
    if (existingProd) sessions.delete(existingProd);
    if (existingDev) sessions.delete(existingDev);

    c.header(
      'Set-Cookie',
      `${PROD_23PASS_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`,
      { append: true },
    );
    c.header(
      'Set-Cookie',
      `${DEV_23PASS_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      { append: true },
    );
    c.header(
      'Set-Cookie',
      `${PROD_DEMO_SID_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`,
      { append: true },
    );
    c.header(
      'Set-Cookie',
      `${DEV_DEMO_SID_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      { append: true },
    );
    return c.json({ ok: true, cleared: true });
  });

  // 5. HTML Storefront & Demo Pages
  app.get('/', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Overview',
        activeNav: 'home',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderHomePage(config, edge),
      }),
    );
  });

  app.get('/catalog', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    const count = countCartUnits(sess.cart);
    return c.html(
      renderLayout({
        title: 'Expedition Catalog',
        activeNav: 'catalog',
        config,
        edge,
        cartCount: count,
        bodyHtml: renderCatalogPage(count),
      }),
    );
  });

  app.get('/shop', (c) => c.redirect('/shop/cart', 302));
  app.get('/shop/*', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Member Store & Cart',
        activeNav: 'shop',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderShopCartPage(edge, buildCartLines(sess.cart)),
      }),
    );
  });

  app.get('/drops', (c) => c.redirect('/drops/limited', 302));
  app.get('/drops/*', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'AU-Only Limited Drops',
        activeNav: 'drops',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderDropsPage(edge, sess.reservations),
      }),
    );
  });

  app.get('/checkout', (c) => c.redirect('/checkout/review', 302));
  app.get('/checkout/*', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Express Checkout',
        activeNav: 'checkout',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderCheckoutPage(edge, buildCartLines(sess.cart), sess.orders),
      }),
    );
  });

  app.get('/merchant-admin', (c) => c.redirect('/merchant-admin/console', 302));
  app.get('/merchant-admin/*', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Merchant Ops & Refunds',
        activeNav: 'merchant-admin',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderMerchantAdminPage(edge, sess.orders),
      }),
    );
  });

  app.get('/inspector', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Cloudflare Edge Inspector',
        activeNav: 'inspector',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderInspectorPage(config, edge),
      }),
    );
  });

  app.get('/api-lab', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Edge API Lab',
        activeNav: 'api-lab',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderApiLabPage(),
      }),
    );
  });

  app.get('/setup', (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    return c.html(
      renderLayout({
        title: 'Cloudflare Proxy Configs',
        activeNav: 'setup',
        config,
        edge,
        cartCount: countCartUnits(sess.cart),
        bodyHtml: renderSetupPage(config, edge),
      }),
    );
  });

  // 6. Storefront & Edge-Protected JSON API Endpoints
  app.post('/api/cart/items', async (c) => {
    const body = await readBoundedJson(c);
    if (!body) return c.json({ ok: false, error: 'invalid_json' }, 400);
    const sku = sanitizeText(body.sku, '', 32);
    const product = CATALOG_PRODUCTS.find((p) => p.sku === sku);
    if (!product) return c.json({ ok: false, error: 'unknown_sku' }, 404);
    const sess = c.get('demoSession');
    const prev = sess.cart.get(sku) ?? 0;
    sess.cart.set(sku, Math.min(10, prev + 1));
    return c.json({
      ok: true,
      sku,
      qty: sess.cart.get(sku),
      cart_count: countCartUnits(sess.cart),
    });
  });

  app.delete('/api/cart/items/:sku', (c) => {
    const sku = sanitizeText(c.req.param('sku'), '', 32);
    const sess = c.get('demoSession');
    sess.cart.delete(sku);
    return c.json({ ok: true, sku, cart_count: countCartUnits(sess.cart) });
  });

  // Protected by Route Guard: GET /api/shop/* (foreign_only, json_401)
  app.get('/api/shop/pricing', (c) => {
    const edge = c.get('edge');
    return c.json({
      ok: true,
      currency: 'AUD',
      gst_included: true,
      edge_decision: edge.decision,
      cf_colo: edge.cfColo || 'local',
      cf_country: edge.cfCountry,
      cf_asn: edge.cfAsn || null,
      origin_sdk_installed: false,
      member_rates: CATALOG_PRODUCTS.map((p) => ({
        sku: p.sku,
        name: p.name,
        retail_aud: p.priceAud,
        member_aud: p.memberPriceAud,
        savings_aud: p.priceAud - p.memberPriceAud,
      })),
    });
  });

  // Protected by Route Guard: POST /api/drops/* (all_traffic, lite, json_401)
  app.post('/api/drops/reserve', async (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    const body = await readBoundedJson(c);
    if (!body) return c.json({ ok: false, error: 'invalid_json' }, 400);
    const dropId = sanitizeText(body.drop_id, LIMITED_DROPS[0]?.id ?? 'drop-uluru-swag', 48);
    const drop = LIMITED_DROPS.find((d) => d.id === dropId);
    if (!drop) return c.json({ ok: false, error: 'unknown_drop' }, 404);

    if (sess.reservations.some((r) => r.dropId === drop.id)) {
      return c.json({ ok: false, error: 'already_reserved', message: 'One allocation per verified Australian visitor.' }, 409);
    }

    const code = `AUS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const entry: DropReservationRecord = {
      reservationCode: code,
      dropId: drop.id,
      dropName: drop.name,
      sku: drop.sku,
      priceAud: drop.priceAud,
      reservedAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
      verifiedLane: edge.verified
        ? `${(edge.strength || 'lite').toUpperCase()} · ${edge.lane || 'verified'}`
        : `Edge (${edge.decision})`,
      cfColo: edge.cfColo || 'LOCAL',
    };
    sess.reservations.unshift(entry);
    if (sess.reservations.length > 15) sess.reservations.pop();

    return c.json(
      {
        ok: true,
        reservation_code: code,
        drop: { id: drop.id, sku: drop.sku, name: drop.name, price_aud: drop.priceAud },
        edge_decision: edge.decision,
        verified_strength: edge.strength || null,
        cf_colo: edge.cfColo || 'local',
      },
      201,
    );
  });

  // Protected by Route Guard: POST /api/checkout/* (all_traffic, standard, json_401)
  app.post('/api/checkout/orders', async (c) => {
    const edge = c.get('edge');
    const sess = c.get('demoSession');
    const body = await readBoundedJson(c);
    if (!body) return c.json({ ok: false, error: 'invalid_json' }, 400);

    const shippingRegion = sanitizeText(body.shipping_region, 'Melbourne, VIC 3000', 80);
    const ageRestricted18Plus = body.age_restricted_18_plus === true;

    // Origin defense-in-depth: never claim age:18+ verification without verified Standard/Strong edge headers
    if (
      ageRestricted18Plus &&
      (config.enforceOriginSecret || edge.edgeConfigured) &&
      (!edge.verified || (edge.strength !== 'standard' && edge.strength !== 'strong'))
    ) {
      return c.json(
        {
          ok: false,
          error: 'age_verification_required',
          message:
            'Verified Standard or Strong AU identity is required at the Cloudflare edge for 18+ restricted checkout.',
        },
        403,
      );
    }
    const lines = buildCartLines(sess.cart);
    const baseTotalAud =
      lines.length > 0 ? lines.reduce((sum, l) => sum + l.memberPriceAud * l.qty, 0) : 479;
    const totalAud = baseTotalAud + (ageRestricted18Plus ? 89 : 0);
    const baseItemsSummary =
      lines.length > 0
        ? lines.map((l) => `${l.qty}x ${l.name}`).join(', ')
        : '1x Kimberley Heavy Canvas Swag 1100';
    const itemsSummary = ageRestricted18Plus
      ? `${baseItemsSummary}, 1x 18+ Expedition Camp Hatchet & Fuel`
      : baseItemsSummary;

    const baseTier = edge.verified
      ? `${(edge.strength || 'standard').toUpperCase()} · ${edge.lane || 'verified'}`
      : `Edge (${edge.decision})`;
    const order: StoreOrderRecord = {
      orderId: `OSC-2026-${crypto.randomInt(1000, 9999)}`,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
      itemsSummary,
      totalAud,
      shippingRegion,
      status: 'Confirmed',
      verifiedTier: ageRestricted18Plus ? `${baseTier} · age:18+ (0 B DOB)` : baseTier,
      verifiedBy: maskUserId(edge.userId),
      cfColo: edge.cfColo || 'LOCAL',
    };
    sess.orders.unshift(order);
    if (sess.orders.length > 20) sess.orders.pop();
    sess.cart.clear();

    return c.json(
      {
        ok: true,
        order,
        age_gate: ageRestricted18Plus
          ? { min_age: 18, age_require_id: true, claim: 'age:18+', dob_stored_bytes: 0 }
          : null,
        edge_decision: edge.decision,
        verified_user: maskUserId(edge.userId),
        cf_colo: edge.cfColo || 'local',
      },
      201,
    );
  });

  // Protected by Route Guard: POST /api/merchant/* (all_traffic, strong, block_403) + origin defense-in-depth
  app.post('/api/merchant/refund', async (c) => {
    const edge = c.get('edge');
    if (
      (config.enforceOriginSecret || edge.edgeConfigured) &&
      (!edge.verified || (edge.strength !== 'strong' && !edge.breakGlassCode))
    ) {
      return c.json(
        { ok: false, error: 'strong_3fa_required', message: 'Strong 3FA edge verification is required for merchant refunds.' },
        403,
      );
    }
    const sess = c.get('demoSession');
    const body = await readBoundedJson(c);
    if (!body) return c.json({ ok: false, error: 'invalid_json' }, 400);
    const orderId = sanitizeText(body.order_id, '', 32);
    const order = sess.orders.find((o) => o.orderId === orderId);
    if (!order) return c.json({ ok: false, error: 'order_not_found' }, 404);

    order.status = 'Refunded';
    return c.json({
      ok: true,
      order_id: order.orderId,
      status: order.status,
      verified_strength: edge.strength || edge.decision,
      cf_colo: edge.cfColo || 'local',
    });
  });

  // Protected by Route Guard: POST /api/admin/export-customers (all_traffic, strong, block_403) + origin defense-in-depth
  app.post('/api/admin/export-customers', (c) => {
    const edge = c.get('edge');
    if (
      (config.enforceOriginSecret || edge.edgeConfigured) &&
      (!edge.verified || (edge.strength !== 'strong' && !edge.breakGlassCode))
    ) {
      return c.json(
        { ok: false, error: 'strong_3fa_required', message: 'Strong 3FA edge verification is required for customer exports.' },
        403,
      );
    }
    return c.json({
      ok: true,
      exported_at: new Date().toISOString(),
      synthetic_only: true,
      authorized_by_edge: {
        verified: edge.verified,
        decision: edge.decision,
        strength: edge.strength || null,
        hardware_key: edge.hardwareKey,
        cf_colo: edge.cfColo || 'local',
      },
      records: SYNTHETIC_CUSTOMERS,
    });
  });

  // Bypass Path: POST /api/webhooks/shipping (demonstrates bypass_paths: ['/api/webhooks/*'])
  app.post('/api/webhooks/shipping', async (c) => {
    const edge = c.get('edge');
    const body = await readBoundedJson(c);
    if (!body) return c.json({ ok: false, error: 'invalid_json' }, 400);
    const eventName = sanitizeText(c.req.header('X-Carrier-Event'), 'parcel.updated', 48);
    const consignmentId = sanitizeText(body.consignment_id, 'AUS-DEMO-0001', 48);
    const carrier = sanitizeText(body.carrier, 'AusPost Express', 48);
    return c.json({
      ok: true,
      webhook_received: true,
      bypass_path_matched: '/api/webhooks/*',
      edge_decision: edge.decision,
      cf_colo: edge.cfColo || 'local',
      event: eventName,
      consignment_id: consignmentId,
      carrier,
    });
  });

  // Live Edge Header & Spoof Echo endpoint (never echoes X-23Pass-Origin-Secret!; GET/POST only)
  const inspectorEchoHandler = (c: Context<{ Variables: OriginVariables }>) => {
    const edge = c.get('edge');
    return c.json({
      ok: true,
      origin_sdk_installed: false,
      via_cloudflare_worker: edge.viaEdgeWorker,
      edge_worker: edge.edgeWorkerName,
      edge_configured: edge.edgeConfigured,
      spoof_headers_stripped_by_worker: edge.spoofStrippedCount,
      spoof_header_names_stripped: edge.spoofStrippedNames,
      verified_identity: {
        verified: edge.verified,
        decision: edge.decision,
        country: edge.country,
        route: edge.route,
        user_id: maskUserId(edge.userId),
        lane: edge.lane || null,
        strength: edge.strength || null,
        hardware_key: edge.hardwareKey,
        break_glass_code: edge.breakGlassCode ? `${edge.breakGlassCode.slice(0, 4)}••••` : null,
      },
      cloudflare_edge_signals: {
        colo: edge.cfColo || null,
        country: edge.cfCountry || null,
        city: edge.cfCity || null,
        region: edge.cfRegion || null,
        asn: edge.cfAsn || null,
        as_organization: edge.cfAsOrg || null,
        tls_version: edge.cfTlsVersion || null,
        http_protocol: edge.cfHttpProtocol || null,
        verified_bot_category: edge.cfBotCategory || null,
        guard_latency_ms: edge.edgeGuardMs || null,
        request_id: edge.edgeRequestId || null,
      },
      recommended_routes_count: RECOMMENDED_CLOUDFLARE_ROUTES.length,
      recommended_bypass_paths: RECOMMENDED_CLOUDFLARE_BYPASS_PATHS,
    });
  };
  app.get('/api/inspector/echo', inspectorEchoHandler);
  app.post('/api/inspector/echo', inspectorEchoHandler);

  return app;
}
