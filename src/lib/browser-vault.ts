/**
 * Client-side local Parano1d browser vault (`parano1d-web3/master-secret-v1`).
 * Matches the official `hackathon.parano1d.org/assets/vault.js` security envelope:
 * - 32-byte (64-char hex) master secret generated exclusively via WebCrypto
 * - PBKDF2-SHA256 (600,000 iterations) key derivation + AES-256-GCM encryption
 * - Stored strictly in browser localStorage; master secret is never transmitted over HTTP.
 */

import { encodeParano1dAddress } from './parano1d-bech32';

const STORAGE_KEY = 'kassa1d.parano1d.vault.v1';
const FORMAT_TAG = 'parano1d-web3/master-secret-v1';
const PBKDF2_ITERATIONS = 600_000;

export interface EncryptedVaultEnvelope {
  format: typeof FORMAT_TAG;
  iterations: number;
  saltHex: string;
  ivHex: string;
  ciphertextHex: string;
  previewAddress: string;
  createdAt: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error('Invalid hex string.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Derives a deterministic 32-byte display commitment (bech32m o1...) from the 64-char hex secret.
 * Note: For mainnet spendable addresses derived with Poseidon2b, users can also pair their
 * canonical `parano1d-cli address` alongside the local browser vault secret.
 */
export async function deriveVaultPreviewAddress(masterSecretHex: string): Promise<string> {
  const secretBytes = hexToBytes(masterSecretHex);
  if (secretBytes.length !== 32) {
    throw new Error('Master secret must be 32 bytes (64 hex characters).');
  }
  const tag = new TextEncoder().encode('kassa1d-browser-vault-preview-v1');
  const combined = new Uint8Array(tag.length + secretBytes.length);
  combined.set(tag, 0);
  combined.set(secretBytes, tag.length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', combined));
  return encodeParano1dAddress(digest);
}

export function generateMasterSecretHex(): string {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  return bytesToHex(raw);
}

export async function sealBrowserVault(
  masterSecretHex: string,
  passphrase: string
): Promise<EncryptedVaultEnvelope> {
  const cleanSecret = masterSecretHex.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(cleanSecret)) {
    throw new Error('Master secret must be exactly 64 hex characters (32 bytes).');
  }
  if (passphrase.length < 8) {
    throw new Error('Choose a vault passphrase of at least 8 characters.');
  }

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(cleanSecret);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  );
  const previewAddress = await deriveVaultPreviewAddress(cleanSecret);

  const envelope: EncryptedVaultEnvelope = {
    format: FORMAT_TAG,
    iterations: PBKDF2_ITERATIONS,
    saltHex: bytesToHex(salt),
    ivHex: bytesToHex(iv),
    ciphertextHex: bytesToHex(cipher),
    previewAddress,
    createdAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
  }
  return envelope;
}

export async function unlockBrowserVault(
  envelope: EncryptedVaultEnvelope,
  passphrase: string
): Promise<{ masterSecretHex: string; previewAddress: string }> {
  if (envelope.format !== FORMAT_TAG) {
    throw new Error('Unsupported vault format.');
  }
  const iterations = Number(envelope.iterations);
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 2_000_000) {
    throw new Error('Invalid vault KDF iteration count.');
  }
  const salt = hexToBytes(envelope.saltHex);
  const iv = hexToBytes(envelope.ivHex);
  const cipher = hexToBytes(envelope.ciphertextHex);
  if (salt.length !== 16 || iv.length !== 12 || cipher.length < 16) {
    throw new Error('Corrupted vault cryptographic envelope metadata.');
  }
  const key = await deriveAesKey(passphrase, salt, iterations);

  let masterSecretHex = '';
  try {
    const plain = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, cipher as BufferSource)
    );
    masterSecretHex = new TextDecoder().decode(plain);
  } catch {
    throw new Error('Wrong passphrase or corrupted local vault envelope.');
  }

  const previewAddress = await deriveVaultPreviewAddress(masterSecretHex);
  if (
    envelope.previewAddress &&
    previewAddress.toLowerCase() !== envelope.previewAddress.trim().toLowerCase()
  ) {
    throw new Error('Vault integrity mismatch: stored preview address does not match decrypted secret.');
  }
  return { masterSecretHex, previewAddress };
}

export function loadStoredVaultEnvelope(): EncryptedVaultEnvelope | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EncryptedVaultEnvelope>;
    if (
      !parsed ||
      parsed.format !== FORMAT_TAG ||
      typeof parsed.saltHex !== 'string' ||
      typeof parsed.ivHex !== 'string' ||
      typeof parsed.ciphertextHex !== 'string' ||
      typeof parsed.previewAddress !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null;
    }
    return parsed as EncryptedVaultEnvelope;
  } catch {
    return null;
  }
}

export function clearStoredVaultEnvelope(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}
