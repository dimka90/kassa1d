'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Package,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { formatCleanNumber, shortParano1dAddress } from '@/lib/parano1d-bech32';

export interface StorefrontProduct {
  id: string;
  name: string;
  price: number;
  asset: string;
  description: string;
  escrowTemplate?: string;
  imageUrl?: string;
}

const ESCROW_LABELS: Record<string, string> = {
  kassa_escrow: 'Delivery escrow',
  kassa_pass: 'Prepaid pass',
  kassa_milestone: 'Milestone escrow',
};

export interface StorefrontShop {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  escrowEnabled: boolean;
  products: StorefrontProduct[];
}

interface ChainSummary {
  id: string;
  label: string;
  tokenCount: number;
}

interface OneClickToken {
  assetId: string;
  blockchain: string;
  symbol: string;
  price: number;
}

interface InlineQuote {
  mode: string;
  originChainLabel: string;
  originSymbol: string;
  amountInFormatted: string;
  estimatedUsd: number;
  estimatedNoidOut: number;
  noidUsdRate: number;
  depositAddress?: string;
  timeEstimateSeconds: number;
  oneClickSignature?: string;
  note?: string;
}

interface StorefrontClientProps {
  shop: StorefrontShop;
  initialNoidUsd: number;
}

function storeMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'KS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function StorefrontClient({ shop, initialNoidUsd }: StorefrontClientProps) {
  const [noidUsd] = useState(initialNoidUsd);

  // Live 39-chain registry for inline checkout
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [selectedChain, setSelectedChain] = useState('sol');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [refundAddr, setRefundAddr] = useState('');
  const [inlineQuoting, setInlineQuoting] = useState(false);
  const [inlineQuoteErr, setInlineQuoteErr] = useState('');
  const [inlineQuote, setInlineQuote] = useState<InlineQuote | null>(null);

  // Checkout Modal State
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [payTab, setPayTab] = useState<'direct' | 'multichain'>('direct');
  const [txHash, setTxHash] = useState('');
  const [verifyingOrder, setVerifyingOrder] = useState(false);
  const [orderErr, setOrderErr] = useState('');
  const [verifiedReceipt, setVerifiedReceipt] = useState<Record<string, unknown> | null>(null);
  const [copiedStoreAddr, setCopiedStoreAddr] = useState(false);
  const [copiedCheckoutAddr, setCopiedCheckoutAddr] = useState(false);

  useEffect(() => {
    fetch('/api/multichain/tokens')
      .then((r) => r.json())
      .then((mcData) => {
        if (mcData?.ok) {
          setChains(mcData.chains || []);
          setTokens(mcData.tokens || []);
        }
      })
      .catch(() => {
        // Direct Parano1d NOID checkout remains available even if 1Click is unreachable
      });
  }, []);

  const chainTokens = useMemo(
    () => tokens.filter((t) => t.blockchain === selectedChain),
    [tokens, selectedChain]
  );

  useEffect(() => {
    if (chainTokens.length === 0) return;
    const preferred =
      chainTokens.find((t) => t.symbol === 'USDC') ||
      chainTokens.find((t) => t.symbol === 'USDT') ||
      chainTokens[0];
    setSelectedAssetId(preferred.assetId);
    setInlineQuote(null);
  }, [chainTokens]);

  const activeToken = useMemo(
    () => tokens.find((t) => t.assetId === selectedAssetId) || null,
    [tokens, selectedAssetId]
  );

  const estimatedOriginAmount = useMemo(() => {
    if (!selectedProduct || noidUsd <= 0) return 10;
    const targetUsd = selectedProduct.price * noidUsd * 1.01;
    if (activeToken && activeToken.price > 0) {
      return Number((targetUsd / activeToken.price).toFixed(activeToken.price > 50 ? 6 : 2));
    }
    return Number(targetUsd.toFixed(2));
  }, [selectedProduct, noidUsd, activeToken]);

  async function requestInlineMultichainQuote(dry: boolean) {
    if (!selectedProduct || !selectedAssetId) return;
    setInlineQuoting(true);
    setInlineQuoteErr('');
    try {
      const res = await fetch('/api/multichain/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAssetId: selectedAssetId,
          amountIn: estimatedOriginAmount,
          destinationParano1dAddress: shop.payoutAddress,
          originRefundAddress: refundAddr.trim() || undefined,
          dry,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not compute 39-chain quote.');
      setInlineQuote(data.quote);
    } catch (err) {
      setInlineQuoteErr(err instanceof Error ? err.message : 'Quote failed.');
    } finally {
      setInlineQuoting(false);
    }
  }

  async function submitDirectTx() {
    if (!selectedProduct || !txHash.trim()) return;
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

  function downloadReceiptJson(receiptObj: Record<string, unknown>) {
    const blob = new Blob([JSON.stringify(receiptObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kassa1d-receipt-${String(receiptObj.orderId || 'verified')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-[1060px] px-5 py-7 sm:px-8 sm:py-10 space-y-8">
      {/* Clean Boutique Storefront Header */}
      <section className="dash-card p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-sm font-bold text-[var(--color-paper)]">
              {storeMonogram(shop.name)}
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
                  {shop.name}
                </h1>
                {shop.escrowEnabled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-success)] whitespace-nowrap">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Buyer protected
                  </span>
                ) : null}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
                <span>
                  {shop.category}, {shop.city}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(shop.payoutAddress);
                    setCopiedStoreAddr(true);
                    setTimeout(() => setCopiedStoreAddr(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-2.5 py-0.5 font-mono text-xs text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)]"
                >
                  <span>{shortParano1dAddress(shop.payoutAddress, 5)}</span>
                  {copiedStoreAddr ? (
                    <Check className="h-3 w-3 text-[var(--color-success)]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href={`/till/${shop.slug}`} className="btn btn--quiet">
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Counter QR Till
            </Link>
            <Link href="/verify" className="btn btn--quiet">
              Verify receipt
            </Link>
          </div>
        </div>
      </section>

      {/* Product Catalog Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {shop.products.map((product) => {
          const usd = noidUsd > 0 ? (product.price * noidUsd).toFixed(2) : null;
          return (
            <article
              key={product.id}
              className="dash-card group flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--color-muted)]">
                      <Package className="h-8 w-8 opacity-35" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="space-y-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="!text-base font-semibold leading-snug text-[var(--color-ink)]">
                      {product.name}
                    </h2>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                    {product.description}
                  </p>
                  {product.escrowTemplate ? (
                    <p className="pt-0.5 text-xs font-medium text-[var(--color-success)]">
                      {ESCROW_LABELS[product.escrowTemplate] || 'Protected checkout'}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-3.5 border-t border-[var(--color-rule)] p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xl font-bold tabular-nums text-[var(--color-ink)]">
                    {formatCleanNumber(product.price, 2)}{' '}
                    <span className="text-xs font-semibold text-[var(--color-muted)]">
                      {product.asset}
                    </span>
                  </p>
                  {usd ? (
                    <span className="text-xs tabular-nums text-[var(--color-muted)]">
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
                    setInlineQuote(null);
                    setInlineQuoteErr('');
                  }}
                  className="btn btn--primary w-full"
                >
                  Buy now
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Buyer Checkout Modal */}
      {selectedProduct ? (
        <div
          className="kassa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedProduct(null);
          }}
        >
          <div className="kassa-modal-panel space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {selectedProduct.imageUrl ? (
                  <img
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="h-14 w-14 shrink-0 rounded-xl border border-[var(--color-rule)] object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <h2 className="truncate !text-lg font-semibold text-[var(--color-ink)]">
                    {selectedProduct.name}
                  </h2>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-ink-2)]">
                    {formatCleanNumber(selectedProduct.price, 2)} {selectedProduct.asset}
                    {noidUsd > 0
                      ? ` (~$${(selectedProduct.price * noidUsd).toFixed(2)} USD)`
                      : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Close checkout"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="kassa-groove flex w-full" role="tablist" aria-label="Payment method">
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'direct'}
                onClick={() => setPayTab('direct')}
                className="kassa-groove-item flex-1"
              >
                Direct NOID
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'multichain'}
                onClick={() => setPayTab('multichain')}
                className="kassa-groove-item flex-1"
              >
                Pay from {chains.length || 39} chains
              </button>
            </div>

            {payTab === 'direct' ? (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-3">
                  <QrCodeBox
                    value={shop.payoutAddress}
                    size={168}
                    label="Parano1d payment QR"
                    sublabel={shortParano1dAddress(shop.payoutAddress, 6)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(shop.payoutAddress);
                      setCopiedCheckoutAddr(true);
                      setTimeout(() => setCopiedCheckoutAddr(false), 1800);
                    }}
                    className="btn btn--quiet"
                  >
                    {copiedCheckoutAddr ? (
                      <>
                        <Check aria-hidden="true" className="h-4 w-4 text-[var(--color-success)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="h-4 w-4" />
                        Copy address
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-3 border-t border-[var(--color-rule)] pt-4">
                  <label
                    htmlFor="checkout-txid"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Paste Parano1d transaction hash to generate your receipt
                  </label>
                  <input
                    id="checkout-txid"
                    name="txHash"
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="64-character Parano1d transaction hash"
                    className="app-input font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={submitDirectTx}
                    disabled={verifyingOrder || !txHash.trim()}
                    className="btn btn--primary w-full"
                  >
                    {verifyingOrder ? 'Verifying payment…' : 'Confirm payment'}
                  </button>
                </div>

                {orderErr ? <div className="dusk-alert-error">{orderErr}</div> : null}

                {verifiedReceipt ? (
                  <div className="dusk-subwell space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--color-success)]">
                        Payment verified and receipt issued.
                      </p>
                      <button
                        type="button"
                        onClick={() => downloadReceiptJson(verifiedReceipt)}
                        className="btn btn--quiet"
                      >
                        <Download aria-hidden="true" className="h-4 w-4" />
                        Download receipt
                      </button>
                    </div>
                    <pre className="dusk-code max-h-44">
                      {JSON.stringify(verifiedReceipt, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="modal-chain"
                      className="block text-xs font-medium text-[var(--color-ink-2)]"
                    >
                      Network ({chains.length || 39} supported)
                    </label>
                    <div className="relative mt-1.5">
                      <select
                        id="modal-chain"
                        value={selectedChain}
                        onChange={(e) => setSelectedChain(e.target.value)}
                        className="app-input appearance-none pr-9"
                      >
                        {chains.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="modal-asset"
                      className="block text-xs font-medium text-[var(--color-ink-2)]"
                    >
                      Token
                    </label>
                    <div className="relative mt-1.5">
                      <select
                        id="modal-asset"
                        value={selectedAssetId}
                        onChange={(e) => setSelectedAssetId(e.target.value)}
                        className="app-input appearance-none pr-9"
                      >
                        {chainTokens.map((t) => (
                          <option key={t.assetId} value={t.assetId}>
                            {t.symbol}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-refund"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Refund address on origin chain
                  </label>
                  <input
                    id="modal-refund"
                    type="text"
                    value={refundAddr}
                    onChange={(e) => setRefundAddr(e.target.value)}
                    placeholder="Your wallet address on the selected chain"
                    className="app-input mt-1.5 font-mono text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(true)}
                    disabled={inlineQuoting || !selectedAssetId}
                    className="btn btn--primary flex-1"
                  >
                    {inlineQuoting ? 'Quoting…' : 'Preview quote'}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(false)}
                    disabled={inlineQuoting || !selectedAssetId || !refundAddr.trim()}
                    className="btn btn--quiet flex-1"
                  >
                    Get deposit address
                  </button>
                </div>

                {inlineQuoteErr ? <div className="dusk-alert-error">{inlineQuoteErr}</div> : null}

                {inlineQuote ? (
                  <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4 space-y-2.5 text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-[var(--color-ink)]">
                        {inlineQuote.originChainLabel} to NOID
                      </span>
                      <span className="text-xs tabular-nums text-[var(--color-muted)]">
                        ~{inlineQuote.timeEstimateSeconds}s
                      </span>
                    </div>
                    <p className="text-sm tabular-nums text-[var(--color-ink-2)]">
                      Send {inlineQuote.amountInFormatted} {inlineQuote.originSymbol} (~$
                      {inlineQuote.estimatedUsd.toFixed(2)}) for{' '}
                      {formatCleanNumber(inlineQuote.estimatedNoidOut, 2)} NOID
                    </p>
                    {inlineQuote.depositAddress ? (
                      <div className="pt-2 flex flex-col items-center gap-2 border-t border-[var(--color-rule)]">
                        <QrCodeBox value={inlineQuote.depositAddress} size={140} />
                        <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                          {inlineQuote.depositAddress}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
