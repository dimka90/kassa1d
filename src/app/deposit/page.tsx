'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Copy, RefreshCw, Search } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { formatCleanNumber, isValidParano1dAddress } from '@/lib/parano1d-bech32';

interface ChainSummary {
  id: string;
  label: string;
  tokenCount: number;
  sampleSymbols: string[];
}

interface OneClickToken {
  assetId: string;
  decimals: number;
  blockchain: string;
  symbol: string;
  price: number;
}

interface QuoteResult {
  mode: 'live-1click-deposit' | 'live-rate-preview';
  originChain: string;
  originChainLabel: string;
  originSymbol: string;
  amountInFormatted: string;
  estimatedUsd: number;
  noidUsdRate: number;
  noidPriceSource: string;
  estimatedNoidOut: number;
  destinationParano1dAddress: string;
  depositAddress?: string;
  timeEstimateSeconds: number;
  deadline: string;
  solverTreasuryConfigured: boolean;
  note?: string;
}

const DEFAULT_DEMO_DEST = 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj';

export default function DepositPage() {
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(true);
  const [registryError, setRegistryError] = useState('');

  const [chainFilter, setChainFilter] = useState('');
  const [selectedChain, setSelectedChain] = useState('base');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [amountIn, setAmountIn] = useState('25');
  const [destAddress, setDestAddress] = useState(DEFAULT_DEMO_DEST);
  const [refundAddress, setRefundAddress] = useState('');

  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [swapStatus, setSwapStatus] = useState<Record<string, unknown> | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  useEffect(() => {
    fetch('/api/multichain/tokens')
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.error || 'Could not load 1Click tokens');
        setChains(d.chains || []);
        setTokens(d.tokens || []);
      })
      .catch((err) => setRegistryError(err instanceof Error ? err.message : 'Failed to load chains'))
      .finally(() => setLoadingRegistry(false));
  }, []);

  const filteredChains = useMemo(() => {
    const q = chainFilter.trim().toLowerCase();
    if (!q) return chains;
    return chains.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.sampleSymbols.some((s) => s.toLowerCase().includes(q))
    );
  }, [chains, chainFilter]);

  const chainTokens = useMemo(() => {
    return tokens.filter((t) => t.blockchain === selectedChain);
  }, [tokens, selectedChain]);

  useEffect(() => {
    if (chainTokens.length === 0) return;
    const preferred =
      chainTokens.find((t) => t.symbol === 'USDC') ||
      chainTokens.find((t) => t.symbol === 'USDT') ||
      chainTokens[0];
    setSelectedAssetId(preferred.assetId);
  }, [chainTokens]);

  const activeToken = useMemo(
    () => tokens.find((t) => t.assetId === selectedAssetId) || null,
    [tokens, selectedAssetId]
  );

  const destValid = isValidParano1dAddress(destAddress);

  async function requestQuote(dryMode: boolean) {
    if (!selectedAssetId) return;
    setQuoting(true);
    setQuoteError('');
    setSwapStatus(null);
    try {
      const res = await fetch('/api/multichain/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAssetId: selectedAssetId,
          amountIn: Number(amountIn),
          destinationParano1dAddress: destAddress,
          originRefundAddress: refundAddress.trim() || undefined,
          dry: dryMode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Quote failed.');
      setQuote(data.quote);
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Quote failed.');
    } finally {
      setQuoting(false);
    }
  }

  async function checkSwapStatus() {
    if (!quote?.depositAddress) return;
    setCheckingStatus(true);
    try {
      const res = await fetch(
        `/api/multichain/quote?depositAddress=${encodeURIComponent(quote.depositAddress)}`
      );
      const data = await res.json();
      if (data.ok) setSwapStatus(data.status);
    } finally {
      setCheckingStatus(false);
    }
  }

  function copyAddress(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="kassa-container py-10">
      <div className="max-w-3xl">
        <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
          Deposit from 39 chains into NOID
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
          Live routing powered by the 1Click NEAR Intents token registry ({chains.length || 39}{' '}
          chains, {tokens.length || 235} assets) paired with live SafeTrade / NoidExplorer NOID
          market pricing.
        </p>
      </div>

      {registryError ? (
        <div className="mt-6 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-4 text-sm text-[var(--color-error)]">
          {registryError}
        </div>
      ) : null}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        {/* Left: Live 39-Chain Picker */}
        <section className="kassa-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--color-ink)]">1. Choose origin chain</h2>
            <span className="font-mono text-xs text-[var(--color-muted)]">
              {loadingRegistry ? 'Loading...' : `${filteredChains.length} / ${chains.length}`}
            </span>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--color-muted)]" />
            <input
              type="text"
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              placeholder="Search Bitcoin, Solana, Base, Zcash, TRON, TON..."
              className="kassa-input !pl-9"
            />
          </div>

          <div className="mt-4 grid max-h-[420px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {filteredChains.map((chain) => {
              const active = chain.id === selectedChain;
              return (
                <button
                  key={chain.id}
                  type="button"
                  onClick={() => setSelectedChain(chain.id)}
                  className={`rounded border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-cotton)]'
                      : 'border-[var(--color-rule)] bg-[var(--color-paper-hi)] text-[var(--color-ink)] hover:border-[var(--color-ink-2)]'
                  }`}
                >
                  <p className="text-xs font-bold truncate">{chain.label}</p>
                  <p
                    className={`mt-0.5 font-mono text-[11px] truncate ${
                      active ? 'text-[var(--color-paper-2)]' : 'text-[var(--color-muted)]'
                    }`}
                  >
                    {chain.tokenCount} {chain.tokenCount === 1 ? 'asset' : 'assets'}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Quote & Deposit Ticket */}
        <section className="kassa-card p-6">
          <h2 className="text-base font-bold text-[var(--color-ink)]">
            2. Configure deposit to Parano1d
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                Origin token ({chains.find((c) => c.id === selectedChain)?.label || selectedChain})
              </label>
              <select
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="kassa-input mt-1.5"
              >
                {chainTokens.map((tok) => (
                  <option key={tok.assetId} value={tok.assetId}>
                    {tok.symbol} {tok.price > 0 ? `($${formatCleanNumber(tok.price, 4)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                Deposit amount ({activeToken?.symbol || 'Token'})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={amountIn}
                onChange={(e) => setAmountIn(e.target.value)}
                className="kassa-input fig mt-1.5 font-mono"
              />
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                Parano1d destination address (bech32m o1...)
              </label>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  destValid ? 'text-[var(--color-accent)]' : 'text-[var(--color-error)]'
                }`}
              >
                {destValid ? 'Valid bech32m checksum' : 'Invalid o1... address'}
              </span>
            </div>
            <input
              type="text"
              value={destAddress}
              onChange={(e) => setDestAddress(e.target.value)}
              placeholder="o1..."
              className="kassa-input mt-1.5 font-mono text-xs"
            />
          </div>

          <div className="mt-4">
            <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
              Origin-chain refund address (required for live 1Click deposit)
            </label>
            <input
              type="text"
              value={refundAddress}
              onChange={(e) => setRefundAddress(e.target.value)}
              placeholder="Your wallet on the origin chain in case a swap expires"
              className="kassa-input mt-1.5 font-mono text-xs"
            />
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Fail-closed safety: Kassa1d never substitutes burn or system addresses for refunds.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => requestQuote(true)}
              disabled={quoting || !destValid || !selectedAssetId}
              className="kassa-btn-primary"
            >
              {quoting ? 'Fetching live rate...' : 'Preview Live NOID Quote'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => requestQuote(false)}
              disabled={quoting || !destValid || !selectedAssetId || !refundAddress.trim()}
              className="kassa-btn-accent"
            >
              Generate Live Deposit Address
            </button>
          </div>

          {quoteError ? (
            <div className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
              {quoteError}
            </div>
          ) : null}

          {quote ? (
            <div className="mt-6 rounded border border-[var(--color-ink)] bg-[var(--color-paper-hi)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
                <span className="kassa-seal">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {quote.mode === 'live-1click-deposit'
                    ? 'Live 1Click Deposit Active'
                    : 'Live Market Rate Preview'}
                </span>
                <span className="font-mono text-xs text-[var(--color-muted)]">
                  ETA ~{quote.timeEstimateSeconds}s
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-[var(--color-muted)]">You send</p>
                  <p className="fig mt-1 font-mono text-lg font-bold text-[var(--color-ink)]">
                    {quote.amountInFormatted} {quote.originSymbol}
                  </p>
                  <p className="font-mono text-xs text-[var(--color-muted)]">
                    ~${quote.estimatedUsd.toFixed(2)} USD on {quote.originChainLabel}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[var(--color-muted)]">Estimated NOID settled</p>
                  <p className="fig mt-1 font-editorial text-2xl font-bold text-[var(--color-accent)]">
                    {formatCleanNumber(quote.estimatedNoidOut, 2)} NOID
                  </p>
                  <p className="font-mono text-xs text-[var(--color-muted)]">
                    1 NOID = ${quote.noidUsdRate.toFixed(4)}
                  </p>
                </div>
              </div>

              <p className="mt-3 font-mono text-[11px] text-[var(--color-muted)]">
                Rate source: {quote.noidPriceSource}
              </p>

              {quote.depositAddress ? (
                <div className="mt-5 flex flex-col items-center gap-4 border-t border-[var(--color-rule)] pt-5 sm:flex-row sm:items-start">
                  <QrCodeBox
                    value={quote.depositAddress}
                    size={140}
                    label={`${quote.originChainLabel} deposit QR`}
                  />
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Send {quote.amountInFormatted} {quote.originSymbol} on {quote.originChainLabel}{' '}
                      to:
                    </p>
                    <p className="rounded border border-[var(--color-rule)] bg-white p-2.5 font-mono text-xs break-all text-[var(--color-ink)]">
                      {quote.depositAddress}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyAddress(quote.depositAddress!)}
                        className="kassa-btn-secondary !min-h-9 !px-3 !text-xs"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copied ? 'Copied' : 'Copy address'}
                      </button>
                      <button
                        type="button"
                        onClick={checkSwapStatus}
                        disabled={checkingStatus}
                        className="kassa-btn-secondary !min-h-9 !px-3 !text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {checkingStatus ? 'Checking...' : 'Check live 1Click status'}
                      </button>
                    </div>
                    {swapStatus ? (
                      <pre className="max-h-36 overflow-auto rounded bg-[var(--color-ink)] p-2.5 font-mono text-[11px] text-[var(--color-paper)]">
                        {JSON.stringify(swapStatus, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                </div>
              ) : quote.note ? (
                <p className="mt-4 rounded border border-[var(--color-rule)] bg-white p-3 text-xs text-[var(--color-ink-2)]">
                  {quote.note}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
