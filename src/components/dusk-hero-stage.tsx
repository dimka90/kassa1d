'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useState } from 'react';

interface DuskHeroStageProps {
  chainCount: number;
  tokenCount: number;
  currentHeight: number;
  noidUsd: number;
  pruvCount: number;
}

export function DuskHeroStage({
  chainCount,
  tokenCount,
  currentHeight,
  noidUsd,
  pruvCount,
}: DuskHeroStageProps) {
  const [paused, setPaused] = useState(false);

  const liveRows = [
    {
      badge: '1C',
      title: '39-chain 1Click rail',
      sub: `${chainCount} chains, ${tokenCount} tokens live`,
      status: 'Signed',
      value: noidUsd > 0 ? `$${noidUsd.toFixed(4)}` : 'Live rate',
    },
    {
      badge: 'Z3',
      title: 'Pruv ABI 3 escrow',
      sub: '16-op bounded integer core',
      status: 'Proven',
      value: `${pruvCount} contracts`,
    },
    {
      badge: 'O1',
      title: 'NOIDOBJ3 receipts',
      sub: '699-byte offline proof decoder',
      status: 'Forever',
      value: 'O(1) check',
    },
    {
      badge: 'PQ',
      title: 'Parano1dX Base Vault',
      sub: '64-query FRI on Base Sepolia',
      status: 'Live RPC',
      value: '17,713 B',
    },
  ];

  return (
    <section className="dusk-hero" data-paused={paused ? 'true' : 'false'}>
      <img
        src="/images/kassa-dusk-horizon.jpg"
        width={1344}
        height={756}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="dusk-hero-photo"
      />
      <div className="dusk-hero-scrim" aria-hidden="true" />

      <div className="kassa-container dusk-hero-inner">
        <div className="dusk-hero-copy min-w-0">
          <h1>Commerce that proves itself.</h1>

          <p className="lead mt-5">
            Deposit from {chainCount} chains into NOID with Z3 escrow and forever receipts.
          </p>

          <div className="dusk-hero-actions">
            <Link href="/deposit" className="btn btn--primary">
              Deposit into NOID
            </Link>
            <Link href="/dashboard" className="btn btn--day-ghost">
              Open a storefront
            </Link>
          </div>

          <p className="dusk-hero-meta font-mono-fig">
            {currentHeight > 0
              ? `Parano1d Mainnet block #${currentHeight.toLocaleString()}`
              : 'Synced with Parano1d Mainnet'}
            {noidUsd > 0 ? ` · 1 NOID = $${noidUsd.toFixed(4)} USD` : ''}
          </p>
        </div>

        <aside className="dusk-glass min-w-0" aria-label="Live Parano1d settlement rails">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
            <div>
              <p className="text-base font-medium text-[var(--color-ink)]">
                Parano1d settlement desk
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                {currentHeight > 0
                  ? `Block #${currentHeight.toLocaleString()} live on NoidExplorer`
                  : 'Live mainnet telemetry'}
              </p>
            </div>
            <span className="dusk-pill-apricot">
              <span className="dusk-dot dusk-dot--apricot" aria-hidden="true" />
              Live Mainnet
            </span>
          </div>

          <div className="mt-2">
            {liveRows.map((row, idx) => (
              <div
                key={row.title}
                className="dusk-ledger-row"
                style={{ ['--row-i' as string]: idx }}
              >
                <span className="dusk-ledger-avatar" aria-hidden="true">
                  {row.badge}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                    {row.title}
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted)]">{row.sub}</p>
                </div>
                <span className="dusk-ledger-status-col inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent-hi)]">
                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  {row.status}
                </span>
                <span className="font-mono-fig text-sm text-[var(--color-ink)]">{row.value}</span>
              </div>
            ))}
          </div>

          <div className="dusk-apricot-strip">
            <span className="flex items-center gap-2">
              <span className="dusk-dot dusk-dot--apricot" aria-hidden="true" />
              Verify any 699-byte NOIDOBJ3 proof or Mainnet txid offline
            </span>
            <Link
              href="/verify"
              className="font-semibold text-[var(--color-accent-2)] no-underline hover:underline"
            >
              Open verifier
            </Link>
          </div>
        </aside>
      </div>

      <button
        type="button"
        onClick={() => setPaused((v) => !v)}
        className="dusk-drift-toggle"
        aria-pressed={paused}
      >
        {paused ? 'Play backdrop' : 'Pause backdrop'}
      </button>
    </section>
  );
}
