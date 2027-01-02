/**
 * SafeTrade v2 Authenticated API Client (`https://safe.trade/api/v2`).
 *
 * Powers real end-to-end NOID/USDT orderbook execution and Parano1d Mainnet NOID
 * withdrawals backed by live sellers on SafeTrade (zero pre-funded NOID treasury required).
 */

import crypto from 'node:crypto';
import dns from 'node:dns';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore if unsupported by runtime
}

export const SAFETRADE_SOLANA_NETWORK_KEY = 'spl-key';
export const SAFETRADE_NOID_NETWORK_KEY = 'noid-key';
export const SAFETRADE_NOID_MARKET = 'noidusdt';
export const SAFETRADE_NOID_WITHDRAW_FEE = 1; // Verified live from /trade/public/currencies/noid
export const SAFETRADE_NOID_MIN_WITHDRAW = 5; // Verified live from /trade/public/currencies/noid
export const SAFETRADE_TAKER_FEE_BUFFER = 0.006; // 0.6% cushion for exchange fee + micro-slippage

function getBaseUrl(): string {
  return (process.env.SAFETRADE_API_BASE?.trim() || 'https://safe.trade/api/v2').replace(/\/+$/, '');
}

function getCredentials(): { apiKey: string; apiSecret: string } | null {
  const apiKey = process.env.SAFETRADE_API_KEY?.trim() || '';
  const apiSecret = process.env.SAFETRADE_API_SECRET?.trim() || '';
  if (!apiKey || !apiSecret) return null;
  return { apiKey, apiSecret };
}

export function isSafeTradeConfigured(): boolean {
  return getCredentials() !== null;
}

let clockOffsetMs = 0;
let clockSyncedAt = 0;

async function ensureClockSynced(): Promise<void> {
  if (Date.now() - clockSyncedAt < 5 * 60_000) return;
  try {
    const res = await fetch(`${getBaseUrl()}/trade/public/timestamp`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return;
    const raw = (await res.text()).trim().replace(/^"|"$/g, '');
    const serverMs = Date.parse(raw);
    if (Number.isFinite(serverMs)) {
      clockOffsetMs = serverMs - Date.now();
      clockSyncedAt = Date.now();
    }
  } catch {
    // Non-fatal; fall back to local clock
  }
}

export class SafeTradeApiError extends Error {
  status: number;
  codes: string[];

  constructor(message: string, status: number, codes: string[] = []) {
    super(message);
    this.name = 'SafeTradeApiError';
    this.status = status;
    this.codes = codes;
  }
}

async function safeTradeRequest<T>(
  method: 'GET' | 'POST',
  endpoint: string,
  options: { auth?: boolean; body?: Record<string, unknown> } = {}
): Promise<T> {
  const { auth = true, body } = options;

  const attempt = async (retryOnNonce: boolean): Promise<T> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'Kassa1d/1.0',
    };
    if (body) headers['Content-Type'] = 'application/json';

    if (auth) {
      const creds = getCredentials();
      if (!creds) throw new SafeTradeApiError('SafeTrade API credentials are not configured.', 500);
      const nonce = String(Math.floor(Date.now() + clockOffsetMs));
      const sig = crypto
        .createHmac('sha256', creds.apiSecret)
        .update(nonce + creds.apiKey)
        .digest('hex');
      headers['X-Auth-Apikey'] = creds.apiKey;
      headers['X-Auth-Nonce'] = nonce;
      headers['X-Auth-Signature'] = sig;
    }

    const res = await fetch(`${getBaseUrl()}${endpoint}`, {
      method,
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    if (!res.ok) {
      const errors =
        parsed && typeof parsed === 'object' && Array.isArray((parsed as { errors?: unknown }).errors)
          ? (parsed as { errors: string[] }).errors.map(String)
          : [];
      if (retryOnNonce && errors.includes('authz.nonce_expired')) {
        clockSyncedAt = 0;
        await ensureClockSynced();
        return attempt(false);
      }
      const msg = errors.length > 0 ? errors.join(', ') : `SafeTrade HTTP ${res.status}`;
      throw new SafeTradeApiError(msg, res.status, errors);
    }

    return parsed as T;
  };

  return attempt(true);
}

let cachedSolanaUsdtAddress: string | null = null;

export async function getSafeTradeSolanaUsdtAddress(): Promise<string> {
  const fromEnv = process.env.SAFETRADE_USDT_DEPOSIT_ADDRESS?.trim() || '';
  if (fromEnv && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(fromEnv)) {
    return fromEnv;
  }
  if (cachedSolanaUsdtAddress) return cachedSolanaUsdtAddress;

  const network = process.env.SAFETRADE_USDT_NETWORK?.trim() || SAFETRADE_SOLANA_NETWORK_KEY;
  const data = await safeTradeRequest<{ address?: string | null }>(
    'GET',
    `/trade/account/deposit_address/usdt?network=${encodeURIComponent(network)}`,
    { auth: true }
  );
  const addr = String(data?.address || '').trim();
  if (!addr) {
    throw new Error('SafeTrade Solana USDT deposit address is still initializing. Try again in a few seconds.');
  }
  cachedSolanaUsdtAddress = addr;
  return addr;
}

export interface SafeTradeNoidBook {
  asks: Array<[number, number]>; // [priceUsdt, amountNoid]
  bestAsk: number;
  withdrawFeeNoid: number;
  minWithdrawNoid: number;
  fetchedAt: number;
}

let cachedBook: SafeTradeNoidBook | null = null;

export async function fetchSafeTradeNoidBook(forceRefresh = false): Promise<SafeTradeNoidBook> {
  if (!forceRefresh && cachedBook && Date.now() - cachedBook.fetchedAt < 30_000) {
    return cachedBook;
  }

  const depth = await safeTradeRequest<{ asks?: Array<[string, string]> }>(
    'GET',
    `/trade/public/markets/${SAFETRADE_NOID_MARKET}/depth`,
    { auth: isSafeTradeConfigured() }
  );

  const asks: Array<[number, number]> = (depth?.asks || [])
    .map(([p, q]) => [Number(p), Number(q)] as [number, number])
    .filter(([p, q]) => Number.isFinite(p) && p > 0 && Number.isFinite(q) && q > 0)
    .sort((a, b) => a[0] - b[0]);

  if (asks.length === 0) {
    throw new Error('SafeTrade NOID/USDT orderbook currently has no sell liquidity.');
  }

  const book: SafeTradeNoidBook = {
    asks,
    bestAsk: asks[0][0],
    withdrawFeeNoid: SAFETRADE_NOID_WITHDRAW_FEE,
    minWithdrawNoid: SAFETRADE_NOID_MIN_WITHDRAW,
    fetchedAt: Date.now(),
  };
  cachedBook = book;
  return book;
}

/**
 * Walks the live SafeTrade NOID/USDT ask book for a given USDT budget, reserving a
 * small taker-fee buffer so market buys never hit insufficient_balance.
 */
export function simulateBuyNoidForUsdt(
  usdtBudget: number,
  asks: Array<[number, number]>
): {
  grossNoid: number;
  netNoidAfterWithdrawFee: number;
  effectiveAvgPrice: number;
  worstAskPrice: number;
  maxPriceCap: number;
} {
  const usableUsdt = Math.max(0, usdtBudget * (1 - SAFETRADE_TAKER_FEE_BUFFER));
  let remainingUsdt = usableUsdt;
  let boughtNoid = 0;
  let worstAskPrice = asks[0]?.[0] || 0.16;

  for (const [price, qty] of asks) {
    if (remainingUsdt <= 0) break;
    const levelCost = price * qty;
    if (remainingUsdt >= levelCost) {
      boughtNoid += qty;
      remainingUsdt -= levelCost;
      worstAskPrice = price;
    } else {
      boughtNoid += remainingUsdt / price;
      remainingUsdt = 0;
      worstAskPrice = price;
    }
  }

  // Floor to SafeTrade noidusdt amount_precision = 2 decimals
  const grossNoid = Math.floor(boughtNoid * 100) / 100;
  const netNoidAfterWithdrawFee = Math.max(
    0,
    Math.floor((grossNoid - SAFETRADE_NOID_WITHDRAW_FEE) * 100) / 100
  );
  const effectiveAvgPrice = grossNoid > 0 ? usableUsdt / grossNoid : worstAskPrice;
  const maxPriceCap = Number((worstAskPrice * 1.05).toFixed(6));

  return {
    grossNoid,
    netNoidAfterWithdrawFee,
    effectiveAvgPrice,
    worstAskPrice,
    maxPriceCap,
  };
}

export interface SafeTradeDepositRecord {
  id: string | number;
  currency: string;
  amount: string;
  fee?: string;
  txid?: string;
  state: string;
  blockchain_key?: string;
  network?: string;
  created_at: string;
  completed_at?: string | null;
}

export async function fetchSafeTradeUsdtDeposits(limit = 25): Promise<SafeTradeDepositRecord[]> {
  return safeTradeRequest<SafeTradeDepositRecord[]>(
    'GET',
    `/trade/account/deposits?currency=usdt&limit=${limit}`,
    { auth: true }
  );
}

export interface SafeTradeBalanceRecord {
  currency: string;
  balance: string;
  locked: string;
}

export async function fetchSafeTradeBalance(currency: 'usdt' | 'noid'): Promise<number> {
  const balances = await safeTradeRequest<SafeTradeBalanceRecord[]>(
    'GET',
    '/trade/account/balances',
    { auth: true }
  );
  const row = (balances || []).find((b) => String(b.currency).toLowerCase() === currency);
  const num = Number(row?.balance || 0);
  return Number.isFinite(num) ? num : 0;
}

export interface SafeTradeOrderRecord {
  id: string | number;
  market: string;
  side: string;
  ord_type?: string;
  state: string;
  origin_volume?: string;
  executed_volume?: string;
  remaining_volume?: string;
  avg_price?: string;
  price?: string;
  created_at?: string;
}

export async function createSafeTradeNoidMarketBuy(params: {
  amountNoid: number;
  maxPrice: number;
}): Promise<SafeTradeOrderRecord> {
  const amountStr = (Math.floor(params.amountNoid * 100) / 100).toFixed(2);
  if (Number(amountStr) < 0.1) {
    throw new Error('Order amount is below SafeTrade minimum (0.1 NOID).');
  }
  return safeTradeRequest<SafeTradeOrderRecord>('POST', '/trade/market/orders', {
    auth: true,
    body: {
      market: SAFETRADE_NOID_MARKET,
      side: 'buy',
      type: 'market',
      amount: amountStr,
      max_price: params.maxPrice.toFixed(6),
    },
  });
}

export async function fetchSafeTradeOrder(orderId: string): Promise<SafeTradeOrderRecord> {
  return safeTradeRequest<SafeTradeOrderRecord>(
    'GET',
    `/trade/market/orders/${encodeURIComponent(orderId)}`,
    { auth: true }
  );
}

export interface SafeTradeBeneficiary {
  id: string | number;
  currency: string;
  state: string;
  data?: { address?: string };
  address?: string;
}

export async function fetchSafeTradeBeneficiaries(): Promise<SafeTradeBeneficiary[]> {
  return safeTradeRequest<SafeTradeBeneficiary[]>('GET', '/trade/account/beneficiaries', {
    auth: true,
  });
}

export interface SafeTradeWithdrawRecord {
  id: string | number;
  currency: string;
  amount: string;
  fee?: string;
  rid?: string;
  blockchain_txid?: string | null;
  txid?: string | null;
  state: string;
  created_at?: string;
}

export async function createSafeTradeNoidWithdrawal(params: {
  address: string;
  amountNoid: number;
}): Promise<SafeTradeWithdrawRecord> {
  const cleanAmount = Math.floor(params.amountNoid * 100) / 100;
  if (cleanAmount < SAFETRADE_NOID_MIN_WITHDRAW) {
    throw new Error(
      `Withdrawable NOID (${cleanAmount}) is below SafeTrade minimum (${SAFETRADE_NOID_MIN_WITHDRAW} NOID).`
    );
  }
  return safeTradeRequest<SafeTradeWithdrawRecord>('POST', '/trade/account/withdraws', {
    auth: true,
    body: {
      currency: 'noid',
      blockchain_key: SAFETRADE_NOID_NETWORK_KEY,
      address: params.address.trim().toLowerCase(),
      amount: cleanAmount.toFixed(2),
    },
  });
}

export async function fetchSafeTradeNoidWithdrawals(limit = 25): Promise<SafeTradeWithdrawRecord[]> {
  return safeTradeRequest<SafeTradeWithdrawRecord[]>(
    'GET',
    `/trade/account/withdraws?currency=noid&limit=${limit}`,
    { auth: true }
  );
}
