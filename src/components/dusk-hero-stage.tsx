'use client';

import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ShieldCheck } from 'lucide-react';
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
  const sampleBalanceNoid = 2480;
  const sampleBalanceUsd =
    noidUsd > 0 ? `$${(sampleBalanceNoid * noidUsd).toFixed(2)}` : '$436.00';

  return (
    <section className="hero-stage" data-paused={paused ? 'true' : 'false'}>
      <div className="kassa-container">
        {/* Centered Monumental Headline with Electric Mint Highlight Band */}
        <h1 className="hero-headline">
          <span>Proof-native commerce</span>
          <span className="hero-highlight-band">and settlement</span>
          <span>on Parano1d</span>
        </h1>

        <p className="lead mx-auto mt-6 max-w-2xl text-[var(--color-ink-2)]">
          Deposit from {chainCount} chains into NOID with Z3 escrow and forever receipts.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/deposit" className="btn btn--primary">
            Deposit from {chainCount} chains
          </Link>
          <Link href="/dashboard" className="btn btn--secondary">
            Open a storefront
          </Link>
        </div>

        {/* Centered Electric Mint Stage + Dark iPhone Pro Mockup + Crisp White Floating Toasts */}
        <div className="hero-device-stage">
          <div className="hero-float-toast hero-float-toast--tl">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-chain-base)] text-xs font-bold text-[var(--color-light)]"
              aria-hidden="true"
            >
              B
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Deposit received</p>
              <p className="text-xs text-[var(--color-muted)]">Base USDC · 22s ago</p>
            </div>
            <span className="font-mono-fig ml-2 text-xs font-semibold text-[var(--color-accent-deep)]">
              +48 NOID
            </span>
          </div>

          <div className="hero-float-toast hero-float-toast--ml">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-chain-sol)] text-xs font-bold text-[var(--color-light)]"
              aria-hidden="true"
            >
              S
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">1Click settled</p>
              <p className="text-xs text-[var(--color-muted)]">Solana · Ed25519 signed</p>
            </div>
            <span className="font-mono-fig ml-2 text-xs font-semibold text-[var(--color-accent-deep)]">
              +142 NOID
            </span>
          </div>

          <div className="hero-float-toast hero-float-toast--tr">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 text-[var(--color-accent-deep)]" />
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Z3 Pruv Escrow</p>
              <p className="font-mono text-xs text-[var(--color-accent-deep)]">
                sat + unsat · {pruvCount} proven
              </p>
            </div>
          </div>

          <div className="hero-float-toast hero-float-toast--br">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-[var(--color-accent-deep)]" />
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Forever receipt</p>
              <p className="font-mono text-xs text-[var(--color-muted)]">699B NOIDOBJ3 · O(1)</p>
            </div>
          </div>

          {/* Mint Halftone Backdrop + Crisp Dark Device Frame */}
          <div className="hero-mint-backdrop">
            <div className="hero-wallet-panel">
              <div className="hero-wallet-pill" aria-hidden="true" />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-device-ink)]">Kola Studio</p>
                  <p className="font-mono text-xs text-[var(--color-device-muted)]">
                    {currentHeight > 0
                      ? `Mainnet #${currentHeight.toLocaleString()}`
                      : 'Parano1d Mainnet'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-device-2)] px-2.5 py-1 text-xs font-semibold text-[var(--color-device-accent)]">
                  <span className="live-dot" aria-hidden="true" />
                  Live
                </span>
              </div>

              <div className="mt-5">
                <p className="text-xs text-[var(--color-device-muted)]">Unified NOID balance</p>
                <p className="font-mono-fig mt-1 text-3xl font-bold tracking-tight text-[var(--color-device-ink)]">
                  {sampleBalanceNoid.toLocaleString()} NOID
                </p>
                <p className="font-mono-fig mt-1 text-xs text-[var(--color-device-accent)]">
                  {sampleBalanceUsd} USD · {tokenCount} tokens routed
                </p>
              </div>

              {/* Action Buttons Inside Phone */}
              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <Link
                  href="/deposit"
                  className="hero-phone-card flex flex-col items-center gap-1.5 no-underline"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-[var(--color-device-ink)]">Deposit</span>
                </Link>
                <Link
                  href="/escrow"
                  className="hero-phone-card flex flex-col items-center gap-1.5 no-underline"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-[var(--color-device-ink)]">Escrow</span>
                </Link>
                <Link
                  href="/verify"
                  className="hero-phone-card flex flex-col items-center gap-1.5 no-underline"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-[var(--color-device-ink)]">Verify</span>
                </Link>
              </div>

              {/* Recent Settled Rows Inside Phone */}
              <div className="mt-5 space-y-2 border-t border-[var(--color-device-rule)] pt-4">
                <p className="text-xs font-medium text-[var(--color-device-muted)]">Landed today</p>
                <div className="hero-phone-card flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-chain-base)] text-xs font-bold text-[var(--color-light)]">
                      B
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[var(--color-device-ink)]">Base USDC</p>
                      <p className="text-xs text-[var(--color-device-muted)]">Ceramic Pour-Over</p>
                    </div>
                  </div>
                  <span className="font-mono-fig text-xs font-semibold text-[var(--color-device-accent)]">
                    +48 NOID
                  </span>
                </div>
                <div className="hero-phone-card flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-chain-sol)] text-xs font-bold text-[var(--color-light)]">
                      S
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[var(--color-device-ink)]">Solana</p>
                      <p className="text-xs text-[var(--color-device-muted)]">10-Visit Club Pass</p>
                    </div>
                  </div>
                  <span className="font-mono-fig text-xs font-semibold text-[var(--color-device-accent)]">
                    +50 NOID
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-pressed={paused}
              className="motion-toggle-btn"
            >
              {paused ? 'Play motion' : 'Pause motion'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
