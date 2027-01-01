/**
 * Kassa1d Parano1d ChainAdapter implementation.
 * Connects storefront validation, native Paramo1d QR generation, live NoidExplorer
 * balance queries, and fail-closed on-chain transaction verification.
 */

import { BRAND } from '../config/brand.ts';
import {
  formatNoidFromMicronoid,
  isValidParano1dAddress,
  parseNoidToMicronoid,
} from './parano1d-bech32.ts';
import { fetchAddressSnapshot, fetchParano1dTransaction } from './parano1d-client.ts';

export interface ChainBalance {
  symbol: string;
  formatted: string;
  numeric: number;
}

export interface VerifyTxParams {
  txHash: string;
  expectedRecipient?: string;
  expectedAmount?: number;
  expectedAsset?: string;
}

export interface ChainTxVerification {
  verified: boolean;
  txHash: string;
  explorerUrl: string;
  reason?: string;
  payer?: string;
  recipient?: string;
  amountFormatted?: string;
  height?: number;
  proofPayload?: Record<string, unknown>;
}

export interface ChainAdapter {
  readonly id: string;
  readonly name: string;
  readonly nativeAsset: string;
  readonly defaultAsset: string;
  readonly explorerName: string;

  validateAddress(address: string): boolean;
  shortAddress(address: string, head?: number, tail?: number): string;
  explorerTxUrl(txHash: string): string;
  explorerAccountUrl(address: string): string;
  buildPaymentUri(params: {
    recipient: string;
    amount?: number;
    asset?: string;
    memo?: string;
  }): string;
  fetchBalances(address: string): Promise<ChainBalance[]>;
  verifyTransaction(params: VerifyTxParams): Promise<ChainTxVerification>;
}

export const parano1dChainAdapter: ChainAdapter = {
  id: 'parano1d',
  name: BRAND.chainName,
  nativeAsset: 'NOID',
  defaultAsset: 'NOID',
  explorerName: BRAND.explorerName,

  validateAddress(address: string) {
    return isValidParano1dAddress(address);
  },

  shortAddress(address: string, head = 8, tail = 6) {
    const clean = address.trim();
    if (clean.length <= head + tail + 3) return clean;
    return `${clean.slice(0, head)}…${clean.slice(-tail)}`;
  },

  explorerTxUrl(txHash: string) {
    const clean = txHash.trim().toLowerCase().replace(/^0x/, '');
    return `${BRAND.explorerBaseUrl}/tx/${encodeURIComponent(clean)}`;
  },

  explorerAccountUrl(address: string) {
    const clean = address.trim().toLowerCase();
    return `${BRAND.explorerBaseUrl}/address/${encodeURIComponent(clean)}`;
  },

  /**
   * Paramo1d Android wallet QR scanner (`ignotusnemo/paramo1d/src/qr.rs`) strictly requires
   * the raw canonical bech32m `o1...` address and rejects URI prefixes or query strings.
   */
  buildPaymentUri({ recipient }) {
    return recipient.trim().toLowerCase();
  },

  async fetchBalances(address: string): Promise<ChainBalance[]> {
    const snap = await fetchAddressSnapshot(address);
    const numeric = Number(BigInt(snap.balanceMicronoid)) / 1_000_000;
    return [
      {
        symbol: 'NOID',
        formatted: snap.balanceNoid,
        numeric,
      },
    ];
  },

  async verifyTransaction({
    txHash,
    expectedRecipient,
    expectedAmount,
    expectedAsset,
  }: VerifyTxParams): Promise<ChainTxVerification> {
    const clean = txHash.trim().toLowerCase().replace(/^0x/, '');
    const explorerUrl = this.explorerTxUrl(clean);

    if (expectedAsset && expectedAsset.trim().toUpperCase() !== 'NOID') {
      return {
        verified: false,
        txHash: clean,
        explorerUrl,
        reason: `Unsupported settlement asset "${expectedAsset}". Direct Parano1d verification currently supports native NOID only.`,
      };
    }

    if (!/^[0-9a-f]{64}$/.test(clean)) {
      return {
        verified: false,
        txHash: clean,
        explorerUrl,
        reason: 'Transaction hash must be a 64-character hexadecimal Parano1d txid.',
      };
    }

    const tx = await fetchParano1dTransaction(clean);
    if (!tx.found) {
      return {
        verified: false,
        txHash: clean,
        explorerUrl,
        reason: 'Transaction was not found on Parano1d Mainnet via NoidExplorer.',
      };
    }

    if (!tx.confirmed) {
      return {
        verified: false,
        txHash: clean,
        explorerUrl,
        reason: 'Transaction is not yet confirmed in a canonical Parano1d block.',
      };
    }

    // Strict fail-closed recipient & amount match whenever outputs are returned by explorer
    if (expectedRecipient) {
      const target = expectedRecipient.trim().toLowerCase();
      const outputs = tx.outputs || [];
      if (outputs.length === 0) {
        return {
          verified: false,
          txHash: clean,
          explorerUrl,
          reason:
            'Confirmed block body outputs were pruned or unavailable. Submit the portable O(1) Merkle/Pruv receipt in /verify for offline verification.',
        };
      }

      const expectedMicro =
        expectedAmount && expectedAmount > 0 ? parseNoidToMicronoid(expectedAmount) : 0n;

      const matched = outputs
        .filter((o) => o.owner === target)
        .reduce((acc, o) => acc + BigInt(o.amountMicronoid || '0'), 0n);

      if (matched <= 0n || matched < expectedMicro) {
        return {
          verified: false,
          txHash: clean,
          explorerUrl,
          reason: `Output to ${this.shortAddress(target)} (${formatNoidFromMicronoid(matched)} NOID) did not meet expected ${expectedAmount ?? 0} NOID.`,
        };
      }

      return {
        verified: true,
        txHash: clean,
        explorerUrl,
        recipient: target,
        amountFormatted: `${formatNoidFromMicronoid(matched)} NOID`,
        height: tx.height,
        proofPayload: {
          source: tx.source,
          height: tx.height,
          blockHash: tx.blockHash,
        },
      };
    }

    return {
      verified: true,
      txHash: clean,
      explorerUrl,
      height: tx.height,
      proofPayload: {
        source: tx.source,
        height: tx.height,
        blockHash: tx.blockHash,
      },
    };
  },
};

export function getActiveChainAdapter(): ChainAdapter {
  return parano1dChainAdapter;
}
