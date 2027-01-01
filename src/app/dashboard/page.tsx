'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  PlusCircle,
  QrCode,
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
    <div className="kassa-container pt-6 pb-16">
      <div className="mx-auto max-w-[920px] space-y-5">
        {/* 1. Signature Velvet Indigo Balance Card + Crisp Hairline Info Rows */}
        <section className="dash-card">
          <div className="dash-balance-hero">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-[var(--color-field-muted)]">
                Available balance
              </p>

              <div className="flex items-center gap-2">
                <div
                  className="dash-unit-switch"
                  role="group"
                  aria-label="Balance display currency"
                >
                  <button
                    type="button"
                    aria-pressed={displayUnit === 'USD'}
                    onClick={() => setDisplayUnit('USD')}
                    className="dash-unit-opt"
                  >
                    USD
                  </button>
                  <button
                    type="button"
                    aria-pressed={displayUnit === 'NOID'}
                    onClick={() => setDisplayUnit('NOID')}
                    className="dash-unit-opt"
                  >
                    NOID
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  className="dash-hero-icon-btn"
                >
                  {hideBalance ? (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-editorial text-4xl font-bold tracking-tight tabular-nums text-[var(--color-field-ink)] sm:text-[52px] sm:leading-none">
                  {formattedMainBalance}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-[var(--color-field-muted)]">Parano1d</span>
                  <span className="text-[var(--color-field-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--color-field-ink)]">
                    {hideBalance ? '•• NOID' : `${formatCleanNumber(ownBalanceNoid, 2)} NOID`}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(walletAddress);
                      setCopiedAddr(true);
                      setTimeout(() => setCopiedAddr(false), 1800);
                    }}
                    className="dash-hero-chip"
                  >
                    <span>{shortParano1dAddress(walletAddress, 5)}</span>
                    {copiedAddr ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3 opacity-80" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="dash-hero-chip !py-2 !px-4 !text-sm !font-semibold"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                Wallet &amp; key
              </button>
            </div>
          </div>

          <div className="dash-info-row">
            <span className="text-[var(--color-muted)]">Live exchange rate</span>
            <span className="font-semibold tabular-nums text-[var(--color-ink)]">
              {noidUsd > 0 ? `$${noidUsd.toFixed(4)} / NOID` : 'Syncing…'}
            </span>
          </div>

          <div className="dash-info-row">
            <span className="text-[var(--color-muted)]">Escrow protection</span>
            <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
              <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                3 rules ready
              </span>
              <Link
                href="/escrow"
                className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-accent-deep)] no-underline hover:underline"
              >
                Manage
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* 2. Elevated 4-Tile Quick Actions Row */}
        <section
          className="grid grid-cols-2 gap-3.5 sm:grid-cols-4"
          aria-label="Quick actions"
        >
          <Link href="/deposit" className="dash-action-tile group">
            <div className="flex items-start justify-between gap-2">
              <span className="dash-action-icon">
                <PlusCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--color-muted)] opacity-55 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-accent)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="mt-5">
              <p className="text-sm font-semibold text-[var(--color-ink)]">Deposit</p>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">From 39 chains</p>
            </div>
          </Link>

          <Link href="/shops" className="dash-action-tile group">
            <div className="flex items-start justify-between gap-2">
              <span className="dash-action-icon">
                <Store className="h-5 w-5" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--color-muted)] opacity-55 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-accent)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="mt-5">
              <p className="text-sm font-semibold text-[var(--color-ink)]">My Shops</p>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">Create your storefront</p>
            </div>
          </Link>

          <Link href="/escrow" className="dash-action-tile group">
            <div className="flex items-start justify-between gap-2">
              <span className="dash-action-icon">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--color-muted)] opacity-55 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-accent)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="mt-5">
              <p className="text-sm font-semibold text-[var(--color-ink)]">Escrow</p>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">Delivery &amp; passes</p>
            </div>
          </Link>

          <Link href="/vault" className="dash-action-tile group">
            <div className="flex items-start justify-between gap-2">
              <span className="dash-action-icon">
                <Vault className="h-5 w-5" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--color-muted)] opacity-55 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-accent)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="mt-5">
              <p className="text-sm font-semibold text-[var(--color-ink)]">PQ Vault</p>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">Base Sepolia treasury</p>
            </div>
          </Link>
        </section>

        {/* 3. Recent Activity Card */}
        <section className="dash-card p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <h1 className="!text-lg font-semibold text-[var(--color-ink)]">Recent activity</h1>
            <Link
              href="/verify"
              className="inline-flex items-center gap-0.5 text-sm font-semibold text-[var(--color-accent-deep)] no-underline hover:underline"
            >
              Proof of payment
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {ownSnapshot && ownSnapshot.utxos.length > 0
              ? ownSnapshot.utxos.slice(0, 5).map((u) => (
                  <div key={`${u.slotIndex}-${u.creationId}`} className="dash-activity-row">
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

            <div className="dash-activity-row">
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

            {ownBalanceNoid === 0 ? (
              <Link href="/deposit" className="dash-activity-row group">
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                      Fund your Parano1d wallet
                    </p>
                    <p className="truncate text-xs text-[var(--color-muted)]">
                      Swap USDC, SOL, ETH or BTC directly into NOID
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 text-right">
                  <span className="text-sm font-semibold text-[var(--color-accent-deep)]">
                    Deposit
                  </span>
                  <ChevronRight
                    className="h-4 w-4 text-[var(--color-accent)] transition group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            ) : null}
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
