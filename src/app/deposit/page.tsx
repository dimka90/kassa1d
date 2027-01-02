'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { CustomSelect } from '@/components/ui/custom-select';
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

const TOP_CHAINS = ['sol', 'base', 'btc', 'eth', 'tron'];
const FEATURED_ORDER = [
  'sol',
  'base',
  'btc',
  'eth',
  'arb',
  'op',
  'pol',
  'bsc',
  'tron',
  'ton',
  'sui',
  'zec',
  'near',
  'stellar',
  'xrp',
];
const AMOUNT_PRESETS = ['10', '25', '50', '100'];

function chainBadgeMeta(id: string): { letter: string; bgVar: string; fgVar: string } {
  switch (id) {
    case 'base':
      return { letter: 'B', bgVar: 'var(--color-chain-base)', fgVar: 'var(--color-light)' };
    case 'sol':
      return { letter: 'S', bgVar: 'var(--color-chain-sol)', fgVar: 'var(--color-light)' };
    case 'eth':
      return { letter: 'E', bgVar: 'var(--color-chain-eth)', fgVar: 'var(--color-light)' };
    case 'btc':
      return { letter: 'B', bgVar: 'var(--color-chain-btc)', fgVar: 'var(--color-ink)' };
    case 'arb':
      return { letter: 'A', bgVar: 'var(--color-chain-arb)', fgVar: 'var(--color-ink)' };
    case 'zec':
      return { letter: 'Z', bgVar: 'var(--color-chain-zec)', fgVar: 'var(--color-ink)' };
    case 'stellar':
      return { letter: 'X', bgVar: 'var(--color-chain-xlm)', fgVar: 'var(--color-light)' };
    default:
      return {
        letter: (id[0] || 'C').toUpperCase(),
        bgVar: 'var(--color-accent-soft)',
        fgVar: 'var(--color-accent-deep)',
      };
  }
}

function formatReceiveNoid(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  if (amount >= 1) return formatCleanNumber(amount, 2);
  return formatCleanNumber(amount, 4);
}

function DepositWorkspace() {
  const { account, setWalletDrawerOpen } = useKassaAuth();
  const ownWallet = account?.walletAddress || '';

  const [tokens, setTokens] = useState<OneClickToken[]>([]);
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(true);
  const [tokenError, setTokenError] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [chainQuery, setChainQuery] = useState('');
  const [selectedChain, setSelectedChain] = useState('sol');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [amountIn, setAmountIn] = useState('25');

  const [showCustomDest, setShowCustomDest] = useState(false);
  const [customDestination, setCustomDestination] = useState('');
  const [showRefundField, setShowRefundField] = useState(false);
  const [refundAddress, setRefundAddress] = useState('');

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [depositBusy, setDepositBusy] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quote, setQuote] = useState<CrossChainQuote | null>(null);
  const [activeDeposit, setActiveDeposit] = useState<CrossChainQuote | null>(null);
  const [copiedDeposit, setCopiedDeposit] = useState(false);
  const [swapStatus, setSwapStatus] = useState('');
  const [pollingStatus, setPollingStatus] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);
  const destinationAddress = showCustomDest ? customDestination.trim() : ownWallet;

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

  useEffect(() => {
    if (!pickerOpen) return;
    function onDocClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPickerOpen(false);
    }
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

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
      const ia = FEATURED_ORDER.indexOf(a.id);
      const ib = FEATURED_ORDER.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.tokenCount - a.tokenCount;
    });
  }, [chains, chainQuery]);

  const quickChains = useMemo(() => {
    return TOP_CHAINS.map((id) => chains.find((c) => c.id === id)).filter(
      (c): c is ChainSummary => Boolean(c)
    );
  }, [chains]);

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
  const activeBadge = chainBadgeMeta(selectedChain);
  const destValid = isValidParano1dAddress(destinationAddress);

  // Auto-calculate live rate cleanly when chain, token, or amount changes
  useEffect(() => {
    if (!selectedToken || !destValid || !amountIn || Number(amountIn) <= 0 || activeDeposit) return;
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
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not refresh live rate.');
        setQuote(data.quote);
      } catch (err) {
        if (!cancelled) {
          setQuoteError(err instanceof Error ? err.message : 'Could not refresh live rate.');
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedToken, amountIn, destinationAddress, destValid, activeDeposit]);

  async function handleGenerateDeposit() {
    if (!selectedToken) return;
    if (!refundAddress.trim()) {
      setShowRefundField(true);
      setQuoteError(`Add your ${chainName} refund address so expired transfers return to you.`);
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
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not generate deposit address.');
      setQuote(data.quote);
      if (data.quote?.depositAddress) {
        setActiveDeposit(data.quote);
      }
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Could not generate deposit address.');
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
    const addr = activeDeposit?.depositAddress;
    if (!addr) return;
    void checkDepositStatus(addr);
    const id = setInterval(() => {
      void checkDepositStatus(addr);
    }, 6000);
    return () => clearInterval(id);
  }, [activeDeposit?.depositAddress]);

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-[520px]">
        <div className="text-center">
          <h1 className="!text-4xl sm:!text-5xl">Add NOID</h1>
          <p className="mt-3 text-base text-[var(--color-muted)]">
            Deposit from {chains.length || 39} networks straight into your Kassa1d wallet.
          </p>
        </div>

        {tokenError ? <div className="dusk-alert-error mt-6">{tokenError}</div> : null}

        {/* Elevated Studio Deposit Sheet */}
        <section className="mt-8 rounded-[28px] bg-[var(--color-card)] p-6 shadow-[var(--shadow-card)] sm:p-8 space-y-5">
          {activeDeposit?.depositAddress ? (
            /* Step 2: Live Deposit QR + Address */
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveDeposit(null);
                    setSwapStatus('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-ink)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Change network or amount
                </button>
                <span className="dusk-pill-signal">
                  {swapStatus ? swapStatus.replace(/_/g, ' ') : 'Waiting for deposit'}
                </span>
              </div>

              <div className="rounded-2xl bg-[var(--color-paper-2)] p-4 text-center">
                <p className="text-xs text-[var(--color-muted)]">
                  Send exactly on {activeDeposit.originChainLabel}
                </p>
                <p className="font-mono-fig mt-1 text-2xl font-bold text-[var(--color-ink)]">
                  {formatCleanNumber(activeDeposit.amountInFormatted)} {activeDeposit.originSymbol}
                </p>
                <p className="mt-1 text-xs text-[var(--color-accent-deep)]">
                  Delivers about {formatReceiveNoid(activeDeposit.estimatedNoidOut)} NOID to{' '}
                  {shortParano1dAddress(activeDeposit.destinationParano1dAddress, 5)}
                </p>
              </div>

              <div className="flex justify-center">
                <QrCodeBox
                  value={activeDeposit.depositAddress}
                  size={184}
                  label={`${activeDeposit.originChainLabel} deposit address`}
                />
              </div>

              <div className="space-y-2.5">
                <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3.5 py-3">
                  <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                    {activeDeposit.depositAddress}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(activeDeposit.depositAddress!);
                      setCopiedDeposit(true);
                      setTimeout(() => setCopiedDeposit(false), 1800);
                    }}
                    className="btn btn--primary"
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
                    onClick={() => void checkDepositStatus(activeDeposit.depositAddress!)}
                    disabled={pollingStatus}
                    className="btn btn--secondary"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${pollingStatus ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Check status
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Step 1: Clean Studio Swap Composer */
            <>
              {/* 1. Network Picker */}
              <div ref={pickerRef} className="relative space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--color-ink-2)]">From network</span>
                  <span className="text-[var(--color-muted)]">{chains.length || 39} supported</span>
                </div>

                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-expanded={pickerOpen}
                  aria-haspopup="listbox"
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-3 text-left transition cursor-pointer hover:border-[var(--color-rule-2)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      style={{ background: activeBadge.bgVar, color: activeBadge.fgVar }}
                      aria-hidden="true"
                    >
                      {activeBadge.letter}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                        {loadingTokens ? 'Loading networks…' : chainName}
                      </p>
                      <p className="truncate text-xs text-[var(--color-muted)]">
                        {activeChainObj && activeChainObj.sampleSymbols.length > 0
                          ? activeChainObj.sampleSymbols.join(', ')
                          : 'USDC, USDT'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform ${
                      pickerOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {quickChains.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {quickChains.map((c) => {
                      const active = c.id === selectedChain;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedChain(c.id);
                            setQuoteError('');
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                            active
                              ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                              : 'border-[var(--color-rule)] bg-[var(--color-card)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                          }`}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="rounded-full border border-[var(--color-rule)] bg-[var(--color-card)] px-3 py-1 text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      All {chains.length || 39}…
                    </button>
                  </div>
                ) : null}

                {pickerOpen ? (
                  <div className="absolute left-0 right-0 top-[76px] z-30 rounded-2xl bg-[var(--color-card)] p-2.5 shadow-[var(--shadow-card)]">
                    <div className="relative">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                      />
                      <input
                        type="text"
                        autoFocus
                        value={chainQuery}
                        onChange={(e) => setChainQuery(e.target.value)}
                        placeholder="Search networks…"
                        aria-label="Search supported networks"
                        className="kassa-input !min-h-[42px] !pl-10 !text-sm"
                      />
                    </div>
                    <div
                      role="listbox"
                      aria-label="Supported networks"
                      className="mt-2 max-h-60 space-y-1 overflow-y-auto pr-1"
                    >
                      {sortedChains.map((c) => {
                        const isSelected = c.id === selectedChain;
                        const badge = chainBadgeMeta(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedChain(c.id);
                              setPickerOpen(false);
                              setChainQuery('');
                              setQuoteError('');
                            }}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                                : 'hover:bg-[var(--color-paper-2)] text-[var(--color-ink-2)]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                style={{ background: badge.bgVar, color: badge.fgVar }}
                                aria-hidden="true"
                              >
                                {badge.letter}
                              </span>
                              <span className="truncate text-sm font-medium">{c.label}</span>
                            </div>
                            <span className="flex shrink-0 items-center gap-2 text-xs text-[var(--color-muted)]">
                              <span>{c.sampleSymbols.slice(0, 2).join(', ')}</span>
                              {isSelected ? (
                                <Check
                                  className="h-3.5 w-3.5 text-[var(--color-accent-deep)]"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* 2. Connected Send -> Receive Pair */}
              <div className="space-y-2">
                {/* Send Box */}
                <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="deposit-amount" className="font-medium text-[var(--color-ink-2)]">
                      You send
                    </label>
                    <div className="flex items-center gap-1.5">
                      {AMOUNT_PRESETS.map((preset) => {
                        const active = amountIn === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmountIn(preset)}
                            className={`rounded-full px-2.5 py-0.5 font-mono-fig text-xs font-medium transition cursor-pointer ${
                              active
                                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                                : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-card)] px-3.5 py-2.5 transition-colors focus-within:border-[var(--color-accent)]">
                    <input
                      id="deposit-amount"
                      type="number"
                      inputMode="decimal"
                      min="0.0001"
                      step="any"
                      value={amountIn}
                      onChange={(e) => setAmountIn(e.target.value)}
                      placeholder="0"
                      className="font-mono-fig w-full min-w-0 bg-transparent text-2xl font-bold text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
                    />

                    {/* Custom-styled Token Dropdown */}
                    <div className="shrink-0 min-w-[104px]">
                      <CustomSelect
                        ariaLabel={`Select token on ${chainName}`}
                        value={selectedToken?.assetId || ''}
                        onChange={(next) => setSelectedAssetId(next)}
                        options={chainTokens.map((t) => ({
                          value: t.assetId,
                          label: t.symbol,
                          rightTag:
                            t.price >= 100
                              ? `$${Math.round(t.price).toLocaleString()}`
                              : t.price >= 0.01
                                ? `$${t.price.toFixed(2)}`
                                : undefined,
                          searchText: t.assetId,
                        }))}
                        placeholder="Token"
                        searchPlaceholder="Search tokens…"
                        pill
                        align="right"
                        minMenuWidth={190}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-[var(--color-muted)]">
                    {quote ? `About $${quote.estimatedUsd.toFixed(2)} USD on ${chainName}` : chainName}
                  </p>
                </div>

                {/* Centered Clean Box-to-Box Connector */}
                <div className="relative z-10 -my-3.5 flex justify-center">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-card)] text-[var(--color-accent-deep)]"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </span>
                </div>

                {/* Receive Box */}
                <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-4 pt-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                    <span className="font-medium">
                      {quoteLoading ? 'Updating live rate…' : 'You receive'}
                    </span>
                    <span>
                      {quote ? `~${quote.timeEstimateSeconds}s arrival` : 'Parano1d Mainnet'}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between gap-3">
                    <p className="font-mono-fig text-3xl font-bold text-[var(--color-accent-hi)]">
                      {quote ? formatReceiveNoid(quote.estimatedNoidOut) : '…'}
                    </p>
                    <span className="rounded-full bg-[var(--color-accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--color-accent-deep)]">
                      NOID
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-rule)] pt-3 text-xs">
                    <span className="text-[var(--color-muted)]">
                      To:{' '}
                      <button
                        type="button"
                        onClick={() => setWalletDrawerOpen(true)}
                        className="font-mono font-medium text-[var(--color-ink)] cursor-pointer hover:underline"
                      >
                        {showCustomDest
                          ? customDestination
                            ? shortParano1dAddress(customDestination, 5)
                            : 'Custom address'
                          : `My wallet (${shortParano1dAddress(ownWallet, 4)})`}
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCustomDest((v) => !v)}
                      className="font-medium text-[var(--color-accent-deep)] cursor-pointer hover:underline"
                    >
                      {showCustomDest ? 'Use my wallet' : 'Change'}
                    </button>
                  </div>
                </div>
              </div>

              {showCustomDest ? (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="custom-dest" className="font-medium text-[var(--color-ink-2)]">
                      Recipient Parano1d address
                    </label>
                    {customDestination ? (
                      <span
                        className={
                          destValid ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
                        }
                      >
                        {destValid ? 'Valid address' : 'Must start with o1…'}
                      </span>
                    ) : null}
                  </div>
                  <input
                    id="custom-dest"
                    type="text"
                    value={customDestination}
                    onChange={(e) => setCustomDestination(e.target.value)}
                    placeholder="o1…"
                    className="kassa-input mt-1.5 font-mono text-xs"
                  />
                </div>
              ) : null}

              {/* Quiet Collapsible Refund Address */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowRefundField((v) => !v)}
                  className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)] hover:underline"
                >
                  {showRefundField
                    ? `Hide ${chainName} refund address`
                    : `+ Add ${chainName} refund address`}
                </button>
                {showRefundField ? (
                  <div className="mt-2">
                    <input
                      type="text"
                      value={refundAddress}
                      onChange={(e) => {
                        setRefundAddress(e.target.value);
                        setQuoteError('');
                      }}
                      placeholder={`Your ${chainName} wallet address if transfer expires`}
                      aria-label={`${chainName} refund address`}
                      className="kassa-input font-mono text-xs"
                    />
                  </div>
                ) : null}
              </div>

              {quoteError ? <div className="dusk-alert-error">{quoteError}</div> : null}

              <button
                type="button"
                onClick={handleGenerateDeposit}
                disabled={depositBusy || !destValid || !selectedToken}
                className="btn btn--primary w-full"
              >
                <span>{depositBusy ? 'Preparing address…' : `Continue with ${chainName}`}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {quote ? (
                <p className="text-center text-xs text-[var(--color-muted)]">
                  1 NOID = ${quote.noidUsdRate.toFixed(4)} USD
                </p>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function DepositPage() {
  return (
    <AuthGate
      title="Sign in to add NOID"
      description="Continue with Google or an email code. Your Parano1d wallet is created automatically so incoming deposits settle straight into your account."
    >
      <DepositWorkspace />
    </AuthGate>
  );
}
