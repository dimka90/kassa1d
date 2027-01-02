'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Package,
  QrCode,
  X,
} from 'lucide-react';
import { CustomSelect, type CustomSelectOption } from '@/components/ui/custom-select';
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
  sampleSymbols?: string[];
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
  initialChains?: ChainSummary[];
  initialTokens?: OneClickToken[];
}

function chainEmblemMeta(
  id: string,
  label: string
): { emblem: string; emblemBg?: string; emblemFg?: string } {
  switch (id) {
    case 'base':
      return { emblem: 'B', emblemBg: 'var(--color-chain-base)', emblemFg: 'var(--color-light)' };
    case 'sol':
      return { emblem: 'S', emblemBg: 'var(--color-chain-sol)', emblemFg: 'var(--color-light)' };
    case 'eth':
      return { emblem: 'E', emblemBg: 'var(--color-chain-eth)', emblemFg: 'var(--color-light)' };
    case 'btc':
      return { emblem: 'B', emblemBg: 'var(--color-chain-btc)', emblemFg: 'var(--color-ink)' };
    case 'arb':
      return { emblem: 'A', emblemBg: 'var(--color-chain-arb)', emblemFg: 'var(--color-ink)' };
    case 'zec':
      return { emblem: 'Z', emblemBg: 'var(--color-chain-zec)', emblemFg: 'var(--color-ink)' };
    case 'stellar':
      return { emblem: 'X', emblemBg: 'var(--color-chain-xlm)', emblemFg: 'var(--color-light)' };
    default:
      return { emblem: (label[0] || id[0] || 'C').toUpperCase() };
  }
}

function formatTokenPriceTag(price: number): string | undefined {
  if (!Number.isFinite(price) || price <= 0) return undefined;
  if (price >= 100) return `$${Math.round(price).toLocaleString()}`;
  if (price >= 0.01) return `$${price.toFixed(2)}`;
  return undefined;
}

function storeMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'KS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function StorefrontClient({
  shop,
  initialNoidUsd,
  initialChains = [],
  initialTokens = [],
}: StorefrontClientProps) {
  const [noidUsd] = useState(initialNoidUsd);

  // Live 39-chain registry for inline checkout (server-hydrated for instant zero-flash render)
  const [chains, setChains] = useState<ChainSummary[]>(initialChains);
  const [tokens, setTokens] = useState<OneClickToken[]>(initialTokens);
  const [selectedChain, setSelectedChain] = useState('base');
  const [selectedAssetId, setSelectedAssetId] = useState(() => {
    const baseTokens = initialTokens.filter((t) => t.blockchain === 'base');
    const preferred =
      baseTokens.find((t) => t.symbol === 'USDC') ||
      baseTokens.find((t) => t.symbol === 'USDT') ||
      baseTokens[0];
    return preferred?.assetId || '';
  });
  const [refundAddr, setRefundAddr] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [liveDepositLoading, setLiveDepositLoading] = useState(false);
  const [inlineQuoteErr, setInlineQuoteErr] = useState('');
  const [previewQuote, setPreviewQuote] = useState<InlineQuote | null>(null);
  const [liveDeposit, setLiveDeposit] = useState<InlineQuote | null>(null);
  const [swapStatus, setSwapStatus] = useState('');

  // Checkout Modal State (Any chain comes FIRST)
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [payTab, setPayTab] = useState<'multichain' | 'direct'>('multichain');
  const [manualTxOpen, setManualTxOpen] = useState(false);
  const [txHash, setTxHash] = useState('');
  const [verifyingOrder, setVerifyingOrder] = useState(false);
  const [orderErr, setOrderErr] = useState('');
  const [verifiedReceipt, setVerifiedReceipt] = useState<Record<string, unknown> | null>(null);
  const [directDetected, setDirectDetected] = useState(false);
  const [copiedStoreAddr, setCopiedStoreAddr] = useState(false);
  const [copiedCheckoutAddr, setCopiedCheckoutAddr] = useState(false);
  const baselineUtxoCountRef = useRef<number | null>(null);

  useEffect(() => {
    if (chains.length > 0 && tokens.length > 0) return;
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
  }, [chains.length, tokens.length]);

  const chainTokens = useMemo(() => {
    const allForChain = tokens.filter((t) => t.blockchain === selectedChain);
    const priced = allForChain.filter((t) => t.price > 0);
    const list = priced.length > 0 ? priced : allForChain;
    return list.sort((a, b) => {
      const rank = (sym: string) =>
        sym === 'USDC' ? 0 : sym === 'USDT' ? 1 : sym === 'ETH' || sym === 'SOL' || sym === 'BTC' ? 2 : 3;
      return rank(a.symbol) - rank(b.symbol) || a.symbol.localeCompare(b.symbol);
    });
  }, [tokens, selectedChain]);

  const chainSelectOptions = useMemo<CustomSelectOption[]>(
    () =>
      chains.map((c) => {
        const meta = chainEmblemMeta(c.id, c.label);
        const symbols = (c.sampleSymbols || []).slice(0, 2).join(', ');
        return {
          value: c.id,
          label: c.label,
          emblem: meta.emblem,
          emblemBg: meta.emblemBg,
          emblemFg: meta.emblemFg,
          rightTag: symbols || undefined,
          searchText: `${c.id} ${(c.sampleSymbols || []).join(' ')}`,
        };
      }),
    [chains]
  );

  const tokenSelectOptions = useMemo<CustomSelectOption[]>(
    () =>
      chainTokens.map((t) => ({
        value: t.assetId,
        label: t.symbol,
        rightTag: formatTokenPriceTag(t.price),
        searchText: t.assetId,
      })),
    [chainTokens]
  );

  useEffect(() => {
    if (chainTokens.length === 0) return;
    const preferred =
      chainTokens.find((t) => t.symbol === 'USDC') ||
      chainTokens.find((t) => t.symbol === 'USDT') ||
      chainTokens[0];
    setSelectedAssetId(preferred.assetId);
    setPreviewQuote(null);
    setLiveDeposit(null);
    setInlineQuoteErr('');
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

  // Automatic dry preview quote whenever product, chain, or token changes on Any Chain tab
  useEffect(() => {
    if (!selectedProduct || payTab !== 'multichain' || !selectedAssetId || liveDeposit) return;
    let cancelled = false;
    setQuoteLoading(true);
    setInlineQuoteErr('');

    fetch('/api/multichain/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originAssetId: selectedAssetId,
        amountIn: estimatedOriginAmount,
        destinationParano1dAddress: shop.payoutAddress,
        dry: true,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.ok && data.quote) {
          setPreviewQuote(data.quote);
        } else {
          setPreviewQuote(null);
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewQuote(null);
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProduct, payTab, selectedAssetId, estimatedOriginAmount, shop.payoutAddress, liveDeposit]);

  // Live automatic payment watcher on Direct NOID tab (no manual txid paste needed)
  useEffect(() => {
    if (!selectedProduct || payTab !== 'direct' || directDetected || verifiedReceipt) return;
    let cancelled = false;
    baselineUtxoCountRef.current = null;

    async function pollBalance() {
      try {
        const res = await fetch(
          `/api/parano1d/address?address=${encodeURIComponent(shop.payoutAddress)}`
        );
        const data = await res.json();
        if (cancelled || !res.ok || !data?.ok || !data.snapshot) return;
        const count = Number(data.snapshot.utxoCount || 0);
        if (baselineUtxoCountRef.current === null) {
          baselineUtxoCountRef.current = count;
        } else if (count > baselineUtxoCountRef.current) {
          setDirectDetected(true);
        }
      } catch {
        // Ignore transient network hiccups while polling
      }
    }

    void pollBalance();
    const timer = window.setInterval(() => void pollBalance(), 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedProduct, payTab, shop.payoutAddress, directDetected, verifiedReceipt]);

  // Live automatic status polling when a multi-chain deposit address is active
  useEffect(() => {
    if (!liveDeposit?.depositAddress) return;
    let cancelled = false;
    const addr = liveDeposit.depositAddress;

    async function pollStatus() {
      try {
        const res = await fetch(
          `/api/multichain/quote?depositAddress=${encodeURIComponent(addr)}`
        );
        const data = await res.json();
        if (!cancelled && data?.ok && data.status) {
          setSwapStatus(String(data.status.label || data.status.status || 'WAITING_FOR_DEPOSIT'));
        }
      } catch {
        // Keep polling cleanly
      }
    }

    void pollStatus();
    const timer = window.setInterval(() => void pollStatus(), 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveDeposit?.depositAddress]);

  async function requestLiveDepositAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct || !selectedAssetId) return;
    if (!refundAddr.trim()) {
      setInlineQuoteErr('Enter your refund address on the origin chain to continue.');
      return;
    }
    setLiveDepositLoading(true);
    setInlineQuoteErr('');
    try {
      const res = await fetch('/api/multichain/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAssetId: selectedAssetId,
          amountIn: estimatedOriginAmount,
          destinationParano1dAddress: shop.payoutAddress,
          originRefundAddress: refundAddr.trim(),
          dry: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not generate a live deposit address.');
      }
      if (!data.quote?.depositAddress) {
        throw new Error('Could not generate a live deposit address for this pair.');
      }
      setLiveDeposit(data.quote);
      setSwapStatus('WAITING_FOR_DEPOSIT');
    } catch (err) {
      setInlineQuoteErr(
        err instanceof Error ? err.message : 'Could not generate deposit address.'
      );
    } finally {
      setLiveDepositLoading(false);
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

  function openCheckout(product: StorefrontProduct) {
    setSelectedProduct(product);
    setPayTab('multichain');
    setManualTxOpen(false);
    setTxHash('');
    setOrderErr('');
    setVerifiedReceipt(null);
    setDirectDetected(false);
    setPreviewQuote(null);
    setLiveDeposit(null);
    setSwapStatus('');
    setInlineQuoteErr('');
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
              <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
                {shop.name}
              </h1>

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
              className="dash-card flex flex-col justify-between overflow-hidden"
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
                  <h2 className="!text-base font-semibold leading-snug text-[var(--color-ink)]">
                    {product.name}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                    {product.description}
                  </p>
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
                  onClick={() => openCheckout(product)}
                  className="btn btn--primary w-full"
                >
                  Buy now
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Balanced Buyer Checkout Modal (Pay from any chain FIRST, auto-watching Direct NOID SECOND) */}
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
          <div className="kassa-modal-panel !max-w-[460px] space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--color-rule)] pb-4">
              <div className="flex min-w-0 items-center gap-3">
                {selectedProduct.imageUrl ? (
                  <img
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[var(--color-rule)] object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <h2 className="truncate !text-base font-semibold text-[var(--color-ink)]">
                    {selectedProduct.name}
                  </h2>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-muted)]">
                    {formatCleanNumber(selectedProduct.price, 2)} {selectedProduct.asset}
                    {noidUsd > 0
                      ? ` · ~$${(selectedProduct.price * noidUsd).toFixed(2)}`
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

            {/* Balanced Equal-Width 2-Tab Groove (Any Chain First) */}
            <div
              className="kassa-groove grid w-full grid-cols-2"
              role="tablist"
              aria-label="Payment method"
            >
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'multichain'}
                onClick={() => setPayTab('multichain')}
                className="kassa-groove-item w-full"
              >
                Pay from any chain
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={payTab === 'direct'}
                onClick={() => setPayTab('direct')}
                className="kassa-groove-item w-full"
              >
                Direct NOID
              </button>
            </div>

            {payTab === 'multichain' ? (
              liveDeposit?.depositAddress ? (
                /* Active Multi-Chain Scan-to-Pay View */
                <div className="space-y-4 text-center">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setLiveDeposit(null);
                        setSwapStatus('');
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Change network
                    </button>

                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink-2)]">
                      {swapStatus.toLowerCase().startsWith('delivered') ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
                      ) : (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      )}
                      {swapStatus || 'Waiting for deposit'}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs text-[var(--color-muted)]">
                      Send on {liveDeposit.originChainLabel}
                    </p>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums text-[var(--color-ink)]">
                      {liveDeposit.amountInFormatted} {liveDeposit.originSymbol}
                    </p>
                  </div>

                  <div className="flex justify-center">
                    <QrCodeBox value={liveDeposit.depositAddress} size={220} />
                  </div>

                  <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3.5 py-2.5 text-left">
                    <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                      {liveDeposit.depositAddress}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(liveDeposit.depositAddress!);
                      setCopiedCheckoutAddr(true);
                      setTimeout(() => setCopiedCheckoutAddr(false), 1800);
                    }}
                    className="btn btn--primary w-full"
                  >
                    {copiedCheckoutAddr ? (
                      <>
                        <Check aria-hidden="true" className="h-4 w-4" />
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
              ) : (
                /* Clean Network & Token Picker + Auto Live Quote */
                <form onSubmit={requestLiveDepositAddress} className="space-y-4">
                  <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-3">
                    <div>
                      <label
                        htmlFor="modal-chain"
                        className="block text-xs font-medium text-[var(--color-ink-2)]"
                      >
                        Network ({chains.length || 39})
                      </label>
                      <div className="mt-1.5">
                        <CustomSelect
                          id="modal-chain"
                          ariaLabel="Select payment network"
                          value={selectedChain}
                          onChange={(next) => setSelectedChain(next)}
                          options={chainSelectOptions}
                          placeholder="Choose network"
                          searchPlaceholder="Search networks…"
                          searchable
                          minMenuWidth={280}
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
                      <div className="mt-1.5">
                        <CustomSelect
                          id="modal-asset"
                          ariaLabel="Select payment token"
                          value={selectedAssetId}
                          onChange={(next) => setSelectedAssetId(next)}
                          options={tokenSelectOptions}
                          placeholder="Token"
                          searchPlaceholder="Search tokens…"
                          align="right"
                          minMenuWidth={200}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Clean Auto Quote Summary */}
                  <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] divide-y divide-[var(--color-rule)] text-xs">
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[var(--color-muted)]">You send</span>
                      <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                        {quoteLoading
                          ? 'Calculating…'
                          : previewQuote
                            ? `${previewQuote.amountInFormatted} ${previewQuote.originSymbol}`
                            : `${formatCleanNumber(estimatedOriginAmount, 4)} ${activeToken?.symbol || ''}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[var(--color-muted)]">Merchant receives</span>
                      <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                        {formatCleanNumber(selectedProduct.price, 2)} NOID
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[var(--color-muted)]">Estimated arrival</span>
                      <span className="font-medium tabular-nums text-[var(--color-ink-2)]">
                        {previewQuote ? `~${previewQuote.timeEstimateSeconds}s` : '~30s'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="modal-refund"
                      className="block text-xs font-medium text-[var(--color-ink-2)]"
                    >
                      Your refund address ({chains.find((c) => c.id === selectedChain)?.label || selectedChain})
                    </label>
                    <input
                      id="modal-refund"
                      type="text"
                      required
                      value={refundAddr}
                      onChange={(e) => {
                        setRefundAddr(e.target.value);
                        if (inlineQuoteErr) setInlineQuoteErr('');
                      }}
                      placeholder={`Your ${chains.find((c) => c.id === selectedChain)?.label || selectedChain} wallet address`}
                      className="app-input mt-1.5"
                    />
                  </div>

                  {inlineQuoteErr ? <div className="dusk-alert-error">{inlineQuoteErr}</div> : null}

                  <button
                    type="submit"
                    disabled={liveDepositLoading || !selectedAssetId}
                    className="btn btn--primary w-full"
                  >
                    {liveDepositLoading
                      ? 'Preparing address…'
                      : `Continue with ${activeToken?.symbol || 'crypto'}`}
                  </button>
                </form>
              )
            ) : (
              /* Balanced Centered Direct NOID View (Automatic Detection, No Mandatory Hash Paste) */
              <div className="space-y-3.5 text-center">
                <div>
                  <p className="text-xs text-[var(--color-muted)]">Send exact amount on Parano1d</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-[var(--color-ink)]">
                    {formatCleanNumber(selectedProduct.price, 2)} {selectedProduct.asset}
                  </p>
                </div>

                <div className="flex justify-center">
                  <QrCodeBox value={shop.payoutAddress} size={200} />
                </div>

                <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3.5 py-2.5 text-left">
                  <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                    {shop.payoutAddress}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(shop.payoutAddress);
                    setCopiedCheckoutAddr(true);
                    setTimeout(() => setCopiedCheckoutAddr(false), 1800);
                  }}
                  className="btn btn--primary w-full"
                >
                  {copiedCheckoutAddr ? (
                    <>
                      <Check aria-hidden="true" className="h-4 w-4" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-4 w-4" />
                      Copy address
                    </>
                  )}
                </button>

                {/* Live Automatic Mainnet Detection Status */}
                {directDetected ? (
                  <div className="dusk-alert-success flex items-center justify-center gap-2 text-center">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Payment detected on Parano1d Mainnet.</span>
                  </div>
                ) : (
                  <p className="inline-flex items-center justify-center gap-2 text-xs text-[var(--color-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Listening for payment automatically…</span>
                  </p>
                )}

                {/* Optional Collapsed Manual Receipt Verification */}
                <div className="border-t border-[var(--color-rule)] pt-3 text-left">
                  <button
                    type="button"
                    onClick={() => setManualTxOpen((v) => !v)}
                    className="w-full text-center text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                  >
                    {manualTxOpen ? 'Hide manual receipt lookup' : 'Need a receipt JSON? Verify by hash'}
                  </button>

                  {manualTxOpen ? (
                    <div className="mt-3 space-y-2.5">
                      <input
                        id="checkout-txid"
                        name="txHash"
                        type="text"
                        value={txHash}
                        onChange={(e) => setTxHash(e.target.value)}
                        placeholder="Paste 64-character Parano1d tx hash"
                        className="app-input font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={submitDirectTx}
                        disabled={verifyingOrder || !txHash.trim()}
                        className="btn btn--quiet w-full"
                      >
                        {verifyingOrder ? 'Verifying…' : 'Issue receipt'}
                      </button>

                      {orderErr ? <div className="dusk-alert-error">{orderErr}</div> : null}

                      {verifiedReceipt ? (
                        <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[var(--color-success)]">
                              Receipt verified
                            </p>
                            <button
                              type="button"
                              onClick={() => downloadReceiptJson(verifiedReceipt)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-ink)] cursor-pointer hover:underline"
                            >
                              <Download aria-hidden="true" className="h-3.5 w-3.5" />
                              Download JSON
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
