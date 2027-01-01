'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Copy } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';

interface TillClientProps {
  shop: {
    slug: string;
    name: string;
    category: string;
    city: string;
    payoutAddress: string;
  };
}

export function TillClient({ shop }: TillClientProps) {
  const [tab, setTab] = useState<'paramo1d' | 'web'>('paramo1d');
  const [copied, setCopied] = useState(false);

  const webCheckoutUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/store/${shop.slug}`
      : `https://kassa1d.xyz/store/${shop.slug}`;

  function copyValue(val: string) {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const qrValue = tab === 'paramo1d' ? shop.payoutAddress : webCheckoutUrl;

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-xl dusk-bone-well">
        <div className="dusk-bone-card space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-well-rule)] pb-4">
            <div>
              <h1 className="!text-3xl text-[var(--color-well-ink)]">{shop.name}</h1>
              <p className="mt-1 text-sm text-[var(--color-well-muted)]">
                {shop.category}, {shop.city}
              </p>
            </div>
            <span className="rounded-full bg-[var(--color-well-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-accent-deep)]">
              Counter QR Till
            </span>
          </div>

          <div
            className="flex border-b border-[var(--color-well-rule)]"
            role="tablist"
            aria-label="Counter QR mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'paramo1d'}
              onClick={() => setTab('paramo1d')}
              className={`flex-1 min-h-11 text-sm font-medium cursor-pointer ${
                tab === 'paramo1d'
                  ? 'border-b-2 border-[var(--color-accent-deep)] text-[var(--color-well-ink)]'
                  : 'text-[var(--color-well-muted)]'
              }`}
            >
              Parano1d Wallet QR
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'web'}
              onClick={() => setTab('web')}
              className={`flex-1 min-h-11 text-sm font-medium cursor-pointer ${
                tab === 'web'
                  ? 'border-b-2 border-[var(--color-accent-deep)] text-[var(--color-well-ink)]'
                  : 'text-[var(--color-well-muted)]'
              }`}
            >
              39-Chain Web QR
            </button>
          </div>

          <div className="flex flex-col items-center">
            <QrCodeBox
              value={qrValue}
              size={240}
              label={
                tab === 'paramo1d'
                  ? 'Scan with Paramo1d Android wallet'
                  : 'Scan with any phone camera (39 chains)'
              }
              sublabel={qrValue}
            />
          </div>

          <p className="text-sm text-[var(--color-well-muted)]">
            {tab === 'paramo1d'
              ? 'Encodes strictly the raw canonical bech32m o1… address with zero URL prefix so the Paramo1d wallet scanner accepts it immediately.'
              : 'Opens the buyer storefront in any mobile browser to pay from Bitcoin, Ethereum, Solana, Base, or 35 other chains into NOID.'}
          </p>

          <div className="flex flex-wrap gap-3 border-t border-[var(--color-well-rule)] pt-5">
            <button type="button" onClick={() => copyValue(qrValue)} className="btn btn--primary">
              <Copy aria-hidden="true" className="h-4 w-4" />
              {copied ? 'Copied' : tab === 'paramo1d' ? 'Copy o1… address' : 'Copy checkout link'}
            </button>
            <Link href={`/store/${shop.slug}`} className="btn btn--well">
              Back to storefront
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
