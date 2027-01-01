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
import type { NextRequest, NextResponse } from 'next/server';

export interface VerifiedPrivySession {
  userId: string;
}

const SESSION_COOKIE_NAME = 'kassa1d_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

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

function getSessionSigningKey(): Buffer {
  const base = getWalletEncryptionKey();
  return crypto.createHmac('sha256', base).update('kassa1d-session-cookie-v1').digest();
}

export function createSessionCookieToken(
  userId: string,
  nowMs = Date.now(),
  ttlSeconds = SESSION_TTL_SECONDS
): string {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSigningKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionCookieToken(
  token: string,
  nowMs = Date.now()
): VerifiedPrivySession | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  try {
    const expected = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(payload)
      .digest();
    const provided = Buffer.from(sig, 'base64url');
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
      exp?: unknown;
    };
    const sub = typeof parsed.sub === 'string' ? parsed.sub.trim() : '';
    const exp = typeof parsed.exp === 'number' ? parsed.exp : 0;
    if (!sub || exp <= Math.floor(nowMs / 1000)) return null;
    return { userId: sub };
  } catch {
    return null;
  }
}

function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  const fwd = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (fwd) return fwd === 'https';
  return req.nextUrl.protocol === 'https:';
}

export function setSessionCookie(res: NextResponse, userId: string, req?: NextRequest): void {
  const token = createSessionCookieToken(userId);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 0,
  });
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
 * Verifies the user's session via either:
 * 1. A cryptographically verified Privy ES256 access token (JWKS), or
 * 2. Our signed HttpOnly `kassa1d_session` cookie minted right after Privy sign-in.
 * Fails closed (returns null) if neither is valid.
 */
export async function verifyPrivyRequest(req: NextRequest): Promise<VerifiedPrivySession | null> {
  const appId = getPrivyAppId();
  const token = extractBearerToken(req);

  if (appId && token) {
    try {
      const jwks = getPrivyJwks(appId);
      const { payload } = await jwtVerify(token, jwks, {
        issuer: 'privy.io',
        audience: appId,
      });
      const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
      if (sub) return { userId: sub };
    } catch {
      // Fall through to check our signed HttpOnly session cookie
    }
  }

  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  if (sessionCookie) {
    return verifySessionCookieToken(sessionCookie);
  }

  return null;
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
