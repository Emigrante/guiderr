import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './dataDir.ts';

// Key used by older installations that created store.json before .instance-secret existed.
// It is only used to migrate those stores to a per-installation key, never to encrypt new data.
// Fixed value used by the very first versions; needed to read and migrate such old data. Do not change.
const LEGACY_SECRET = 'medianexus-local-encryption-key-change-in-prod-2026';

function deriveKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptWithKey(plainText: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptWithKey(cipherText: string, key: Buffer): string | null {
  if (!cipherText || !cipherText.includes(':')) return null;
  try {
    const [ivHex, tagHex, dataHex] = cipherText.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Re-encrypts every `*Encrypted` string field in the store from one key to another.
 * Values that cannot be decrypted with the old key are left untouched.
 */
function reencryptFields(node: unknown, from: Buffer, to: Buffer): number {
  let count = 0;
  if (Array.isArray(node)) {
    for (const item of node) count += reencryptFields(item, from, to);
  } else if (node && typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    for (const [field, value] of Object.entries(obj)) {
      if (field.endsWith('Encrypted') && typeof value === 'string' && value) {
        const plain = decryptWithKey(value, from);
        if (plain !== null) {
          obj[field] = encryptWithKey(plain, to);
          count++;
        }
      } else {
        count += reencryptFields(value, from, to);
      }
    }
  }
  return count;
}

function migrateLegacyStore(storeFile: string, secretFile: string): string {
  const newSecret = crypto.randomBytes(32).toString('hex');
  const raw = fs.readFileSync(storeFile, 'utf8');
  let store: unknown;
  try {
    store = JSON.parse(raw);
  } catch {
    // Unreadable store: nothing can be migrated, just start with a fresh key.
    fs.writeFileSync(secretFile, newSecret, { encoding: 'utf8', mode: 0o600 });
    return newSecret;
  }
  const migrated = reencryptFields(store, deriveKey(LEGACY_SECRET), deriveKey(newSecret));

  // Keep the original so nothing is lost if the process dies mid-migration.
  fs.writeFileSync(`${storeFile}.pre-key-migration`, raw, { encoding: 'utf8', mode: 0o600 });
  const tmpStore = `${storeFile}.tmp`;
  fs.writeFileSync(tmpStore, JSON.stringify(store, null, 2), 'utf8');
  fs.writeFileSync(secretFile, newSecret, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpStore, storeFile);

  console.log(
    `[crypto] Migrated ${migrated} encrypted values from the built-in key to a new installation key in ${secretFile}. ` +
      `The original was saved as ${path.basename(storeFile)}.pre-key-migration.`,
  );
  return newSecret;
}

function resolveInstanceSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim() !== '') {
    return process.env.SESSION_SECRET.trim();
  }
  const dataDir = DATA_DIR;
  const secretFile = path.join(dataDir, '.instance-secret');
  const storeFile = path.join(dataDir, 'store.json');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing) return existing;
    }
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (fs.existsSync(storeFile)) {
      return migrateLegacyStore(storeFile, secretFile);
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch (error) {
    // Never fall back to a key that is public in the source code.
    throw new Error(
      `Could not read or create the encryption key in ${secretFile}. ` +
        `Check that the data folder is writable for the user the server runs as, or set SESSION_SECRET. ` +
        `Cause: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const KEY = deriveKey(resolveInstanceSecret());

export function encryptSecret(plainText: string): string {
  if (!plainText) return '';
  return encryptWithKey(plainText, KEY);
}

export function decryptSecret(cipherText: string): string {
  return decryptWithKey(cipherText, KEY) ?? '';
}

/** Constant-time string comparison for secrets. */
export function secretsMatch(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function maskSecret(plainOrEncrypted: string, isEncrypted = true): string {
  const plain = isEncrypted ? decryptSecret(plainOrEncrypted) : plainOrEncrypted;
  if (!plain) return '';
  if (plain.length <= 6) return '••••••';
  return `${plain.slice(0, 3)}••••••${plain.slice(-3)}`;
}

export function generateToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}
