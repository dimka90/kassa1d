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

const QUICK_RAILS = [
  { id: 'sol', label: 'Solana', sampleAmount: '25 USDC', usdValue: 25, eta: '~24s' },
  { id: 'base', label: 'Base', sampleAmount: '50 USDC', usdValue: 50, eta: '~20s' },
  { id: 'eth', label: 'Ethereum', sampleAmount: '100 USDC', usdValue: 100, eta: '~30s' },
  { id: 'btc', label: 'Bitcoin', sampleAmount: '0.002 BTC', usdValue: 190, eta: '~60s' },
] as const;

export function DuskHeroStage({
  chainCount,
  tokenCount,
  currentHeight,
  noidUsd,
  pruvCount,
}: DuskHeroStageProps) {
  const [paused, setPaused] = useState(false);
  const [activeRailId, setActiveRailId] = useState<(typeof QUICK_RAILS)[number]['id']>('sol');

  const activeRail = QUICK_RAILS.find((r) => r.id === activeRailId) || QUICK_RAILS[0];
  const estNoid =
    noidUsd > 0 ? Math.round((activeRail.usdValue * 0.995) / noidUsd).toLocaleString() : '141';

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
      {/* Subtle Animated Fintech Settlement Rail Backdrop */}
      <svg
        className="dusk-rail-backdrop"
        viewBox="0 0 1440 760"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {/* Architectural precision ledger grid */}
        <g stroke="currentColor" strokeOpacity="0.06" strokeWidth="1">
          <line x1="0" y1="140" x2="1440" y2="140" />
          <line x1="0" y1="280" x2="1440" y2="280" />
          <line x1="0" y1="420" x2="1440" y2="420" />
          <line x1="0" y1="560" x2="1440" y2="560" />
          <line x1="240" y1="0" x2="240" y2="760" />
          <line x1="560" y1="0" x2="560" y2="760" />
          <line x1="880" y1="0" x2="880" y2="760" />
          <line x1="1200" y1="0" x2="1200" y2="760" />
        </g>

        {/* Precision payment rails curving into settlement node */}
        <g stroke="var(--color-accent)" strokeOpacity="0.16" strokeWidth="1.25">
          <path d="M-40 140 H460 C540 140 580 280 680 280 H1480" />
          <path d="M-40 560 H500 C600 560 640 420 740 420 H1480" />
        </g>
        <g stroke="var(--color-accent-2)" strokeOpacity="0.14" strokeWidth="1.25">
          <path d="M-40 420 H1480" />
        </g>

        {/* Animated settlement packets gliding along rails */}
        <rect
          x="-120"
          y="139"
          width="110"
          height="2"
          fill="var(--color-accent)"
          className="dusk-rail-pulse dusk-rail-pulse--1"
        />
        <rect
          x="-120"
          y="419"
          width="90"
          height="2"
          fill="var(--color-accent-2)"
          className="dusk-rail-pulse dusk-rail-pulse--2"
        />
        <rect
          x="-120"
          y="279"
          width="120"
          height="2"
          fill="var(--color-accent-hi)"
          className="dusk-rail-pulse dusk-rail-pulse--3"
        />

        {/* Grid intersection nodes */}
        <g fill="var(--color-accent)" fillOpacity="0.35">
          <circle cx="560" cy="140" r="2.5" />
          <circle cx="880" cy="280" r="2.5" />
          <circle cx="1200" cy="420" r="2.5" />
        </g>
        <g fill="var(--color-accent-2)" fillOpacity="0.45">
          <circle cx="560" cy="420" r="2.5" />
          <circle cx="880" cy="560" r="2.5" />
        </g>
      </svg>

      <div className="kassa-container dusk-hero-inner">
        <div className="dusk-hero-copy min-w-0">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <span className="dusk-pill-apricot">
              <span className="dusk-dot dusk-dot--apricot" aria-hidden="true" />
              {currentHeight > 0
                ? `Parano1d Mainnet #${currentHeight.toLocaleString()}`
                : 'Parano1d Mainnet Live'}
            </span>
            {noidUsd > 0 ? (
              <span className="font-mono-fig text-xs text-[var(--color-muted)]">
                1 NOID = ${noidUsd.toFixed(4)} USD
              </span>
            ) : null}
          </div>

          <h1>Commerce that proves itself.</h1>

          <p className="lead mt-5 text-[var(--color-ink-2)]">
            Deposit from {chainCount} chains into NOID with Z3 escrow and forever receipts.
          </p>

          <div className="dusk-hero-actions">
            <Link href={`/deposit?chain=${activeRail.id}`} className="btn btn--primary">
              Deposit into NOID
            </Link>
            <Link href="/dashboard" className="btn btn--secondary">
              Open a storefront
            </Link>
          </div>
        </div>

        <aside className="dusk-glass min-w-0" aria-label="Interactive Parano1d settlement desk">
          {/* Interactive Quick Chain Preview Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
            <div>
              <p className="text-base font-medium text-[var(--color-ink)]">
                Instant 39-chain settlement
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                Pick an origin chain to preview live NOID conversion
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Origin chain preview">
              {QUICK_RAILS.map((rail) => {
                const selected = rail.id === activeRail.id;
                return (
                  <button
                    key={rail.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveRailId(rail.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent-hi)] border border-[color-mix(in_oklab,var(--color-accent)_45%,transparent)]'
                        : 'bg-transparent text-[var(--color-muted)] border border-[var(--color-rule)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {rail.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Conversion Readout */}
          <div
            key={activeRail.id}
            className="dusk-subwell dusk-pane-fade mt-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <p className="text-xs text-[var(--color-muted)]">
                {activeRail.label} via 1Click ({activeRail.eta})
              </p>
              <p className="font-mono-fig mt-1 text-lg text-[var(--color-ink)]">
                {activeRail.sampleAmount}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--color-muted)]">Settled on Parano1d</p>
              <p className="font-mono-fig mt-1 text-xl text-[var(--color-accent-hi)]">
                ~{estNoid} NOID
              </p>
            </div>
          </div>

          {/* Staggered Live Protocol Verification Rows */}
          <div className="mt-3">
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
        {paused ? 'Play rails' : 'Pause rails'}
      </button>
    </section>
  );
}
