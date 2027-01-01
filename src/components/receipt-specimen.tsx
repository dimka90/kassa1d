'use client';

import Link from 'next/link';
import { QrCodeBox } from './ui/qr-code-box';

interface ReceiptSpecimenProps {
  currentHeight: number;
  noidUsdPrice: number;
}

export function ReceiptSpecimen({ currentHeight, noidUsdPrice }: ReceiptSpecimenProps) {
  const refundHeight = currentHeight > 0 ? currentHeight + 20_160 : 467_280;
  const usdEquivalent = noidUsdPrice > 0 ? (48 * noidUsdPrice).toFixed(2) : null;

  return (
    <article className="specimen-frame" aria-label="Portable commerce receipt specimen">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--color-rule-2)] pb-4">
        <div>
          <p className="font-editorial text-xl text-[var(--color-ink)]">Kassa1d Receipt</p>
          <p className="font-mono text-xs text-[var(--color-muted)]">
            Schema kassa1d-receipt-v1
          </p>
        </div>
        <span className="specimen-stamp">O(1) Verified</span>
      </div>

      <div className="guide my-6 border-b border-[var(--color-guide)] py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <span className="text-sm font-medium text-[var(--color-muted)]">Settled amount</span>
          <div className="text-right">
            <p className="font-mono-fig text-4xl leading-none text-[var(--color-ink)]">
              48 <span className="font-sans text-base font-medium text-[var(--color-accent)]">NOID</span>
            </p>
            {usdEquivalent ? (
              <p className="fig mt-2 font-mono text-xs text-[var(--color-muted)]">
                About ${usdEquivalent} USD at live rate
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <dl className="divide-y divide-[var(--color-rule)] text-sm">
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-[var(--color-muted)]">Merchant</dt>
          <dd className="font-mono text-xs text-[var(--color-ink)]">Kola Studio Goods</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-[var(--color-muted)]">Origin rail</dt>
          <dd className="font-mono text-xs text-[var(--color-ink)]">Base USDC to NOID</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-[var(--color-muted)]">Escrow proof</dt>
          <dd className="font-mono text-xs text-[var(--color-accent)]">
            ABI 3 Pruv (Z3 sat + unsat)
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-[var(--color-muted)]">Auto-refund height</dt>
          <dd className="fig font-mono text-xs text-[var(--color-ink)]">
            #{refundHeight.toLocaleString()}
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-col items-start justify-between gap-6 border-t border-[var(--color-rule-2)] pt-6 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-[var(--color-ink)]">
            Valid offline after block pruning.
          </p>
          <p className="text-sm text-[var(--color-muted)]">
            Decode canonical 699-byte openings or verify SHA-256 receipts in under a second.
          </p>
          <p className="pt-1">
            <Link href="/verify" className="text-sm font-medium text-[var(--color-ink)]">
              Open offline verifier
            </Link>
          </p>
        </div>

        <div className="shrink-0">
          <QrCodeBox value="https://kassa1d.xyz/verify" size={96} />
        </div>
      </div>
    </article>
  );
}
