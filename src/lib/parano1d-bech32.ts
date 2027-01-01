/**
 * Exact Parano1d canonical bech32m address codec & validator.
 * Matches `noid_poseidon2b/src/primitives.rs` (`ADDRESS_HRP = "o"`, Bech32m, 32-byte payload).
 */

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const CHARSET_MAP: Record<string, number> = Object.fromEntries(
  Array.from(CHARSET).map((c, i) => [c, i])
);
const BECH32M_CONST = 0x2bc830a3;
const GENERATORS = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const b = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((b >>> i) & 1) chk ^= GENERATORS[i];
    }
  }
  return chk >>> 0;
}

function hrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function convertBits(
  data: Uint8Array | number[],
  fromBits: number,
  toBits: number,
  pad: boolean
): number[] | null {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  const maxAcc = (1 << (fromBits + toBits - 1)) - 1;

  for (const value of data) {
    if (value < 0 || value >>> fromBits !== 0) return null;
    acc = ((acc << fromBits) | value) & maxAcc;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >>> bits) & maxv);
    }
  }

  if (pad) {
    if (bits > 0) ret.push((acc << (toBits - bits)) & maxv);
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv) !== 0) {
    return null;
  }

  return ret;
}

export type DecodedParano1dAddress =
  | { valid: true; canonical: string; bytes: Uint8Array; hex: string }
  | { valid: false; reason: string };

export function encodeParano1dAddress(raw32: Uint8Array): string {
  if (raw32.length !== 32) {
    throw new Error('Parano1d address requires exactly 32 bytes.');
  }
  const data = convertBits(raw32, 8, 5, true);
  if (!data) throw new Error('Bit conversion failed.');
  const values = [...hrpExpand('o'), ...data, 0, 0, 0, 0, 0, 0];
  const mod = (polymod(values) ^ BECH32M_CONST) >>> 0;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i++) {
    checksum.push((mod >>> (5 * (5 - i))) & 31);
  }
  return 'o1' + [...data, ...checksum].map((d) => CHARSET[d]).join('');
}

export function decodeParano1dAddress(input: string): DecodedParano1dAddress {
  const trimmed = (input || '').trim();
  if (!trimmed) return { valid: false, reason: 'Address is empty.' };

  // Bech32m forbids mixed case; canonical Parano1d addresses are lowercase o1...
  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();
  if (trimmed !== lower && trimmed !== upper) {
    return { valid: false, reason: 'Mixed-case bech32m address is invalid.' };
  }

  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length) {
    return { valid: false, reason: 'Invalid bech32m separator or length.' };
  }

  const hrp = lower.slice(0, sep);
  if (hrp !== 'o') {
    return { valid: false, reason: `Expected HRP "o", received "${hrp}".` };
  }

  const dataChars = lower.slice(sep + 1);
  const words: number[] = [];
  for (const ch of dataChars) {
    const idx = CHARSET_MAP[ch];
    if (idx === undefined) {
      return { valid: false, reason: `Invalid bech32m character "${ch}".` };
    }
    words.push(idx);
  }

  if (polymod([...hrpExpand(hrp), ...words]) !== BECH32M_CONST) {
    return { valid: false, reason: 'Bech32m checksum verification failed.' };
  }

  const payloadWords = words.slice(0, -6);
  const raw = convertBits(payloadWords, 5, 8, false);
  if (!raw || raw.length !== 32) {
    return {
      valid: false,
      reason: `Expected 32-byte Parano1d owner commitment, got ${raw ? raw.length : 0} bytes.`,
    };
  }

  const bytes = new Uint8Array(raw);
  if (bytes.every((b) => b === 0)) {
    return { valid: false, reason: 'All-zero Parano1d address is forbidden.' };
  }

  const hex =
    '0x' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

  return { valid: true, canonical: lower, bytes, hex };
}

export function isValidParano1dAddress(input: string): boolean {
  return decodeParano1dAddress(input).valid;
}

/**
 * Clean human number formatter for NOID (1 NOID = 1,000,000 uNOID).
 * Formats 0 cleanly as "0", 48.000000 as "48", and trims trailing noise zeroes.
 */
export function formatNoidFromMicronoid(micronoid: bigint | number | string): string {
  const val = typeof micronoid === 'bigint' ? micronoid : BigInt(String(micronoid || '0').replace(/[^0-9-]/g, '') || '0');
  if (val === 0n) return '0';
  const neg = val < 0n;
  const abs = neg ? -val : val;
  const whole = abs / 1_000_000n;
  const frac = (abs % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  const prefix = neg ? '-' : '';
  return frac ? `${prefix}${whole.toString()}.${frac}` : `${prefix}${whole.toString()}`;
}

export function formatCleanNumber(amount: number | string, maxDecimals = 4): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num) || num === 0) return '0';
  const fixed = num.toFixed(maxDecimals);
  return fixed.replace(/\.?0+$/, '');
}

export function shortParano1dAddress(address: string, edge = 6): string {
  const clean = String(address || '').trim();
  if (clean.length <= edge * 2 + 3) return clean;
  return `${clean.slice(0, edge + 2)}...${clean.slice(-edge)}`;
}

export function parseNoidToMicronoid(noidInput: string | number): bigint {
  const raw = String(noidInput ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error('Enter a valid non-negative NOID amount.');
  }
  const [whole, frac = ''] = raw.split('.');
  if (frac.length > 6) {
    throw new Error('NOID supports up to 6 decimal places (1 NOID = 1,000,000 uNOID).');
  }
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0'));
}
