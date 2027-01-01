/**
 * Server-side Privy JWT authentication & AES-256-GCM custody envelope for
 * auto-created Parano1d wallets (`o1...` derived via exact Poseidon2b math).
 *
 * Security invariants:
 * - Every authenticated API request verifies the Privy ES256 access token
 *   cryptographically against Privy's official public JWKS endpoint.
 * - Master secrets are encrypted at rest with AES-256-GCM + AAD bound to the
 *   owner's Privy user ID, and are never returned in standard profile responses.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { NextRequest } from 'next/server';

export interface VerifiedPrivySession {
  userId: string;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getPrivyAppId(): string {
  return (process.env.NEXT_PUBLIC_PRIVY_APP_ID || process.env.PRIVY_APP_ID || '').trim();
}

export function isPrivyConfiguredOnServer(): boolean {
  return getPrivyAppId().length > 0;
}

function getPrivyJwks(appId: string) {
  let set = jwksCache.get(appId);
  if (!set) {
    set = createRemoteJWKSet(
      new URL(`https://auth.privy.io/api/v1/apps/${encodeURIComponent(appId)}/jwks.json`)
    );
    jwksCache.set(appId, set);
  }
  return set;
}

export function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')?.trim() || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies.get('privy-token')?.value?.trim();
  return cookieToken || null;
}

/**
 * Verifies the Privy access token on the request using Privy's official public JWKS.
 * Fails closed (returns null) if Privy is unconfigured or the token is missing/invalid.
 */
export async function verifyPrivyRequest(req: NextRequest): Promise<VerifiedPrivySession | null> {
  const appId = getPrivyAppId();
  if (!appId) return null;

  const token = extractBearerToken(req);
  if (!token) return null;

  try {
    const jwks = getPrivyJwks(appId);
    const { payload } = await jwtVerify(token, jwks, {
      issuer: 'privy.io',
      audience: appId,
    });
    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!sub) return null;
    return { userId: sub };
  } catch {
    return null;
  }
}

// --- Server-side AES-256-GCM encryption for each user's Parano1d master secret ---

let cachedEncryptionKey: Buffer | null = null;

function getWalletEncryptionKey(): Buffer {
  if (cachedEncryptionKey) return cachedEncryptionKey;

  const envKey = process.env.KASSA1D_WALLET_ENCRYPTION_KEY?.trim();
  if (envKey) {
    if (/^[0-9a-fA-F]{64}$/.test(envKey)) {
      cachedEncryptionKey = Buffer.from(envKey, 'hex');
      return cachedEncryptionKey;
    }
    cachedEncryptionKey = crypto.createHash('sha256').update(envKey, 'utf8').digest();
    return cachedEncryptionKey;
  }

  const dataDir =
    process.env.KASSA1D_DATA_DIR?.trim() ||
    process.env.COMMERCE_DATA_DIR?.trim() ||
    path.join(process.cwd(), '.kassa1d-data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const keyPath = path.join(dataDir, 'wallet-key.hex');
  if (fs.existsSync(keyPath)) {
    const hex = fs.readFileSync(keyPath, 'utf8').trim();
    if (/^[0-9a-fA-F]{64}$/.test(hex)) {
      cachedEncryptionKey = Buffer.from(hex, 'hex');
      return cachedEncryptionKey;
    }
  }
  const fresh = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, fresh.toString('hex'), { mode: 0o600 });
  cachedEncryptionKey = fresh;
  return fresh;
}

export interface SealedMasterSecret {
  version: 'kassa1d-aes256gcm-v1';
  ivHex: string;
  tagHex: string;
  ciphertextHex: string;
}

export function sealMasterSecretForUser(
  masterSecret32: Uint8Array,
  userId: string
): SealedMasterSecret {
  if (masterSecret32.length !== 32) {
    throw new Error('Master secret must be 32 bytes.');
  }
  const key = getWalletEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`kassa1d-wallet:${userId}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(Buffer.from(masterSecret32)), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    version: 'kassa1d-aes256gcm-v1',
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
  };
}

export function unsealMasterSecretForUser(
  sealed: SealedMasterSecret,
  userId: string
): Uint8Array {
  const key = getWalletEncryptionKey();
  const iv = Buffer.from(sealed.ivHex, 'hex');
  const tag = Buffer.from(sealed.tagHex, 'hex');
  const ciphertext = Buffer.from(sealed.ciphertextHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(`kassa1d-wallet:${userId}`, 'utf8'));
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  if (plain.length !== 32) {
    throw new Error('Corrupted wallet secret envelope.');
  }
  return new Uint8Array(plain);
}
