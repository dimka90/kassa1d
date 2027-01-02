/**
 * Dedicated Kassa1d Parano1d Mainnet Payout Dispatcher.
 *
 * Uses the local `parano1d --mode node` wallet daemon (loopback RPC `127.0.0.1:9601`)
 * via `parano1d-cli --json` so Kassa1d can whitelist ONE dedicated app payout address
 * on SafeTrade and automatically forward NOID on Parano1d Mainnet to any user or merchant.
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { isValidParano1dAddress } from './parano1d-bech32.ts';

const execFileAsync = promisify(execFile);

export const PARANO1D_FORWARD_FEE_BUFFER = 0.02; // Keeps ~0.02 NOID margin for Mainnet auto-fee

export function getConfiguredPayoutWalletAddress(): string | null {
  const addr = process.env.KASSA1D_PAYOUT_WALLET_ADDRESS?.trim().toLowerCase() || '';
  return isValidParano1dAddress(addr) ? addr : null;
}

function getCliBin(): string | null {
  const candidate =
    process.env.PARANO1D_CLI_BIN?.trim() || '/home/dimka/tools/parano1d/parano1d-cli';
  return fs.existsSync(candidate) ? candidate : null;
}

function getRpcUrl(): string {
  return process.env.PARANO1D_RPC_URL?.trim() || 'http://127.0.0.1:9601';
}

export function isPayoutDispatcherAvailable(): boolean {
  return Boolean(getConfiguredPayoutWalletAddress() && getCliBin());
}

export interface PayoutBalanceInfo {
  balanceNoid: number;
  spendableNoid: number;
  pendingIncomingNoid: number;
  utxoCount: number;
}

export async function getPayoutWalletBalance(): Promise<PayoutBalanceInfo> {
  const bin = getCliBin();
  if (!bin) throw new Error('parano1d-cli binary is not available on this host.');
  const { stdout } = await execFileAsync(bin, ['--rpc', getRpcUrl(), '--json', 'balance'], {
    timeout: 15_000,
  });
  const parsed = JSON.parse(stdout) as {
    balance_noid?: number;
    spendable_noid?: number;
    pending_incoming_micronoid?: number;
    utxo_count?: number;
  };
  return {
    balanceNoid: Number(parsed.balance_noid || 0),
    spendableNoid: Number(parsed.spendable_noid || 0),
    pendingIncomingNoid: Number(parsed.pending_incoming_micronoid || 0) / 1_000_000,
    utxoCount: Number(parsed.utxo_count || 0),
  };
}

export async function getPayoutNodeStatus(): Promise<{ height: number; activeSlots: number }> {
  const bin = getCliBin();
  if (!bin) throw new Error('parano1d-cli binary is not available on this host.');
  const { stdout } = await execFileAsync(bin, ['--rpc', getRpcUrl(), '--json', 'status'], {
    timeout: 15_000,
  });
  const parsed = JSON.parse(stdout) as { height?: number; active_slot_count?: number };
  return {
    height: Number(parsed.height || 0),
    activeSlots: Number(parsed.active_slot_count || 0),
  };
}

export async function sendNoidFromPayoutWallet(params: {
  toAddress: string;
  amountNoid: number;
}): Promise<{ txHash: string; amountNoid: number }> {
  const to = params.toAddress.trim().toLowerCase();
  if (!isValidParano1dAddress(to)) {
    throw new Error('Recipient must be a valid canonical Parano1d o1... address.');
  }

  const bin = getCliBin();
  if (!bin) throw new Error('parano1d-cli binary is not available on this host.');

  const cleanAmount = Math.floor(params.amountNoid * 1_000_000) / 1_000_000;
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Forward amount must be greater than zero.');
  }

  const amountStr = cleanAmount.toFixed(6).replace(/\.?0+$/, '');
  const { stdout, stderr } = await execFileAsync(
    bin,
    ['--rpc', getRpcUrl(), '--rpc-timeout', '90', '--json', 'send', to, amountStr],
    { timeout: 100_000 }
  );

  let txHash = '';
  try {
    const parsed = JSON.parse(stdout) as Record<string, unknown>;
    const candidate =
      parsed.tx_hash || parsed.txid || parsed.hash || parsed.txHash || parsed.id || '';
    if (typeof candidate === 'string' && /^[a-f0-9]{64}$/i.test(candidate.trim())) {
      txHash = candidate.trim().toLowerCase();
    }
  } catch {
    // Fall through to regex extraction
  }

  if (!txHash) {
    const match = `${stdout}\n${stderr}`.match(/\b[a-f0-9]{64}\b/i);
    if (match) txHash = match[0].toLowerCase();
  }

  if (!txHash) {
    throw new Error(`parano1d-cli send completed without returning a tx hash: ${stdout.slice(0, 200)}`);
  }

  return { txHash, amountNoid: cleanAmount };
}
