'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Download, QrCode, ShieldCheck, X } from 'lucide-react';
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
  note?: string;
}

export default function StorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || 'kola-studio');

  const [shop, setShop] = useState<Shop | null>(null);
  const [noidUsd, setNoidUsd] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Live 39-chain registry for inline checkout
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [selectedChain, setSelectedChain] = useState('base');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [refundAddr, setRefundAddr] = useState('');
  const [inlineQuoting, setInlineQuoting] = useState(false);
  const [inlineQuoteErr, setInlineQuoteErr] = useState('');
  const [inlineQuote, setInlineQuote] = useState<InlineQuote | null>(null);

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
      fetch('/api/multichain/tokens')
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(([shopData, netData, mcData]) => {
        if (!shopData.ok || !shopData.shop) {
          setNotFound(true);
        } else {
          setShop(shopData.shop);
        }
        if (netData?.ok && netData.price?.usdPerNoid) {
          setNoidUsd(Number(netData.price.usdPerNoid));
        }
        if (mcData?.ok) {
          setChains(mcData.chains || []);
          setTokens(mcData.tokens || []);
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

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
    const targetUsd = selectedProduct.price * noidUsd * 1.01; // 1% solver/slippage buffer
    if (activeToken && activeToken.price > 0) {
      return Number((targetUsd / activeToken.price).toFixed(activeToken.price > 50 ? 6 : 2));
    }
    return Number(targetUsd.toFixed(2));
  }, [selectedProduct, noidUsd, activeToken]);

  async function requestInlineMultichainQuote(dry: boolean) {
    if (!shop || !selectedProduct || !selectedAssetId) return;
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
                    setInlineQuote(null);
                    setInlineQuoteErr('');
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
                Pay from {chains.length || 39} Chains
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
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)]">
                        <CheckCircle2 className="h-4 w-4" />
                        Payment verified &amp; receipt sealed
                      </p>
                      <button
                        type="button"
                        onClick={() => downloadReceiptJson(verifiedReceipt)}
                        className="kassa-btn-secondary !min-h-7 !px-2.5 !text-[11px]"
                      >
                        <Download className="h-3 w-3" />
                        Download JSON
                      </button>
                    </div>
                    <pre className="mt-2 max-h-44 overflow-auto rounded bg-[var(--color-ink)] p-3 font-mono text-[11px] text-[var(--color-paper)]">
                      {JSON.stringify(verifiedReceipt, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                      Origin chain ({chains.length || 39} live)
                    </label>
                    <select
                      value={selectedChain}
                      onChange={(e) => setSelectedChain(e.target.value)}
                      className="kassa-input mt-1 text-xs"
                    >
                      {chains.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label} ({c.tokenCount})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                      Asset
                    </label>
                    <select
                      value={selectedAssetId}
                      onChange={(e) => setSelectedAssetId(e.target.value)}
                      className="kassa-input mt-1 text-xs"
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
                  <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                    Origin-chain refund address (for live deposit)
                  </label>
                  <input
                    type="text"
                    value={refundAddr}
                    onChange={(e) => setRefundAddr(e.target.value)}
                    placeholder="Your refund wallet on the origin chain"
                    className="kassa-input mt-1 font-mono text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(true)}
                    disabled={inlineQuoting || !selectedAssetId}
                    className="kassa-btn-primary !min-h-10 flex-1 !text-xs"
                  >
                    {inlineQuoting
                      ? 'Quoting...'
                      : `Quote ~${formatCleanNumber(estimatedOriginAmount, 6)} ${activeToken?.symbol || ''}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestInlineMultichainQuote(false)}
                    disabled={inlineQuoting || !selectedAssetId || !refundAddr.trim()}
                    className="kassa-btn-accent !min-h-10 flex-1 !text-xs"
                  >
                    Get Deposit Address
                  </button>
                </div>

                {inlineQuoteErr ? (
                  <p className="rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                    {inlineQuoteErr}
                  </p>
                ) : null}

                {inlineQuote ? (
                  <div className="rounded border border-[var(--color-ink)] bg-[var(--color-paper-hi)] p-4 text-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-accent)]">
                        {inlineQuote.originChainLabel} to Parano1d NOID
                      </span>
                      <span className="font-mono text-[var(--color-muted)]">
                        ~{inlineQuote.timeEstimateSeconds}s
                      </span>
                    </div>
                    <p className="fig font-mono text-sm font-bold text-[var(--color-ink)]">
                      Send {inlineQuote.amountInFormatted} {inlineQuote.originSymbol} (~$
                      {inlineQuote.estimatedUsd.toFixed(2)}) &rarr;{' '}
                      {formatCleanNumber(inlineQuote.estimatedNoidOut, 2)} NOID
                    </p>
                    {inlineQuote.depositAddress ? (
                      <div className="flex flex-col items-center gap-2 pt-2">
                        <QrCodeBox
                          value={inlineQuote.depositAddress}
                          size={140}
                          label={`${inlineQuote.originChainLabel} Deposit QR`}
                          sublabel={inlineQuote.depositAddress}
                        />
                      </div>
                    ) : inlineQuote.note ? (
                      <p className="text-[var(--color-muted)]">{inlineQuote.note}</p>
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
