'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { CustomSelect, type CustomSelectOption } from '@/components/ui/custom-select';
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

interface SettlementSnapshot {
  stage: string;
  status: string;
  label: string;
  noidBought?: number;
  parano1dTxHash?: string;
  explorerUrl?: string;
  error?: string;
}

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
const AMOUNT_PRESETS = ['3', '5', '10', '25'];

function chainBadgeMeta(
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

function formatReceiveNoid(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  if (amount >= 1) return formatCleanNumber(amount, 2);
  return formatCleanNumber(amount, 4);
}

let cachedDepositRegistry: { tokens: OneClickToken[]; chains: ChainSummary[] } | null = null;

function DepositWorkspace() {
  const { account, setWalletDrawerOpen } = useKassaAuth();
  const ownWallet = account?.walletAddress || '';

  const [tokens, setTokens] = useState<OneClickToken[]>(
    () => cachedDepositRegistry?.tokens || []
  );
  const [chains, setChains] = useState<ChainSummary[]>(
    () => cachedDepositRegistry?.chains || []
  );
  const [loadingTokens, setLoadingTokens] = useState(() => !cachedDepositRegistry);
  const [tokenError, setTokenError] = useState('');

  const [selectedChain, setSelectedChain] = useState('sol');
  const [selectedAssetId, setSelectedAssetId] = useState(() => {
    const cached = cachedDepositRegistry?.tokens || [];
    const solUsdc = cached.find((t) => t.blockchain === 'sol' && t.symbol === 'USDC');
    return solUsdc?.assetId || cached[0]?.assetId || '';
  });
  const [amountIn, setAmountIn] = useState('5');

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
  const [settlement, setSettlement] = useState<SettlementSnapshot | null>(null);
  const [pollingStatus, setPollingStatus] = useState(false);

  const destinationAddress = showCustomDest ? customDestination.trim() : ownWallet;

  useEffect(() => {
    if (cachedDepositRegistry) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/multichain/tokens');
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load supported chains.');
        const nextTokens: OneClickToken[] = data.tokens || [];
        const nextChains: ChainSummary[] = data.chains || [];
        cachedDepositRegistry = { tokens: nextTokens, chains: nextChains };
        setTokens(nextTokens);
        setChains(nextChains);
        const solUsdc = nextTokens.find((t) => t.blockchain === 'sol' && t.symbol === 'USDC');
        if (solUsdc) {
          setSelectedChain('sol');
          setSelectedAssetId(solUsdc.assetId);
        } else if (nextTokens.length) {
          setSelectedChain(nextTokens[0].blockchain);
          setSelectedAssetId(nextTokens[0].assetId);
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
    return [...chains].sort((a, b) => {
      const ia = FEATURED_ORDER.indexOf(a.id);
      const ib = FEATURED_ORDER.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.label.localeCompare(b.label);
    });
  }, [chains]);

  const chainOptions = useMemo<CustomSelectOption[]>(
    () =>
      sortedChains.map((c) => {
        const badge = chainBadgeMeta(c.id, c.label);
        return {
          value: c.id,
          label: c.label,
          emblem: badge.emblem,
          emblemBg: badge.emblemBg,
          emblemFg: badge.emblemFg,
          rightTag: c.sampleSymbols.slice(0, 2).join(', ') || undefined,
          searchText: `${c.id} ${c.sampleSymbols.join(' ')}`,
        };
      }),
    [sortedChains]
  );

  const chainTokens = useMemo(() => {
    const forChain = tokens.filter((t) => t.blockchain === selectedChain);
    const priced = forChain.filter((t) => t.price > 0);
    const list = priced.length > 0 ? priced : forChain;
    return list.sort((a, b) => {
      const pref = (s: string) =>
        s === 'USDC' ? 0 : s === 'USDT' ? 1 : s === 'ETH' || s === 'SOL' || s === 'BTC' ? 2 : 3;
      return pref(a.symbol) - pref(b.symbol) || a.symbol.localeCompare(b.symbol);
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
    setSettlement(null);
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
      if (res.ok && data.ok && data.status) {
        setSettlement(data.status as SettlementSnapshot);
      }
    } finally {
      setPollingStatus(false);
    }
  }

  useEffect(() => {
    const addr = activeDeposit?.depositAddress;
    if (!addr) return;
    if (settlement?.stage === 'COMPLETED' || settlement?.stage === 'FAILED') return;
    void checkDepositStatus(addr);
    const id = setInterval(() => {
      void checkDepositStatus(addr);
    }, 10_000);
    return () => clearInterval(id);
  }, [activeDeposit?.depositAddress, settlement?.stage]);

  return (
    <div className="mx-auto max-w-[540px] px-5 py-7 sm:px-8 sm:py-9 space-y-6">
      <div>
        <h1 className="!text-2xl font-semibold tracking-tight text-[var(--color-ink)]">
          Deposit
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Fund your Kassa1d wallet from any of {chains.length || 39} networks.
        </p>
      </div>

      {tokenError ? <div className="dusk-alert-error">{tokenError}</div> : null}

      {/* Clean Rounded Nogah Deposit Card */}
      <section className="dash-card !rounded-3xl p-6 sm:p-7 space-y-5">
          {activeDeposit?.depositAddress ? (
            /* Step 2: Live Deposit QR + SafeTrade Auto-Buy & Delivery Tracker */
            settlement?.stage === 'COMPLETED' ? (
              <div className="space-y-5 py-2 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="!text-xl font-semibold text-[var(--color-ink)]">
                    NOID delivered
                  </h2>
                  <p className="text-sm text-[var(--color-muted)]">{settlement.label}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {settlement.explorerUrl ? (
                    <a
                      href={settlement.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--secondary"
                    >
                      <span>View on NoidExplorer</span>
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}
                  <Link href="/dashboard" className="btn btn--primary">
                    <span>Go to Overview</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDeposit(null);
                      setSettlement(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-ink)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Change network or amount
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>
                      {settlement?.stage
                        ? settlement.stage.replace(/_/g, ' ').toLowerCase()
                        : 'waiting for deposit'}
                    </span>
                  </span>
                </div>

                <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4 text-center">
                  <p className="text-xs text-[var(--color-muted)]">
                    Send exact amount on {activeDeposit.originChainLabel}
                  </p>
                  <p className="font-mono-fig mt-1 text-2xl font-bold text-[var(--color-ink)]">
                    {formatCleanNumber(activeDeposit.amountInFormatted)} {activeDeposit.originSymbol}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    Buys about{' '}
                    <strong className="font-semibold text-[var(--color-ink)]">
                      {formatReceiveNoid(activeDeposit.estimatedNoidOut)} NOID
                    </strong>{' '}
                    on SafeTrade to{' '}
                    {shortParano1dAddress(activeDeposit.destinationParano1dAddress, 5)}
                  </p>
                </div>

                <div className="flex justify-center">
                  <QrCodeBox
                    value={activeDeposit.depositAddress}
                    size={200}
                    label={`${activeDeposit.originChainLabel} deposit address`}
                  />
                </div>

                {settlement?.stage === 'HOLD_NEED_WHITELIST' ? (
                  <div className="dusk-alert-warn text-xs">{settlement.error || settlement.label}</div>
                ) : settlement?.stage === 'FAILED' ? (
                  <div className="dusk-alert-error text-xs">{settlement.error || settlement.label}</div>
                ) : (
                  <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3.5 py-2.5 text-center text-xs text-[var(--color-ink-2)]">
                    {settlement?.label ||
                      `Watching ${activeDeposit.originChainLabel} automatically. Once received, Kassa1d buys NOID on SafeTrade and sends it to your wallet.`}
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3.5 py-3">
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
            )
          ) : (
            /* Step 1: Clean Studio Swap Composer */
            <>
              {/* 1. Network Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="deposit-chain" className="font-medium text-[var(--color-ink-2)]">
                    From network
                  </label>
                  <span className="text-[var(--color-muted)]">{chains.length || 39} supported</span>
                </div>

                <CustomSelect
                  id="deposit-chain"
                  ariaLabel="Select deposit network"
                  value={selectedChain}
                  onChange={(next) => {
                    setSelectedChain(next);
                    setQuoteError('');
                  }}
                  options={chainOptions}
                  placeholder={loadingTokens ? 'Loading networks…' : 'Choose network'}
                  searchPlaceholder="Search networks…"
                  searchable
                  minMenuWidth={300}
                />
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
                                ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                                : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--color-rule-2)] bg-[var(--color-card)] px-3.5 py-2.5 transition-colors focus-within:border-[var(--color-ink)]">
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
                <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4 pt-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                    <span className="font-medium">
                      {quoteLoading ? 'Updating live rate…' : 'You receive'}
                    </span>
                    <span>
                      {quote ? `~${quote.timeEstimateSeconds}s arrival` : 'Parano1d Mainnet'}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between gap-3">
                    <p className="font-mono-fig text-3xl font-bold text-[var(--color-ink)]">
                      {quote ? formatReceiveNoid(quote.estimatedNoidOut) : '…'}
                    </p>
                    <span className="rounded-full border border-[var(--color-rule)] bg-[var(--color-light)] px-3 py-1 font-mono text-xs font-semibold text-[var(--color-ink)]">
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
                    className="app-input mt-1.5 font-mono text-xs"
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
                      placeholder={`Your ${chainName} wallet address`}
                      aria-label={`${chainName} refund address`}
                      className="app-input"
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
  );
}

export default function DepositPage() {
  return (
    <AuthGate
      title="Sign in to deposit"
      description="Continue with Google or an email code. Your Parano1d wallet is created automatically so incoming deposits settle straight into your account."
    >
      <DepositWorkspace />
    </AuthGate>
  );
}
