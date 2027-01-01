'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, QrCode, ShieldCheck, X } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { formatCleanNumber } from '@/lib/parano1d-bech32';

interface Product {
  id: string;
  name: string;
  price: number;
  asset: string;
  description: string;
  escrowTemplate?: string;
}

interface Shop {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  escrowEnabled: boolean;
  products: Product[];
}

export default function StorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || 'kola-studio');

  const [shop, setShop] = useState<Shop | null>(null);
  const [noidUsd, setNoidUsd] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Checkout Modal State
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [payTab, setPayTab] = useState<'direct' | 'multichain'>('direct');
  const [txHash, setTxHash] = useState('');
  const [verifyingOrder, setVerifyingOrder] = useState(false);
  const [orderErr, setOrderErr] = useState('');
  const [verifiedReceipt, setVerifiedReceipt] = useState<Record<string, unknown> | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`/api/shops?slug=${encodeURIComponent(slug)}`).then((r) => r.json()),
      fetch('/api/parano1d/network')
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(([shopData, netData]) => {
        if (!shopData.ok || !shopData.shop) {
          setNotFound(true);
        } else {
          setShop(shopData.shop);
        }
        if (netData?.ok && netData.price?.usdPerNoid) {
          setNoidUsd(Number(netData.price.usdPerNoid));
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  async function submitDirectTx() {
    if (!shop || !selectedProduct || !txHash.trim()) return;
    setVerifyingOrder(true);
    setOrderErr('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopSlug: shop.slug,
          item: selectedProduct.name,
          amount: selectedProduct.price,
          asset: selectedProduct.asset,
          txHash: txHash.trim(),
          paymentRail: 'Parano1d Direct NOID',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Transaction verification failed.');
      setVerifiedReceipt(data.order?.receipt || data.order);
    } catch (err) {
      setOrderErr(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyingOrder(false);
    }
  }

  function copyAddr(addr: string) {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="kassa-container py-16 text-sm text-[var(--color-muted)]">
        Loading storefront...
      </div>
    );
  }

  if (notFound || !shop) {
    return (
      <div className="kassa-container py-16">
        <h1 className="font-editorial text-3xl font-bold text-[var(--color-ink)]">
          Storefront not found
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          This store slug does not exist yet. Create one in Merchant Studio.
        </p>
        <Link href="/dashboard" className="kassa-btn-primary mt-5 no-underline">
          Open Merchant Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="kassa-container py-10">
      <div className="flex flex-col gap-4 border-b border-[var(--color-rule)] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
              {shop.name}
            </h1>
            {shop.escrowEnabled ? (
              <span className="kassa-seal">
                <ShieldCheck className="h-3.5 w-3.5" />
                Z3 Pruv Escrow
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm text-[var(--color-ink-2)]">
            {shop.category} | {shop.city}
          </p>
          <p className="mt-1.5 font-mono text-xs text-[var(--color-muted)] break-all">
            Settlement o1 address: {shop.payoutAddress}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link href={`/till/${shop.slug}`} className="kassa-btn-secondary !min-h-10 no-underline">
            <QrCode className="h-4 w-4" />
            Open Counter QR Till
          </Link>
          <Link href="/escrow" className="kassa-btn-secondary !min-h-10 no-underline">
            Inspect Escrow Proof
          </Link>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {shop.products.map((product) => {
          const usd = noidUsd > 0 ? (product.price * noidUsd).toFixed(2) : null;
          return (
            <div key={product.id} className="kassa-card flex flex-col justify-between p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-[var(--color-ink)]">{product.name}</h2>
                  {product.escrowTemplate ? (
                    <span className="shrink-0 rounded bg-[var(--color-paper-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-ink-2)]">
                      {product.escrowTemplate}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
                  {product.description}
                </p>
              </div>

              <div className="mt-6 border-t border-[var(--color-rule)] pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="fig font-editorial text-2xl font-bold text-[var(--color-ink)]">
                    {formatCleanNumber(product.price)}{' '}
                    <span className="font-mono text-xs font-semibold text-[var(--color-accent)]">
                      {product.asset}
                    </span>
                  </p>
                  {usd ? (
                    <span className="fig font-mono text-xs text-[var(--color-muted)]">
                      ~${usd} USD
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(product);
                    setPayTab('direct');
                    setTxHash('');
                    setOrderErr('');
                    setVerifiedReceipt(null);
                  }}
                  className="kassa-btn-primary mt-4 w-full"
                >
                  Pay with NOID or 39 Chains
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Checkout Modal */}
      {selectedProduct ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="kassa-card relative max-h-[92vh] w-full max-w-lg overflow-y-auto p-6">
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              aria-label="Close checkout"
              className="absolute right-4 top-4 rounded p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="font-editorial text-2xl font-bold text-[var(--color-ink)]">
              {selectedProduct.name}
            </h3>
            <p className="fig mt-1 font-mono text-sm font-bold text-[var(--color-accent)]">
              {formatCleanNumber(selectedProduct.price)} {selectedProduct.asset}
              {noidUsd > 0 ? ` (~$${(selectedProduct.price * noidUsd).toFixed(2)} USD)` : ''}
            </p>

            <div className="kassa-tab-bar mt-4 w-full">
              <button
                type="button"
                data-active={payTab === 'direct'}
                onClick={() => setPayTab('direct')}
                className="kassa-tab flex-1"
              >
                Direct NOID (Paramo1d)
              </button>
              <button
                type="button"
                data-active={payTab === 'multichain'}
                onClick={() => setPayTab('multichain')}
                className="kassa-tab flex-1"
              >
                Pay from 39 Chains
              </button>
            </div>

            {payTab === 'direct' ? (
              <div className="mt-5 space-y-4">
                <div className="flex flex-col items-center">
                  <QrCodeBox
                    value={shop.payoutAddress}
                    size={172}
                    label="Raw Paramo1d Wallet QR (o1...)"
                    sublabel={shop.payoutAddress}
                  />
                  <button
                    type="button"
                    onClick={() => copyAddr(shop.payoutAddress)}
                    className="kassa-btn-secondary mt-3 !min-h-8 !px-3 !text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? 'Copied address' : 'Copy o1... address'}
                  </button>
                </div>

                <div className="border-t border-[var(--color-rule)] pt-4">
                  <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                    Paste confirmed Parano1d txid to verify &amp; issue portable receipt
                  </label>
                  <input
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="64-character hex Parano1d transaction hash"
                    className="kassa-input mt-1.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={submitDirectTx}
                    disabled={verifyingOrder || !txHash.trim()}
                    className="kassa-btn-accent mt-3 w-full"
                  >
                    {verifyingOrder
                      ? 'Verifying on Parano1d Mainnet...'
                      : 'Verify On-Chain & Mint Receipt'}
                  </button>
                </div>

                {orderErr ? (
                  <p className="rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                    {orderErr}
                  </p>
                ) : null}

                {verifiedReceipt ? (
                  <div className="rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)]">
                      <CheckCircle2 className="h-4 w-4" />
                      Payment verified &amp; portable receipt sealed
                    </p>
                    <pre className="mt-2 max-h-44 overflow-auto rounded bg-[var(--color-ink)] p-3 font-mono text-[11px] text-[var(--color-paper)]">
                      {JSON.stringify(verifiedReceipt, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <p className="text-sm leading-relaxed text-[var(--color-ink-2)]">
                  Pay this merchant from Bitcoin, Ethereum, Solana, Base, Arbitrum, Zcash, TRON,
                  TON, Stellar, or 30 other chains. 1Click routes your deposit into NOID settled to{' '}
                  <span className="font-mono text-xs">{shop.name}</span>.
                </p>
                <div className="rounded border border-[var(--color-rule)] bg-[var(--color-paper-hi)] p-3 font-mono text-xs text-[var(--color-ink)] break-all">
                  Destination: {shop.payoutAddress}
                </div>
                <Link href="/deposit" className="kassa-btn-primary w-full no-underline">
                  Continue in 39-Chain Deposit Desk
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
