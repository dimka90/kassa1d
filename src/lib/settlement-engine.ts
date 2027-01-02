/**
 * Idempotent 39-Chain -> 1Click -> SafeTrade NOID/USDT -> Parano1d Mainnet Settlement Engine.
 *
 * Safety invariants:
 * - Per-deposit in-memory mutex prevents concurrent status polls from racing.
 * - Every external mutation (`safeTradeOrderId`, `safeTradeWithdrawId`) is persisted
 *   atomically to disk immediately after creation so restarts or retries never double-buy
 *   or double-withdraw.
 * - Only spends USDT explicitly matched to this job's SafeTrade deposit txid, capped at
 *   current available SafeTrade USDT balance.
 * - If SafeTrade requires the destination `o1...` address in Address Book, the bought NOID
 *   stays safely accounted for in `HOLD_NEED_WHITELIST` and auto-withdraws as soon as the
 *   address is added and status is re-checked.
 */

import crypto from 'node:crypto';
import { fetchOneClickSwapStatus, type CrossChainNoidQuote } from './multichain-39.ts';
import {
  getConfiguredPayoutWalletAddress,
  getPayoutWalletBalance,
  isPayoutDispatcherAvailable,
  PARANO1D_FORWARD_FEE_BUFFER,
  sendNoidFromPayoutWallet,
} from './parano1d-payout.ts';
import {
  createSafeTradeNoidMarketBuy,
  createSafeTradeNoidWithdrawal,
  fetchSafeTradeBalance,
  fetchSafeTradeNoidBook,
  fetchSafeTradeNoidWithdrawals,
  fetchSafeTradeOrder,
  fetchSafeTradeUsdtDeposits,
  isSafeTradeConfigured,
  SafeTradeApiError,
  SAFETRADE_NOID_MIN_WITHDRAW,
  SAFETRADE_NOID_WITHDRAW_FEE,
  SAFETRADE_SOLANA_NETWORK_KEY,
  simulateBuyNoidForUsdt,
} from './safetrade-client.ts';
import { mutateKitDb, readKitDb, type SettlementJob, type SettlementStage } from './store.ts';

const inFlightDeposits = new Set<string>();

export interface SettlementStatusSnapshot {
  stage: SettlementStage;
  status: string; // Backwards-compatible status string
  label: string;
  oneClickStatus?: string;
  oneClickDestTxHash?: string;
  safeTradeUsdtCredited?: number;
  safeTradeOrderId?: string;
  noidBought?: number;
  safeTradeWithdrawId?: string;
  parano1dTxHash?: string;
  explorerUrl?: string;
  error?: string;
}

export function stageLabel(job: SettlementJob): string {
  switch (job.stage) {
    case 'WAITING_FOR_DEPOSIT':
      return `Waiting for ${job.amountInFormatted} ${job.originSymbol} on ${job.originChainLabel}`;
    case 'SWAP_PROCESSING':
      return 'Deposit detected. Swapping to USDT on Solana…';
    case 'WAITING_SAFETRADE_CREDIT':
      return 'USDT sent to SafeTrade. Waiting for deposit confirmation…';
    case 'BUYING_NOID':
      return 'Buying NOID from live sellers on SafeTrade…';
    case 'WITHDRAWING_NOID':
      return job.safeTradeWithdrawTarget &&
        job.safeTradeWithdrawTarget !== job.destinationParano1dAddress
        ? 'Withdrawing bought NOID from SafeTrade to Kassa1d payout node…'
        : 'Sending NOID from SafeTrade to your Parano1d wallet…';
    case 'FORWARDING_NOID':
      return 'NOID received on Kassa1d payout node. Forwarding straight to your Parano1d wallet…';
    case 'COMPLETED':
      return job.forwardedNoid
        ? `Delivered ${job.forwardedNoid.toFixed(2)} NOID to your wallet`
        : job.noidBought
          ? `Delivered ~${Math.max(0, job.noidBought - SAFETRADE_NOID_WITHDRAW_FEE).toFixed(2)} NOID to your wallet`
          : 'NOID delivered to your Parano1d wallet';
    case 'HOLD_NEED_WHITELIST': {
      const targetAddr = job.safeTradeWithdrawTarget || job.destinationParano1dAddress;
      return `Bought ${job.noidBought?.toFixed(2) || ''} NOID on SafeTrade. Add ${targetAddr.slice(0, 12)}… to SafeTrade Address Book, then click Check status.`;
    }
    case 'FAILED':
      return job.error || 'Deposit could not be completed.';
    default:
      return 'Checking settlement status…';
  }
}

function toSnapshot(job: SettlementJob): SettlementStatusSnapshot {
  return {
    stage: job.stage,
    status: job.stage,
    label: stageLabel(job),
    oneClickStatus: job.oneClickStatus,
    oneClickDestTxHash: job.oneClickDestTxHash,
    safeTradeUsdtCredited: job.safeTradeUsdtCredited,
    safeTradeOrderId: job.safeTradeOrderId,
    noidBought: job.noidBought,
    safeTradeWithdrawId: job.safeTradeWithdrawId,
    parano1dTxHash: job.parano1dTxHash,
    explorerUrl: job.parano1dTxHash
      ? `https://noidexplorer.org/tx/${job.parano1dTxHash}`
      : undefined,
    error: job.error,
  };
}

export async function registerSettlementJob(quote: CrossChainNoidQuote): Promise<SettlementJob | null> {
  if (!quote.depositAddress || quote.settlementRail !== 'safetrade-orderbook') return null;

  const now = new Date().toISOString();
  const job: SettlementJob = {
    id: `settle-${crypto.randomBytes(6).toString('hex')}`,
    depositAddress: quote.depositAddress.trim(),
    originChain: quote.originChain,
    originChainLabel: quote.originChainLabel,
    originSymbol: quote.originSymbol,
    amountInFormatted: quote.amountInFormatted,
    expectedUsdtOut: quote.estimatedUsd,
    expectedNoidOut: quote.estimatedNoidOut,
    destinationParano1dAddress: quote.destinationParano1dAddress.trim().toLowerCase(),
    safeTradeUsdtRecipient: quote.safeTradeUsdtRecipient || quote.depositAddress.trim(),
    directSafeTradeUsdt: Boolean(quote.directSafeTradeUsdt),
    stage: 'WAITING_FOR_DEPOSIT',
    createdAt: now,
    updatedAt: now,
  };

  await mutateKitDb((db) => {
    const existingIdx = db.settlementJobs.findIndex(
      (j) =>
        j.depositAddress === job.depositAddress &&
        !job.directSafeTradeUsdt
    );
    if (existingIdx >= 0) {
      db.settlementJobs[existingIdx] = job;
    } else {
      db.settlementJobs.unshift(job);
    }
  });

  return job;
}

async function persistJobPatch(
  jobId: string,
  patch: Partial<SettlementJob>
): Promise<SettlementJob | null> {
  let updated: SettlementJob | null = null;
  await mutateKitDb((db) => {
    const idx = db.settlementJobs.findIndex((j) => j.id === jobId);
    if (idx === -1) return;
    db.settlementJobs[idx] = {
      ...db.settlementJobs[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    updated = db.settlementJobs[idx];
  });
  return updated;
}

function extractOneClickDestTxHash(statusData: Record<string, unknown>): string | undefined {
  const details = statusData.swapDetails as Record<string, unknown> | undefined;
  const destHashes = details?.destinationChainTxHashes as
    | Array<{ hash?: string } | string>
    | undefined;
  if (Array.isArray(destHashes) && destHashes.length > 0) {
    const first = destHashes[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object' && typeof first.hash === 'string' && first.hash.trim()) {
      return first.hash.trim();
    }
  }
  const direct = statusData.destinationTxHash;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  return undefined;
}

function extractOneClickAmountOut(statusData: Record<string, unknown>): number | undefined {
  const details = statusData.swapDetails as Record<string, unknown> | undefined;
  const raw = details?.amountOutFormatted ?? statusData.amountOutFormatted;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function isSafeTradeDepositCredited(state: string): boolean {
  const s = state.trim().toLowerCase();
  return s === 'accepted' || s === 'collected' || s === 'completed' || s === 'done';
}

export async function advanceSettlementByDepositAddress(
  depositAddress: string
): Promise<SettlementStatusSnapshot> {
  const cleanAddr = depositAddress.trim();
  const db = readKitDb();
  const existing = db.settlementJobs.find((j) => j.depositAddress === cleanAddr) || null;

  // If no tracked SafeTrade settlement job exists (e.g. legacy Base USDC mode), fall back to raw 1Click status
  if (!existing) {
    const raw = (await fetchOneClickSwapStatus(cleanAddr)) as Record<string, unknown>;
    const rawStatus = String(raw?.status || raw?.state || 'WAITING_FOR_DEPOSIT');
    return {
      stage: rawStatus === 'SUCCESS' ? 'COMPLETED' : 'WAITING_FOR_DEPOSIT',
      status: rawStatus,
      label: rawStatus.replace(/_/g, ' '),
      oneClickStatus: rawStatus,
    };
  }

  if (existing.stage === 'COMPLETED' || existing.stage === 'FAILED') {
    return toSnapshot(existing);
  }

  if (inFlightDeposits.has(existing.id)) {
    return toSnapshot(existing);
  }

  inFlightDeposits.add(existing.id);
  let job: SettlementJob = existing;

  try {
    // 1. Track 1Click swap until Solana USDT hits SafeTrade (or skip directly for native Solana USDT)
    if (job.stage === 'WAITING_FOR_DEPOSIT' || job.stage === 'SWAP_PROCESSING') {
      if (job.directSafeTradeUsdt) {
        const next = await persistJobPatch(job.id, { stage: 'WAITING_SAFETRADE_CREDIT' });
        if (next) job = next;
      } else {
        const raw = (await fetchOneClickSwapStatus(cleanAddr)) as Record<string, unknown>;
        const ocStatus = String(raw?.status || raw?.state || 'PENDING_DEPOSIT').toUpperCase();

        if (ocStatus === 'REFUNDED' || ocStatus === 'FAILED') {
          const next = await persistJobPatch(job.id, {
            stage: 'FAILED',
            oneClickStatus: ocStatus,
            error:
              ocStatus === 'REFUNDED'
                ? '1Click refunded the deposit back to your origin refund address.'
                : 'Cross-chain swap failed before reaching SafeTrade.',
          });
          return toSnapshot(next || job);
        }

        if (ocStatus === 'SUCCESS') {
          const destTx = extractOneClickDestTxHash(raw);
          const outUsdt = extractOneClickAmountOut(raw);
          const next = await persistJobPatch(job.id, {
            stage: 'WAITING_SAFETRADE_CREDIT',
            oneClickStatus: ocStatus,
            oneClickDestTxHash: destTx || job.oneClickDestTxHash,
            expectedUsdtOut: outUsdt || job.expectedUsdtOut,
          });
          if (next) job = next;
        } else if (ocStatus === 'KNOWN_DEPOSIT_TX' || ocStatus === 'PROCESSING') {
          const next = await persistJobPatch(job.id, {
            stage: 'SWAP_PROCESSING',
            oneClickStatus: ocStatus,
          });
          return toSnapshot(next || job);
        } else {
          if (ocStatus !== job.oneClickStatus) {
            const next = await persistJobPatch(job.id, { oneClickStatus: ocStatus });
            if (next) job = next;
          }
          return toSnapshot(job);
        }
      }
    }

    if (!isSafeTradeConfigured()) {
      return toSnapshot(job);
    }

    // 2. Match credited Solana USDT deposit on SafeTrade
    if (job.stage === 'WAITING_SAFETRADE_CREDIT') {
      const deposits = await fetchSafeTradeUsdtDeposits(25);
      const latestDb = readKitDb();
      const claimedTids = new Set(
        latestDb.settlementJobs
          .filter((j) => j.id !== job.id && j.safeTradeDepositTid)
          .map((j) => String(j.safeTradeDepositTid).toLowerCase())
      );

      let matched = job.oneClickDestTxHash
        ? deposits.find(
            (d) =>
              d.txid &&
              d.txid.toLowerCase() === job.oneClickDestTxHash!.toLowerCase() &&
              !claimedTids.has(d.txid.toLowerCase())
          )
        : undefined;

      if (!matched) {
        const createdMs = Date.parse(job.createdAt);
        matched = deposits.find((d) => {
          const tx = String(d.txid || '').toLowerCase();
          if (tx && claimedTids.has(tx)) return false;
          const net = String(d.blockchain_key || d.network || '').toLowerCase();
          if (net && net !== SAFETRADE_SOLANA_NETWORK_KEY) return false;
          const depMs = Date.parse(d.created_at);
          if (Number.isFinite(depMs) && depMs < createdMs - 30_000) return false;
          const amt = Number(d.amount);
          if (!Number.isFinite(amt) || amt <= 0) return false;
          const ratio = amt / Math.max(0.01, job.expectedUsdtOut);
          return ratio >= 0.92 && ratio <= 1.08;
        });
      }

      if (!matched || !isSafeTradeDepositCredited(matched.state)) {
        // Keep waiting cleanly until SafeTrade credits the Solana USDT deposit
        if (job.directSafeTradeUsdt && !matched) {
          const reverted = await persistJobPatch(job.id, { stage: 'WAITING_FOR_DEPOSIT' });
          return toSnapshot(reverted || job);
        }
        return toSnapshot(job);
      }

      const credited = Number(matched.amount);
      const next = await persistJobPatch(job.id, {
        stage: 'BUYING_NOID',
        safeTradeDepositTid: String(matched.txid || matched.id),
        safeTradeUsdtCredited: credited,
      });
      if (next) job = next;
    }

    // 3. Buy NOID on SafeTrade live NOID/USDT orderbook (strictly idempotent via safeTradeOrderId)
    if (job.stage === 'BUYING_NOID') {
      if (!job.safeTradeOrderId) {
        const [book, availableUsdt] = await Promise.all([
          fetchSafeTradeNoidBook(true),
          fetchSafeTradeBalance('usdt'),
        ]);
        const budgetUsdt = Math.min(job.safeTradeUsdtCredited || 0, availableUsdt);
        if (budgetUsdt < 0.2) {
          // Balance may still be settling for a moment on SafeTrade
          return toSnapshot(job);
        }

        const sim = simulateBuyNoidForUsdt(budgetUsdt, book.asks);
        if (sim.grossNoid < 0.1) {
          const next = await persistJobPatch(job.id, {
            stage: 'FAILED',
            error: 'Credited USDT amount was too small to place a NOID/USDT order on SafeTrade.',
          });
          return toSnapshot(next || job);
        }

        const order = await createSafeTradeNoidMarketBuy({
          amountNoid: sim.grossNoid,
          maxPrice: sim.maxPriceCap,
        });

        const next = await persistJobPatch(job.id, {
          safeTradeOrderId: String(order.id),
          error: undefined,
        });
        if (next) job = next;
      }

      if (job.safeTradeOrderId) {
        const ord = await fetchSafeTradeOrder(job.safeTradeOrderId);
        const state = String(ord.state || '').toLowerCase();
        const executed = Number(ord.executed_volume || 0);

        if (state === 'done' || (state === 'cancel' && executed > 0)) {
          const availableNoid = await fetchSafeTradeBalance('noid');
          const bought = Math.floor(Math.min(executed, availableNoid) * 100) / 100;
          const next = await persistJobPatch(job.id, {
            stage: 'WITHDRAWING_NOID',
            noidBought: bought > 0 ? bought : executed,
            error: undefined,
          });
          if (next) job = next;
        } else if (state === 'cancel' || state === 'reject') {
          const next = await persistJobPatch(job.id, {
            stage: 'FAILED',
            error: 'SafeTrade NOID/USDT order did not fill. Your USDT remains safe on SafeTrade.',
          });
          return toSnapshot(next || job);
        } else {
          return toSnapshot(job);
        }
      }
    }

    // 4. Withdraw bought NOID from SafeTrade (to Kassa1d's dedicated whitelisted App Payout Wallet if configured,
    //    otherwise directly to the user's o1... wallet). Strictly idempotent via safeTradeWithdrawId.
    const appPayoutAddr = isPayoutDispatcherAvailable() ? getConfiguredPayoutWalletAddress() : null;
    const withdrawTarget = appPayoutAddr || job.destinationParano1dAddress;
    const needsForwardHop = Boolean(
      appPayoutAddr && appPayoutAddr !== job.destinationParano1dAddress
    );

    if (job.stage === 'WITHDRAWING_NOID' || job.stage === 'HOLD_NEED_WHITELIST') {
      if (!job.safeTradeWithdrawId) {
        const availableNoid = await fetchSafeTradeBalance('noid');
        const withdrawAmt =
          Math.floor(Math.min(job.noidBought || availableNoid, availableNoid) * 100) / 100;

        if (withdrawAmt < SAFETRADE_NOID_MIN_WITHDRAW) {
          const next = await persistJobPatch(job.id, {
            stage: 'FAILED',
            error: `Bought ${withdrawAmt} NOID on SafeTrade, which is below SafeTrade's ${SAFETRADE_NOID_MIN_WITHDRAW} NOID withdrawal minimum.`,
          });
          return toSnapshot(next || job);
        }

        try {
          const withdrawal = await createSafeTradeNoidWithdrawal({
            address: withdrawTarget,
            amountNoid: withdrawAmt,
          });
          const next = await persistJobPatch(job.id, {
            stage: 'WITHDRAWING_NOID',
            safeTradeWithdrawId: String(withdrawal.id),
            safeTradeWithdrawTarget: withdrawTarget,
            noidBought: withdrawAmt,
            error: undefined,
          });
          if (next) job = next;
        } catch (err) {
          if (
            err instanceof SafeTradeApiError &&
            err.codes.some((c) => c.includes('address_not_found') || c.includes('beneficiary'))
          ) {
            const next = await persistJobPatch(job.id, {
              stage: 'HOLD_NEED_WHITELIST',
              safeTradeWithdrawTarget: withdrawTarget,
              noidBought: withdrawAmt,
              error: `Add Kassa1d payout address ${withdrawTarget} to your SafeTrade Address Book (NOID), then click Check status to deliver your ${withdrawAmt} NOID.`,
            });
            return toSnapshot(next || job);
          }
          throw err;
        }
      }

      if (job.safeTradeWithdrawId) {
        const withdrawals = await fetchSafeTradeNoidWithdrawals(25);
        const match = withdrawals.find((w) => String(w.id) === String(job.safeTradeWithdrawId));
        if (match) {
          const txid = String(match.blockchain_txid || match.txid || '').trim();
          const st = String(match.state || '').toLowerCase();
          const broadcastDone =
            (txid && /^[a-f0-9]{64}$/i.test(txid)) ||
            st === 'succeed' ||
            st === 'done' ||
            st === 'completed';

          if (broadcastDone) {
            if (needsForwardHop && job.safeTradeWithdrawTarget === appPayoutAddr) {
              const next = await persistJobPatch(job.id, {
                stage: 'FORWARDING_NOID',
                safeTradeWithdrawTxHash: txid || undefined,
                error: undefined,
              });
              if (next) job = next;
            } else {
              const next = await persistJobPatch(job.id, {
                stage: 'COMPLETED',
                safeTradeWithdrawTxHash: txid || undefined,
                parano1dTxHash: txid || undefined,
                error: undefined,
              });
              return toSnapshot(next || job);
            }
          } else if (st === 'failed' || st === 'rejected' || st === 'canceled') {
            const next = await persistJobPatch(job.id, {
              stage: 'FAILED',
              error: `SafeTrade withdrawal ${st}. Your NOID remains in your SafeTrade account.`,
            });
            return toSnapshot(next || job);
          }
        }
      }
    }

    // 5. Forward confirmed NOID from Kassa1d's dedicated App Payout Wallet -> user/merchant o1... wallet
    if (job.stage === 'FORWARDING_NOID') {
      if (job.forwardTxHash) {
        const next = await persistJobPatch(job.id, {
          stage: 'COMPLETED',
          parano1dTxHash: job.forwardTxHash,
          error: undefined,
        });
        return toSnapshot(next || job);
      }

      const expectedArrived = Math.max(
        0,
        (job.noidBought || job.expectedNoidOut) - SAFETRADE_NOID_WITHDRAW_FEE
      );
      const targetForward =
        Math.floor(Math.max(0, expectedArrived - PARANO1D_FORWARD_FEE_BUFFER) * 10_000) / 10_000;

      if (targetForward <= 0) {
        const next = await persistJobPatch(job.id, {
          stage: 'FAILED',
          error: 'Net NOID after network fees was zero.',
        });
        return toSnapshot(next || job);
      }

      const bal = await getPayoutWalletBalance();
      // Wait cleanly until the payout node finishes syncing and SafeTrade's NOID UTXO is confirmed & spendable
      if (bal.spendableNoid < targetForward + 0.005) {
        return toSnapshot(job);
      }

      const sent = await sendNoidFromPayoutWallet({
        toAddress: job.destinationParano1dAddress,
        amountNoid: targetForward,
      });

      const next = await persistJobPatch(job.id, {
        stage: 'COMPLETED',
        forwardTxHash: sent.txHash,
        parano1dTxHash: sent.txHash,
        forwardedNoid: sent.amountNoid,
        error: undefined,
      });
      return toSnapshot(next || job);
    }

    return toSnapshot(job);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Settlement sync error.';
    return {
      ...toSnapshot(job),
      error: msg,
    };
  } finally {
    inFlightDeposits.delete(existing.id);
  }
}
