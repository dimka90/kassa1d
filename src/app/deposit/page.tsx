'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, RefreshCw, Search } from 'lucide-react';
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
  mode: 'live-1click-deposit' | 'live-1click-quote' | 'live-rate-preview';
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
  oneClickLiveQuote: boolean;
  oneClickSignature?: string;
  note?: string;
}

const DEFAULT_DEMO_DEST = 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj';

export default function DepositPage() {
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(true);
  const [registryError, setRegistryError] = useState('');

  const [chainFilter, setChainFilter] = useState('');
  const [selectedChain, setSelectedChain] = useState('sol');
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
    const params = new URLSearchParams(window.location.search);
    const chainParam = params.get('chain')?.trim().toLowerCase();
    if (chainParam) setSelectedChain(chainParam);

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

  // Automatic 6-second live status polling whenever a live 1Click deposit address is active
  useEffect(() => {
    if (!quote?.depositAddress) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/multichain/quote?depositAddress=${encodeURIComponent(quote.depositAddress!)}`
        );
        const data = await res.json();
        if (active && data.ok) setSwapStatus(data.status);
      } catch {
        // Keep polling cleanly on transient network blips
      }
    };
    void poll();
    const timer = setInterval(poll, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [quote?.depositAddress]);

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
          amountIn: amountIn.trim(),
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
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Deposit from 39 chains into NOID.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Live Mainnet routing powered by the 1Click NEAR Intents API paired with SafeTrade NOID
            market pricing.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Live origin chains</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-accent-hi)]">
              {loadingRegistry ? 'Syncing…' : chains.length || 39}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Supported tokens</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-ink)]">
              {loadingRegistry ? 'Syncing…' : tokens.length || 235}
            </p>
          </div>
          <span className="dusk-pill-apricot">
            <span className="dusk-dot dusk-dot--apricot" aria-hidden="true" />
            Mainnet 1Click
          </span>
        </div>
      </div>

      {registryError ? <div className="dusk-alert-error mt-6">{registryError}</div> : null}

      <div className="audit-work-grid">
        {/* Left: Live 39-Chain Picker */}
        <section className="dusk-panel space-y-4">
          <div className="flex items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
            <h2>Origin chain</h2>
            <span className="font-mono-fig text-xs text-[var(--color-muted)]">
              {loadingRegistry ? 'Loading…' : `${filteredChains.length} / ${chains.length}`}
            </span>
          </div>

          <div className="relative">
            <label htmlFor="chain-filter" className="visually-hidden">
              Filter origin chains
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--color-muted)]"
            />
            <input
              id="chain-filter"
              name="chainFilter"
              type="text"
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              placeholder="Filter Bitcoin, Solana, Base, Zcash, TRON, TON…"
              className="kassa-input !pl-10"
            />
          </div>

          <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {filteredChains.map((chain) => {
              const active = chain.id === selectedChain;
              return (
                <button
                  key={chain.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedChain(chain.id)}
                  className={`rounded-[var(--radius-inner)] border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                      : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)] hover:bg-[var(--color-paper-3)]'
                  }`}
                >
                  <p className="truncate text-sm font-medium">{chain.label}</p>
                  <p className="mt-1 truncate font-mono-fig text-xs text-[var(--color-muted)]">
                    {chain.tokenCount} {chain.tokenCount === 1 ? 'asset' : 'assets'}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Quote & Deposit Ticket */}
        <section className="dusk-panel space-y-6">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Settlement parameters</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="origin-token"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                Origin token ({chains.find((c) => c.id === selectedChain)?.label || selectedChain})
              </label>
              <select
                id="origin-token"
                name="originToken"
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="kassa-input mt-2"
              >
                {chainTokens.map((tok) => (
                  <option key={tok.assetId} value={tok.assetId}>
                    {tok.symbol} {tok.price > 0 ? `($${formatCleanNumber(tok.price, 4)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="deposit-amount"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                Deposit amount ({activeToken?.symbol || 'Token'})
              </label>
              <input
                id="deposit-amount"
                name="amountIn"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={amountIn}
                onChange={(e) => setAmountIn(e.target.value)}
                className="kassa-input font-mono-fig mt-2"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor="dest-o1" className="text-sm font-medium text-[var(--color-ink-2)]">
                Parano1d destination address (bech32m o1…)
              </label>
              <span
                className={`font-mono text-xs ${
                  destValid ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
                }`}
              >
                {destValid ? 'Valid bech32m checksum' : 'Invalid o1… address'}
              </span>
            </div>
            <input
              id="dest-o1"
              name="destAddress"
              type="text"
              value={destAddress}
              onChange={(e) => setDestAddress(e.target.value)}
              placeholder="o1…"
              className="kassa-input mt-2 font-mono text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="refund-addr"
              className="block text-sm font-medium text-[var(--color-ink-2)]"
            >
              Origin-chain refund address (required to mint a live deposit address)
            </label>
            <input
              id="refund-addr"
              name="refundAddress"
              type="text"
              value={refundAddress}
              onChange={(e) => setRefundAddress(e.target.value)}
              placeholder="Your wallet on the origin chain if a swap expires"
              className="kassa-input mt-2 font-mono text-xs"
            />
            <p className="helper-slot">
              Fail-closed safety: Kassa1d never substitutes burn or system addresses for refunds.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => requestQuote(true)}
              disabled={quoting || !destValid || !selectedAssetId}
              className="btn btn--primary"
            >
              {quoting ? 'Fetching signed 1Click quote…' : 'Get live 1Click quote'}
            </button>

            <button
              type="button"
              onClick={() => requestQuote(false)}
              disabled={quoting || !destValid || !selectedAssetId || !refundAddress.trim()}
              className="btn btn--secondary"
            >
              Mint live deposit address
            </button>
          </div>

          {quoteError ? <div className="dusk-alert-error">{quoteError}</div> : null}

          {quote ? (
            <div className="dusk-subwell dusk-pane-fade space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
                <span
                  className={
                    quote.oneClickLiveQuote ? 'dusk-pill-signal' : 'dusk-pill-apricot'
                  }
                >
                  {quote.mode === 'live-1click-deposit'
                    ? 'Live 1Click deposit active'
                    : quote.mode === 'live-1click-quote'
                      ? 'Signed 1Click Mainnet quote'
                      : 'Live spot rate preview'}
                </span>
                <span className="font-mono-fig text-xs text-[var(--color-muted)]">
                  Estimated settlement {quote.timeEstimateSeconds}s
                </span>
              </div>

              <div className="grid grid-cols-1 gap-6 border-b border-[var(--color-rule)] pb-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted)]">You send</p>
                  <p className="font-mono-fig mt-1 text-2xl text-[var(--color-ink)]">
                    {quote.amountInFormatted} {quote.originSymbol}
                  </p>
                  <p className="font-mono-fig mt-1 text-xs text-[var(--color-muted)]">
                    About ${quote.estimatedUsd.toFixed(2)} USD on {quote.originChainLabel}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-medium text-[var(--color-muted)]">
                    Estimated NOID settled
                  </p>
                  <p className="font-mono-fig mt-1 text-3xl text-[var(--color-accent-hi)]">
                    {formatCleanNumber(quote.estimatedNoidOut, 2)} NOID
                  </p>
                  <p className="font-mono-fig mt-1 text-xs text-[var(--color-muted)]">
                    1 NOID = ${quote.noidUsdRate.toFixed(4)}
                  </p>
                </div>
              </div>

              <div className="space-y-1 font-mono text-xs text-[var(--color-muted)]">
                <p>Rate source: {quote.noidPriceSource}</p>
                {quote.oneClickSignature ? (
                  <p className="truncate text-[var(--color-accent-hi)]">
                    1Click Ed25519 signature: {quote.oneClickSignature}
                  </p>
                ) : null}
              </div>

              {quote.depositAddress ? (
                <div className="flex flex-col items-start gap-6 border-t border-[var(--color-rule)] pt-5 sm:flex-row">
                  <QrCodeBox
                    value={quote.depositAddress}
                    size={140}
                    label={`${quote.originChainLabel} deposit QR`}
                  />
                  <div className="min-w-0 flex-1 space-y-3">
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      Send {quote.amountInFormatted} {quote.originSymbol} on {quote.originChainLabel}{' '}
                      to (auto-polling live status every 6s):
                    </p>
                    <p className="rounded-[var(--radius-inner)] border border-[var(--color-rule-2)] bg-[var(--color-paper)] p-3 font-mono text-xs break-all text-[var(--color-ink)]">
                      {quote.depositAddress}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyAddress(quote.depositAddress!)}
                        className="btn btn--quiet"
                      >
                        <Copy aria-hidden="true" className="h-4 w-4" />
                        {copied ? 'Copied' : 'Copy address'}
                      </button>
                      <button
                        type="button"
                        onClick={checkSwapStatus}
                        disabled={checkingStatus}
                        className="btn btn--quiet"
                      >
                        <RefreshCw aria-hidden="true" className="h-4 w-4" />
                        {checkingStatus ? 'Checking…' : 'Refresh status'}
                      </button>
                    </div>
                    {swapStatus ? (
                      <pre className="dusk-code max-h-40">
                        {JSON.stringify(swapStatus, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                </div>
              ) : quote.note ? (
                <p className="border-t border-[var(--color-rule)] pt-4 text-sm text-[var(--color-ink-2)]">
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
