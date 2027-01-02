/**
 * Live Parano1dX Post-Quantum EVM Vault Client (Base Sepolia, chainId 84532).
 *
 * Queries the real deployed `Parano1dFactory` and immutable `VVerifier` contracts from
 * `ignotusnemo/parano1dx` on Base Sepolia via raw JSON-RPC `eth_call` (zero heavy SDK bloat).
 */

import { decodeParano1dAddress } from './parano1d-bech32';

export const PARANO1DX_BASE_SEPOLIA = {
  chainId: 84532,
  networkName: 'Base Sepolia',
  rpcUrl:
    process.env.BASE_SEPOLIA_RPC_URL?.trim() || 'https://base-sepolia-rpc.publicnode.com',
  explorerBase: 'https://sepolia.basescan.org',
  verifierAddress: '0xF99629B775f873830906EB6D747D50A5979059f6',
  verifierCodeBytes: 17713,
  factoryAddress: '0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550',
  referenceVaultAddress: '0x5D8437c2AdAB3e713c6613a0001dD191418Cf1d0',
  referenceAuthorityHex: '0xf8c6160b8ab3dd4b75be94ee80237e5807d2e2241127de452c7c69513da5d7d7',
  parametersHash: '0xa692e546bbc0778766470ec85997ed100e3565d13e9fe13574ef2ab5b621662e',
  baseSepoliaUsdcAddress: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  friAuthorizationTxs: 7,
  friQueriesTotal: 64,
} as const;

// Verified selectors: keccak256("addressOf(bytes32,uint256)") = 0xbe395ec0
const SEL_ADDRESS_OF = '0xbe395ec0';
const SEL_BALANCE_OF = '0x70a08231';
const SEL_NONCE = '0xaffed0e0';

const VAULT_CACHE_TTL_MS = 20_000;
let cachedVerifierBytes: number | null = null;
const vaultLookupCache = new Map<string, { fetchedAt: number; value: Parano1dXVaultLookup }>();
const inflightVaultLookups = new Map<string, Promise<Parano1dXVaultLookup>>();

async function evmRpcBatch(
  calls: Array<{ method: string; params: unknown[] }>
): Promise<Array<{ result: string | null; error?: string }>> {
  const payload = calls.map((c, idx) => ({
    jsonrpc: '2.0',
    id: idx + 1,
    method: c.method,
    params: c.params,
  }));
  const res = await fetch(PARANO1DX_BASE_SEPOLIA.rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Kassa1d/1.0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Base Sepolia RPC error (HTTP ${res.status}).`);
  const items = (await res.json()) as Array<{
    id?: number;
    result?: string;
    error?: { message?: string };
  }>;
  if (!Array.isArray(items)) {
    throw new Error('Base Sepolia RPC batch returned an unexpected response.');
  }
  const byId = new Map(items.map((it) => [it.id, it]));
  return calls.map((_, idx) => {
    const it = byId.get(idx + 1);
    if (!it || it.error) return { result: null, error: it?.error?.message || 'RPC error' };
    return { result: String(it.result || '0x') };
  });
}

function formatEthFromWei(weiHex: string): string {
  const wei = BigInt(weiHex || '0x0');
  if (wei === 0n) return '0';
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, '0').slice(0, 6).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

function formatUsdcFromUnits(hex: string): string {
  const val = BigInt(hex || '0x0');
  if (val === 0n) return '0';
  const whole = val / 1_000_000n;
  const frac = (val % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export interface Parano1dXVaultLookup {
  authorityHex: string;
  authorityInput: string;
  vaultIndex: number;
  vaultAddress: string;
  isDeployed: boolean;
  ethBalance: string;
  usdcBalance: string;
  nonce: string | null;
  verifierLiveBytes: number;
  verifierHealthy: boolean;
  factoryAddress: string;
  verifierAddress: string;
  parametersHash: string;
  basescanVaultUrl: string;
  basescanFactoryUrl: string;
  basescanVerifierUrl: string;
}

/**
 * Accepts EITHER a canonical Parano1d `o1...` bech32m address (decoded to its 32-byte
 * owner commitment) OR a raw 32-byte hex authority commitment (`0x...`), then calls
 * `Parano1dFactory.addressOf(authority, index)` live on Base Sepolia.
 */
export async function lookupParano1dXVault(
  authorityInput: string,
  vaultIndex = 0
): Promise<Parano1dXVaultLookup> {
  const cleaned = authorityInput.trim();
  let authorityHex = '';

  if (/^0x[0-9a-fA-F]{64}$/.test(cleaned)) {
    authorityHex = cleaned.toLowerCase();
  } else {
    const decoded = decodeParano1dAddress(cleaned);
    if (!decoded.valid) {
      throw new Error(
        `Enter a valid Parano1d o1... address or 32-byte 0x authority hash (${decoded.reason}).`
      );
    }
    authorityHex = decoded.hex;
  }

  const safeIndex = Math.max(0, Math.min(1_000_000, Math.floor(Number(vaultIndex) || 0)));
  const cacheKey = `${authorityHex}:${safeIndex}`;
  const now = Date.now();
  const cached = vaultLookupCache.get(cacheKey);
  if (cached && now - cached.fetchedAt < VAULT_CACHE_TTL_MS) {
    return { ...cached.value, authorityInput: cleaned };
  }

  const inflight = inflightVaultLookups.get(cacheKey);
  if (inflight) {
    const result = await inflight;
    return { ...result, authorityInput: cleaned };
  }

  const promise = (async (): Promise<Parano1dXVaultLookup> => {
    const indexHex = BigInt(safeIndex).toString(16).padStart(64, '0');
    const calldata = SEL_ADDRESS_OF + authorityHex.slice(2) + indexHex;

    // Round 1: derive deterministic vault address (plus immutable verifier check once per server lifetime)
    const firstCalls: Array<{ method: string; params: unknown[] }> = [
      {
        method: 'eth_call',
        params: [{ to: PARANO1DX_BASE_SEPOLIA.factoryAddress, data: calldata }, 'latest'],
      },
    ];
    const needVerifierCode = cachedVerifierBytes === null;
    if (needVerifierCode) {
      firstCalls.push({
        method: 'eth_getCode',
        params: [PARANO1DX_BASE_SEPOLIA.verifierAddress, 'latest'],
      });
    }

    const firstRes = await evmRpcBatch(firstCalls);
    const rawVaultAddr = firstRes[0]?.result;
    if (!rawVaultAddr || rawVaultAddr.length < 42) {
      throw new Error('Factory addressOf() returned an empty result.');
    }

    if (needVerifierCode) {
      const verifierCode = firstRes[1]?.result || '0x';
      cachedVerifierBytes =
        verifierCode.startsWith('0x') ? (verifierCode.length - 2) / 2 : 0;
    }

    const vaultAddress = '0x' + rawVaultAddr.slice(-40).toLowerCase();
    const paddedVault = vaultAddress.slice(2).padStart(64, '0');

    // Round 2: single batched RPC call for deployment code, ETH balance, USDC balance, and nonce
    const secondRes = await evmRpcBatch([
      { method: 'eth_getCode', params: [vaultAddress, 'latest'] },
      { method: 'eth_getBalance', params: [vaultAddress, 'latest'] },
      {
        method: 'eth_call',
        params: [
          {
            to: PARANO1DX_BASE_SEPOLIA.baseSepoliaUsdcAddress,
            data: SEL_BALANCE_OF + paddedVault,
          },
          'latest',
        ],
      },
      {
        method: 'eth_call',
        params: [{ to: vaultAddress, data: SEL_NONCE }, 'latest'],
      },
    ]);

    const vaultCode = secondRes[0]?.result || '0x';
    const ethBalHex = secondRes[1]?.result || '0x0';
    const usdcBalHex = secondRes[2]?.result || '0x0';
    const nonceHex = secondRes[3]?.result;

    const isDeployed = Boolean(vaultCode && vaultCode !== '0x' && vaultCode.length > 4);
    let nonce: string | null = null;
    if (isDeployed && nonceHex && nonceHex !== '0x') {
      try {
        nonce = BigInt(nonceHex).toString();
      } catch {
        nonce = null;
      }
    }

    const verifierLiveBytes = cachedVerifierBytes ?? 0;

    const lookup: Parano1dXVaultLookup = {
      authorityHex,
      authorityInput: cleaned,
      vaultIndex: safeIndex,
      vaultAddress,
      isDeployed,
      ethBalance: formatEthFromWei(ethBalHex),
      usdcBalance: formatUsdcFromUnits(usdcBalHex),
      nonce,
      verifierLiveBytes,
      verifierHealthy: verifierLiveBytes === PARANO1DX_BASE_SEPOLIA.verifierCodeBytes,
      factoryAddress: PARANO1DX_BASE_SEPOLIA.factoryAddress,
      verifierAddress: PARANO1DX_BASE_SEPOLIA.verifierAddress,
      parametersHash: PARANO1DX_BASE_SEPOLIA.parametersHash,
      basescanVaultUrl: `${PARANO1DX_BASE_SEPOLIA.explorerBase}/address/${vaultAddress}`,
      basescanFactoryUrl: `${PARANO1DX_BASE_SEPOLIA.explorerBase}/address/${PARANO1DX_BASE_SEPOLIA.factoryAddress}`,
      basescanVerifierUrl: `${PARANO1DX_BASE_SEPOLIA.explorerBase}/address/${PARANO1DX_BASE_SEPOLIA.verifierAddress}`,
    };

    if (vaultLookupCache.size > 64) {
      const oldestKey = vaultLookupCache.keys().next().value;
      if (oldestKey) vaultLookupCache.delete(oldestKey);
    }
    vaultLookupCache.set(cacheKey, { fetchedAt: Date.now(), value: lookup });
    return lookup;
  })();

  inflightVaultLookups.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inflightVaultLookups.delete(cacheKey);
  }
}
