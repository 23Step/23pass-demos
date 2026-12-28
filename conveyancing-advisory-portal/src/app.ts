import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import {
  DEV_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createPass23Guard,
  verifyPass23Token,
  type KycStrength,
  type Pass23Guard,
  type Pass23RequestContext,
} from '@23pass/node';
import {
  DEMO_CLIENT,
  DEMO_ESCROW_MANDATES,
  DEMO_SAVED_PAYEES,
  DEMO_TAX_STATEMENTS,
  DEMO_TRANSACTIONS,
  DEMO_TRUST_LEDGERS,
  type SavedPayee,
} from './portal-data.js';
import type { DemoPortalConfig } from './config.js';
import { findDemoVaultPdfTemplate, generateDemoPortalPdf } from './sample-pdf.js';
import type {
  DemoIdentitySessionDto,
  DemoIdentitySessionType,
  DemoPaginationMeta,
  DemoVaultAccessEventDto,
  DemoVaultLinkDto,
  DemoVaultLinkMode,
  DemoVerifyRequestDto,
  DemoVerifyRequestKind,
  DemoVerifyRequestReceiptDto,
} from './verify-vault-types.js';
import { renderLayout, type PolicySummaryView } from './views/layout.js';
import {
  renderIdentityPage,
  renderIdentityPageScript,
} from './views/identity-page.js';
import {
  renderAccountsPage,
  renderActionsPage,
  renderActionsPageHead,
  renderActionsPageScript,
  renderApiLabPage,
  renderApiLabScript,
  renderBiometricPassportsPage,
  renderBiometricStandardPage,
  renderEmailLockedPage,
  renderHomePage,
  renderSetupPage,
  renderTaxStatementsPage,
  renderTreasuryVaultPage,
  renderWireDeskPage,
  renderWireDeskScript,
  type WireLedgerEntry,
} from './views/pages.js';
import {
  renderDocVaultPage,
  renderDocVaultScript,
  renderVerifyDeskPage,
  renderVerifyDeskScript,
} from './views/verify-vault-pages.js';

type DemoVariables = {
  pass23?: Pass23RequestContext;
  demoSession?: DemoSessionState;
  cspNonce?: string;
};

interface DemoSessionState {
  recentWires: WireLedgerEntry[];
  savedPayees: SavedPayee[];
  identitySessions: Map<string, DemoIdentitySessionDto>;
  verifyRequests: Map<string, DemoVerifyRequestDto>;
  vaultLinks: Map<string, DemoVaultLinkDto>;
}

const MAX_IN_MEMORY_LEDGER = 20;
const MAX_DEMO_IDENTITY_ITEMS = 30;
const MAX_DEMO_VERIFY_ITEMS = 30;
const MAX_DEMO_VAULT_ITEMS = 30;
const MAX_DEMO_SESSIONS = 500;
const MAX_STANDARD_BODY_BYTES = 64 * 1024; // 64 KB cap for JSON/form POST bodies
const MAX_VAULT_CREATE_BODY_BYTES = 16 * 1024; // 16 KB cap (synthetic server-generated PDF templates only)
const DEMO_CREATE_RATE_WINDOW_MS = 10 * 60 * 1000;
const DEMO_CREATE_RATE_MAX = 5;
const DEMO_CREATE_GLOBAL_RATE_MAX = 25;
const DEMO_RATE_BUCKET_CAP = 5000;
const DEMO_PROXY_RATE_MAX = 60;
const DEMO_PROXY_GLOBAL_RATE_MAX = 300;
const DEMO_ACTION_RATE_MAX = 30;
const DEMO_ACTION_GLOBAL_RATE_MAX = 150;
const PROD_DEMO_SID_COOKIE = '__Host-demo_sid';
const DEV_DEMO_SID_COOKIE = 'demo_sid';
const LOCAL_HARNESS_SID = '__local_harness__';
const JWT_SHAPE_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const DISALLOWED_URL_TEXT_REGEX = /(?:https?:\/\/|www\.|mailto:|javascript:|data:)/i;

function containsDisallowedUrlText(value: string): boolean {
  return DISALLOWED_URL_TEXT_REGEX.test(value);
}

const ALLOWED_DEMO_WRAPPER_HOSTS = new Set<string>([
  'try23pass.com.au',
  '23pass.com.au',
  'docs.23pass.com.au',
]);

const VALID_STRENGTHS = new Set<KycStrength>(['lite', 'standard', 'strong']);
const VALID_IDENTITY_TYPES = new Set<DemoIdentitySessionType>([
  'document_selfie',
  'age_check',
  'bank_and_id',
  'australian_human',
]);
const VALID_IDENTITY_MODES = new Set([
  'standard',
  'biometric_only',
  'biometric_standard',
  'lite',
  'strong',
]);
const VALID_IDENTITY_DOC_TYPES = new Set([
  'au_driver_licence',
  'au_passport',
  'au_photo_card',
  'au_immicard',
  'global_passport',
]);
const VALID_STATIC_IDENTITY_SCOPES = new Set([
  // Standard (Non-PII Yes/No proofs)
  'au_human',
  'verified_human',
  'au_medicare',
  'age:16+',
  'age:18+',
  'age:21+',
  'au_state:NSW',
  'au_state:VIC',
  'au_state:QLD',
  'au_state:WA',
  'au_state:SA',
  'au_state:TAS',
  'au_state:ACT',
  'au_state:NT',
  'au_state:COMMONWEALTH',
  'bank:apra_adi',
  'bank:name_matched',
  // Opt-in Non-PII Verification Metadata
  'identity:document_metadata',
  'identity:country',
  'location:country',
  // KYB Verified (Blind match + Name display)
  'identity:name_match',
  'identity:birth_ym_match',
  'bank:match',
  'email:match',
  'identity:name_display',
  // Regulated Enterprise (DOB/Address/Bank display + DVS)
  'identity:dob_match',
  'identity:dob_display',
  'identity:birth_ym_display',
  'identity:address_display',
  'identity:au_document_dvs',
  'identity:passport_dvs',
  'identity:au_medicare_dvs',
  'bank:details_display',
]);

function isValidDemoIdentityScope(scope: string): boolean {
  if (VALID_STATIC_IDENTITY_SCOPES.has(scope)) return true;
  const ageMatch = /^(?:age|age_declared):(\d{1,3})\+$/.exec(scope);
  if (ageMatch) {
    const n = Number.parseInt(ageMatch[1]!, 10);
    return n >= 1 && n <= 120;
  }
  return /^country:[A-Z]{2}$/.test(scope);
}

function parseIsoCountryList(raw: unknown, fallback: string[]): string[] {
  const tokens = Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string')
    : typeof raw === 'string'
      ? raw.split(/[\s,]+/)
      : [];
  const cleaned = tokens
    .map((x) => x.trim().toUpperCase())
    .filter((x) => x === '*' || /^[A-Z]{2}$/.test(x));
  if (cleaned.length === 0) return fallback;
  return cleaned.includes('*') ? ['*'] : Array.from(new Set(cleaned)).slice(0, 20);
}

function readOptionalBool(body: Record<string, unknown>, keys: string[]): boolean | undefined {
  for (const key of keys) {
    const val = body[key];
    if (typeof val === 'boolean') return val;
    if (val === 'true' || val === '1') return true;
    if (val === 'false' || val === '0') return false;
  }
  return undefined;
}

const VALID_DOMAIN_PATTERN_REGEX = /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PAIRWISE_SUB_REGEX = /^p23id_[a-f0-9]{16,64}$/i;
const BIRTH_YM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const DOB_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const AU_BSB_REGEX = /^\d{3}-?\d{3}$/;
const AU_ACCT_REGEX = /^\d{4,12}$/;
const AU_MOBILE_REGEX = /^[+\d][\d\s-]{7,19}$/;
const VALID_IDENTITY_STATUSES = new Set([
  'requires_input',
  'processing',
  'verified',
  'canceled',
  'expired',
]);
const VALID_VERIFY_KINDS = new Set<DemoVerifyRequestKind>([
  'caller_verify',
  'bsb_verify',
  'action_approval',
]);
const VALID_VAULT_MODES = new Set<DemoVaultLinkMode>([
  'file_drop',
  'upload_request',
  'url_wrapper',
]);

function rememberBounded<T>(map: Map<string, T>, id: string, value: T, maxSize: number): void {
  if (map.has(id)) {
    map.delete(id);
  }
  map.set(id, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function listNewestFirst<T>(map: Map<string, T>): T[] {
  return Array.from(map.values()).reverse();
}

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

function paginateDemoArray<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): { items: T[]; pagination: DemoPaginationMeta } {
  const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
  const safePage = Math.max(1, Math.floor(page));
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / safePageSize);
  const start = (safePage - 1) * safePageSize;
  const slice = start < total ? items.slice(start, start + safePageSize) : [];
  return {
    items: slice,
    pagination: {
      page: safePage,
      page_size: safePageSize,
      total,
      total_pages: totalPages,
      has_prev: safePage > 1 && total > 0,
      has_next: safePage < totalPages,
    },
  };
}

function readStrAny(
  obj: Record<string, unknown>,
  keys: readonly string[],
  maxLen = 200,
): string {
  for (const key of keys) {
    const raw = obj[key];
    if (typeof raw === 'string') {
      return raw.trim().slice(0, maxLen);
    }
  }
  return '';
}

function readNumAny(obj: Record<string, unknown>, keys: readonly string[]): number {
  for (const key of keys) {
    const raw = obj[key];
    if (raw !== undefined && raw !== null && raw !== '') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (Number.isFinite(n)) return n;
    }
  }
  return NaN;
}

function readBoolAny(
  obj: Record<string, unknown>,
  keys: readonly string[],
  fallback: boolean,
): boolean {
  for (const key of keys) {
    const raw = obj[key];
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'string') {
      const norm = raw.trim().toLowerCase();
      if (norm === 'true' || norm === '1' || norm === 'yes') return true;
      if (norm === 'false' || norm === '0' || norm === 'no') return false;
    }
  }
  return fallback;
}

function readStrength(
  obj: Record<string, unknown>,
  keys: readonly string[],
  fallback: KycStrength,
): KycStrength {
  const raw = readStrAny(obj, keys, 20).toLowerCase();
  return VALID_STRENGTHS.has(raw as KycStrength) ? (raw as KycStrength) : fallback;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function isPrivateIpText(raw: string): boolean {
  const s = raw.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
  if (!s) return true;
  if (
    s === '::1' ||
    s === '::' ||
    s.startsWith('fc') ||
    s.startsWith('fd') ||
    s.startsWith('fe8') ||
    s.startsWith('fe9') ||
    s.startsWith('fea') ||
    s.startsWith('feb')
  ) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function resolveClientIp(c: Context, trustedGeoProvider: string): string | undefined {
  if (trustedGeoProvider === 'cloudflare') {
    const cfIp = (c.req.header('CF-Connecting-IP') ?? '').trim();
    if (cfIp) return cfIp;
  }
  const xff = (c.req.header('X-Forwarded-For') ?? '').trim();
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!isPrivateIpText(parts[i]!)) return parts[i]!;
    }
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  const envIncoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)
    ?.incoming;
  const peerIp =
    typeof envIncoming?.socket?.remoteAddress === 'string'
      ? envIncoming.socket.remoteAddress.trim()
      : '';
  return peerIp || undefined;
}

function resolveClientRateKey(c: Context, trustedGeoProvider: string): string {
  return resolveClientIp(c, trustedGeoProvider) || 'local';
}

function isAllowedDemoTargetUrl(
  raw: string,
  demoHostname: string,
  allowLocalHttp: boolean,
): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    if (isLocalHost) {
      return allowLocalHttp && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
    }
    if (parsed.protocol !== 'https:') return false;
    const normalizedDemoHost = demoHostname.trim().toLowerCase().replace(/:\d+$/, '');
    return ALLOWED_DEMO_WRAPPER_HOSTS.has(host) || (normalizedDemoHost !== '' && host === normalizedDemoHost);
  } catch {
    return false;
  }
}

function timingSafeSecretEqual(expected: string, provided: string): boolean {
  const a = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const b = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function isHttpsContext(c: Context): boolean {
  const proto = (c.req.header('X-Forwarded-Proto') ?? '').split(',').pop()?.trim().toLowerCase();
  if (proto === 'https') return true;
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function safeCspOrigin(rawOrigin: string): string {
  try {
    const u = new URL(rawOrigin);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin;
  } catch {
    // ignore
  }
  return '';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out = Object.create(null) as Record<string, string>;
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && !Object.prototype.hasOwnProperty.call(out, name)) {
      out[name] = val;
    }
  }
  return out;
}

function sanitizeAttachmentDisposition(rawHeader: string | null): string {
  const match = rawHeader?.match(/filename="?([^";\r\n]+)"?/i);
  const cleaned = (match?.[1] ?? 'vault-upload.bin')
    .replace(/^.*[/\\]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  return `attachment; filename="${cleaned || 'vault-upload.bin'}"`;
}

function emptyPolicySummary(): PolicySummaryView {
  return {
    synced: false,
    mode: null,
    routeStrategy: null,
    gatePolicy: null,
    minIdentityStrength: null,
    sessionTtlDays: null,
    blockAuVpns: null,
    protectedRoutesCount: 0,
    bypassPathsCount: 0,
    jwksKeyCount: 0,
    geoLookupEnabled: false,
    etag: null,
    updatedAt: null,
  };
}

function classifyDemoBsbBank(bsb: string): string {
  const digits = bsb.replace(/\D/g, '');
  if (digits.startsWith('06')) return 'Commonwealth Bank of Australia (APRA ADI)';
  if (digits.startsWith('03')) return 'Westpac Banking Corporation (APRA ADI)';
  if (digits.startsWith('01')) return 'ANZ Banking Group (APRA ADI)';
  if (digits.startsWith('08')) return 'National Australia Bank (APRA ADI)';
  if (digits.startsWith('18')) return 'Macquarie Bank (APRA ADI)';
  return 'Australian Financial Institution';
}

function formatBsb(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 6) return null;
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

async function parseJsonOrFormBody(
  c: Context,
  maxBytes = MAX_STANDARD_BODY_BYTES,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 413 }> {
  const contentLength = Number.parseInt(c.req.header('Content-Length') ?? '', 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413 };
  }
  const reader = c.req.raw.body?.getReader();
  if (!reader) {
    return { ok: true, body: {} };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) {
    return { ok: true, body: {} };
  }
  const merged = Buffer.concat(
    chunks.map((ch) => Buffer.from(ch.buffer, ch.byteOffset, ch.byteLength)),
  );
  const rawText = merged.toString('utf8');
  const ct = (c.req.header('Content-Type') ?? '').toLowerCase();
  if (ct.includes('application/json')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      return {
        ok: true,
        body:
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {},
      };
    } catch {
      return { ok: true, body: {} };
    }
  }
  if (ct.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(rawText);
    const out = Object.create(null) as Record<string, unknown>;
    for (const [k, v] of params.entries()) {
      out[k] = v;
    }
    return { ok: true, body: out };
  }
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, body: parsed as Record<string, unknown> };
    }
  } catch {
    // ignore
  }
  return { ok: true, body: {} };
}

function readStr(obj: Record<string, unknown>, key: string, maxLen = 200): string {
  const raw = obj[key];
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function readNum(obj: Record<string, unknown>, key: string): number {
  const raw = obj[key];
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export interface DemoPortalAppInstance {
  app: Hono<{ Variables: DemoVariables }>;
  guard: Pass23Guard | null;
  warmSyncPolicy: () => Promise<PolicySummaryView>;
}

export function createDemoPortalApp(config: DemoPortalConfig): DemoPortalAppInstance {
  const app = new Hono<{ Variables: DemoVariables }>();

  // Per-browser HMAC-signed session buckets (isolates anonymous visitors' wires, payees, Identity, Verify & Vault items)
  const sessionSecretMaterial =
    config.cookieSecret || config.secretKey || crypto.randomBytes(32).toString('hex');
  const demoSessionHmacKey = crypto
    .createHmac('sha256', sessionSecretMaterial)
    .update('demo-portal-sid-v1')
    .digest();
  const demoSessions = new Map<string, DemoSessionState>();

  function signDemoSid(sid: string): string {
    const mac = crypto
      .createHmac('sha256', demoSessionHmacKey)
      .update(`demo_sid:${sid}`)
      .digest('base64url');
    return `${sid}.${mac}`;
  }

  function verifyDemoSidCookie(rawVal: string | undefined): string | null {
    if (!rawVal) return null;
    const dot = rawVal.indexOf('.');
    if (dot <= 0 || dot >= rawVal.length - 1) return null;
    const sid = rawVal.slice(0, dot);
    const mac = rawVal.slice(dot + 1);
    if (!/^[a-f0-9]{32}$/.test(sid) || !/^[A-Za-z0-9_-]{32,64}$/.test(mac)) return null;
    const expected = crypto
      .createHmac('sha256', demoSessionHmacKey)
      .update(`demo_sid:${sid}`)
      .digest('base64url');
    const a = Buffer.from(mac, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.byteLength !== b.byteLength || !crypto.timingSafeEqual(a, b)) return null;
    return sid;
  }

  function createEmptyDemoSession(): DemoSessionState {
    return {
      recentWires: [],
      savedPayees: [...DEMO_SAVED_PAYEES],
      identitySessions: new Map<string, DemoIdentitySessionDto>(),
      verifyRequests: new Map<string, DemoVerifyRequestDto>(),
      vaultLinks: new Map<string, DemoVaultLinkDto>(),
    };
  }

  function getOrCreateBucket(key: string): DemoSessionState {
    const existing = demoSessions.get(key);
    if (existing) {
      demoSessions.delete(key);
      demoSessions.set(key, existing);
      return existing;
    }
    const created = createEmptyDemoSession();
    rememberBounded(demoSessions, key, created, MAX_DEMO_SESSIONS);
    return created;
  }

  function isLocalTestHarnessAllowed(c: Context, rawCookie: string | undefined): boolean {
    if (!config.allowInsecureLocalCookie || process.env.NODE_ENV !== 'test') return false;
    if (rawCookie !== undefined) return false;
    return !Boolean(
      c.req.header('Origin') ||
        c.req.header('Referer') ||
        c.req.header('Sec-Fetch-Site') ||
        c.req.header('Sec-Fetch-Mode') ||
        c.req.header('User-Agent') ||
        c.req.header('CF-Connecting-IP') ||
        c.req.header('X-Forwarded-For'),
    );
  }

  function readDemoSidCookie(c: Context): { rawCookie: string | undefined; verifiedSid: string | null } {
    const cookies = parseCookies(c.req.header('Cookie'));
    const useSecure = isHttpsContext(c) || !config.allowInsecureLocalCookie;
    const rawCookie = useSecure
      ? cookies[PROD_DEMO_SID_COOKIE]
      : cookies[PROD_DEMO_SID_COOKIE] ?? cookies[DEV_DEMO_SID_COOKIE];
    return { rawCookie, verifiedSid: verifyDemoSidCookie(rawCookie) };
  }

  function getExistingDemoSession(c: Context<{ Variables: DemoVariables }>): DemoSessionState | null {
    const cached = c.get('demoSession');
    if (cached) return cached;

    const { rawCookie, verifiedSid } = readDemoSidCookie(c);
    if (verifiedSid) {
      const existing = demoSessions.get(verifiedSid);
      if (existing) {
        demoSessions.delete(verifiedSid);
        demoSessions.set(verifiedSid, existing);
        c.set('demoSession', existing);
        return existing;
      }
      return null;
    }

    if (isLocalTestHarnessAllowed(c, rawCookie)) {
      const harness = demoSessions.get(LOCAL_HARNESS_SID);
      if (harness) {
        c.set('demoSession', harness);
        return harness;
      }
    }
    return null;
  }

  function getDemoSession(c: Context<{ Variables: DemoVariables }>): DemoSessionState {
    const existing = getExistingDemoSession(c);
    if (existing) return existing;

    const { rawCookie, verifiedSid } = readDemoSidCookie(c);
    if (verifiedSid) {
      const bucket = getOrCreateBucket(verifiedSid);
      c.set('demoSession', bucket);
      return bucket;
    }

    const newSid = crypto.randomBytes(16).toString('hex');
    const signed = signDemoSid(newSid);
    const isHttps = isHttpsContext(c);
    const useSecureCookie = isHttps || !config.allowInsecureLocalCookie;
    const cookieName = useSecureCookie ? PROD_DEMO_SID_COOKIE : DEV_DEMO_SID_COOKIE;
    const cookieAttrs = useSecureCookie
      ? 'Path=/; HttpOnly; SameSite=Lax; Secure'
      : 'Path=/; HttpOnly; SameSite=Lax';
    c.header('Set-Cookie', `${cookieName}=${signed}; ${cookieAttrs}`, { append: true });

    const bucketKey = isLocalTestHarnessAllowed(c, rawCookie) ? LOCAL_HARNESS_SID : newSid;
    const bucket = getOrCreateBucket(bucketKey);
    c.set('demoSession', bucket);
    return bucket;
  }

  const createRateBuckets = new Map<string, number[]>();
  const globalRateBuckets = new Map<string, number[]>();

  function checkDemoRateLimit(
    c: Context,
    scope: string,
    perIpMax: number,
    globalMax: number,
  ): boolean {
    const now = Date.now();
    const globalRecent = (globalRateBuckets.get(scope) ?? []).filter(
      (ts) => now - ts < DEMO_CREATE_RATE_WINDOW_MS,
    );
    if (globalRecent.length >= globalMax) {
      globalRateBuckets.set(scope, globalRecent);
      return false;
    }

    const key = `${scope}:${resolveClientRateKey(c, config.trustedGeoProvider)}`;
    const recent = (createRateBuckets.get(key) ?? []).filter(
      (ts) => now - ts < DEMO_CREATE_RATE_WINDOW_MS,
    );
    if (recent.length >= perIpMax) {
      createRateBuckets.set(key, recent);
      return false;
    }

    globalRecent.push(now);
    globalRateBuckets.set(scope, globalRecent);
    recent.push(now);
    createRateBuckets.set(key, recent);
    if (createRateBuckets.size > DEMO_RATE_BUCKET_CAP) {
      for (const [bucketKey, timestamps] of createRateBuckets.entries()) {
        const latest = timestamps[timestamps.length - 1] ?? 0;
        if (now - latest >= DEMO_CREATE_RATE_WINDOW_MS) {
          createRateBuckets.delete(bucketKey);
        }
      }
      while (createRateBuckets.size > DEMO_RATE_BUCKET_CAP) {
        const oldest = createRateBuckets.keys().next().value;
        if (oldest === undefined) break;
        createRateBuckets.delete(oldest);
      }
    }
    return true;
  }

  function checkDemoCreateRateLimit(c: Context, scope: string): boolean {
    return checkDemoRateLimit(c, scope, DEMO_CREATE_RATE_MAX, DEMO_CREATE_GLOBAL_RATE_MAX);
  }

  function checkDemoProxyRateLimit(c: Context, scope: string): boolean {
    return checkDemoRateLimit(c, scope, DEMO_PROXY_RATE_MAX, DEMO_PROXY_GLOBAL_RATE_MAX);
  }

  function checkDemoActionRateLimit(c: Context): boolean {
    return checkDemoRateLimit(c, 'action_verify', DEMO_ACTION_RATE_MAX, DEMO_ACTION_GLOBAL_RATE_MAX);
  }

  async function callUpstreamJson<T>(
    origin: string,
    path: string,
    apiKey: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<
    | { ok: true; status: number; data: T }
    | { ok: false; status: number; error: string; details?: unknown }
  > {
    const fetchFn = config.fetchImpl ?? fetch;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    };
    let serializedBody: string | undefined;
    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(init.body);
    }
    try {
      const res = await fetchFn(`${origin.replace(/\/+$/, '')}${path}`, {
        method: init.method ?? 'GET',
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
        ...(serializedBody !== undefined ? { body: serializedBody } : {}),
      });
      const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        const safeError =
          res.status >= 500
            ? 'Upstream 23Pass service returned an error. Please retry shortly.'
            : (typeof parsed?.error === 'string' && parsed.error) ||
              `Request rejected by upstream service (HTTP ${res.status}).`;
        return {
          ok: false,
          status: res.status,
          error: safeError,
          ...(res.status < 500 && parsed?.details !== undefined ? { details: parsed.details } : {}),
        };
      }
      return { ok: true, status: res.status, data: (parsed ?? {}) as T };
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to reach upstream 23Pass service. Please retry shortly.',
      };
    }
  }

  const guard: Pass23Guard | null = config.isConfigured
    ? createPass23Guard({
        siteKey: config.siteKey,
        secretKey: config.secretKey,
        authOrigin: config.authOrigin,
        cookieSecret: config.cookieSecret,
        trustedGeoProvider: config.trustedGeoProvider,
        trustForwardedHost: config.trustForwardedHost,
        allowInsecureLocalCookie: config.allowInsecureLocalCookie,
        policySyncIntervalMs: config.policySyncIntervalMs,
        fetchImpl: config.fetchImpl,
      })
    : null;

  async function readPolicySummary(): Promise<PolicySummaryView> {
    if (!guard) return emptyPolicySummary();
    try {
      const compiled = await guard.syncPolicy(false);
      if (!compiled) return emptyPolicySummary();
      const s = compiled.snapshot;
      return {
        synced: compiled.fetchedAtMs > 0,
        mode: s.mode,
        routeStrategy: s.route_strategy,
        gatePolicy: s.gate_policy,
        minIdentityStrength: s.min_identity_strength,
        sessionTtlDays: s.session_ttl_days,
        blockAuVpns: s.block_au_vpns,
        protectedRoutesCount: s.protected_routes.length,
        bypassPathsCount: s.bypass_paths.length,
        jwksKeyCount: s.jwks?.keys?.length ?? 0,
        geoLookupEnabled: Boolean(s.geo_token),
        etag: compiled.etag,
        updatedAt: s.updated_at,
      };
    } catch {
      return emptyPolicySummary();
    }
  }

  const cspAuthOrigin = safeCspOrigin(config.authOrigin);
  const cspIdentityOrigin = safeCspOrigin(config.identityOrigin);
  const cspVerifyOrigin = safeCspOrigin(config.verifyOrigin);
  const cspVaultOrigin = safeCspOrigin(config.vaultOrigin);

  function getOrCreateCspNonce(c: Context<{ Variables: DemoVariables }>): string {
    const existing = c.get('cspNonce');
    if (existing) return existing;
    const generated = crypto.randomBytes(16).toString('base64url');
    c.set('cspNonce', generated);
    return generated;
  }

  function buildCspHeader(nonce: string): string {
    const connectOrigins = Array.from(
      new Set([cspAuthOrigin, cspIdentityOrigin, cspVerifyOrigin, cspVaultOrigin].filter(Boolean)),
    );
    return [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'${cspAuthOrigin ? ` ${cspAuthOrigin}` : ''}`,
      `style-src 'self' 'nonce-${nonce}'`,
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      `connect-src 'self'${connectOrigins.length > 0 ? ` ${connectOrigins.join(' ')}` : ''}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
      `form-action 'self'${cspAuthOrigin ? ` ${cspAuthOrigin}` : ''}`,
    ].join('; ');
  }

  function applySecurityHeaders(c: Context<{ Variables: DemoVariables }>): void {
    const nonce = getOrCreateCspNonce(c);
    c.header('X-Content-Type-Options', 'nosniff');
    if (!c.res.headers.has('X-Frame-Options')) {
      c.header('X-Frame-Options', 'DENY');
    }
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    c.header('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (isHttpsContext(c) && !c.res.headers.has('Strict-Transport-Security')) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (!c.res.headers.has('Content-Security-Policy')) {
      c.header('Content-Security-Policy', buildCspHeader(nonce));
    }
  }

  // Baseline security headers, HSTS, CSP, optional reverse-proxy origin secret check, and same-origin CSRF guard
  app.use('*', async (c, next) => {
    const reqUrl = new URL(c.req.url);
    const pathname = reqUrl.pathname;

    // Optional fail-closed origin authentication when fronted by a reverse proxy / CDN worker
    if (pathname !== '/health') {
      const enforceOrigin =
        config.enforceOriginSecret ?? process.env.PASS23_ENFORCE_ORIGIN_SECRET === 'true';
      const expectedOriginSecret = (
        config.originSharedSecret ??
        process.env.PASS23_ORIGIN_SHARED_SECRET ??
        ''
      ).trim();
      if (enforceOrigin) {
        if (!expectedOriginSecret) {
          applySecurityHeaders(c);
          return c.json(
            { ok: false, error: 'origin_auth_misconfigured', message: 'Origin authentication misconfigured.' },
            503,
          );
        }
        const provided = (c.req.header('X-23Pass-Origin-Secret') ?? '').trim();
        if (!provided || !timingSafeSecretEqual(expectedOriginSecret, provided)) {
          applySecurityHeaders(c);
          return c.json(
            { ok: false, error: 'origin_auth_required', message: 'Direct origin access is forbidden.' },
            403,
          );
        }
      }
    }

    // Strict same-origin CSRF check on state-changing requests
    const method = c.req.method.toUpperCase();
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      pathname !== '/__23pass/callback' &&
      !pathname.startsWith('/api/banking/webhooks/')
    ) {
      const secFetchSite = (c.req.header('Sec-Fetch-Site') ?? '').trim().toLowerCase();
      const originHdr = (c.req.header('Origin') ?? '').trim();
      const refererHdr = (c.req.header('Referer') ?? '').trim();
      const allowedOrigins = new Set<string>([
        reqUrl.origin.toLowerCase(),
        `https://${config.hostname.toLowerCase()}`,
      ]);
      if (config.allowInsecureLocalCookie) {
        allowedOrigins.add(`http://${config.hostname.toLowerCase()}`);
      }

      if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
      }
      if (originHdr) {
        let originMatch = false;
        try {
          originMatch =
            originHdr !== 'null' && allowedOrigins.has(new URL(originHdr).origin.toLowerCase());
        } catch {
          originMatch = false;
        }
        if (!originMatch) {
          applySecurityHeaders(c);
          return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
        }
      } else if (refererHdr) {
        let refererMatch = false;
        try {
          refererMatch = allowedOrigins.has(new URL(refererHdr).origin.toLowerCase());
        } catch {
          refererMatch = false;
        }
        if (!refererMatch) {
          applySecurityHeaders(c);
          return c.json({ ok: false, error: 'csrf_origin_mismatch' }, 403);
        }
      } else if (
        !config.allowInsecureLocalCookie &&
        (pathname.startsWith('/api/identity/') ||
          pathname.startsWith('/api/verify-desk/') ||
          pathname.startsWith('/api/doc-vault/') ||
          pathname.startsWith('/api/actions/'))
      ) {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'csrf_origin_required' }, 403);
      } else if (
        c.req.header('Cookie') &&
        /^mozilla\//i.test(c.req.header('User-Agent') ?? '')
      ) {
        applySecurityHeaders(c);
        return c.json({ ok: false, error: 'csrf_origin_required' }, 403);
      }
    }

    await next();
    applySecurityHeaders(c);
  });

  // Always-available health check & session reset (never blocked by policy fetch)
  app.get('/health', (c) =>
    c.json({
      ok: true,
      service: config.runtime.serviceName,
      region: config.runtime.region,
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      identity_origin: config.identityOrigin,
      verify_origin: config.verifyOrigin,
      vault_origin: config.vaultOrigin,
      configured: config.isConfigured,
      scale_to_zero: config.runtime.scaleToZero,
    }),
  );
  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      service: config.runtime.serviceName,
      configured: config.isConfigured,
      scale_to_zero: config.runtime.scaleToZero,
    }),
  );

  app.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text('User-agent: *\nDisallow: /api/\nDisallow: /__23pass/\n', 200);
  });

  app.post('/api/demo/reset-session', (c) => {
    c.header(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`,
      { append: true },
    );
    c.header(
      'Set-Cookie',
      `${DEV_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      { append: true },
    );
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      cleared_cookies: [SESSION_COOKIE_NAME, DEV_SESSION_COOKIE_NAME],
      message: 'Local 23Pass session cookies cleared.',
    });
  });

  app.get('/favicon.ico', (c) => c.body(null, 204));

  // Real @23pass/node Route Guard middleware
  if (guard) {
    app.use('*', async (c, next) => {
      const envIncoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)
        ?.incoming;
      const peerIp =
        typeof envIncoming?.socket?.remoteAddress === 'string'
          ? envIncoming.socket.remoteAddress
          : undefined;
      const result = await guard.evaluateRequest(c.req.raw, { peerIp });
      if (result.action === 'respond') {
        return result.response;
      }
      if (result.clearCookies && result.clearCookies.length > 0) {
        for (const clearCookie of result.clearCookies) {
          c.header('Set-Cookie', clearCookie, { append: true });
        }
      }
      c.set('pass23', result.context);
      await next();
    });
  }

  // Helper for server-side Action Guard verification via POST /api/v1/verify
  async function verifyActionSubmission(
    c: Context<{ Variables: DemoVariables }>,
    token: string,
    requiredStrength?: KycStrength,
  ) {
    if (!config.isConfigured) {
      return {
        ok: false as const,
        status: 503 as const,
        payload: {
          valid: false,
          code: 'demo_unconfigured',
          error: 'PASS23_SITE_KEY and PASS23_SECRET_KEY must be set to verify Action Guard tokens.',
        },
      };
    }
    if (!token) {
      return {
        ok: false as const,
        status: 400 as const,
        payload: {
          valid: false,
          code: 'missing_token',
          error: 'Missing 23pass_token from Action Guard.',
        },
      };
    }
    if (token.length > 8192 || !JWT_SHAPE_REGEX.test(token)) {
      return {
        ok: false as const,
        status: 400 as const,
        payload: {
          valid: false,
          code: 'malformed_token',
          error: 'Invalid 23pass_token format.',
        },
      };
    }
    if (!checkDemoActionRateLimit(c)) {
      return {
        ok: false as const,
        status: 429 as const,
        payload: {
          valid: false,
          code: 'rate_limited',
          error: 'Demo action verification rate limit reached. Please retry shortly.',
        },
      };
    }
    const clientIp = resolveClientIp(c, config.trustedGeoProvider);
    const verifyRes = await verifyPass23Token({
      token,
      secretKey: config.secretKey,
      authOrigin: config.authOrigin,
      expectedHostname: config.hostname,
      ...(clientIp ? { ip: clientIp } : {}),
      ...(requiredStrength ? { requiredStrength } : {}),
      fetchImpl: config.fetchImpl,
    });
    if (!verifyRes.valid) {
      return {
        ok: false as const,
        status: 403 as const,
        payload: verifyRes,
      };
    }
    return {
      ok: true as const,
      verification: verifyRes,
    };
  }

  // ===========================================================================
  // HTML Portal Pages (Public + Route Guard Tiers + Identity + Action Guard)
  // ===========================================================================

  app.get('/', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Overview',
        activeNav: 'home',
        config,
        pass23,
        policySummary,
        bodyHtml: renderHomePage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/banking/accounts', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Client Matters & Trust Ledgers',
        activeNav: 'banking',
        config,
        pass23,
        policySummary,
        bodyHtml: renderAccountsPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/statements/tax', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'EOFY Tax & Settlement Statements',
        activeNav: 'statements',
        config,
        pass23,
        policySummary,
        bodyHtml: renderTaxStatementsPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/transfers/wire', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'PEXA Settlement & Trust Disbursement Desk',
        activeNav: 'transfers',
        config,
        pass23,
        policySummary,
        bodyHtml: renderWireDeskPage({ config, pass23, policySummary }, session.recentWires),
        extraScripts: renderWireDeskScript(session.recentWires),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/vault/treasury', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Partner Escrow & High-Value Trust Vault',
        activeNav: 'vault',
        config,
        pass23,
        policySummary,
        bodyHtml: renderTreasuryVaultPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/biometric/passports', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'FIRB & Global Biometric Passports (Biometric Only)',
        activeNav: 'biometric',
        config,
        pass23,
        policySummary,
        bodyHtml: renderBiometricPassportsPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/biometric-standard/onboarding', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Cross-Border Buyer & Expat Onboarding (Hybrid)',
        activeNav: 'biometric-standard',
        config,
        pass23,
        policySummary,
        bodyHtml: renderBiometricStandardPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/email-locked/portal', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Practitioner & Partner Desk (@23pass.com.au Email Lock)',
        activeNav: 'email-locked',
        config,
        pass23,
        policySummary,
        bodyHtml: renderEmailLockedPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/identity', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const policySummary = await readPolicySummary();
    const returnedSessionId = (c.req.query('session_id') ?? '').trim();
    const returnedStatus = (c.req.query('status') ?? '').trim().toLowerCase();
    const returnedSession =
      returnedSessionId && /^[A-Za-z0-9_-]{6,80}$/.test(returnedSessionId)
        ? {
            sessionId: returnedSessionId,
            status: VALID_IDENTITY_STATUSES.has(returnedStatus) ? returnedStatus : 'processing',
          }
        : null;
    const initialSessions = listNewestFirst(session.identitySessions);
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: '23Pass Identity — ARNECC VOI & Biometric Sessions',
        activeNav: 'identity',
        config,
        pass23,
        policySummary,
        bodyHtml: renderIdentityPage(
          { config, pass23, policySummary },
          initialSessions,
          returnedSession,
        ),
        extraScripts: renderIdentityPageScript(
          config,
          initialSessions,
          returnedSession?.sessionId ?? null,
        ),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/identity/:slug', (c) => {
    const slug = c.req.param('slug').replace(/[^a-z0-9-]/gi, '');
    return c.redirect(`/identity#${slug}`, 302);
  });

  app.get('/actions', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Action Guard Lab',
        activeNav: 'actions',
        config,
        pass23,
        policySummary,
        bodyHtml: renderActionsPage({ config, pass23, policySummary }, session.savedPayees),
        extraHead: renderActionsPageHead(config, getOrCreateCspNonce(c)),
        extraScripts: renderActionsPageScript(config, session.savedPayees),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/actions/:slug', (c) => {
    const slug = c.req.param('slug').replace(/[^a-z0-9-]/gi, '');
    return c.redirect(`/actions#${slug}`, 302);
  });

  app.get('/verify-desk', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: '23Verify™ — Anti-Vishing & Anti-BEC Lab',
        activeNav: 'verify-desk',
        config,
        pass23,
        policySummary,
        bodyHtml: renderVerifyDeskPage(
          { config, pass23, policySummary },
          listNewestFirst(session.verifyRequests),
        ),
        extraScripts: renderVerifyDeskScript(config, listNewestFirst(session.verifyRequests)),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/verify-desk/:slug', (c) => {
    const slug = c.req.param('slug').replace(/[^a-z0-9-]/gi, '');
    return c.redirect(`/verify-desk#${slug}`, 302);
  });

  app.get('/doc-vault', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: '23Vault™ — Encrypted Settlement & Tax Vault',
        activeNav: 'doc-vault',
        config,
        pass23,
        policySummary,
        bodyHtml: renderDocVaultPage(
          { config, pass23, policySummary },
          listNewestFirst(session.vaultLinks),
        ),
        extraScripts: renderDocVaultScript(config, listNewestFirst(session.vaultLinks)),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/doc-vault/:slug', (c) => {
    const slug = c.req.param('slug').replace(/[^a-z0-9-]/gi, '');
    return c.redirect(`/doc-vault#${slug}`, 302);
  });

  app.get('/api-lab', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Live API Route Guard Lab',
        activeNav: 'api-lab',
        config,
        pass23,
        policySummary,
        bodyHtml: renderApiLabPage({ config, pass23, policySummary }),
        extraScripts: renderApiLabScript(),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  app.get('/setup', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.html(
      renderLayout({
        title: 'Architecture & Setup Blueprint',
        activeNav: 'setup',
        config,
        pass23,
        policySummary,
        bodyHtml: renderSetupPage({ config, pass23, policySummary }),
        cspNonce: getOrCreateCspNonce(c),
      }),
    );
  });

  // ===========================================================================
  // Route Guard Protected Portal APIs
  // ===========================================================================

  app.get('/api/banking/accounts', (c) => {
    const pass23 = c.get('pass23') ?? null;
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      customer: DEMO_CLIENT,
      accounts: DEMO_TRUST_LEDGERS,
      recent_transactions_count: DEMO_TRANSACTIONS.length,
      pass23,
    });
  });

  app.post('/api/banking/wires', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const session = getDemoSession(c);
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const beneficiary = readStr(body, 'beneficiary', 120);
    const swiftBic = readStr(body, 'swiftBic', 16).toUpperCase();
    const destinationCountry = readStr(body, 'destinationCountry', 60);
    const reference = readStr(body, 'reference', 64);
    const amountAud = readNum(body, 'amountAud');

    if (!beneficiary || !swiftBic || !Number.isFinite(amountAud) || amountAud <= 0) {
      return c.json(
        {
          ok: false,
          error: 'beneficiary, swiftBic, and a positive amountAud are required.',
        },
        400,
      );
    }

    const entry: WireLedgerEntry = {
      id: `PXA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      beneficiary,
      swiftBic,
      destinationCountry: destinationCountry || 'NSW — PEXA Settlement (AU)',
      amountAud: Math.round(amountAud * 100) / 100,
      reference: reference || 'HCA-DEMO',
      verifiedBy: pass23?.userId ? `${pass23.userId.slice(0, 6)}…` : 'unverified-demo',
      lane: pass23?.lane ?? pass23?.decision ?? 'demo',
    };

    session.recentWires.unshift(entry);
    if (session.recentWires.length > MAX_IN_MEMORY_LEDGER) {
      session.recentWires.length = MAX_IN_MEMORY_LEDGER;
    }

    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      message: 'Synthetic PEXA trust disbursement queued via Route Guard-protected API.',
      wire: entry,
      pass23,
    });
  });

  app.post('/api/banking/compliance-export', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const reportType = readStr(body, 'reportType', 80) || 'TRUST-AUDIT-QUARTERLY-SYNTHETIC';
    const quarter = readStr(body, 'quarter', 24) || '2026-Q4';
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      export_id: `TRST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      report_type: reportType,
      quarter,
      records_exported: DEMO_TAX_STATEMENTS.length + DEMO_ESCROW_MANDATES.length,
      pass23,
    });
  });

  app.post('/api/banking/webhooks/npp-settlement', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      received: true,
      settlement_id: readStr(body, 'settlementId', 64) || 'PEXA-DEMO',
      note: 'Admitted via Route Guard bypass_paths inside protected /api/banking/* so settlement webhooks never hit interactive auth.',
      pass23,
    });
  });

  // ===========================================================================
  // Action Guard Server-Side Verification Endpoints (`POST /api/v1/verify`)
  // ===========================================================================

  app.post('/api/actions/home-loan', async (c) => {
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const token = readStr(body, '23pass_token', 8192);
    const applicantName = readStr(body, 'applicantName', 120);
    const email = readStr(body, 'email', 160);
    const purpose = readStr(body, 'purpose', 100);
    const loanAmountAud = readNum(body, 'loanAmountAud');

    if (!applicantName || !email || !Number.isFinite(loanAmountAud) || loanAmountAud < 10_000) {
      return c.json(
        { ok: false, error: 'applicantName, email, and loanAmountAud (>= 10000) are required.' },
        400,
      );
    }

    const check = await verifyActionSubmission(c, token);
    if (!check.ok) {
      return c.json({ ok: false, action: 'matter_enquiry', verification: check.payload }, check.status);
    }

    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      action: 'matter_enquiry',
      matter_id: `HCA-ENQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      applicant: { applicantName, email, estimatedValueAud: loanAmountAud, matterType: purpose },
      indicative_fee: 'A$1,650 fixed conveyancing fee (incl. GST — synthetic demo)',
      verification: check.verification,
    });
  });

  app.post('/api/actions/osko-transfer', async (c) => {
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const token = readStr(body, '23pass_token', 8192);
    const recipient = readStr(body, 'recipient', 140);
    const description = readStr(body, 'description', 140);
    const amountAud = readNum(body, 'amountAud');

    if (!recipient || !Number.isFinite(amountAud) || amountAud <= 0) {
      return c.json({ ok: false, error: 'recipient and a positive amountAud are required.' }, 400);
    }

    const check = await verifyActionSubmission(c, token, 'standard');
    if (!check.ok) {
      return c.json(
        {
          ok: false,
          action: 'trust_deposit_release',
          required_strength: 'standard',
          verification: check.payload,
        },
        check.status,
      );
    }

    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      action: 'trust_deposit_release',
      settlement_ref: `PEXA-REL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      transfer: { recipient, amountAud, description, rail: 'PEXA / Osko Trust Release' },
      verification: check.verification,
    });
  });

  app.post('/api/actions/add-payee', async (c) => {
    const session = getDemoSession(c);
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const token = readStr(body, '23pass_token', 8192);
    const name = readStr(body, 'name', 120);
    const formattedBsb = formatBsb(readStr(body, 'bsb', 20));
    const accountNumber = readStr(body, 'accountNumber', 24);

    if (!name || !formattedBsb || accountNumber.replace(/\D/g, '').length < 4) {
      return c.json(
        { ok: false, error: 'name, valid 6-digit BSB, and accountNumber are required.' },
        400,
      );
    }

    const check = await verifyActionSubmission(c, token, 'standard');
    if (!check.ok) {
      return c.json(
        {
          ok: false,
          action: 'add_payee',
          required_strength: 'standard',
          verification: check.payload,
        },
        check.status,
      );
    }

    const newPayee: SavedPayee = {
      id: `pay-${crypto.randomBytes(3).toString('hex')}`,
      name,
      bsb: formattedBsb,
      accountNumber,
      bank: classifyDemoBsbBank(formattedBsb),
      verifiedVia: `23Pass ${(check.verification.kyc_strength ?? 'standard').toUpperCase()} (${check.verification.kyc_lane ?? 'verified'})`,
      addedAt: new Date().toISOString().slice(0, 10),
    };
    session.savedPayees.unshift(newPayee);
    if (session.savedPayees.length > MAX_IN_MEMORY_LEDGER) {
      session.savedPayees.length = MAX_IN_MEMORY_LEDGER;
    }

    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      action: 'add_payee',
      payee: newPayee,
      verification: check.verification,
    });
  });

  app.post('/api/actions/card-controls', async (c) => {
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const token = readStr(body, '23pass_token', 8192);
    const card = readStr(body, 'card', 80) || '42 Cremorne Rd — Conveyancing (#4418)';
    const dailyLimitAud = readNum(body, 'dailyLimitAud');
    const travelDestination = readStr(body, 'travelDestination', 120);

    if (!Number.isFinite(dailyLimitAud) || dailyLimitAud < 500 || dailyLimitAud > 50_000) {
      return c.json(
        { ok: false, error: 'dailyLimitAud must be between 500 and 50000.' },
        400,
      );
    }

    const check = await verifyActionSubmission(c, token, 'lite');
    if (!check.ok) {
      return c.json(
        {
          ok: false,
          action: 'authority_controls',
          required_strength: 'lite',
          verification: check.payload,
        },
        check.status,
      );
    }

    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      action: 'authority_controls',
      reference: `HCA-AUTH-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      updated: { matter: card, dailyLimitAud, travelDestination: travelDestination || 'None' },
      verification: check.verification,
    });
  });

  // ===========================================================================
  // 23Pass Identity Live Sessions API (`POST /api/v1/identity/sessions`)
  // ===========================================================================

  app.get('/api/identity/sessions', (c) => {
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const page = parsePositiveInt(c.req.query('page'), 1, 1000);
    const pageSize = parsePositiveInt(
      c.req.query('page_size') ?? c.req.query('limit'),
      25,
      100,
    );
    const statusFilter = (c.req.query('status') ?? '').trim().toLowerCase();
    const typeFilter = (c.req.query('type') ?? '').trim().toLowerCase();

    let all = listNewestFirst(session.identitySessions);
    if (statusFilter && statusFilter !== 'all') {
      all = all.filter((item) => item.status.toLowerCase() === statusFilter);
    }
    if (typeFilter && typeFilter !== 'all') {
      all = all.filter((item) => item.type.toLowerCase() === typeFilter);
    }

    const paged = paginateDemoArray(all, page, pageSize);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      configured: config.identityConfigured,
      identity_origin: config.identityOrigin,
      sessions: paged.items,
      pagination: paged.pagination,
    });
  });

  app.post('/api/identity/sessions', async (c) => {
    if (!config.identityConfigured) {
      return c.json(
        {
          ok: false,
          code: 'demo_unconfigured',
          error: '23Pass Identity API credentials are not configured on this demo instance yet.',
        },
        503,
      );
    }
    if (!checkDemoCreateRateLimit(c, 'identity_create')) {
      return c.json(
        {
          ok: false,
          code: 'rate_limited',
          error: 'Demo rate limit reached. Please wait a few minutes before creating more 23Pass Identity sessions.',
        },
        429,
      );
    }
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const rawType = readStrAny(body, ['type'], 40).toLowerCase() || 'document_selfie';
    if (!VALID_IDENTITY_TYPES.has(rawType as DemoIdentitySessionType)) {
      return c.json(
        {
          ok: false,
          error: 'type must be document_selfie, age_check, bank_and_id, or australian_human.',
        },
        400,
      );
    }
    const type = rawType as DemoIdentitySessionType;

    const rawMode =
      readStrAny(body, ['verificationMode', 'verification_mode'], 40).toLowerCase() || 'standard';
    if (!VALID_IDENTITY_MODES.has(rawMode)) {
      return c.json(
        {
          ok: false,
          error:
            'verificationMode must be standard, biometric_only, biometric_standard, lite, or strong.',
        },
        400,
      );
    }

    const allowedCountries = parseIsoCountryList(
      body.allowedCountries ?? body.allowed_countries,
      ['AU'],
    );
    const allowedPhysicalCountries = parseIsoCountryList(
      body.allowedPhysicalCountries ?? body.allowed_physical_countries,
      ['*'],
    );

    const emailLock = readStrAny(body, ['emailLock', 'email_lock'], 40).toLowerCase() || 'off';
    const rawCustomDomains = body.emailDomains ?? body.email_domains;
    const customEmailDomains = (
      Array.isArray(rawCustomDomains)
        ? rawCustomDomains.filter((x): x is string => typeof x === 'string')
        : typeof rawCustomDomains === 'string'
          ? rawCustomDomains.split(/[\s,]+/)
          : []
    )
      .map((d) => d.trim().toLowerCase())
      .filter((d) => VALID_DOMAIN_PATTERN_REGEX.test(d))
      .slice(0, 10);
    const rawEmailMaxAge = readNumAny(body, ['emailMaxAgeDays', 'email_max_age_days']);
    const emailMaxAgeDays =
      Number.isFinite(rawEmailMaxAge) && rawEmailMaxAge >= 1 && rawEmailMaxAge <= 3650
        ? Math.trunc(rawEmailMaxAge)
        : null;

    const clientReferenceId = readStrAny(
      body,
      ['clientReferenceId', 'client_reference_id'],
      100,
    );
    if (containsDisallowedUrlText(clientReferenceId)) {
      return c.json(
        {
          ok: false,
          error: 'URLs, links, and email schemes are not permitted in public demo reference fields.',
        },
        400,
      );
    }

    const rawMinAge = readNumAny(body, ['minAge', 'min_age']);
    const minAge =
      Number.isFinite(rawMinAge) && rawMinAge >= 1 && rawMinAge <= 120
        ? Math.trunc(rawMinAge)
        : undefined;

    const requireHardwareKey = readOptionalBool(body, [
      'requireHardwareKey',
      'require_hardware_key',
    ]);
    const requireMedicare = readOptionalBool(body, ['requireMedicare', 'require_medicare']);
    const allowReturningPasskey = readOptionalBool(body, [
      'allowReturningPasskey',
      'allow_returning_passkey',
    ]);
    const rawMaxIdAge = readNumAny(body, ['maxIdAgeDays', 'max_id_age_days']);
    const maxIdAgeDays =
      Number.isFinite(rawMaxIdAge) && rawMaxIdAge >= 1 && rawMaxIdAge <= 3650
        ? Math.trunc(rawMaxIdAge)
        : undefined;

    const rawDocTypes = body.allowedDocumentTypes ?? body.allowed_document_types;
    const allowedDocumentTypes: string[] = Array.isArray(rawDocTypes)
      ? Array.from(
          new Set(
            rawDocTypes
              .filter((x): x is string => typeof x === 'string')
              .map((x) => x.trim())
              .filter((x) => VALID_IDENTITY_DOC_TYPES.has(x)),
          ),
        ).slice(0, 5)
      : [];

    const rawRequestedScopes = body.requiredScopes ?? body.required_scopes;
    const requestedScopes: string[] = [];
    if (Array.isArray(rawRequestedScopes)) {
      for (const rawScope of rawRequestedScopes) {
        if (typeof rawScope !== 'string') continue;
        const clean = rawScope.trim();
        if (!clean) continue;
        if (!isValidDemoIdentityScope(clean)) {
          return c.json(
            {
              ok: false,
              code: 'invalid_scope',
              error: `Unsupported 23Pass identity scope: "${clean}".`,
            },
            400,
          );
        }
        if (!requestedScopes.includes(clean)) {
          requestedScopes.push(clean);
        }
      }
      if (requestedScopes.length > 12) {
        return c.json(
          {
            ok: false,
            code: 'too_many_scopes',
            error: 'At most 12 required_scopes can be requested per session.',
          },
          400,
        );
      }
    }

    const expectedFullName = readStrAny(body, ['expectedFullName', 'expected_full_name'], 140);
    if (expectedFullName) {
      if (expectedFullName.length < 2 || containsDisallowedUrlText(expectedFullName)) {
        return c.json(
          { ok: false, error: 'expected_full_name must be a valid name without URLs.' },
          400,
        );
      }
    }
    const expectedBirthYm = readStrAny(body, ['expectedBirthYm', 'expected_birth_ym'], 10);
    if (expectedBirthYm && !BIRTH_YM_REGEX.test(expectedBirthYm)) {
      return c.json({ ok: false, error: 'expected_birth_ym must use YYYY-MM format.' }, 400);
    }
    const expectedDob = readStrAny(body, ['expectedDob', 'expected_dob'], 16);
    if (expectedDob && !DOB_REGEX.test(expectedDob)) {
      return c.json({ ok: false, error: 'expected_dob must use YYYY-MM-DD format.' }, 400);
    }
    const expectedMobile = readStrAny(body, ['expectedMobile', 'expected_mobile'], 32);
    if (expectedMobile && !AU_MOBILE_REGEX.test(expectedMobile)) {
      return c.json(
        { ok: false, error: 'expected_mobile must be a valid Australian mobile number.' },
        400,
      );
    }
    const expectedBsb = readStrAny(body, ['expectedBsb', 'expected_bsb'], 16);
    const expectedAccountNumber = readStrAny(
      body,
      ['expectedAccountNumber', 'expected_account_number'],
      24,
    );
    if (expectedBsb || expectedAccountNumber) {
      if (!expectedBsb || !expectedAccountNumber) {
        return c.json(
          { ok: false, error: 'Provide both expected_bsb and expected_account_number for bank:match.' },
          400,
        );
      }
      if (!AU_BSB_REGEX.test(expectedBsb)) {
        return c.json({ ok: false, error: 'expected_bsb must be a 6-digit BSB (e.g. 062-000).' }, 400);
      }
      if (!AU_ACCT_REGEX.test(expectedAccountNumber)) {
        return c.json(
          { ok: false, error: 'expected_account_number must be 4–12 digits.' },
          400,
        );
      }
    }
    const expectedEmail = readStrAny(body, ['expectedEmail', 'expected_email'], 254);
    if (expectedEmail && !SIMPLE_EMAIL_REGEX.test(expectedEmail)) {
      return c.json({ ok: false, error: 'expected_email must be a valid email address.' }, 400);
    }
    const expectedPairwiseSub = readStrAny(
      body,
      ['expectedPairwiseSub', 'expected_pairwise_sub'],
      80,
    );
    if (expectedPairwiseSub && !PAIRWISE_SUB_REGEX.test(expectedPairwiseSub)) {
      return c.json(
        { ok: false, error: 'expected_pairwise_sub must be a valid p23id_... identifier.' },
        400,
      );
    }

    const rawDisclosedTtl = readNumAny(body, [
      'disclosedClaimsTtlMinutes',
      'disclosed_claims_ttl_minutes',
    ]);
    const disclosedClaimsTtlMinutes =
      Number.isFinite(rawDisclosedTtl) && rawDisclosedTtl >= 5 && rawDisclosedTtl <= 120
        ? Math.trunc(rawDisclosedTtl)
        : undefined;
    const dvsConsentPurpose = readStrAny(body, ['dvsConsentPurpose', 'dvs_consent_purpose'], 200);
    if (dvsConsentPurpose && containsDisallowedUrlText(dvsConsentPurpose)) {
      return c.json(
        { ok: false, error: 'URLs are not permitted in dvs_consent.purpose.' },
        400,
      );
    }

    const expiresInMinutes = clampInt(
      readNumAny(body, ['expiresInMinutes', 'expires_in_minutes']),
      5,
      30,
      30,
    );

    const reqUrl = new URL(c.req.url);
    const isLocalHost =
      reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1';
    const returnOrigin =
      isLocalHost && config.allowInsecureLocalCookie
        ? reqUrl.origin
        : `https://${config.hostname}`;

    const upstreamPayload: Record<string, unknown> = {
      type,
      return_url: `${returnOrigin}/identity`,
      expires_in_minutes: expiresInMinutes,
    };
    if (clientReferenceId) upstreamPayload.client_reference_id = clientReferenceId;
    if (minAge !== undefined) upstreamPayload.min_age = minAge;
    if (requestedScopes.length > 0) upstreamPayload.required_scopes = requestedScopes;
    if (requireHardwareKey) upstreamPayload.require_hardware_key = true;
    if (requireMedicare) upstreamPayload.require_medicare = true;
    if (maxIdAgeDays !== undefined) upstreamPayload.max_id_age_days = maxIdAgeDays;
    if (disclosedClaimsTtlMinutes !== undefined) {
      upstreamPayload.disclosed_claims_ttl_minutes = disclosedClaimsTtlMinutes;
    }
    if (dvsConsentPurpose && dvsConsentPurpose.length >= 3) {
      upstreamPayload.dvs_consent = { purpose: dvsConsentPurpose };
    }
    if (expectedFullName) upstreamPayload.expected_full_name = expectedFullName;
    if (expectedBirthYm) upstreamPayload.expected_birth_ym = expectedBirthYm;
    if (expectedDob) upstreamPayload.expected_dob = expectedDob;
    if (expectedMobile) upstreamPayload.expected_mobile = expectedMobile;
    if (expectedBsb && expectedAccountNumber) {
      upstreamPayload.expected_bsb = expectedBsb;
      upstreamPayload.expected_account_number = expectedAccountNumber;
    }
    if (expectedEmail) upstreamPayload.expected_email = expectedEmail;
    if (expectedPairwiseSub) upstreamPayload.expected_pairwise_sub = expectedPairwiseSub;

    if (rawMode === 'biometric_only') {
      upstreamPayload.required_strength = 'standard';
      upstreamPayload.allow_id_only_hardened = true;
      upstreamPayload.allow_biometric = true;
      upstreamPayload.biometric_only = true;
      upstreamPayload.allowed_countries = allowedCountries;
    } else if (rawMode === 'biometric_standard') {
      upstreamPayload.required_strength = 'standard';
      upstreamPayload.allow_id_only_hardened = true;
      upstreamPayload.allow_biometric = true;
      upstreamPayload.biometric_only = false;
      upstreamPayload.allowed_countries = allowedCountries;
    } else if (rawMode === 'strong') {
      upstreamPayload.required_strength = 'strong';
      upstreamPayload.allow_biometric = false;
      upstreamPayload.biometric_only = false;
      upstreamPayload.allowed_countries = ['AU'];
    } else {
      const includesNonAu =
        allowedCountries.includes('*') || allowedCountries.some((code) => code !== 'AU');
      upstreamPayload.required_strength = rawMode as KycStrength;
      upstreamPayload.allow_biometric = includesNonAu;
      upstreamPayload.allow_id_only_hardened = includesNonAu;
      upstreamPayload.biometric_only = false;
      upstreamPayload.allowed_countries = allowedCountries;
    }

    if (!allowedPhysicalCountries.includes('*')) {
      upstreamPayload.allowed_physical_countries = allowedPhysicalCountries;
    }

    const sessionOptionsPayload: Record<string, unknown> = {};
    if (allowReturningPasskey === false) {
      sessionOptionsPayload.allow_returning_passkey = false;
    }
    if (allowedDocumentTypes.length > 0) {
      sessionOptionsPayload.allowed_document_types = allowedDocumentTypes;
    }
    if (Object.keys(sessionOptionsPayload).length > 0) {
      upstreamPayload.options = sessionOptionsPayload;
    }

    if (emailLock === 'trusted_23pass') {
      upstreamPayload.email_filter = {
        mode: 'trusted_domains',
        allowed_domains: ['23pass.com.au', '*.23pass.com.au'],
        allowed_emails: [],
        max_age_days: emailMaxAgeDays ?? 30,
      };
    } else if (emailLock === 'work_only') {
      upstreamPayload.email_filter = {
        mode: 'work_only',
        allowed_domains: [],
        allowed_emails: [],
        max_age_days: emailMaxAgeDays,
      };
    } else if (emailLock === 'custom_domains' && customEmailDomains.length > 0) {
      upstreamPayload.email_filter = {
        mode: 'trusted_domains',
        allowed_domains: customEmailDomains,
        allowed_emails: [],
        max_age_days: emailMaxAgeDays,
      };
    }

    const upstream = await callUpstreamJson<DemoIdentitySessionDto>(
      config.identityOrigin,
      '/api/v1/identity/sessions',
      config.identityApiKey,
      { method: 'POST', body: upstreamPayload },
    );

    if (!upstream.ok || !upstream.data?.id) {
      return c.json(
        {
          ok: false,
          error: upstream.ok
            ? 'Upstream 23Pass Identity service returned an unexpected response.'
            : upstream.error,
          details: upstream.ok ? undefined : upstream.details,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 402 | 403 | 404 | 409 | 500 | 502,
      );
    }

    const session = getDemoSession(c);
    const created = upstream.data;
    rememberBounded(session.identitySessions, created.id, created, MAX_DEMO_IDENTITY_ITEMS);

    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        ok: true,
        upstream_endpoint: `POST ${config.identityOrigin}/api/v1/identity/sessions`,
        session: created,
      },
      201,
    );
  });

  app.get('/api/identity/sessions/:id', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'identity_read')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    if (!session || !id || !session.identitySessions.has(id)) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: '23Pass Identity session not found in this demo session.',
        },
        404,
      );
    }
    if (!config.identityConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Identity API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<DemoIdentitySessionDto>(
      config.identityOrigin,
      `/api/v1/identity/sessions/${encodeURIComponent(id)}`,
      config.identityApiKey,
    );

    if (!upstream.ok || !upstream.data?.id) {
      return c.json(
        {
          ok: false,
          error: upstream.ok ? 'Unable to load 23Pass Identity session status.' : upstream.error,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 500 | 502,
      );
    }

    rememberBounded(session.identitySessions, id, upstream.data, MAX_DEMO_IDENTITY_ITEMS);
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, session: upstream.data });
  });

  app.post('/api/identity/sessions/:id/cancel', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'identity_cancel')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    if (!session || !id || !session.identitySessions.has(id)) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: '23Pass Identity session not found in this demo session.',
        },
        404,
      );
    }
    if (!config.identityConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Identity API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<DemoIdentitySessionDto>(
      config.identityOrigin,
      `/api/v1/identity/sessions/${encodeURIComponent(id)}/cancel`,
      config.identityApiKey,
      { method: 'POST', body: {} },
    );

    if (!upstream.ok || !upstream.data?.id) {
      return c.json(
        { ok: false, error: upstream.ok ? 'Unable to cancel Identity session.' : upstream.error },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    rememberBounded(session.identitySessions, id, upstream.data, MAX_DEMO_IDENTITY_ITEMS);
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, session: upstream.data });
  });

  app.post('/api/identity/sessions/:id/redact', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'identity_redact')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    if (!session || !id || !session.identitySessions.has(id)) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: '23Pass Identity session not found in this demo session.',
        },
        404,
      );
    }
    if (!config.identityConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Identity API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<DemoIdentitySessionDto>(
      config.identityOrigin,
      `/api/v1/identity/sessions/${encodeURIComponent(id)}/redact`,
      config.identityApiKey,
      { method: 'POST', body: {} },
    );

    if (!upstream.ok || !upstream.data?.id) {
      return c.json(
        { ok: false, error: upstream.ok ? 'Unable to redact Identity session.' : upstream.error },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    rememberBounded(session.identitySessions, id, upstream.data, MAX_DEMO_IDENTITY_ITEMS);
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, session: upstream.data });
  });

  // ===========================================================================
  // 23Verify™ Scenarios API (`23verify.com.au` · `/api/v1/requests`)
  // ===========================================================================

  app.get('/api/verify-desk/requests', (c) => {
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const page = parsePositiveInt(c.req.query('page'), 1, 1000);
    const pageSize = parsePositiveInt(
      c.req.query('page_size') ?? c.req.query('limit'),
      25,
      100,
    );
    const statusFilter = (c.req.query('status') ?? '').trim().toLowerCase();
    const kindFilter = (c.req.query('kind') ?? '').trim().toLowerCase();
    const search = (c.req.query('q') ?? c.req.query('search') ?? '').trim().toLowerCase();

    let all = listNewestFirst(session.verifyRequests);
    if (statusFilter && statusFilter !== 'all') {
      all = all.filter((item) => item.status.toLowerCase() === statusFilter);
    }
    if (kindFilter && kindFilter !== 'all') {
      all = all.filter((item) => item.kind.toLowerCase() === kindFilter);
    }
    if (search) {
      all = all.filter((item) =>
        `${item.short_code} ${item.action_summary} ${item.recipient_label ?? ''} ${item.external_ref ?? ''}`
          .toLowerCase()
          .includes(search),
      );
    }

    const paged = paginateDemoArray(all, page, pageSize);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      configured: config.verifyConfigured,
      verify_origin: config.verifyOrigin,
      requests: paged.items,
      pagination: paged.pagination,
    });
  });

  app.post('/api/verify-desk/requests', async (c) => {
    if (!config.verifyConfigured) {
      return c.json(
        {
          ok: false,
          code: 'demo_unconfigured',
          error: '23Verify™ is not configured on this demo instance yet.',
        },
        503,
      );
    }
    if (!checkDemoCreateRateLimit(c, 'verify_create')) {
      return c.json(
        {
          ok: false,
          code: 'rate_limited',
          error: 'Demo rate limit reached. Please wait a few minutes before creating more 23Verify™ requests.',
        },
        429,
      );
    }
    const parsedBody = await parseJsonOrFormBody(c, MAX_STANDARD_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const rawKind = readStrAny(body, ['kind'], 40).toLowerCase() || 'caller_verify';
    if (!VALID_VERIFY_KINDS.has(rawKind as DemoVerifyRequestKind)) {
      return c.json(
        { ok: false, error: 'kind must be caller_verify, bsb_verify, or action_approval.' },
        400,
      );
    }
    const kind = rawKind as DemoVerifyRequestKind;
    const actionSummary = readStrAny(body, ['actionSummary', 'action_summary'], 240);
    if (actionSummary.length < 3) {
      return c.json(
        { ok: false, error: 'actionSummary must be at least 3 characters.' },
        400,
      );
    }

    const recipientLabel = readStrAny(body, ['recipientLabel', 'recipient_label'], 120);
    const externalRef = readStrAny(body, ['externalRef', 'external_ref'], 120);
    if (
      containsDisallowedUrlText(actionSummary) ||
      containsDisallowedUrlText(recipientLabel) ||
      containsDisallowedUrlText(externalRef)
    ) {
      return c.json(
        {
          ok: false,
          error: 'URLs, links, and email schemes are not permitted in public demo Verify text fields.',
        },
        400,
      );
    }

    const expectedMobile = readStrAny(body, ['expectedMobile', 'expected_mobile'], 32);
    const requiredStrength = readStrength(
      body,
      ['requiredStrength', 'required_strength'],
      kind === 'action_approval' ? 'strong' : kind === 'bsb_verify' ? 'lite' : 'standard',
    );
    const expiresInMinutes = clampInt(
      readNumAny(body, ['expiresInMinutes', 'expires_in_minutes']),
      5,
      30,
      15,
    );

    const upstreamPayload: Record<string, unknown> = {
      kind,
      action_summary: actionSummary,
      required_strength: requiredStrength,
      expires_in_minutes: expiresInMinutes,
    };
    if (recipientLabel) upstreamPayload.recipient_label = recipientLabel;
    if (externalRef) upstreamPayload.external_ref = externalRef;
    if (expectedMobile) upstreamPayload.expected_mobile = expectedMobile;

    if (kind === 'bsb_verify') {
      const rawBsb = readStrAny(body, ['bsb'], 20);
      const formattedBsb = formatBsb(rawBsb);
      if (!formattedBsb) {
        return c.json(
          { ok: false, error: 'Enter a valid 6-digit Australian BSB (e.g. 062-000 or 802-985).' },
          400,
        );
      }
      upstreamPayload.bsb = formattedBsb;

      const accountNumber = readStrAny(body, ['accountNumber', 'account_number'], 24);
      if (accountNumber) {
        const acctDigits = accountNumber.replace(/\D/g, '');
        if (acctDigits.length < 4 || acctDigits.length > 9) {
          return c.json(
            { ok: false, error: 'Australian account number must be 4 to 9 digits.' },
            400,
          );
        }
        upstreamPayload.account_number = acctDigits;
      }

      const accountName = readStrAny(body, ['accountName', 'account_name'], 120);
      if (accountName) {
        if (containsDisallowedUrlText(accountName)) {
          return c.json(
            { ok: false, error: 'URLs are not permitted in public demo accountName.' },
            400,
          );
        }
        upstreamPayload.account_name = accountName;
      }

      const amountAud = readNumAny(body, ['amountAud', 'amount_aud']);
      if (Number.isFinite(amountAud) && amountAud >= 0 && amountAud <= 100_000_000) {
        upstreamPayload.amount_aud = Math.round(amountAud * 100) / 100;
      }

      // Public demo safety: never dispatch live small-payment payouts to arbitrary synthetic accounts.
      upstreamPayload.send_bank_deposit_now = false;
    }

    const upstream = await callUpstreamJson<{ request?: DemoVerifyRequestDto }>(
      config.verifyOrigin,
      '/api/v1/requests',
      config.verifyApiKey,
      { method: 'POST', body: upstreamPayload },
    );

    if (!upstream.ok || !upstream.data.request) {
      return c.json(
        {
          ok: false,
          error: upstream.ok ? 'Upstream 23Verify™ returned an unexpected response.' : upstream.error,
          details: upstream.ok ? undefined : upstream.details,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    const session = getDemoSession(c);
    const created = upstream.data.request;
    rememberBounded(session.verifyRequests, created.id, created, MAX_DEMO_VERIFY_ITEMS);

    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        ok: true,
        upstream_endpoint: `POST ${config.verifyOrigin}/api/v1/requests`,
        demo_bank_deposit_suppressed: kind === 'bsb_verify',
        request: created,
      },
      201,
    );
  });

  app.get('/api/verify-desk/requests/:id', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'verify_read')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    if (!session || !id || !session.verifyRequests.has(id)) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: 'Verification request not found in this demo session.',
        },
        404,
      );
    }
    if (!config.verifyConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Verify API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<{
      request?: DemoVerifyRequestDto;
      receipt?: DemoVerifyRequestReceiptDto | null;
    }>(config.verifyOrigin, `/api/v1/requests/${encodeURIComponent(id)}`, config.verifyApiKey);

    if (!upstream.ok || !upstream.data.request) {
      return c.json(
        {
          ok: false,
          error: upstream.ok ? 'Unable to load 23Verify™ status.' : upstream.error,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 500 | 502,
      );
    }

    rememberBounded(session.verifyRequests, id, upstream.data.request, MAX_DEMO_VERIFY_ITEMS);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      request: upstream.data.request,
      receipt: upstream.data.receipt ?? null,
    });
  });

  app.post('/api/verify-desk/requests/:id/cancel', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'verify_cancel')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    const existing = session?.verifyRequests.get(id);
    if (!session || !id || !existing) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: 'Verification request not found in this demo session.',
        },
        404,
      );
    }
    if (!config.verifyConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Verify API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<{ cancelled?: boolean }>(
      config.verifyOrigin,
      `/api/v1/requests/${encodeURIComponent(id)}/cancel`,
      config.verifyApiKey,
      { method: 'POST' },
    );

    if (!upstream.ok) {
      return c.json(
        { ok: false, error: upstream.error },
        upstream.status as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    const updated: DemoVerifyRequestDto = {
      ...existing,
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    };
    rememberBounded(session.verifyRequests, id, updated, MAX_DEMO_VERIFY_ITEMS);

    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, cancelled: true, request: updated });
  });

  // ===========================================================================
  // 23Vault™ Scenarios API (`23vault.com.au` · `/api/v1/vault/*`)
  // ===========================================================================

  app.get('/api/doc-vault/links', (c) => {
    const session = getExistingDemoSession(c) ?? createEmptyDemoSession();
    const page = parsePositiveInt(c.req.query('page'), 1, 1000);
    const pageSize = parsePositiveInt(
      c.req.query('page_size') ?? c.req.query('limit'),
      25,
      100,
    );
    const statusFilter = (c.req.query('status') ?? '').trim().toLowerCase();
    const modeFilter = (c.req.query('mode') ?? '').trim().toLowerCase();
    const search = (c.req.query('q') ?? c.req.query('search') ?? '').trim().toLowerCase();

    let all = listNewestFirst(session.vaultLinks);
    if (statusFilter && statusFilter !== 'all') {
      all = all.filter((item) => item.status.toLowerCase() === statusFilter);
    }
    if (modeFilter && modeFilter !== 'all') {
      all = all.filter((item) => item.mode.toLowerCase() === modeFilter);
    }
    if (search) {
      all = all.filter((item) =>
        `${item.title} ${item.description ?? ''} ${item.file_name ?? ''} ${item.slug}`
          .toLowerCase()
          .includes(search),
      );
    }

    const paged = paginateDemoArray(all, page, pageSize);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      configured: config.vaultConfigured,
      vault_origin: config.vaultOrigin,
      links: paged.items,
      pagination: paged.pagination,
    });
  });

  app.post('/api/doc-vault/links', async (c) => {
    if (!config.vaultConfigured) {
      return c.json(
        {
          ok: false,
          code: 'demo_unconfigured',
          error: '23Vault™ is not configured on this demo instance yet.',
        },
        503,
      );
    }
    if (!checkDemoCreateRateLimit(c, 'vault_create')) {
      return c.json(
        {
          ok: false,
          code: 'rate_limited',
          error: 'Demo rate limit reached. Please wait a few minutes before creating more Vault links.',
        },
        429,
      );
    }
    const parsedBody = await parseJsonOrFormBody(c, MAX_VAULT_CREATE_BODY_BYTES);
    if (!parsedBody.ok) {
      return c.json({ ok: false, error: 'payload_too_large' }, 413);
    }
    const body = parsedBody.body;
    const rawMode = readStrAny(body, ['mode'], 40).toLowerCase() || 'file_drop';
    if (!VALID_VAULT_MODES.has(rawMode as DemoVaultLinkMode)) {
      return c.json(
        { ok: false, error: 'mode must be file_drop, upload_request, or url_wrapper.' },
        400,
      );
    }
    const mode = rawMode as DemoVaultLinkMode;
    const title = readStrAny(body, ['title'], 180);
    if (title.length < 2) {
      return c.json({ ok: false, error: 'title must be at least 2 characters.' }, 400);
    }

    const description = readStrAny(body, ['description'], 400);
    if (containsDisallowedUrlText(title) || containsDisallowedUrlText(description)) {
      return c.json(
        {
          ok: false,
          error: 'URLs, links, and email schemes are not permitted in public demo Vault title or description.',
        },
        400,
      );
    }

    const requiredStrength = readStrength(
      body,
      ['requiredStrength', 'required_strength'],
      mode === 'upload_request' ? 'lite' : 'standard',
    );
    const recipientMobile = readStrAny(body, ['recipientMobile', 'recipient_mobile'], 32);
    const watermarkEnabled = readBoolAny(body, ['watermarkEnabled', 'watermark_enabled'], true);
    const expiresInHours = clampInt(
      readNumAny(body, ['expiresInHours', 'expires_in_hours']),
      1,
      4,
      2,
    );
    const rawMaxDownloads = readNumAny(body, ['maxDownloads', 'max_downloads']);
    const maxDownloads = Number.isFinite(rawMaxDownloads)
      ? clampInt(rawMaxDownloads, 1, 5, mode === 'file_drop' ? 1 : 3)
      : mode === 'file_drop'
        ? 1
        : 3;

    const upstreamPayload: Record<string, unknown> = {
      mode,
      title,
      required_strength: requiredStrength,
      watermark_enabled: watermarkEnabled,
      max_downloads: maxDownloads,
      expires_in_hours: expiresInHours,
    };
    if (description) upstreamPayload.description = description;
    if (recipientMobile) upstreamPayload.recipient_mobile = recipientMobile;

    if (mode === 'url_wrapper') {
      const targetUrl = readStrAny(body, ['targetUrl', 'target_url'], 500);
      if (
        !targetUrl ||
        !isAllowedDemoTargetUrl(targetUrl, config.hostname, config.allowInsecureLocalCookie)
      ) {
        return c.json(
          {
            ok: false,
            error:
              'Demo url_wrapper links only support allowlisted 23Pass / demo HTTPS destinations.',
          },
          400,
        );
      }
      upstreamPayload.target_url = targetUrl;
    } else if (mode === 'file_drop') {
      const customBase64 = readStrAny(body, ['fileContentBase64', 'file_content_base64'], 16);
      if (customBase64) {
        return c.json(
          {
            ok: false,
            error:
              'Custom file uploads are disabled on this public demo. Choose one of the synthetic settlement/tax PDF templates instead.',
          },
          400,
        );
      }
      const templateId = readStrAny(body, ['templateId', 'template_id'], 64);
      const template = findDemoVaultPdfTemplate(templateId || undefined);
      const pdfBytes = generateDemoPortalPdf(template);
      upstreamPayload.file_name = template.fileName;
      upstreamPayload.file_mime_type = 'application/pdf';
      upstreamPayload.file_content_base64 = Buffer.from(pdfBytes).toString('base64');
    }

    const upstream = await callUpstreamJson<{ link?: DemoVaultLinkDto }>(
      config.vaultOrigin,
      '/api/v1/vault/links',
      config.vaultApiKey,
      { method: 'POST', body: upstreamPayload },
    );

    if (!upstream.ok || !upstream.data.link) {
      return c.json(
        {
          ok: false,
          error: upstream.ok ? 'Upstream 23Vault™ returned an unexpected response.' : upstream.error,
          details: upstream.ok ? undefined : upstream.details,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    const session = getDemoSession(c);
    const created = upstream.data.link;
    rememberBounded(session.vaultLinks, created.id, created, MAX_DEMO_VAULT_ITEMS);

    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        ok: true,
        upstream_endpoint: `POST ${config.vaultOrigin}/api/v1/vault/links`,
        link: created,
      },
      201,
    );
  });

  app.get('/api/doc-vault/links/:id', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'vault_read')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    if (!session || !id || !session.vaultLinks.has(id)) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: 'Vault link not found in this demo session.',
        },
        404,
      );
    }
    if (!config.vaultConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Vault API key not configured.' },
        503,
      );
    }

    const eventsPage = parsePositiveInt(
      c.req.query('events_page') ?? c.req.query('page'),
      1,
      1000,
    );
    const eventsPageSize = parsePositiveInt(
      c.req.query('events_page_size') ?? c.req.query('page_size') ?? c.req.query('limit'),
      25,
      100,
    );
    const actionFilter = (c.req.query('action') ?? c.req.query('event_type') ?? '').trim();
    const qs = new URLSearchParams({
      events_page: String(eventsPage),
      events_page_size: String(eventsPageSize),
    });
    if (actionFilter && actionFilter !== 'all') {
      qs.set('action', actionFilter);
    }

    const upstream = await callUpstreamJson<{
      link?: DemoVaultLinkDto;
      events?: DemoVaultAccessEventDto[];
      events_pagination?: DemoPaginationMeta;
      pagination?: DemoPaginationMeta;
    }>(config.vaultOrigin, `/api/v1/vault/links/${encodeURIComponent(id)}?${qs.toString()}`, config.vaultApiKey);

    if (!upstream.ok || !upstream.data.link) {
      return c.json(
        {
          ok: false,
          error: upstream.ok ? 'Unable to load Vault audit events.' : upstream.error,
        },
        (upstream.ok ? 502 : upstream.status) as 400 | 401 | 403 | 404 | 500 | 502,
      );
    }

    rememberBounded(session.vaultLinks, id, upstream.data.link, MAX_DEMO_VAULT_ITEMS);
    const rawEvents = upstream.data.events ?? [];
    const upstreamPagination = upstream.data.events_pagination ?? upstream.data.pagination;
    const eventsPayload = upstreamPagination
      ? { items: rawEvents, pagination: upstreamPagination }
      : paginateDemoArray(rawEvents, eventsPage, eventsPageSize);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      link: upstream.data.link,
      events: eventsPayload.items,
      events_pagination: eventsPayload.pagination,
      pagination: eventsPayload.pagination,
    });
  });

  app.post('/api/doc-vault/links/:id/revoke', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'vault_revoke')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    const existing = session?.vaultLinks.get(id);
    if (!session || !id || !existing) {
      return c.json(
        {
          ok: false,
          code: 'not_found',
          error: 'Vault link not found in this demo session.',
        },
        404,
      );
    }
    if (!config.vaultConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Vault API key not configured.' },
        503,
      );
    }

    const upstream = await callUpstreamJson<{ revoked?: boolean }>(
      config.vaultOrigin,
      `/api/v1/vault/links/${encodeURIComponent(id)}/revoke`,
      config.vaultApiKey,
      { method: 'POST' },
    );

    if (!upstream.ok) {
      return c.json(
        { ok: false, error: upstream.error },
        upstream.status as 400 | 401 | 403 | 404 | 409 | 500 | 502,
      );
    }

    const updated: DemoVaultLinkDto = {
      ...existing,
      status: 'revoked',
      updated_at: new Date().toISOString(),
    };
    rememberBounded(session.vaultLinks, id, updated, MAX_DEMO_VAULT_ITEMS);

    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, revoked: true, link: updated });
  });

  app.get('/api/doc-vault/links/:id/uploads/:eventId/download', async (c) => {
    if (!checkDemoProxyRateLimit(c, 'vault_download')) {
      return c.json({ ok: false, code: 'rate_limited', error: 'Rate limit exceeded.' }, 429);
    }
    const session = getExistingDemoSession(c);
    const id = c.req.param('id').trim();
    const eventId = c.req.param('eventId').trim();
    if (!session || !id || !session.vaultLinks.has(id)) {
      return c.json(
        { ok: false, code: 'not_found', error: 'Vault link not found in this demo session.' },
        404,
      );
    }
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(eventId)) {
      return c.json({ ok: false, error: 'Invalid upload event identifier.' }, 400);
    }
    if (!config.vaultConfigured) {
      return c.json(
        { ok: false, code: 'demo_unconfigured', error: 'Demo Vault API key not configured.' },
        503,
      );
    }

    const fetchFn = config.fetchImpl ?? fetch;
    try {
      const upstreamRes = await fetchFn(
        `${config.vaultOrigin.replace(/\/+$/, '')}/api/v1/vault/links/${encodeURIComponent(id)}/uploads/${encodeURIComponent(eventId)}/download`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${config.vaultApiKey}` },
          redirect: 'manual',
          signal: AbortSignal.timeout(30_000),
        },
      );
      if (!upstreamRes.ok) {
        const errBody = (await upstreamRes.json().catch(() => null)) as { error?: string } | null;
        return c.json(
          {
            ok: false,
            error:
              upstreamRes.status >= 500
                ? 'Unable to download Vault upload. Please retry shortly.'
                : (errBody?.error ?? `Download failed (HTTP ${upstreamRes.status}).`),
          },
          upstreamRes.status as 400 | 401 | 403 | 404 | 410 | 500 | 502,
        );
      }
      const headers = new Headers();
      // Force opaque binary download + sandboxed CSP to prevent inline execution of untrusted uploads
      headers.set('Content-Type', 'application/octet-stream');
      headers.set(
        'Content-Disposition',
        sanitizeAttachmentDisposition(upstreamRes.headers.get('Content-Disposition')),
      );
      headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Frame-Options', 'DENY');
      headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (isHttpsContext(c)) {
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      const contentLen = upstreamRes.headers.get('Content-Length');
      if (contentLen) headers.set('Content-Length', contentLen);
      const sha = upstreamRes.headers.get('X-23Pass-File-SHA256');
      if (sha) headers.set('X-23Pass-File-SHA256', sha);
      if (upstreamRes.body) {
        return new Response(upstreamRes.body, { status: 200, headers });
      }
      const bytes = await upstreamRes.arrayBuffer();
      return new Response(bytes, { status: 200, headers });
    } catch {
      return c.json(
        {
          ok: false,
          error: 'Unable to stream Vault upload. Please retry shortly.',
        },
        502,
      );
    }
  });

  // Sanitized status endpoint (strictly excludes secretKey, cookieSecret, revision, startedAtIso, and geo_token)
  app.get('/api/demo/status', async (c) => {
    const pass23 = c.get('pass23') ?? null;
    const policySummary = await readPolicySummary();
    c.header('Cache-Control', 'no-store');
    return c.json({
      hostname: config.hostname,
      auth_origin: config.authOrigin,
      identity_origin: config.identityOrigin,
      verify_origin: config.verifyOrigin,
      vault_origin: config.vaultOrigin,
      site_key: config.siteKey || null,
      configured: config.isConfigured,
      identity_configured: config.identityConfigured,
      verify_configured: config.verifyConfigured,
      vault_configured: config.vaultConfigured,
      runtime: {
        serviceName: config.runtime.serviceName,
        region: config.runtime.region,
        scaleToZero: config.runtime.scaleToZero,
      },
      policy: policySummary,
      request_context: pass23,
    });
  });

  return {
    app,
    guard,
    warmSyncPolicy: readPolicySummary,
  };
}
