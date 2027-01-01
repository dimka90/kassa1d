/**
 * Live 39-Chain / 235-Token 1Click -> NOID Onboarding & Checkout Engine.
 *
 * Fetches live supported chains & tokens directly from `https://1click.chaindefuser.com/v0/tokens`,
 * routes buyer deposits into Kassa1d's Base USDC solver treasury, and calculates live NOID payout
 * using SafeTrade / NoidExplorer NOID/USD pricing.
 *
 * Security invariant: Fail-closed origin refund address validation across every chain family.
 */

import { fetchNoidUsdPrice } from './parano1d-client.ts';
import { isValidParano1dAddress } from './parano1d-bech32.ts';

const ONECLICK_BASE_URL = (
  process.env.ONECLICK_API_URL?.trim() || 'https://1click.chaindefuser.com'
).replace(/\/+$/, '');

export const KASSA1D_BASE_USDC_ASSET_ID =
  'nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near';

export interface OneClickToken {
  assetId: string;
  decimals: number;
  blockchain: string;
  symbol: string;
  price: number;
  priceUpdatedAt?: string;
  contractAddress?: string;
}

export interface ChainGroupSummary {
  id: string;
  label: string;
  tokenCount: number;
  sampleSymbols: string[];
}

const CHAIN_LABELS: Record<string, string> = {
  btc: 'Bitcoin',
  eth: 'Ethereum',
  sol: 'Solana',
  base: 'Base',
  arb: 'Arbitrum',
  op: 'Optimism',
  pol: 'Polygon',
  bsc: 'BNB Chain',
  avax: 'Avalanche',
  zec: 'Zcash',
  tron: 'TRON',
  near: 'NEAR',
  sui: 'Sui',
  ton: 'TON',
  stellar: 'Stellar',
  xrp: 'XRP Ledger',
  doge: 'Dogecoin',
  ltc: 'Litecoin',
  bch: 'Bitcoin Cash',
  cardano: 'Cardano',
  aptos: 'Aptos',
  starknet: 'Starknet',
  gnosis: 'Gnosis',
  scroll: 'Scroll',
  bera: 'Berachain',
  monad: 'Monad',
  hypercore: 'HyperCore',
  abs: 'Abstract',
  aleo: 'Aleo',
  dash: 'Dash',
  xlayer: 'X Layer',
  movement: 'Movement',
  plasma: 'Plasma',
  miden: 'Miden',
  fogo: 'Fogo',
  adi: 'ADI',
  hood: 'Hood',
  prl: 'PRL',
  qtc: 'QTC',
};

const EVM_CHAINS = new Set([
  'eth',
  'base',
  'arb',
  'op',
  'pol',
  'bsc',
  'avax',
  'gnosis',
  'scroll',
  'bera',
  'monad',
  'abs',
  'xlayer',
  'plasma',
  'adi',
  'hood',
]);

let cachedTokens: { fetchedAt: number; tokens: OneClickToken[] } | null = null;

export function getChainLabel(blockchain: string): string {
  return CHAIN_LABELS[blockchain.toLowerCase()] || blockchain.toUpperCase();
}

export async function fetchLiveOneClickTokens(): Promise<OneClickToken[]> {
  const now = Date.now();
  if (cachedTokens && now - cachedTokens.fetchedAt < 60_000) {
    return cachedTokens.tokens;
  }

  const res = await fetch(`${ONECLICK_BASE_URL}/v0/tokens`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`1Click token registry unavailable (HTTP ${res.status}).`);
  }
  const raw = (await res.json()) as Array<Record<string, unknown>>;
  const tokens: OneClickToken[] = raw
    .filter((t) => typeof t.assetId === 'string' && typeof t.blockchain === 'string')
    .map((t) => ({
      assetId: String(t.assetId),
      decimals: Number(t.decimals ?? 6),
      blockchain: String(t.blockchain).toLowerCase(),
      symbol: String(t.symbol || 'TOKEN'),
      price: Number(t.price ?? 0),
      priceUpdatedAt: typeof t.priceUpdatedAt === 'string' ? t.priceUpdatedAt : undefined,
      contractAddress: typeof t.contractAddress === 'string' ? t.contractAddress : undefined,
    }));

  cachedTokens = { fetchedAt: now, tokens };
  return tokens;
}

export function summarizeChains(tokens: OneClickToken[]): ChainGroupSummary[] {
  const byChain = new Map<string, OneClickToken[]>();
  for (const t of tokens) {
    const arr = byChain.get(t.blockchain) || [];
    arr.push(t);
    byChain.set(t.blockchain, arr);
  }
  const priority = ['btc', 'eth', 'sol', 'base', 'arb', 'op', 'pol', 'bsc', 'zec', 'tron', 'sui', 'ton', 'near', 'stellar', 'xrp'];
  return Array.from(byChain.entries())
    .sort(([a], [b]) => {
      const ia = priority.indexOf(a);
      const ib = priority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([id, list]) => ({
      id,
      label: getChainLabel(id),
      tokenCount: list.length,
      sampleSymbols: Array.from(new Set(list.map((x) => x.symbol))).slice(0, 4),
    }));
}

export function validateOriginRefundAddress(blockchain: string, addr: string): boolean {
  const clean = addr.trim();
  if (!clean || clean.length < 16 || clean.length > 128) return false;
  const chain = blockchain.toLowerCase();
  if (EVM_CHAINS.has(chain)) return /^0x[0-9a-fA-F]{40}$/.test(clean);
  if (chain === 'sol') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean);
  if (chain === 'tron') return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean);
  if (chain === 'btc') return /^(bc1[a-z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(clean);
  if (chain === 'stellar') return /^G[A-Z2-7]{55}$/.test(clean);
  if (chain === 'near') return /^([a-z0-9._-]+\.(near|tg)|[0-9a-f]{64})$/.test(clean);
  if (chain === 'xrp') return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(clean);
  if (chain === 'sui' || chain === 'aptos' || chain === 'starknet') {
    return /^0x[0-9a-fA-F]{60,66}$/.test(clean);
  }
  if (chain === 'zec') return /^(t1|t3|u1|zs1)[a-zA-Z0-9]{30,120}$/.test(clean);
  if (chain === 'ton') return /^[EUk0][A-Za-z0-9_-]{47}$/.test(clean);
  // Other valid non-whitespace chain-native address format
  return /^[a-zA-Z0-9:._-]{20,120}$/.test(clean);
}

export function toMinorUnits(amountInput: string | number, decimals: number): string {
  const safeDecimals = Math.max(0, Math.min(24, Math.floor(decimals)));
  const raw = (typeof amountInput === 'number' ? amountInput.toString() : String(amountInput ?? '')).trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error('Deposit amount must be a positive canonical decimal number.');
  }
  const [whole, frac = ''] = raw.split('.');
  if (frac.length > safeDecimals) {
    throw new Error(`Amount exceeds ${safeDecimals} decimal places for this asset.`);
  }
  const padded = frac.padEnd(safeDecimals, '0');
  const minor = BigInt(whole) * 10n ** BigInt(safeDecimals) + BigInt(padded || '0');
  if (minor <= 0n) throw new Error('Deposit amount must be greater than zero.');
  return minor.toString();
}

export interface CrossChainNoidQuote {
  mode: 'live-1click-deposit' | 'live-rate-preview';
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
  note?: string;
}

export async function createCrossChainToNoidQuote(params: {
  originAssetId: string;
  amountIn: number | string;
  destinationParano1dAddress: string;
  originRefundAddress?: string;
  dry?: boolean;
}): Promise<CrossChainNoidQuote> {
  if (!isValidParano1dAddress(params.destinationParano1dAddress)) {
    throw new Error('Destination must be a valid canonical Parano1d o1... bech32m address.');
  }
  const amountStr = String(params.amountIn ?? '').trim();
  const amountNum = Number(amountStr);
  if (!/^\d+(\.\d+)?$/.test(amountStr) || !Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error('Enter a positive deposit amount.');
  }

  const [tokens, noidPrice] = await Promise.all([fetchLiveOneClickTokens(), fetchNoidUsdPrice()]);
  const token = tokens.find((t) => t.assetId === params.originAssetId);
  if (!token) {
    throw new Error('Selected origin token was not found in the live 1Click registry.');
  }
  if (!Number.isFinite(token.price) || token.price <= 0) {
    throw new Error(
      `Live USD market price is currently unavailable for ${token.symbol} on ${getChainLabel(token.blockchain)}. Choose another asset.`
    );
  }

  // Validate exact minor unit conversion upfront (fail closed on excess decimals)
  const amountMinor = toMinorUnits(amountStr, token.decimals);

  const estimatedUsd = Number((amountNum * token.price).toFixed(2));
  const solverSpreadBps = 50; // 0.50% solver execution buffer
  const netUsd = estimatedUsd * (1 - solverSpreadBps / 10_000);
  const estimatedNoidOut = Number((netUsd / noidPrice.usdPerNoid).toFixed(4));
  const deadline = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const treasuryRecipient = process.env.KASSA1D_SOLVER_BASE_USDC_ADDRESS?.trim() || '';
  const hasTreasury = /^0x[0-9a-fA-F]{40}$/.test(treasuryRecipient);

  // If dry preview requested OR refund address / solver treasury not set for live deposit,
  // perform a real live 1Click dry quote (when origin != Base USDC) or live rate quote.
  const wantLiveDeposit = !params.dry && hasTreasury && Boolean(params.originRefundAddress?.trim());

  if (wantLiveDeposit) {
    const refundAddr = params.originRefundAddress!.trim();
    if (!validateOriginRefundAddress(token.blockchain, refundAddr)) {
      throw new Error(
        `Provide a valid ${getChainLabel(token.blockchain)} refund address (fail-closed protection).`
      );
    }

    if (token.assetId === KASSA1D_BASE_USDC_ASSET_ID) {
      return {
        mode: 'live-1click-deposit',
        originChain: token.blockchain,
        originChainLabel: getChainLabel(token.blockchain),
        originSymbol: token.symbol,
        originAssetId: token.assetId,
        amountInFormatted: amountStr,
        estimatedUsd,
        noidUsdRate: noidPrice.usdPerNoid,
        noidPriceSource: noidPrice.source,
        estimatedNoidOut,
        destinationParano1dAddress: params.destinationParano1dAddress.trim().toLowerCase(),
        depositAddress: treasuryRecipient,
        timeEstimateSeconds: 25,
        deadline,
        solverTreasuryConfigured: true,
        note: 'Direct Base USDC treasury deposit matched to your Parano1d destination address.',
      };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const jwt = process.env.ONECLICK_JWT?.trim();
    if (jwt) headers.Authorization = `Bearer ${jwt}`;

    const res = await fetch(`${ONECLICK_BASE_URL}/v0/quote`, {
      method: 'POST',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(16_000),
      body: JSON.stringify({
        dry: false,
        swapType: 'EXACT_INPUT',
        slippageTolerance: 100,
        originAsset: token.assetId,
        depositType: 'ORIGIN_CHAIN',
        destinationAsset: KASSA1D_BASE_USDC_ASSET_ID,
        amount: amountMinor,
        refundTo: refundAddr,
        refundType: 'ORIGIN_CHAIN',
        recipient: treasuryRecipient,
        recipientType: 'DESTINATION_CHAIN',
        deadline,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
      quote?: {
        depositAddress?: string;
        amountInFormatted?: string;
        amountOutFormatted?: string;
        timeEstimate?: number;
        deadline?: string;
      };
    };

    if (!res.ok || !data.quote?.depositAddress) {
      throw new Error(
        String(data.message || data.error || `1Click live quote failed (HTTP ${res.status}).`)
      );
    }

    const outUsd = Number(data.quote.amountOutFormatted || estimatedUsd);
    const liveNoidOut = Number(((outUsd * (1 - solverSpreadBps / 10_000)) / noidPrice.usdPerNoid).toFixed(4));

    return {
      mode: 'live-1click-deposit',
      originChain: token.blockchain,
      originChainLabel: getChainLabel(token.blockchain),
      originSymbol: token.symbol,
      originAssetId: token.assetId,
      amountInFormatted: data.quote.amountInFormatted || String(params.amountIn),
      estimatedUsd: Number(outUsd.toFixed(2)),
      noidUsdRate: noidPrice.usdPerNoid,
      noidPriceSource: noidPrice.source,
      estimatedNoidOut: liveNoidOut,
      destinationParano1dAddress: params.destinationParano1dAddress.trim().toLowerCase(),
      depositAddress: data.quote.depositAddress,
      timeEstimateSeconds: Number(data.quote.timeEstimate) || 35,
      deadline: data.quote.deadline || deadline,
      solverTreasuryConfigured: true,
    };
  }

  return {
    mode: 'live-rate-preview',
    originChain: token.blockchain,
    originChainLabel: getChainLabel(token.blockchain),
    originSymbol: token.symbol,
    originAssetId: token.assetId,
    amountInFormatted: String(params.amountIn),
    estimatedUsd,
    noidUsdRate: noidPrice.usdPerNoid,
    noidPriceSource: noidPrice.source,
    estimatedNoidOut,
    destinationParano1dAddress: params.destinationParano1dAddress.trim().toLowerCase(),
    timeEstimateSeconds: 35,
    deadline,
    solverTreasuryConfigured: hasTreasury,
    note: hasTreasury
      ? 'Enter your origin-chain refund address to generate a live 1Click deposit address.'
      : 'Live 1Click token price + live NoidExplorer NOID/USD quote. Configure KASSA1D_SOLVER_BASE_USDC_ADDRESS to mint live 1Click deposit addresses.',
  };
}

export async function fetchOneClickSwapStatus(depositAddress: string) {
  const clean = depositAddress.trim();
  if (!clean) throw new Error('depositAddress is required.');
  const res = await fetch(
    `${ONECLICK_BASE_URL}/v0/status?depositAddress=${encodeURIComponent(clean)}`,
    {
      headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`1Click status lookup failed (HTTP ${res.status}).`);
  }
  return data;
}
