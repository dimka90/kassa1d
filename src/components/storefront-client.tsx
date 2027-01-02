'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, X } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { formatCleanNumber } from '@/lib/parano1d-bech32';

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
  const [copied, setCopied] = useState(false);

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

  function copyAddr(addr: string) {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="kassa-container audit-shell space-y-12">
      <div className="audit-head">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1>{shop.name}</h1>
            {shop.escrowEnabled ? <span className="dusk-pill-signal">Z3 Pruv Escrow</span> : null}
          </div>
          <p className="mt-3 text-sm text-[var(--color-ink-2)]">
            {shop.category}, {shop.city}
          </p>
          <p className="mt-2 font-mono text-xs text-[var(--color-muted)] break-all">
            Settlement o1 address: {shop.payoutAddress}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 lg:justify-end">
          <Link href={`/till/${shop.slug}`} className="btn btn--secondary">
            Open Counter QR Till
          </Link>
          <Link href="/escrow" className="btn btn--quiet">
            Inspect escrow proof
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {shop.products.map((product) => {
          const usd = noidUsd > 0 ? (product.price * noidUsd).toFixed(2) : null;
          return (
            <article
              key={product.id}
              className="dash-card flex flex-col justify-between overflow-hidden"
            >
              <div>
                {product.imageUrl ? (
                  <div className="aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="space-y-2.5 p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="!text-lg font-semibold">{product.name}</h3>
                    {product.escrowTemplate ? (
                      <span className="shrink-0 text-xs font-medium text-[var(--color-muted)]">
                        {ESCROW_LABELS[product.escrowTemplate] || product.escrowTemplate}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-[var(--color-muted)]">{product.description}</p>
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--color-rule)] p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xl font-bold tabular-nums text-[var(--color-ink)]">
                    {formatCleanNumber(product.price)}{' '}
                    <span className="text-xs font-semibold text-[var(--color-muted)]">
                      {product.asset}
                    </span>
                  </p>
                  {usd ? (
                    <span className="text-xs tabular-nums text-[var(--color-muted)]">
                      About ${usd} USD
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
                  Pay now
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Checkout Modal */}
      {selectedProduct ? (
        <div
          className="kassa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
        >
          <div className="kassa-modal-panel space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
              <div>
                <h2 className="!text-2xl">{selectedProduct.name}</h2>
                <p className="font-mono-fig mt-1 text-sm text-[var(--color-accent-hi)]">
                  {formatCleanNumber(selectedProduct.price)} {selectedProduct.asset}
                  {noidUsd > 0 ? ` (about $${(selectedProduct.price * noidUsd).toFixed(2)} USD)` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Close checkout"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-rule-2)] bg-transparent text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-3)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="dusk-tabs w-full" role="tablist" aria-label="Payment method">
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'direct'}
                onClick={() => setPayTab('direct')}
                className="dusk-tab flex-1"
              >
                Direct NOID (Paramo1d)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'multichain'}
                onClick={() => setPayTab('multichain')}
                className="dusk-tab flex-1"
              >
                Pay from {chains.length || 39} chains
              </button>
            </div>

            {payTab === 'direct' ? (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-3">
                  <QrCodeBox
                    value={shop.payoutAddress}
                    size={172}
                    label="Raw Paramo1d wallet QR (o1…)"
                    sublabel={shop.payoutAddress}
                  />
                  <button
                    type="button"
                    onClick={() => copyAddr(shop.payoutAddress)}
                    className="btn btn--quiet"
                  >
                    <Copy aria-hidden="true" className="h-4 w-4" />
                    {copied ? 'Copied address' : 'Copy o1… address'}
                  </button>
                </div>

                <div className="space-y-3 border-t border-[var(--color-rule)] pt-4">
                  <label
                    htmlFor="checkout-txid"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Paste confirmed Parano1d txid to issue a sealed receipt
                  </label>
                  <input
                    id="checkout-txid"
                    name="txHash"
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="64-character hex Parano1d transaction hash"
                    className="kassa-input font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={submitDirectTx}
                    disabled={verifyingOrder || !txHash.trim()}
                    className="btn btn--primary w-full"
                  >
                    {verifyingOrder
                      ? 'Verifying on Parano1d Mainnet…'
                      : 'Verify on-chain and mint receipt'}
                  </button>
                </div>

                {orderErr ? <div className="dusk-alert-error">{orderErr}</div> : null}

                {verifiedReceipt ? (
                  <div className="dusk-subwell space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--color-success)]">
                        Payment verified and receipt sealed.
                      </p>
                      <button
                        type="button"
                        onClick={() => downloadReceiptJson(verifiedReceipt)}
                        className="btn btn--quiet"
                      >
                        <Download aria-hidden="true" className="h-4 w-4" />
                        Download JSON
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
                      className="block text-sm font-medium text-[var(--color-ink-2)]"
                    >
                      Origin chain ({chains.length || 39} live)
                    </label>
                    <select
                      id="modal-chain"
                      value={selectedChain}
                      onChange={(e) => setSelectedChain(e.target.value)}
                      className="kassa-input mt-2"
                    >
                      {chains.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label} ({c.tokenCount})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="modal-asset"
                      className="block text-sm font-medium text-[var(--color-ink-2)]"
                    >
                      Asset
                    </label>
                    <select
                      id="modal-asset"
                      value={selectedAssetId}
                      onChange={(e) => setSelectedAssetId(e.target.value)}
                      className="kassa-input mt-2"
                    >
                      {chainTokens.map((t) => (
                        <option key={t.assetId} value={t.assetId}>
                          {t.symbol}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-refund"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Origin-chain refund address (for live deposit)
                  </label>
                  <input
                    id="modal-refund"
                    type="text"
                    value={refundAddr}
                    onChange={(e) => setRefundAddr(e.target.value)}
                    placeholder="Your refund wallet on the origin chain"
                    className="kassa-input mt-2 font-mono text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(true)}
                    disabled={inlineQuoting || !selectedAssetId}
                    className="btn btn--primary flex-1"
                  >
                    {inlineQuoting
                      ? 'Quoting…'
                      : `Get 1Click quote (${formatCleanNumber(estimatedOriginAmount, 4)} ${activeToken?.symbol || ''})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(false)}
                    disabled={inlineQuoting || !selectedAssetId || !refundAddr.trim()}
                    className="btn btn--secondary flex-1"
                  >
                    Mint deposit address
                  </button>
                </div>

                {inlineQuoteErr ? <div className="dusk-alert-error">{inlineQuoteErr}</div> : null}

                {inlineQuote ? (
                  <div className="dusk-subwell space-y-3 text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[var(--color-accent-hi)]">
                        {inlineQuote.originChainLabel} to Parano1d NOID
                      </span>
                      <span className="font-mono-fig text-xs text-[var(--color-muted)]">
                        About {inlineQuote.timeEstimateSeconds}s
                      </span>
                    </div>
                    <p className="font-mono-fig text-sm text-[var(--color-ink)]">
                      Send {inlineQuote.amountInFormatted} {inlineQuote.originSymbol} (about $
                      {inlineQuote.estimatedUsd.toFixed(2)}) for{' '}
                      {formatCleanNumber(inlineQuote.estimatedNoidOut, 2)} NOID
                    </p>
                    {inlineQuote.oneClickSignature ? (
                      <p className="truncate font-mono text-xs text-[var(--color-accent-hi)]">
                        Signed: {inlineQuote.oneClickSignature}
                      </p>
                    ) : null}
                    {inlineQuote.depositAddress ? (
                      <div className="flex flex-col items-center gap-2 pt-2">
                        <QrCodeBox
                          value={inlineQuote.depositAddress}
                          size={140}
                          label={`${inlineQuote.originChainLabel} deposit QR`}
                          sublabel={inlineQuote.depositAddress}
                        />
                      </div>
                    ) : inlineQuote.note ? (
                      <p className="text-xs text-[var(--color-muted)]">{inlineQuote.note}</p>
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
