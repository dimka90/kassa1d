'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Copy, Globe2, ShieldCheck, Smartphone } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';

interface Shop {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
}

export default function CounterQrTillPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || 'kola-studio');
  const [shop, setShop] = useState<Shop | null>(null);
  const [tab, setTab] = useState<'paramo1d' | 'web'>('paramo1d');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/shops?slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && d.shop) setShop(d.shop);
      });
  }, [slug]);

  const webCheckoutUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/store/${slug}`
      : `https://kassa1d.xyz/store/${slug}`;

  function copyValue(val: string) {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!shop) {
    return (
      <div className="kassa-container py-16 text-sm text-[var(--color-muted)]">
        Loading Counter QR Till...
      </div>
    );
  }

  const qrValue = tab === 'paramo1d' ? shop.payoutAddress : webCheckoutUrl;

  return (
    <div className="kassa-container py-10">
      <div className="mx-auto max-w-md text-center">
        <span className="kassa-seal">
          <ShieldCheck className="h-3.5 w-3.5" />
          Counter QR Till
        </span>
        <h1 className="mt-3 font-editorial text-4xl font-bold text-[var(--color-ink)]">
          {shop.name}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {shop.category} | {shop.city}
        </p>

        {/* Two explicit tabs respecting Paramo1d's strict raw o1... QR parser rule */}
        <div className="kassa-tab-bar mt-6 w-full">
          <button
            type="button"
            data-active={tab === 'paramo1d'}
            onClick={() => setTab('paramo1d')}
            className="kassa-tab flex-1 inline-flex items-center justify-center gap-1.5"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Parano1d Wallet QR
          </button>
          <button
            type="button"
            data-active={tab === 'web'}
            onClick={() => setTab('web')}
            className="kassa-tab flex-1 inline-flex items-center justify-center gap-1.5"
          >
            <Globe2 className="h-3.5 w-3.5" />
            39-Chain Web QR
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center">
          <QrCodeBox
            value={qrValue}
            size={240}
            label={
              tab === 'paramo1d'
                ? 'Scan with Paramo1d Android Wallet'
                : 'Scan with Any Phone Camera (39 Chains)'
            }
            sublabel={qrValue}
          />
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[var(--color-muted)]">
          {tab === 'paramo1d'
            ? 'Encodes strictly the raw canonical bech32m o1... address with zero URL prefix so the official Paramo1d wallet scanner accepts it immediately.'
            : 'Opens the buyer storefront in any mobile browser to pay from Bitcoin, Ethereum, Solana, Base, or 35 other chains into NOID.'}
        </p>

        <div className="mt-5 flex justify-center gap-2.5">
          <button
            type="button"
            onClick={() => copyValue(qrValue)}
            className="kassa-btn-primary !min-h-10"
          >
            <Copy className="h-4 w-4" />
            {copied ? 'Copied' : tab === 'paramo1d' ? 'Copy o1... Address' : 'Copy Checkout Link'}
          </button>
          <Link href={`/store/${shop.slug}`} className="kassa-btn-secondary !min-h-10 no-underline">
            Back to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
