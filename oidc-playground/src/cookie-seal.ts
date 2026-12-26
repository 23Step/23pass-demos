import crypto from 'node:crypto';

const SEAL_VERSION = 'v1';

export interface SealedEnvelope<T> {
  exp: number;
  data: T;
}

export class CookieSealer {
  private readonly key: Buffer;
  private readonly aad: Buffer;

  constructor(secretMaterial: string, purpose: string) {
    const derived = crypto.hkdfSync(
      'sha256',
      Buffer.from(secretMaterial, 'utf8'),
      Buffer.from('23pass-playground-oidc-salt-v1', 'utf8'),
      Buffer.from(`23pass:playground-oidc:${purpose}`, 'utf8'),
      32,
    );
    this.key = Buffer.from(derived);
    this.aad = Buffer.from(`23pass:playground-oidc:${purpose}:v1`, 'utf8');
  }

  seal<T>(data: T, ttlSeconds: number, nowMs = Date.now()): string {
    const envelope: SealedEnvelope<T> = {
      exp: Math.floor(nowMs / 1000) + Math.max(1, Math.floor(ttlSeconds)),
      data,
    };
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(this.aad);
    const plaintext = Buffer.from(JSON.stringify(envelope), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      SEAL_VERSION,
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  unseal<T>(raw: string | undefined, nowMs = Date.now()): T | null {
    if (!raw || raw.length > 8192) return null;
    const parts = raw.split('.');
    if (parts.length !== 4 || parts[0] !== SEAL_VERSION) return null;
    try {
      const iv = Buffer.from(parts[1]!, 'base64url');
      const tag = Buffer.from(parts[2]!, 'base64url');
      const ciphertext = Buffer.from(parts[3]!, 'base64url');
      if (iv.byteLength !== 12 || tag.byteLength !== 16 || ciphertext.byteLength === 0) {
        return null;
      }
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAAD(this.aad);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      const parsed = JSON.parse(plaintext.toString('utf8')) as SealedEnvelope<T>;
      if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Math.floor(nowMs / 1000)) {
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  }
}
