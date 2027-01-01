/**
 * Kassa1d brand & Parano1d network configuration.
 */
export const BRAND = {
  name: 'Kassa1d',
  shortMark: 'K',
  tagline: 'Commerce that proves itself.',
  description:
    'Deposit assets from Bitcoin, Ethereum, Solana, Base, and 35 other chains into NOID. Launch stores with Z3-verified Pruv escrow and verifiable forever receipts.',
  domain: 'kassa1d.xyz',
  chainName: 'Parano1d',
  defaultAsset: 'NOID',
  nativeSymbol: '①',
  decimals: 6,
  micronoidPerNoid: 1_000_000,
  targetBlockSeconds: 30,
  blocksPerDay: 2_880,
  explorerName: 'NoidExplorer',
  explorerBaseUrl: 'https://noidexplorer.org',
  hackathonUrl: 'https://hackathon.parano1d.org/projects/kassa1d-654421b9',
} as const;
