/**
 * Live Parano1d Mainnet Client (NoidExplorer REST API + optional local parano1d JSON-RPC).
 * Zero mock data: every network metric, UTXO, native asset, price, and tx query hits live endpoints.
 */

import { formatNoidFromMicronoid, isValidParano1dAddress } from './parano1d-bech32.ts';

const EXPLORER_BASE = (
  process.env.PARANO1D_EXPLORER_API?.trim() || 'https://noidexplorer.org'
).replace(/\/+$/, '');

const NODE_RPC_URL = process.env.PARANO1D_RPC_URL?.trim() || '';
const NODE_RPC_TOKEN = process.env.PARANO1D_RPC_TOKEN?.trim() || '';

export interface Parano1dNetworkStats {
  height: number;
  indexedBlocks: number;
  indexedTransactions: number;
  transactions24h: number;
  burnedFees24hNoid: string;
  targetBlockSeconds: number;
  source: 'noidexplorer' | 'local-node';
}

export interface Parano1dPriceQuote {
  usdPerNoid: number;
  source: string;
  fetchedAt: string;
}

export interface Parano1dUtxo {
  slotIndex: number;
  valueMicronoid: string;
  valueNoid: string;
  creationId: string;
  owner: string;
}

export interface Parano1dAddressSnapshot {
  address: string;
  balanceMicronoid: string;
  balanceNoid: string;
  utxoCount: number;
  utxos: Parano1dUtxo[];
}

export interface Parano1dNativeAsset {
  assetId: string;
  name: string;
  symbol: string;
  decimals: number;
  backingNoid: string;
  createdHeight: number;
}

export interface Parano1dTxLookup {
  found: boolean;
  confirmed: boolean;
  txHash: string;
  height?: number;
  blockHash?: string;
  timestamp?: number;
  feeMicronoid?: string;
  outputs?: Array<{ owner: string; amountMicronoid: string; amountNoid: string }>;
  raw?: Record<string, unknown>;
  source: 'noidexplorer' | 'local-node';
}

/**
 * Preserves 64-bit integer fields like `creation_id` and `value` as strings before JSON.parse
 * so values exceeding Number.MAX_SAFE_INTEGER (9,007,199,254,740,991) never lose precision.
 */
function parseJsonPreservingBigIds(text: string): unknown {
  const safeText = text.replace(
    /"(creation_id|value|amount_micronoid|fee_micronoid|reward_micronoid|backing_micronoid)"\s*:\s*(\d{15,})/g,
    '"$1":"$2"'
  );
  return JSON.parse(safeText);
}

export async function callParano1dNodeRpc<T = unknown>(
  method: string,
  params: unknown[] = []
): Promise<T | null> {
  if (!NODE_RPC_URL) return null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (NODE_RPC_TOKEN) {
    headers.Authorization = `Bearer ${NODE_RPC_TOKEN}`;
  }
  const res = await fetch(NODE_RPC_URL, {
    method: 'POST',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) return null;
  const text = await res.text();
  const data = parseJsonPreservingBigIds(text) as { result?: T; error?: { message?: string } };
  if (data.error) throw new Error(data.error.message || `RPC ${method} error`);
  return (data.result ?? null) as T | null;
}

export function isLocalNodeConfigured(): boolean {
  return Boolean(NODE_RPC_URL);
}

const STATS_TTL_MS = 15_000;
const PRICE_TTL_MS = 25_000;
let statsCache: { fetchedAt: number; value: Parano1dNetworkStats } | null = null;
let inflightStats: Promise<Parano1dNetworkStats> | null = null;
let priceCache: { fetchedAt: number; value: Parano1dPriceQuote } | null = null;
let inflightPrice: Promise<Parano1dPriceQuote> | null = null;

export async function fetchParano1dStats(): Promise<Parano1dNetworkStats> {
  const now = Date.now();
  if (statsCache && now - statsCache.fetchedAt < STATS_TTL_MS) {
    return statsCache.value;
  }
  if (inflightStats) return inflightStats;

  inflightStats = (async () => {
    const res = await fetch(`${EXPLORER_BASE}/api/v1/stats`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
      next: { revalidate: 20 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`NoidExplorer stats unavailable (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as {
      last_processed_height?: number;
      indexed_blocks?: number;
      indexed_transactions?: number;
      transactions_24h?: number;
      burned_fees_24h_micronoid?: string | number;
    };
    const stats: Parano1dNetworkStats = {
      height: Number(data.last_processed_height || 0),
      indexedBlocks: Number(data.indexed_blocks || 0),
      indexedTransactions: Number(data.indexed_transactions || 0),
      transactions24h: Number(data.transactions_24h || 0),
      burnedFees24hNoid: formatNoidFromMicronoid(String(data.burned_fees_24h_micronoid || '0')),
      targetBlockSeconds: 30,
      source: 'noidexplorer',
    };
    statsCache = { fetchedAt: Date.now(), value: stats };
    return stats;
  })();

  try {
    return await inflightStats;
  } finally {
    inflightStats = null;
  }
}

export async function fetchNoidUsdPrice(): Promise<Parano1dPriceQuote> {
  const now = Date.now();
  if (priceCache && now - priceCache.fetchedAt < PRICE_TTL_MS) {
    return priceCache.value;
  }
  if (inflightPrice) return inflightPrice;

  inflightPrice = (async () => {
    try {
      const res = await fetch(`${EXPLORER_BASE}/api/premium/price`, {
        headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
        next: { revalidate: 30 },
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          rate?: { usd_per_noid?: number; source?: string; fetched_at?: number };
        };
        const price = Number(data.rate?.usd_per_noid);
        if (Number.isFinite(price) && price > 0) {
          const quote: Parano1dPriceQuote = {
            usdPerNoid: price,
            source: data.rate?.source || 'SafeTrade NOID/USDT (NoidExplorer)',
            fetchedAt: data.rate?.fetched_at
              ? new Date(data.rate.fetched_at * 1000).toISOString()
              : new Date().toISOString(),
          };
          priceCache = { fetchedAt: Date.now(), value: quote };
          return quote;
        }
      }
    } catch {
      // Fall through to CoinGecko cross-check
    }

    const cg = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=parano1d&vs_currencies=usd',
      {
        headers: { Accept: 'application/json' },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (cg.ok) {
      const cgData = (await cg.json()) as { parano1d?: { usd?: number } };
      const price = Number(cgData.parano1d?.usd);
      if (Number.isFinite(price) && price > 0) {
        const quote: Parano1dPriceQuote = {
          usdPerNoid: price,
          source: 'CoinGecko NOID/USD',
          fetchedAt: new Date().toISOString(),
        };
        priceCache = { fetchedAt: Date.now(), value: quote };
        return quote;
      }
    }

    throw new Error('Unable to fetch live NOID/USD market price.');
  })();

  try {
    return await inflightPrice;
  } finally {
    inflightPrice = null;
  }
}

export async function fetchAddressSnapshot(address: string): Promise<Parano1dAddressSnapshot> {
  const clean = address.trim().toLowerCase();
  if (!isValidParano1dAddress(clean)) {
    throw new Error('Invalid Parano1d o1... bech32m address.');
  }

  const res = await fetch(`${EXPLORER_BASE}/api/v1/address/${encodeURIComponent(clean)}/utxos`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });

  if (res.status === 404) {
    return {
      address: clean,
      balanceMicronoid: '0',
      balanceNoid: '0',
      utxoCount: 0,
      utxos: [],
    };
  }

  if (!res.ok) {
    throw new Error(`NoidExplorer UTXO lookup failed (HTTP ${res.status}).`);
  }

  const text = await res.text();
  const parsed = parseJsonPreservingBigIds(text) as {
    live_utxos?: Array<{
      slot_index?: number;
      value?: string | number;
      creation_id?: string | number;
      owner?: string;
      empty?: boolean;
    }>;
  };

  let total = 0n;
  const utxos: Parano1dUtxo[] = [];
  for (const row of parsed.live_utxos || []) {
    if (row.empty) continue;
    const valStr = String(row.value ?? '0');
    const valBig = BigInt(valStr);
    total += valBig;
    utxos.push({
      slotIndex: Number(row.slot_index ?? 0),
      valueMicronoid: valStr,
      valueNoid: formatNoidFromMicronoid(valBig),
      creationId: String(row.creation_id ?? '0'),
      owner: String(row.owner || clean),
    });
  }

  return {
    address: clean,
    balanceMicronoid: total.toString(),
    balanceNoid: formatNoidFromMicronoid(total),
    utxoCount: utxos.length,
    utxos: utxos.slice(0, 50),
  };
}

export async function fetchNativeAssets(limit = 12): Promise<Parano1dNativeAsset[]> {
  const res = await fetch(`${EXPLORER_BASE}/api/v1/native/assets?kind=token&sort=volume`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return [];
  const text = await res.text();
  const parsed = parseJsonPreservingBigIds(text) as {
    assets?: Array<{
      asset_id?: string;
      name?: string;
      ticker?: string;
      symbol?: string;
      decimals?: number;
      backing_micronoid?: string | number;
      created_height?: number;
    }>;
  };
  return (parsed.assets || []).slice(0, limit).map((a) => ({
    assetId: String(a.asset_id || ''),
    name: String(a.name || a.symbol || a.ticker || 'Native Token'),
    symbol: String(a.symbol || a.ticker || 'TKN'),
    decimals: Number(a.decimals ?? 6),
    backingNoid: formatNoidFromMicronoid(String(a.backing_micronoid || '0')),
    createdHeight: Number(a.created_height || 0),
  }));
}

export async function fetchParano1dTransaction(txHash: string): Promise<Parano1dTxLookup> {
  const clean = txHash.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    return { found: false, confirmed: false, txHash: clean, source: 'noidexplorer' };
  }

  // Try local node first if configured
  if (NODE_RPC_URL) {
    try {
      const rpcTx = await callParano1dNodeRpc<Record<string, unknown>>('paranoid_getTx', [clean]);
      if (rpcTx && typeof rpcTx === 'object') {
        return {
          found: true,
          confirmed: true,
          txHash: clean,
          height: Number(rpcTx.height ?? rpcTx.block_height ?? 0) || undefined,
          blockHash: typeof rpcTx.block_hash === 'string' ? rpcTx.block_hash : undefined,
          raw: rpcTx,
          source: 'local-node',
        };
      }
    } catch {
      // Fall through to NoidExplorer
    }
  }

  const res = await fetch(`${EXPLORER_BASE}/api/v1/tx/${encodeURIComponent(clean)}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Kassa1d/1.0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    return { found: false, confirmed: false, txHash: clean, source: 'noidexplorer' };
  }

  const text = await res.text();
  const data = parseJsonPreservingBigIds(text) as Record<string, unknown>;
  const rawOutputs = Array.isArray(data.outputs) ? data.outputs : [];
  const outputs = rawOutputs
    .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
    .map((o) => {
      const amt = String(o.amount_micronoid ?? o.value ?? o.amount ?? '0');
      return {
        owner: String(o.owner ?? o.address ?? o.recipient ?? '').toLowerCase(),
        amountMicronoid: amt,
        amountNoid: formatNoidFromMicronoid(amt),
      };
    });

  return {
    found: true,
    confirmed: Boolean(data.height || data.block_height || data.block_hash || data.confirmed),
    txHash: clean,
    height: Number(data.height ?? data.block_height ?? 0) || undefined,
    blockHash: typeof data.block_hash === 'string' ? data.block_hash : undefined,
    timestamp: Number(data.timestamp ?? 0) || undefined,
    feeMicronoid: data.fee_micronoid ? String(data.fee_micronoid) : undefined,
    outputs,
    raw: data,
    source: 'noidexplorer',
  };
}
