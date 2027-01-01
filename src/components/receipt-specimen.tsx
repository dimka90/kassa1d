'use client';

import Link from 'next/link';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { KassaLogo } from './kassa-logo';
import { QrCodeBox } from './ui/qr-code-box';

interface ReceiptSpecimenProps {
  currentHeight: number;
  noidUsdPrice: number;
}

export function ReceiptSpecimen({ currentHeight, noidUsdPrice }: ReceiptSpecimenProps) {
  const refundHeight = currentHeight > 0 ? currentHeight + 20_160 : 467_280;
  const usdEquivalent = noidUsdPrice > 0 ? (48 * noidUsdPrice).toFixed(2) : null;

  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <div
        className="absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-[6px] bg-[var(--color-ink)]"
        aria-hidden="true"
      />
      <div className="relative rounded-[6px] border border-[var(--color-ink)] bg-[var(--color-cotton)] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-dashed border-[var(--color-rule-2)] pb-4">
          <div className="flex items-center gap-2.5">
            <KassaLogo size={32} />
            <div>
              <p className="text-sm font-bold text-[var(--color-ink)]">Kassa1d</p>
              <p className="font-mono text-[11px] text-[var(--color-muted)]">
                Portable commerce receipt
              </p>
            </div>
          </div>
          <span className="kassa-seal shrink-0 whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5" />
            O(1) Verified
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-[var(--color-rule-2)] py-5">
          <span className="text-xs font-medium text-[var(--color-muted)]">Settled amount</span>
          <div className="text-right">
            <p className="fig font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
              48 <span className="font-mono text-base font-semibold text-[var(--color-accent)]">NOID</span>
            </p>
            {usdEquivalent ? (
              <p className="fig font-mono text-xs text-[var(--color-muted)]">
                ~${usdEquivalent} USD at live market rate
              </p>
            ) : null}
          </div>
        </div>

        <dl className="space-y-2.5 border-b border-dashed border-[var(--color-rule-2)] py-4 text-xs">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--color-muted)]">Merchant</dt>
            <dd className="font-mono font-medium text-[var(--color-ink)]">Kola Studio Goods</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--color-muted)]">Route</dt>
            <dd className="font-mono font-medium text-[var(--color-ink)]">Base USDC to NOID</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--color-muted)]">Escrow rule</dt>
            <dd className="font-mono font-semibold text-[var(--color-accent)]">
              ABI 3 Pruv (Z3 sat + unsat)
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--color-muted)]">Auto-refund height</dt>
            <dd className="fig font-mono font-medium text-[var(--color-ink)]">
              #{refundHeight.toLocaleString()}
            </dd>
          </div>
        </dl>

        <div className="flex items-center justify-between gap-4 pt-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Valid offline, forever
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
              Survives block body pruning. Inspect or re-verify any proof in under a second.
            </p>
            <Link
              href="/verify"
              className="mt-2.5 inline-block font-mono text-xs font-semibold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
            >
              Open offline verifier
            </Link>
          </div>

          <div className="shrink-0">
            <QrCodeBox
              value="https://kassa1d.xyz/verify"
              size={84}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
