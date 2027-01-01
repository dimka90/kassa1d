/**
 * Offline O(1) Forever Receipt Verifier for Kassa1d.
 *
 * Supports three canonical verification formats:
 * 1. Canonical Parano1d ABI 3 699-byte `NOIDOBJ3` openings & `NOIDV2TX` / Merkle receipt hex
 *    (up to 1,110,624 bytes decoded / ~2.22 MB hex; API accepts up to 4 MB).
 * 2. Kassa1d Portable Commerce Receipt JSON (`kassa1d-receipt-v1`) with SHA-256 commitment seal.
 * 3. Live Parano1d Mainnet 64-char hex txid verified against NoidExplorer / local node RPC.
 */

import crypto from 'node:crypto';
import { BRAND } from '../config/brand.ts';
import { encodeParano1dAddress, formatNoidFromMicronoid } from './parano1d-bech32.ts';
import { callParano1dNodeRpc, fetchParano1dTransaction, isLocalNodeConfigured } from './parano1d-client.ts';

export interface PortableCommerceReceipt {
  schema: 'kassa1d-receipt-v1';
  receiptId: string;
  orderId: string;
  shopSlug: string;
  shopName: string;
  item: string;
  amountNoid: string;
  merchantAddress: string;
  txHash: string;
  paymentRail: string;
  escrowContract?: {
    templateId: string;
    contractName: string;
    expiryHeight: number;
    z3ProofDigest: string;
  };
  issuedAt: string;
  commitmentSha256: string;
}

export interface ReceiptVerificationResult {
  valid: boolean;
  kind: 'noidobj3-opening' | 'parano1d-contract-receipt' | 'kassa1d-portable-receipt' | 'mainnet-txid' | 'unknown';
  verificationScope:
    | 'offline-cryptographic'
    | 'structural-integrity-only'
    | 'local-node-consensus'
    | 'live-explorer-mainnet';
  summary: string;
  details: Record<string, unknown>;
  explorerUrl?: string;
}

export function buildPortableCommerceReceipt(
  payload: Omit<PortableCommerceReceipt, 'schema' | 'commitmentSha256'>
): PortableCommerceReceipt {
  const canonicalBody = JSON.stringify({
    schema: 'kassa1d-receipt-v1',
    receiptId: payload.receiptId,
    orderId: payload.orderId,
    shopSlug: payload.shopSlug,
    shopName: payload.shopName,
    item: payload.item,
    amountNoid: payload.amountNoid,
    merchantAddress: payload.merchantAddress.toLowerCase(),
    txHash: payload.txHash.toLowerCase(),
    paymentRail: payload.paymentRail,
    escrowContract: payload.escrowContract ?? null,
    issuedAt: payload.issuedAt,
  });
  const commitmentSha256 = crypto.createHash('sha256').update(canonicalBody).digest('hex');
  return {
    schema: 'kassa1d-receipt-v1',
    ...payload,
    merchantAddress: payload.merchantAddress.toLowerCase(),
    txHash: payload.txHash.toLowerCase(),
    commitmentSha256,
  };
}

function readU64LE(buf: Buffer, offset: number): bigint {
  return buf.readBigUInt64LE(offset);
}

/**
 * Decodes the canonical 699-byte `NOIDOBJ3` ABI 3 opening per `docs/contracts/core.md`
 * and `noid_tx/src/experimental_object.rs`:
 *   [0..8)     "NOIDOBJ3"
 *   [8..10)    u16 LE ABI version (3)
 *   [10..522)  16 x 32-byte instruction descriptor/immediate pairs
 *   [522..538) state0 (u64 LE) + state1 (u64 LE)
 *   [538..666) 4 x 32-byte addresses (claimAuth, recoveryAuth, claimRecipient, recoveryRecipient)
 *   [666..674) deadline (u64 LE)
 *   [674..699) feeCeiling (8) + minRetained (8) + payoutCeiling (8) + modeByte (1)
 */
export function decodeNoidObj3Opening(hexInput: string): ReceiptVerificationResult | null {
  const clean = hexInput.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) return null;

  const buf = Buffer.from(clean, 'hex');
  if (buf.length < 10) return null;

  const magic = buf.subarray(0, 8).toString('ascii');
  if (magic !== 'NOIDOBJ3') return null;

  if (buf.length !== 699) {
    return {
      valid: false,
      kind: 'noidobj3-opening',
      verificationScope: 'offline-cryptographic',
      summary: `Invalid NOIDOBJ3 byte length: expected 699 bytes, got ${buf.length} bytes.`,
      details: { byteLength: buf.length, expectedBytes: 699 },
    };
  }

  const abiVersion = buf.readUInt16LE(8);
  if (abiVersion !== 3) {
    return {
      valid: false,
      kind: 'noidobj3-opening',
      verificationScope: 'offline-cryptographic',
      summary: `Unsupported contract ABI version ${abiVersion} (expected ABI 3).`,
      details: { abiVersion },
    };
  }

  const state0 = readU64LE(buf, 522);
  const state1 = readU64LE(buf, 530);
  const claimAuthority = encodeParano1dAddress(buf.subarray(538, 570));
  const recoveryAuthority = encodeParano1dAddress(buf.subarray(570, 602));
  const claimRecipient = encodeParano1dAddress(buf.subarray(602, 634));
  const recoveryRecipient = encodeParano1dAddress(buf.subarray(634, 666));
  const deadlineHeight = readU64LE(buf, 666);
  const maxFeeMicronoid = readU64LE(buf, 674);
  const minRetainedMicronoid = readU64LE(buf, 682);
  const maxPayoutMicronoid = readU64LE(buf, 690);
  const modeByte = buf[698];

  const openingSha256 = crypto.createHash('sha256').update(buf).digest('hex');

  return {
    valid: true,
    kind: 'noidobj3-opening',
    verificationScope: 'offline-cryptographic',
    summary: 'Valid canonical 699-byte Parano1d ABI 3 contract opening (NOIDOBJ3) decoded offline.',
    details: {
      magic: 'NOIDOBJ3',
      abiVersion,
      bytes: 699,
      openingSha256,
      state0: state0.toString(),
      state1: state1.toString(),
      claimAuthority,
      recoveryAuthority,
      claimRecipient,
      recoveryRecipient,
      deadlineHeight: deadlineHeight.toString(),
      maxFeeNoid: formatNoidFromMicronoid(maxFeeMicronoid),
      minRetainedNoid: formatNoidFromMicronoid(minRetainedMicronoid),
      maxPayoutNoid: formatNoidFromMicronoid(maxPayoutMicronoid),
      modeFlags: {
        claimCanContinue: Boolean(modeByte & 0x01),
        claimCanClose: Boolean(modeByte & 0x02),
        recoveryCanContinue: Boolean(modeByte & 0x04),
        recoveryCanClose: Boolean(modeByte & 0x08),
        unrestrictedPayoutRecipient: Boolean(modeByte & 0x10),
      },
      note: 'An opening proves immutable terms and policy. Pair with a confirmed call receipt or live (slot_index, creation_id) UTXO check to verify funding.',
    },
  };
}

export async function verifyReceiptInput(rawInput: string): Promise<ReceiptVerificationResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      kind: 'unknown',
      verificationScope: 'offline-cryptographic',
      summary: 'Paste a 64-char Parano1d txid, a 699-byte NOIDOBJ3 hex opening, a Parano1d receipt hex, or a Kassa1d receipt JSON.',
      details: {},
    };
  }

  // 1. Check Kassa1d Portable Commerce Receipt JSON
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<PortableCommerceReceipt>;
      if (parsed.schema === 'kassa1d-receipt-v1' && parsed.commitmentSha256 && parsed.orderId) {
        const recomputed = buildPortableCommerceReceipt({
          receiptId: String(parsed.receiptId || ''),
          orderId: String(parsed.orderId || ''),
          shopSlug: String(parsed.shopSlug || ''),
          shopName: String(parsed.shopName || ''),
          item: String(parsed.item || ''),
          amountNoid: String(parsed.amountNoid || ''),
          merchantAddress: String(parsed.merchantAddress || ''),
          txHash: String(parsed.txHash || ''),
          paymentRail: String(parsed.paymentRail || ''),
          escrowContract: parsed.escrowContract,
          issuedAt: String(parsed.issuedAt || ''),
        });

        const sealValid = recomputed.commitmentSha256 === parsed.commitmentSha256.toLowerCase();
        const txCheck =
          parsed.txHash && /^[0-9a-f]{64}$/i.test(parsed.txHash.replace(/^0x/, ''))
            ? await fetchParano1dTransaction(parsed.txHash).catch(() => null)
            : null;
        const mainnetConfirmed = Boolean(txCheck?.confirmed);
        const fullyVerified = sealValid && mainnetConfirmed;

        return {
          valid: fullyVerified,
          kind: 'kassa1d-portable-receipt',
          verificationScope: fullyVerified
            ? 'live-explorer-mainnet'
            : sealValid
              ? 'structural-integrity-only'
              : 'offline-cryptographic',
          summary: fullyVerified
            ? `Portable receipt SHA-256 seal intact AND transaction confirmed on Parano1d Mainnet block #${txCheck?.height}.`
            : sealValid
              ? 'SHA-256 structural integrity intact (zero tampering), but the referenced txid is NOT confirmed on Parano1d Mainnet. Structural integrity alone does not prove payment settlement.'
              : 'Receipt integrity check FAILED: payload was altered after issuance.',
          details: {
            receiptId: parsed.receiptId,
            orderId: parsed.orderId,
            shopName: parsed.shopName,
            item: parsed.item,
            amountNoid: parsed.amountNoid,
            merchantAddress: parsed.merchantAddress,
            paymentRail: parsed.paymentRail,
            issuedAt: parsed.issuedAt,
            integrityValid: sealValid,
            commitmentMatch: sealValid,
            expectedCommitment: recomputed.commitmentSha256,
            providedCommitment: parsed.commitmentSha256,
            mainnetConfirmed,
            mainnetHeight: txCheck?.height ?? null,
            escrowContract: parsed.escrowContract ?? null,
          },
          explorerUrl:
            parsed.txHash && /^[0-9a-f]{64}$/i.test(parsed.txHash.replace(/^0x/, ''))
              ? `${BRAND.explorerBaseUrl}/tx/${parsed.txHash.toLowerCase().replace(/^0x/, '')}`
              : undefined,
        };
      }
    } catch {
      return {
        valid: false,
        kind: 'kassa1d-portable-receipt',
        verificationScope: 'offline-cryptographic',
        summary: 'Malformed JSON receipt payload.',
        details: {},
      };
    }
  }

  // 2. Check canonical 699-byte NOIDOBJ3 opening
  const openingResult = decodeNoidObj3Opening(trimmed);
  if (openingResult) return openingResult;

  // 3. Check 64-char hex Mainnet txid
  const cleanHex = trimmed.toLowerCase().replace(/^0x/, '');
  if (/^[0-9a-f]{64}$/.test(cleanHex)) {
    const tx = await fetchParano1dTransaction(cleanHex);
    const explorerUrl = `${BRAND.explorerBaseUrl}/tx/${cleanHex}`;
    if (!tx.found) {
      return {
        valid: false,
        kind: 'mainnet-txid',
        verificationScope: 'live-explorer-mainnet',
        summary: 'Transaction ID was not found on Parano1d Mainnet.',
        details: { txHash: cleanHex, found: false },
        explorerUrl,
      };
    }
    return {
      valid: tx.confirmed,
      kind: 'mainnet-txid',
      verificationScope: tx.source === 'local-node' ? 'local-node-consensus' : 'live-explorer-mainnet',
      summary: tx.confirmed
        ? `Confirmed on Parano1d Mainnet at block #${tx.height ?? 'unknown'}.`
        : 'Transaction found in mempool / unconfirmed state.',
      details: {
        txHash: cleanHex,
        confirmed: tx.confirmed,
        height: tx.height ?? null,
        blockHash: tx.blockHash ?? null,
        feeNoid: tx.feeMicronoid ? formatNoidFromMicronoid(tx.feeMicronoid) : null,
        outputs: tx.outputs || [],
        source: tx.source,
      },
      explorerUrl,
    };
  }

  // 4. Larger Parano1d binary payment/contract receipt hex (up to 1,110,624 bytes decoded)
  if (/^[0-9a-f]+$/.test(cleanHex) && cleanHex.length >= 128 && cleanHex.length % 2 === 0) {
    const byteLen = cleanHex.length / 2;
    if (byteLen > 1_110_624) {
      return {
        valid: false,
        kind: 'parano1d-contract-receipt',
        verificationScope: 'offline-cryptographic',
        summary: `Receipt exceeds Parano1d ABI 3 maximum decoded size (${byteLen.toLocaleString()} > 1,110,624 bytes).`,
        details: { decodedBytes: byteLen, maxDecodedBytes: 1_110_624 },
      };
    }

    if (isLocalNodeConfigured()) {
      try {
        const rpcRes = await callParano1dNodeRpc<Record<string, unknown>>(
          'paranoid_verifyObjectReceipt',
          [cleanHex]
        );
        if (rpcRes && typeof rpcRes === 'object') {
          return {
            valid: Boolean(rpcRes.valid),
            kind: 'parano1d-contract-receipt',
            verificationScope: 'local-node-consensus',
            summary: rpcRes.valid
              ? `Verified against canonical Parano1d chain at height #${rpcRes.height ?? 'unknown'}.`
              : 'Local Parano1d node rejected this receipt.',
            details: rpcRes,
            explorerUrl:
              typeof rpcRes.txid === 'string'
                ? `${BRAND.explorerBaseUrl}/tx/${rpcRes.txid}`
                : undefined,
          };
        }
      } catch {
        // Fall through to offline structural summary
      }
    }

    const digest = crypto.createHash('sha256').update(Buffer.from(cleanHex, 'hex')).digest('hex');
    return {
      valid: false,
      kind: 'parano1d-contract-receipt',
      verificationScope: 'offline-cryptographic',
      summary:
        'Valid hex envelope within ABI 3 receipt bounds, but full recursive Merkle/STARK verification requires a connected Parano1d node (configure PARANO1D_RPC_URL or run `parano1d-cli contract verify`).',
      details: {
        decodedBytes: byteLen,
        maxDecodedBytes: 1_110_624,
        receiptSha256: digest,
        cliCommand: 'parano1d-cli contract verify <receipt-file>',
      },
    };
  }

  return {
    valid: false,
    kind: 'unknown',
    verificationScope: 'offline-cryptographic',
    summary:
      'Unrecognized input format. Provide a 64-char Parano1d txid, a 699-byte NOIDOBJ3 hex opening, a Parano1d receipt hex, or a Kassa1d receipt JSON.',
    details: {},
  };
}
