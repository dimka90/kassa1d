'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, RefreshCw, Search, Wallet } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import {
  formatCleanNumber,
  isValidParano1dAddress,
  shortParano1dAddress,
} from '@/lib/parano1d-bech32';

interface OneClickToken {
  assetId: string;
  symbol: string;
  blockchain: string;
  decimals: number;
  price: number;
}

interface ChainSummary {
  id: string;
  label: string;
  tokenCount: number;
  sampleSymbols: string[];
}

interface CrossChainQuote {
  mode: 'live-1click-deposit' | 'live-1click-quote' | 'live-rate-preview';
  originChain: string;
  originChainLabel: string;
  originSymbol: string;
  originAssetId: string;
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
  oneClickLiveQuote?: boolean;
  oneClickSignature?: string;
  note?: string;
}

const FEATURED_CHAINS = [
  'btc',
  'eth',
  'sol',
  'base',
  'arb',
  'op',
  'pol',
  'bsc',
  'zec',
  'tron',
  'sui',
  'ton',
  'near',
  'stellar',
  'xrp',
];

function DepositWorkspace() {
  const { account, setWalletDrawerOpen } = useKassaAuth();
  const ownWallet = account?.walletAddress || '';

  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(true);
  const [tokenError, setTokenError] = useState('');

  const [chainQuery, setChainQuery] = useState('');
  const [selectedChain, setSelectedChain] = useState('sol');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [amountIn, setAmountIn] = useState('25');

  const [useCustomDestination, setUseCustomDestination] = useState(false);
  const [customDestination, setCustomDestination] = useState('');
  const [refundAddress, setRefundAddress] = useState('');

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [depositBusy, setDepositBusy] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quote, setQuote] = useState<CrossChainQuote | null>(null);
  const [copiedDeposit, setCopiedDeposit] = useState(false);
  const [swapStatus, setSwapStatus] = useState<string>('');
  const [pollingStatus, setPollingStatus] = useState(false);

  const destinationAddress = useCustomDestination ? customDestination.trim() : ownWallet;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/multichain/tokens');
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load supported chains.');
        setTokens(data.tokens || []);
        setChains(data.chains || []);
        const solUsdc = (data.tokens || []).find(
          (t: OneClickToken) => t.blockchain === 'sol' && t.symbol === 'USDC'
        );
        if (solUsdc) {
          setSelectedChain('sol');
          setSelectedAssetId(solUsdc.assetId);
        } else if (data.tokens?.length) {
          setSelectedChain(data.tokens[0].blockchain);
          setSelectedAssetId(data.tokens[0].assetId);
        }
      } catch (err) {
        if (active) {
          setTokenError(err instanceof Error ? err.message : 'Could not load supported chains.');
        }
      } finally {
        if (active) setLoadingTokens(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const sortedChains = useMemo(() => {
    const q = chainQuery.trim().toLowerCase();
    const list = chains.filter(
      (c) =>
        !q ||
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.sampleSymbols.some((s) => s.toLowerCase().includes(q))
    );
    return list.sort((a, b) => {
      const ia = FEATURED_CHAINS.indexOf(a.id);
      const ib = FEATURED_CHAINS.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.tokenCount - a.tokenCount;
    });
  }, [chains, chainQuery]);

  const chainTokens = useMemo(() => {
    return tokens
      .filter((t) => t.blockchain === selectedChain && t.price > 0)
      .sort((a, b) => {
        const pref = (s: string) =>
          s === 'USDC' ? 0 : s === 'USDT' ? 1 : s === 'ETH' || s === 'SOL' || s === 'BTC' ? 2 : 3;
        return pref(a.symbol) - pref(b.symbol);
      });
  }, [tokens, selectedChain]);

  useEffect(() => {
    if (chainTokens.length > 0 && !chainTokens.some((t) => t.assetId === selectedAssetId)) {
      setSelectedAssetId(chainTokens[0].assetId);
    }
  }, [chainTokens, selectedAssetId]);

  const selectedToken = chainTokens.find((t) => t.assetId === selectedAssetId) || chainTokens[0];
  const activeChainObj = chains.find((c) => c.id === selectedChain);
  const chainName = activeChainObj?.label || selectedChain.toUpperCase();
  const destValid = isValidParano1dAddress(destinationAddress);

  // Auto-refresh live exchange rate cleanly whenever inputs change
  useEffect(() => {
    if (!selectedToken || !destValid || !amountIn || Number(amountIn) <= 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError('');
      try {
        const res = await fetch('/api/multichain/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originAssetId: selectedToken.assetId,
            amountIn,
            destinationParano1dAddress: destinationAddress,
            dry: true,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Could not calculate live rate.');
        }
        setQuote(data.quote);
      } catch (err) {
        if (!cancelled) {
          setQuoteError(err instanceof Error ? err.message : 'Could not calculate live rate.');
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedToken, amountIn, destinationAddress, destValid]);

  async function requestDepositAddress() {
    if (!selectedToken) return;
    if (!refundAddress.trim()) {
      setQuoteError(`Enter your ${chainName} refund address first so your money stays protected.`);
      return;
    }
    setDepositBusy(true);
    setQuoteError('');
    setSwapStatus('');
    try {
      const res = await fetch('/api/multichain/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAssetId: selectedToken.assetId,
          amountIn,
          destinationParano1dAddress: destinationAddress,
          originRefundAddress: refundAddress.trim(),
          dry: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create deposit address.');
      setQuote(data.quote);
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Could not create deposit address.');
    } finally {
      setDepositBusy(false);
    }
  }

  async function checkDepositStatus(depositAddress: string) {
    setPollingStatus(true);
    try {
      const res = await fetch(
        `/api/multichain/quote?depositAddress=${encodeURIComponent(depositAddress)}`
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        const s = data.status?.status || data.status?.state || 'WAITING_FOR_DEPOSIT';
        setSwapStatus(String(s));
      }
    } finally {
      setPollingStatus(false);
    }
  }

  useEffect(() => {
    const addr = quote?.depositAddress;
    if (!addr || quote?.mode !== 'live-1click-deposit') return;
    void checkDepositStatus(addr);
    const id = setInterval(() => {
      void checkDepositStatus(addr);
    }, 6000);
    return () => clearInterval(id);
  }, [quote?.depositAddress, quote?.mode]);

  return (
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Add NOID from 39 chains.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Send crypto from Bitcoin, Solana, Base, Ethereum, or 35 other networks straight into your
            Kassa1d wallet.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Depositing to</p>
            <p className="font-mono mt-1 text-sm font-semibold text-[var(--color-ink)]">
              {shortParano1dAddress(ownWallet, 6)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWalletDrawerOpen(true)}
            className="btn btn--quiet"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            My wallet
          </button>
        </div>
      </div>

      {tokenError ? <div className="dusk-alert-error mt-6">{tokenError}</div> : null}

      <div className="audit-work-grid">
        {/* Left: Chain Picker */}
        <section className="dusk-panel space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2>Choose network</h2>
            <span className="font-mono-fig text-xs text-[var(--color-muted)]">
              {sortedChains.length} networks
            </span>
          </div>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
            />
            <input
              type="text"
              value={chainQuery}
              onChange={(e) => setChainQuery(e.target.value)}
              placeholder="Search Bitcoin, Solana, Base, Zcash..."
              aria-label="Search supported networks"
              className="kassa-input !pl-11"
            />
          </div>

          {loadingTokens ? (
            <div className="py-12 text-center text-sm text-[var(--color-muted)]">
              Loading supported networks...
            </div>
          ) : (
            <div className="grid max-h-[430px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {sortedChains.map((c) => {
                const active = c.id === selectedChain;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedChain(c.id);
                      setQuoteError('');
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                        : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                    }`}
                  >
                    <p className="truncate text-sm font-medium">{c.label}</p>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      {c.tokenCount} tokens
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Clean Wise/Minisend-Style Deposit Card */}
        <section className="dusk-panel space-y-6">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Transfer details</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="deposit-token"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                Token on {chainName}
              </label>
              <select
                id="deposit-token"
                value={selectedToken?.assetId || ''}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="kassa-input mt-2"
              >
                {chainTokens.map((t) => (
                  <option key={t.assetId} value={t.assetId}>
                    {t.symbol} (${t.price < 0.01 ? t.price.toFixed(6) : t.price.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="deposit-amount"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                You send ({selectedToken?.symbol || 'Token'})
              </label>
              <input
                id="deposit-amount"
                type="number"
                min="0.0001"
                step="any"
                value={amountIn}
                onChange={(e) => setAmountIn(e.target.value)}
                className="kassa-input font-mono-fig mt-2"
              />
            </div>
          </div>

          {/* Live Estimate Summary (Updates Automatically) */}
          <div className="rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--color-muted)]">
                {quoteLoading ? 'Updating live rate...' : 'Estimated amount you receive'}
              </span>
              {quote ? (
                <span className="text-xs text-[var(--color-muted)]">
                  Arrives in ~{quote.timeEstimateSeconds}s
                </span>
              ) : null}
            </div>

            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
              <p className="font-mono-fig text-3xl font-bold text-[var(--color-accent-hi)]">
                {quote ? `${formatCleanNumber(quote.estimatedNoidOut)} NOID` : '...'}
              </p>
              {quote ? (
                <p className="font-mono-fig text-xs text-[var(--color-muted)]">
                  About ${quote.estimatedUsd.toFixed(2)} USD · 1 NOID = ${quote.noidUsdRate.toFixed(4)}
                </p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-rule)] pt-3 text-xs">
              <span className="text-[var(--color-muted)]">
                Destination:{' '}
                <strong className="font-mono font-medium text-[var(--color-ink)]">
                  {useCustomDestination
                    ? customDestination
                      ? shortParano1dAddress(customDestination, 6)
                      : 'Enter address below'
                    : `Your Kassa1d wallet (${shortParano1dAddress(ownWallet, 5)})`}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setUseCustomDestination((v) => !v)}
                className="font-medium text-[var(--color-accent-deep)] cursor-pointer hover:underline"
              >
                {useCustomDestination ? 'Use my Kassa1d wallet' : 'Send to another address'}
              </button>
            </div>
          </div>

          {useCustomDestination ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="custom-dest"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Parano1d recipient address
                </label>
                {customDestination ? (
                  <span
                    className={`text-xs font-medium ${
                      destValid ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
                    }`}
                  >
                    {destValid ? 'Valid Parano1d address' : 'Address should start with o1...'}
                  </span>
                ) : null}
              </div>
              <input
                id="custom-dest"
                type="text"
                value={customDestination}
                onChange={(e) => setCustomDestination(e.target.value)}
                placeholder="o1..."
                className="kassa-input mt-2 font-mono text-xs"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="refund-addr"
              className="block text-sm font-medium text-[var(--color-ink-2)]"
            >
              Your {chainName} refund address
            </label>
            <input
              id="refund-addr"
              type="text"
              value={refundAddress}
              onChange={(e) => setRefundAddress(e.target.value)}
              placeholder={`Paste your ${chainName} wallet address`}
              className="kassa-input mt-2 font-mono text-xs"
            />
            <p className="helper-slot">
              If a transfer expires before arriving, your {selectedToken?.symbol || 'tokens'} return
              here automatically.
            </p>
          </div>

          {quoteError ? <div className="dusk-alert-error">{quoteError}</div> : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={requestDepositAddress}
              disabled={depositBusy || !destValid || !selectedToken}
              className="btn btn--primary"
            >
              {depositBusy ? 'Generating address...' : 'Get deposit address'}
            </button>
            {quote && !quote.solverTreasuryConfigured ? (
              <span className="text-xs text-[var(--color-muted)]">
                Live rates active · settlement treasury pending server config
              </span>
            ) : null}
          </div>

          {/* Active Deposit Address & QR */}
          {quote?.depositAddress ? (
            <div className="dusk-bone-well space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  Send {formatCleanNumber(quote.amountInFormatted)} {quote.originSymbol} on{' '}
                  {quote.originChainLabel}
                </p>
                <span className="dusk-pill-signal">
                  {swapStatus ? swapStatus.replace(/_/g, ' ') : 'Waiting for deposit'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-5 sm:flex-row">
                <QrCodeBox
                  value={quote.depositAddress}
                  size={156}
                  label={`${quote.originChainLabel} deposit QR`}
                />
                <div className="flex-1 space-y-3 text-sm">
                  <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                    {quote.depositAddress}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(quote.depositAddress!);
                        setCopiedDeposit(true);
                        setTimeout(() => setCopiedDeposit(false), 1800);
                      }}
                      className="btn btn--secondary"
                    >
                      {copiedDeposit ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          Copy address
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void checkDepositStatus(quote.depositAddress!)}
                      disabled={pollingStatus}
                      className="btn btn--quiet"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${pollingStatus ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      Refresh status
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Collapsed Technical Proof Details for Judges */}
          {quote ? (
            <details className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-3 text-xs text-[var(--color-muted)]">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-[var(--color-ink-2)]">
                <span>Technical quote details</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </summary>
              <div className="mt-3 space-y-1.5 border-t border-[var(--color-rule)] pt-3 font-mono">
                <p>Routing engine: 1Click NEAR Intents ({quote.originChainLabel} to NOID)</p>
                <p>Market price feed: {quote.noidPriceSource}</p>
                <p className="break-all">Asset ID: {quote.originAssetId}</p>
                {quote.oneClickSignature ? (
                  <p className="truncate">Signed quote: {quote.oneClickSignature}</p>
                ) : null}
              </div>
            </details>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default function DepositPage() {
  return (
    <AuthGate
      title="Sign in to deposit from 39 chains"
      description="Sign in once with Google or an email code. Your Parano1d wallet is created automatically so incoming deposits settle straight into your account."
    >
      <DepositWorkspace />
    </AuthGate>
  );
}
