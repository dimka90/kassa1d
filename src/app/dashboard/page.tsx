'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  PlusCircle,
  ShieldCheck,
  Store,
  Vault,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { formatCleanNumber, shortParano1dAddress } from '@/lib/parano1d-bech32';

interface AddressSnapshot {
  address: string;
  balanceNoid: string;
  utxoCount: number;
  utxos: Array<{ slotIndex: number; valueNoid: string; creationId: string }>;
}

function DashboardWorkspace() {
  const { account, setWalletDrawerOpen } = useKassaAuth();
  const walletAddress = account?.walletAddress || '';

  const [displayUnit, setDisplayUnit] = useState<'USD' | 'NOID'>('USD');
  const [hideBalance, setHideBalance] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [noidUsd, setNoidUsd] = useState<number>(0);
  const [ownSnapshot, setOwnSnapshot] = useState<AddressSnapshot | null>(null);

  const refreshOwnBalance = useCallback(async (addr: string) => {
    if (!addr) return;
    try {
      const [addrRes, netRes] = await Promise.all([
        fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`),
        fetch('/api/parano1d/network').catch(() => null),
      ]);
      const addrData = await addrRes.json();
      if (addrRes.ok && addrData.ok && addrData.snapshot) {
        setOwnSnapshot(addrData.snapshot);
      }
      if (netRes && netRes.ok) {
        const netData = await netRes.json();
        const usd = Number(netData?.price?.usdPerNoid || 0);
        if (Number.isFinite(usd) && usd > 0) setNoidUsd(usd);
      }
    } catch {
      // Keep last known snapshot cleanly
    }
  }, []);

  useEffect(() => {
    if (!walletAddress) return;
    void refreshOwnBalance(walletAddress);
  }, [walletAddress, refreshOwnBalance]);

  const ownBalanceNoid = Number(ownSnapshot?.balanceNoid || 0);
  const ownBalanceUsd = noidUsd > 0 ? ownBalanceNoid * noidUsd : 0;
  const formattedMainBalance = hideBalance
    ? '••••'
    : displayUnit === 'USD'
      ? `$${ownBalanceUsd.toFixed(2)}`
      : `${formatCleanNumber(ownBalanceNoid, 2)} NOID`;

  const createdDateLabel = account?.createdAt
    ? new Date(account.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : 'Today';

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-[840px] space-y-5">
        {/* 1. Balance & Status Card */}
        <section className="overflow-hidden rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)]">
          <div className="p-6 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-[var(--color-muted)]">Available balance</p>

              <div className="flex items-center gap-2">
                <div
                  className="inline-flex items-center rounded-full bg-[var(--color-paper-2)] p-1"
                  role="group"
                  aria-label="Balance display currency"
                >
                  <button
                    type="button"
                    onClick={() => setDisplayUnit('USD')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      displayUnit === 'USD'
                        ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    USD
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayUnit('NOID')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      displayUnit === 'NOID'
                        ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    NOID
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted)] cursor-pointer hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
                >
                  {hideBalance ? (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <p className="font-editorial mt-2 text-4xl font-bold tracking-tight tabular-nums text-[var(--color-ink)] sm:text-5xl">
              {formattedMainBalance}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[var(--color-muted)]">Parano1d</span>
              <span className="text-[var(--color-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                {hideBalance ? '•• NOID' : `${formatCleanNumber(ownBalanceNoid, 2)} NOID`}
              </span>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(walletAddress);
                  setCopiedAddr(true);
                  setTimeout(() => setCopiedAddr(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)]"
              >
                <span>{shortParano1dAddress(walletAddress, 5)}</span>
                {copiedAddr ? (
                  <Check className="h-3 w-3 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-accent-deep)] hover:underline"
              >
                Wallet &amp; key
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-[var(--color-rule)] px-6 py-3.5 text-sm sm:px-7">
            <span className="text-[var(--color-muted)]">Live exchange rate</span>
            <span className="font-semibold tabular-nums text-[var(--color-ink)]">
              {noidUsd > 0 ? `$${noidUsd.toFixed(4)} / NOID` : 'Syncing…'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-[var(--color-rule)] px-6 py-3.5 text-sm sm:px-7">
            <span className="text-[var(--color-muted)]">Buyer escrow protection</span>
            <div className="flex items-center gap-3">
              <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                3 rules ready
              </span>
              <Link
                href="/escrow"
                className="inline-flex items-center gap-0.5 font-medium text-[var(--color-ink-2)] no-underline hover:text-[var(--color-accent-deep)]"
              >
                Manage
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* 2. 4-Tile Launchpad Row */}
        <section
          className="grid grid-cols-2 gap-3.5 sm:grid-cols-4"
          aria-label="Quick actions"
        >
          <Link
            href="/deposit"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">Deposit</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">From 39 chains</p>
          </Link>

          <Link
            href="/shops"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">My Shops</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">Create your storefront</p>
          </Link>

          <Link
            href="/escrow"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">Escrow</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">Delivery &amp; passes</p>
          </Link>

          <Link
            href="/vault"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <Vault className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">PQ Vault</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">Base Sepolia treasury</p>
          </Link>
        </section>

        {/* 3. Recent Activity Card */}
        <section className="rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <h1 className="!text-lg font-semibold text-[var(--color-ink)]">Recent activity</h1>
            <Link
              href="/verify"
              className="inline-flex items-center gap-0.5 text-sm font-medium text-[var(--color-ink-2)] no-underline hover:text-[var(--color-accent-deep)]"
            >
              Proof of payment
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 divide-y divide-[var(--color-rule)]">
            {ownSnapshot && ownSnapshot.utxos.length > 0
              ? ownSnapshot.utxos.slice(0, 5).map((u) => (
                  <div
                    key={`${u.slotIndex}-${u.creationId}`}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                        <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">
                          Deposit received
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          Parano1d Mainnet · Slot #{u.slotIndex}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-[var(--color-success)]">
                        +{formatCleanNumber(u.valueNoid, 2)} NOID
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">Confirmed</p>
                    </div>
                  </div>
                ))
              : null}

            <div className="flex items-center justify-between gap-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                  <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                    Wallet activated
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {account?.walletSource === 'imported'
                      ? `Imported secret key · ${createdDateLabel}`
                      : `Created by Kassa1d · ${createdDateLabel}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 text-right cursor-pointer hover:opacity-80"
              >
                <span>
                  <span className="block text-sm font-semibold text-[var(--color-success)]">
                    Active
                  </span>
                  <span className="block text-xs text-[var(--color-muted)]">Confirmed</span>
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGate
      title="Sign in to open your dashboard"
      description="Continue with Google or a 6-digit email code. Your Parano1d wallet is created automatically."
    >
      <DashboardWorkspace />
    </AuthGate>
  );
}
