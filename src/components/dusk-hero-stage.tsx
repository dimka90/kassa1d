'use client';

import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ShieldCheck } from 'lucide-react';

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
  const sampleBalanceNoid = 2480;
  const sampleBalanceUsd =
    noidUsd > 0 ? `$${(sampleBalanceNoid * noidUsd).toFixed(2)}` : '$436.00';

  return (
    <section className="hero-stage">
      <div className="kassa-container">
        {/* Centered Monumental Headline with Mint Highlight Band */}
        <h1 className="hero-headline">
          <span>Proof-native commerce</span>
          <span className="hero-highlight-band">and settlement</span>
          <span>on Parano1d</span>
        </h1>

        <p className="lead mx-auto mt-6 max-w-2xl text-[var(--color-ink-2)]">
          Deposit from {chainCount} chains into NOID. Open stores with Z3-verified Pruv escrow and
          receipts anyone can verify forever.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/deposit" className="btn btn--primary">
            Deposit from {chainCount} chains
          </Link>
          <Link href="/dashboard" className="btn btn--secondary">
            Open a storefront
          </Link>
        </div>

        {/* Centered Electric Mint Stage + iPhone Pro Mockup + Floating Payment Toasts */}
        <div className="hero-device-stage">
          {/* Floating Live Toasts (Desktop) */}
          <div className="hero-float-toast hero-float-toast--tl">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0052FF] text-xs font-bold text-white"
              aria-hidden="true"
            >
              B
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Deposit received</p>
              <p className="text-[11px] text-[var(--color-muted)]">Base USDC · 22s ago</p>
            </div>
            <span className="font-mono-fig ml-2 text-xs font-semibold text-[var(--color-accent)]">
              +48 NOID
            </span>
          </div>

          <div className="hero-float-toast hero-float-toast--ml">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#14F195] text-xs font-bold text-[#071A11]"
              aria-hidden="true"
            >
              S
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">1Click settled</p>
              <p className="text-[11px] text-[var(--color-muted)]">Solana · Ed25519 signed</p>
            </div>
            <span className="font-mono-fig ml-2 text-xs font-semibold text-[var(--color-accent)]">
              +142 NOID
            </span>
          </div>

          <div className="hero-float-toast hero-float-toast--tr">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 text-[var(--color-accent)]" />
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Z3 Pruv Escrow</p>
              <p className="font-mono text-[11px] text-[var(--color-accent)]">
                sat + unsat · {pruvCount} proven
              </p>
            </div>
          </div>

          <div className="hero-float-toast hero-float-toast--br">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-[var(--color-accent-2)]" />
            <div>
              <p className="text-xs font-semibold text-[var(--color-ink)]">Forever receipt</p>
              <p className="font-mono text-[11px] text-[var(--color-muted)]">
                699B NOIDOBJ3 · O(1)
              </p>
            </div>
          </div>

          {/* Mint Halftone Backdrop + Device Frame */}
          <div className="hero-mint-backdrop">
            <div className="hero-phone-frame">
              <div className="hero-phone-island" aria-hidden="true" />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-ink)]">Kola Studio</p>
                  <p className="font-mono text-[11px] text-[var(--color-muted)]">
                    {currentHeight > 0
                      ? `Mainnet #${currentHeight.toLocaleString()}`
                      : 'Parano1d Mainnet'}
                  </p>
                </div>
                <span className="dusk-pill-signal !py-1 !px-2.5 !text-[11px]">
                  <span className="live-dot" aria-hidden="true" />
                  Live
                </span>
              </div>

              <div className="mt-5">
                <p className="text-[11px] text-[var(--color-muted)]">Unified NOID balance</p>
                <p className="font-mono-fig mt-1 text-3xl font-bold tracking-tight text-[var(--color-ink)]">
                  {sampleBalanceNoid.toLocaleString()} NOID
                </p>
                <p className="font-mono-fig mt-1 text-xs text-[var(--color-accent)]">
                  {sampleBalanceUsd} USD · {tokenCount} tokens routed
                </p>
              </div>

              {/* Action Buttons Inside Phone */}
              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <Link
                  href="/deposit"
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--color-paper-2)] py-2.5 no-underline hover:bg-[var(--color-paper-3)]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-ink)]">Deposit</span>
                </Link>
                <Link
                  href="/escrow"
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--color-paper-2)] py-2.5 no-underline hover:bg-[var(--color-paper-3)]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-ink)]">Escrow</span>
                </Link>
                <Link
                  href="/verify"
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--color-paper-2)] py-2.5 no-underline hover:bg-[var(--color-paper-3)]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)]">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-ink)]">Verify</span>
                </Link>
              </div>

              {/* Recent Settled Rows Inside Phone */}
              <div className="mt-5 space-y-2 border-t border-[var(--color-rule)] pt-4">
                <p className="text-[11px] font-medium text-[var(--color-muted)]">Landed today</p>
                <div className="flex items-center justify-between rounded-xl bg-[var(--color-paper-2)] px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0052FF] text-[10px] font-bold text-white">
                      B
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[var(--color-ink)]">Base USDC</p>
                      <p className="text-[10px] text-[var(--color-muted)]">Ceramic Pour-Over</p>
                    </div>
                  </div>
                  <span className="font-mono-fig text-xs font-semibold text-[var(--color-accent)]">
                    +48 NOID
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[var(--color-paper-2)] px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#14F195] text-[10px] font-bold text-[#071A11]">
                      S
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[var(--color-ink)]">Solana</p>
                      <p className="text-[10px] text-[var(--color-muted)]">10-Visit Club Pass</p>
                    </div>
                  </div>
                  <span className="font-mono-fig text-xs font-semibold text-[var(--color-accent)]">
                    +50 NOID
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
