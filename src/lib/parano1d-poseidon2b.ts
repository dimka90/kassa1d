/**
 * Pure TypeScript implementation of Parano1d's Poseidon2b (GF(2^128) binary tower)
 * address derivation, byte-for-byte compatible with the official Parano1d desktop,
 * Android (Paramo1d), and hackathon.parano1d.org (wallet.wasm) wallets.
 *
 * Derivation path:
 *   masterSecret (32 bytes) + index (u32)
 *     -> spendSecret = Poseidon2bSponge(IV=[0,0]).absorb(s0, s1, index, 0x6e6f69642d64657269).finalize()
 *     -> addressBytes = Poseidon2bSponge(IV=capacity_iv("ADDRFIX_")).absorbPair(sp0, sp1).finalizeNoPad()
 *     -> canonical bech32m("o", addressBytes) => "o1..."
 */

import { encodeParano1dAddress } from './parano1d-bech32.ts';

const F_ROUNDS = 8;
const P_ROUNDS = 58;
const N_ROUNDS = F_ROUNDS + P_ROUNDS;

// Precomputed GF(2^8) multiplication table mod AES polynomial 0x11B
const GF256_MUL: Uint8Array = (() => {
  const table = new Uint8Array(256 * 256);
  for (let a = 0; a < 256; a++) {
    for (let b = 0; b < 256; b++) {
      let p = 0;
      let aa = a;
      let bb = b;
      for (let i = 0; i < 8; i++) {
        if ((bb & 1) !== 0) p ^= aa;
        const hi = aa & 0x80;
        aa = (aa << 1) & 0xff;
        if (hi !== 0) aa ^= 0x1b;
        bb >>= 1;
      }
      table[(a << 8) | b] = p;
    }
  }
  return table;
})();

function mul8(a: number, b: number): number {
  return GF256_MUL[(a << 8) | b];
}

function mul16(a: number, b: number): number {
  const a0 = a & 0xff;
  const a1 = (a >>> 8) & 0xff;
  const b0 = b & 0xff;
  const b1 = (b >>> 8) & 0xff;
  const v0 = mul8(a0, b0);
  const v1 = mul8(a1, b1);
  const vSum = mul8(a0 ^ a1, b0 ^ b1);
  const cLo = v0 ^ mul8(v1, 0x20);
  const cHi = v0 ^ vSum;
  return (cHi << 8) | cLo;
}

function mul32(a: number, b: number): number {
  const a0 = a & 0xffff;
  const a1 = (a >>> 16) & 0xffff;
  const b0 = b & 0xffff;
  const b1 = (b >>> 16) & 0xffff;
  const v0 = mul16(a0, b0);
  const v1 = mul16(a1, b1);
  const vSum = mul16(a0 ^ a1, b0 ^ b1);
  const cLo = v0 ^ mul16(v1, 0x2000);
  const cHi = v0 ^ vSum;
  return ((cHi << 16) | cLo) >>> 0;
}

const MASK32 = 0xffffffffn;
const MASK64 = 0xffffffffffffffffn;

function mul64(a: bigint, b: bigint): bigint {
  const a0 = Number(a & MASK32);
  const a1 = Number((a >> 32n) & MASK32);
  const b0 = Number(b & MASK32);
  const b1 = Number((b >> 32n) & MASK32);
  const v0 = mul32(a0, b0);
  const v1 = mul32(a1, b1);
  const vSum = mul32((a0 ^ a1) >>> 0, (b0 ^ b1) >>> 0);
  const cLo = (v0 ^ mul32(v1, 0x20000000)) >>> 0;
  const cHi = (v0 ^ vSum) >>> 0;
  return (BigInt(cHi) << 32n) | BigInt(cLo);
}

const TAU_64 = 0x2000000000000000n;

function mul128(a: bigint, b: bigint): bigint {
  const a0 = a & MASK64;
  const a1 = (a >> 64n) & MASK64;
  const b0 = b & MASK64;
  const b1 = (b >> 64n) & MASK64;
  const v0 = mul64(a0, b0);
  const v1 = mul64(a1, b1);
  const vSum = mul64(a0 ^ a1, b0 ^ b1);
  const cLo = v0 ^ mul64(v1, TAU_64);
  const cHi = v0 ^ vSum;
  return (cHi << 64n) | cLo;
}

function sboxX7(x: bigint): bigint {
  const x2 = mul128(x, x);
  const x4 = mul128(x2, x2);
  const x3 = mul128(x2, x);
  return mul128(x4, x3);
}

const ROUND_CONSTANTS: readonly (readonly bigint[])[] = [
  [0n, 1n, 0n, 3n, 7n, 7n, 6n, 6n, 2n, 1n, 7n, 2n, 2n, 3n, 3n, 2n, 6n, 5n, 7n, 5n, 0n, 2n, 2n, 3n, 1n, 5n, 2n, 6n, 1n, 4n, 1n, 0n, 3n, 7n, 2n, 0n, 1n, 2n, 4n, 1n, 0n, 0n, 2n, 5n, 7n, 2n, 0n, 4n, 1n, 5n, 5n, 1n, 2n, 7n, 3n, 1n, 0n, 1n, 3n, 7n, 1n, 6n, 1n, 6n, 6n, 2n],
  [3n, 3n, 0n, 6n, 7n, 1n, 1n, 2n, 7n, 3n, 7n, 5n, 7n, 1n, 7n, 3n, 6n, 1n, 7n, 5n, 5n, 5n, 7n, 1n, 6n, 5n, 1n, 2n, 6n, 3n, 5n, 4n, 4n, 6n, 3n, 2n, 3n, 0n, 4n, 1n, 0n, 6n, 1n, 7n, 6n, 7n, 1n, 6n, 4n, 1n, 4n, 0n, 4n, 3n, 4n, 0n, 3n, 0n, 0n, 7n, 3n, 2n, 3n, 5n, 0n, 2n],
  [6n, 0n, 5n, 3n, 2n, 5n, 6n, 5n, 6n, 7n, 2n, 7n, 6n, 4n, 1n, 0n, 6n, 3n, 2n, 6n, 2n, 1n, 5n, 3n, 1n, 7n, 7n, 6n, 7n, 1n, 1n, 4n, 4n, 4n, 6n, 2n, 5n, 4n, 0n, 3n, 1n, 4n, 1n, 6n, 1n, 6n, 7n, 7n, 6n, 2n, 7n, 3n, 3n, 3n, 0n, 2n, 6n, 4n, 0n, 0n, 0n, 3n, 1n, 4n, 1n, 5n],
  [7n, 1n, 1n, 5n, 1n, 2n, 2n, 7n, 5n, 0n, 5n, 5n, 1n, 4n, 6n, 5n, 2n, 4n, 0n, 1n, 0n, 4n, 6n, 4n, 3n, 7n, 3n, 2n, 4n, 0n, 1n, 6n, 3n, 3n, 2n, 6n, 3n, 4n, 6n, 3n, 2n, 3n, 5n, 1n, 1n, 2n, 4n, 5n, 5n, 6n, 0n, 5n, 5n, 6n, 4n, 1n, 2n, 1n, 5n, 7n, 1n, 3n, 1n, 2n, 2n, 2n],
];

const MDS_FULL: readonly (readonly bigint[])[] = [
  [0x5n, 0x7n, 0x1n, 0x3n],
  [0x4n, 0x6n, 0x1n, 0x1n],
  [0x1n, 0x3n, 0x5n, 0x7n],
  [0x1n, 0x1n, 0x4n, 0x6n],
];

const MDS_PARTIAL: readonly (readonly bigint[])[] = [
  [0x20n, 0x1n, 0x1n, 0x1n],
  [0x1n, 0x2000n, 0x1n, 0x1n],
  [0x1n, 0x1n, 0x200n, 0x1n],
  [0x1n, 0x1n, 0x1n, 0x800n],
];

function applyMds(state: [bigint, bigint, bigint, bigint], matrix: readonly (readonly bigint[])[]) {
  const s0 = state[0];
  const s1 = state[1];
  const s2 = state[2];
  const s3 = state[3];
  const inp = [s0, s1, s2, s3];
  for (let i = 0; i < 4; i++) {
    let acc = 0n;
    const row = matrix[i];
    for (let j = 0; j < 4; j++) {
      const c = row[j];
      acc ^= c === 1n ? inp[j] : mul128(c, inp[j]);
    }
    state[i] = acc;
  }
}

function permuteMut(state: [bigint, bigint, bigint, bigint]) {
  applyMds(state, MDS_FULL);
  for (let r = 0; r < N_ROUNDS; r++) {
    if (r < F_ROUNDS / 2 || r >= F_ROUNDS / 2 + P_ROUNDS) {
      for (let i = 0; i < 4; i++) {
        state[i] = sboxX7(state[i] ^ ROUND_CONSTANTS[i][r]);
      }
      applyMds(state, MDS_FULL);
    } else {
      state[0] = sboxX7(state[0] ^ ROUND_CONSTANTS[0][r]);
      applyMds(state, MDS_PARTIAL);
    }
  }
}

function bytesToU128LE(bytes: Uint8Array, offset: number): bigint {
  let out = 0n;
  for (let i = 15; i >= 0; i--) {
    out = (out << 8n) | BigInt(bytes[offset + i]);
  }
  return out;
}

function u128ToBytesLE(val: bigint, out: Uint8Array, offset: number) {
  let v = val;
  for (let i = 0; i < 16; i++) {
    out[offset + i] = Number(v & 0xffn);
    v >>= 8n;
  }
}

class Poseidon2bSponge {
  private state: [bigint, bigint, bigint, bigint];
  private buffer = new Uint8Array(32);
  private filled = 0;

  constructor(ivHi: bigint, ivLo: bigint) {
    this.state = [0n, 0n, ivHi, ivLo];
  }

  update(data: Uint8Array) {
    let pos = 0;
    if (this.filled !== 0) {
      const take = Math.min(data.length, 32 - this.filled);
      this.buffer.set(data.subarray(0, take), this.filled);
      pos += take;
      this.filled += take;
      if (this.filled === 32) {
        this.permuteBuffer();
        this.filled = 0;
      }
    }
    while (pos + 32 <= data.length) {
      this.buffer.set(data.subarray(pos, pos + 32), 0);
      this.permuteBuffer();
      pos += 32;
    }
    if (pos < data.length) {
      const rem = data.subarray(pos);
      this.buffer.set(rem, 0);
      this.filled = rem.length;
    }
  }

  absorbField(val: bigint) {
    const tmp = new Uint8Array(16);
    u128ToBytesLE(val, tmp, 0);
    this.update(tmp);
  }

  absorbPair(a: bigint, b: bigint) {
    const tmp = new Uint8Array(32);
    u128ToBytesLE(a, tmp, 0);
    u128ToBytesLE(b, tmp, 16);
    this.update(tmp);
  }

  private permuteBuffer() {
    this.state[0] ^= bytesToU128LE(this.buffer, 0);
    this.state[1] ^= bytesToU128LE(this.buffer, 16);
    permuteMut(this.state);
  }

  private squeeze32(): Uint8Array {
    const out = new Uint8Array(32);
    u128ToBytesLE(this.state[0], out, 0);
    u128ToBytesLE(this.state[1], out, 16);
    return out;
  }

  finalize(): Uint8Array {
    this.buffer.fill(0, this.filled);
    this.buffer[this.filled] |= 0x80;
    this.buffer[31] |= 0x01;
    this.permuteBuffer();
    this.filled = 0;
    return this.squeeze32();
  }

  finalizeNoPad(): Uint8Array {
    if (this.filled !== 0) {
      throw new Error('finalizeNoPad requires an aligned 32-byte absorb block.');
    }
    return this.squeeze32();
  }
}

function capacityIv(asciiTag8: string): [bigint, bigint] {
  if (asciiTag8.length !== 8) throw new Error('Domain tag must be exactly 8 ASCII characters.');
  let label = 0n;
  for (let i = 0; i < 8; i++) {
    label = (label << 8n) | BigInt(asciiTag8.charCodeAt(i));
  }
  return [label << 64n, label];
}

const NOID_DERI_DOMAIN = 0x6e6f69642d64657269n;
const [ADDRFIX_IV_HI, ADDRFIX_IV_LO] = capacityIv('ADDRFIX_');

export function parseMasterSecretHex(hex: string): Uint8Array {
  const clean = String(hex).replace(/\s/g, '').toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    throw new Error('Master secret must be exactly 64 hexadecimal characters (32 bytes).');
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function deriveSpendSecretFromMaster(masterSecret: Uint8Array, index = 0): Uint8Array {
  if (masterSecret.length !== 32) throw new Error('Master secret must be 32 bytes.');
  if (!Number.isInteger(index) || index < 0 || index > 0xffffffff) {
    throw new Error('Derivation index must be a non-negative 32-bit integer.');
  }
  const sponge = new Poseidon2bSponge(0n, 0n);
  sponge.absorbField(bytesToU128LE(masterSecret, 0));
  sponge.absorbField(bytesToU128LE(masterSecret, 16));
  sponge.absorbField(BigInt(index));
  sponge.absorbField(NOID_DERI_DOMAIN);
  return sponge.finalize();
}

export function deriveAddressBytesFromSpendSecret(spendSecret: Uint8Array): Uint8Array {
  if (spendSecret.length !== 32) throw new Error('Spend secret must be 32 bytes.');
  const sponge = new Poseidon2bSponge(ADDRFIX_IV_HI, ADDRFIX_IV_LO);
  sponge.absorbPair(bytesToU128LE(spendSecret, 0), bytesToU128LE(spendSecret, 16));
  return sponge.finalizeNoPad();
}

/**
 * Derives a genuine, consensus-compatible Parano1d Mainnet bech32m `o1...` address
 * from a 32-byte (64-hex-char) Parano1d master secret and derivation index (default 0 = Main).
 */
export function deriveParano1dAddressFromMasterSecret(
  masterSecretOrHex: Uint8Array | string,
  index = 0
): string {
  const master =
    typeof masterSecretOrHex === 'string'
      ? parseMasterSecretHex(masterSecretOrHex)
      : masterSecretOrHex;
  const spendSecret = deriveSpendSecretFromMaster(master, index);
  const addressBytes = deriveAddressBytesFromSpendSecret(spendSecret);
  spendSecret.fill(0);
  return encodeParano1dAddress(addressBytes);
}
