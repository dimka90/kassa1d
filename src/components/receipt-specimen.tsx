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
    <div className="dusk-bone-well">
      <article className="dusk-bone-card space-y-5" aria-label="Portable commerce receipt card">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--color-well-rule)] pb-4">
          <div>
            <p className="font-editorial text-lg font-semibold text-[var(--color-well-ink)]">
              Kassa1d Receipt
            </p>
            <p className="font-mono text-xs text-[var(--color-well-muted)]">
              kassa1d-receipt-v1
            </p>
          </div>
          <span className="rounded-full bg-[var(--color-well-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-accent-deep)]">
            O(1) Verified
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--color-well-rule)] pb-5">
          <span className="text-sm font-medium text-[var(--color-well-muted)]">
            Settled amount
          </span>
          <div className="text-right">
            <p className="font-mono-fig text-4xl font-medium leading-none text-[var(--color-well-ink)]">
              48 <span className="font-sans text-base font-semibold text-[var(--color-accent-deep)]">NOID</span>
            </p>
            {usdEquivalent ? (
              <p className="font-mono-fig mt-1.5 text-xs text-[var(--color-well-muted)]">
                About ${usdEquivalent} USD at live rate
              </p>
            ) : null}
          </div>
        </div>

        <dl className="divide-y divide-[var(--color-well-rule)] text-sm">
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[var(--color-well-muted)]">Merchant</dt>
            <dd className="font-medium text-[var(--color-well-ink)]">Kola Studio Goods</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[var(--color-well-muted)]">Origin rail</dt>
            <dd className="font-medium text-[var(--color-well-ink)]">Base USDC to NOID</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[var(--color-well-muted)]">Escrow rule</dt>
            <dd className="font-medium text-[var(--color-accent-deep)]">
              ABI 3 Pruv (Z3 sat + unsat)
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[var(--color-well-muted)]">Auto-refund height</dt>
            <dd className="font-mono-fig text-xs text-[var(--color-well-ink)]">
              #{refundHeight.toLocaleString()}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col items-start justify-between gap-5 border-t border-[var(--color-well-rule)] pt-5 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-semibold text-[var(--color-well-ink)]">
              Valid offline after block pruning.
            </p>
            <p className="text-sm text-[var(--color-well-muted)]">
              Decode 699-byte NOIDOBJ3 openings or verify SHA-256 receipts in under a second.
            </p>
            <p className="pt-1">
              <Link
                href="/verify"
                className="text-sm font-semibold text-[var(--color-accent-deep)] underline"
              >
                Open offline verifier
              </Link>
            </p>
          </div>

          <div className="shrink-0">
            <QrCodeBox value="https://kassa1d.xyz/verify" size={96} />
          </div>
        </div>
      </article>
    </div>
  );
}
