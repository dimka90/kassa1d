import Link from 'next/link';
import { Check, QrCode, ShieldCheck, Store } from 'lucide-react';
import { DuskHeroStage } from '@/components/dusk-hero-stage';
import { KassaLogo } from '@/components/kassa-logo';
import { ReceiptSpecimen } from '@/components/receipt-specimen';
import { formatCleanNumber } from '@/lib/parano1d-bech32';
import { fetchLiveOneClickTokens, summarizeChains } from '@/lib/multichain-39';
import { fetchNoidUsdPrice, fetchParano1dStats } from '@/lib/parano1d-client';
import { PRUV_TEMPLATES } from '@/lib/pruv-contracts';
import { readKitDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

const MARQUEE_RAILS = [
  'Parano1d Mainnet',
  '1Click NEAR Intents',
  'Bitcoin',
  'Ethereum',
  'Solana',
  'Base',
  'Arbitrum',
  'Zcash',
  'TRON',
  'TON',
  'Stellar',
  'Z3 4.12.5 QF_BV',
  'Pruv ABI 3',
  'Parano1dX FRI Vault',
];

const FLOW_CHAINS = [
  { name: 'Base', ticker: 'USDC', bgVar: 'var(--color-chain-base)', fgVar: 'var(--color-light)', letter: 'B' },
  { name: 'Solana', ticker: 'SOL / USDC', bgVar: 'var(--color-chain-sol)', fgVar: 'var(--color-light)', letter: 'S' },
  { name: 'Ethereum', ticker: 'ETH / USDT', bgVar: 'var(--color-chain-eth)', fgVar: 'var(--color-light)', letter: 'E' },
  { name: 'Bitcoin', ticker: 'BTC', bgVar: 'var(--color-chain-btc)', fgVar: 'var(--color-ink)', letter: 'B' },
  { name: 'Arbitrum', ticker: 'USDC', bgVar: 'var(--color-chain-arb)', fgVar: 'var(--color-ink)', letter: 'A' },
  { name: 'Zcash', ticker: 'ZEC', bgVar: 'var(--color-chain-zec)', fgVar: 'var(--color-ink)', letter: 'Z' },
  { name: 'Stellar', ticker: 'XLM / USDC', bgVar: 'var(--color-chain-xlm)', fgVar: 'var(--color-light)', letter: 'X' },
];

export default async function HomePage() {
  const [stats, price, tokens] = await Promise.all([
    fetchParano1dStats().catch(() => null),
    fetchNoidUsdPrice().catch(() => null),
    fetchLiveOneClickTokens().catch(() => []),
  ]);

  const chains = summarizeChains(tokens);
  const db = readKitDb();
  const currentHeight = stats?.height ?? 0;
  const noidUsd = price?.usdPerNoid ?? 0;
  const chainCount = chains.length || 39;
  const tokenCount = tokens.length || 235;

  return (
    <div className="pb-16">
      {/* 1. Centered Daylight Hero with Mint Highlight Band + Dark Phone Stage + Floating White Toasts */}
      <DuskHeroStage
        chainCount={chainCount}
        tokenCount={tokenCount}
        currentHeight={currentHeight}
        noidUsd={noidUsd}
        pruvCount={PRUV_TEMPLATES.length}
      />

      {/* 2. Smooth Horizontal Ecosystem & Chain Marquee */}
      <section className="chain-marquee" aria-label="Supported chains and proof stack">
        <div className="chain-marquee-track">
          {[...MARQUEE_RAILS, ...MARQUEE_RAILS].map((label, idx) => (
            <span
              key={`${label}-${idx}`}
              className="flex items-center gap-3 text-sm font-semibold tracking-tight text-[var(--color-ink-2)]"
            >
              <span
                className="h-2 w-2 rounded-full bg-[var(--color-accent-deep)]"
                aria-hidden="true"
              />
              {label}
            </span>
          ))}
        </div>
      </section>

      {/* 3. Visual 39-Chain-to-NOID Architecture Flow Card */}
      <section className="kassa-container py-20" aria-labelledby="flow-heading">
        <div className="flow-showcase">
          <div className="flow-grid">
            <div className="space-y-5">
              <h2 id="flow-heading">39 chains in, one NOID balance out</h2>
              <p className="text-[var(--color-ink-2)]">
                Buyers pay from Bitcoin, Ethereum, Solana, Base, Arbitrum, Zcash, TRON, TON, or
                Stellar without holding NOID first. Live Ed25519-signed 1Click quotes route every
                deposit straight to your Parano1d address.
              </p>
              <div className="pt-2">
                <Link href="/deposit" className="btn btn--secondary">
                  See all {chainCount} chains
                </Link>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[var(--color-muted)]">Deposit from</p>
              {FLOW_CHAINS.map((c) => (
                <div key={c.name} className="flow-rail-pill">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      style={{ background: c.bgVar, color: c.fgVar }}
                      aria-hidden="true"
                    >
                      {c.letter}
                    </span>
                    <span>{c.name}</span>
                  </div>
                  <span className="font-mono text-xs text-[var(--color-muted)]">{c.ticker}</span>
                </div>
              ))}
              <p className="pt-1 text-xs text-[var(--color-muted)]">
                and {Math.max(0, chainCount - FLOW_CHAINS.length)} more live chains ({tokenCount}{' '}
                tokens)
              </p>
            </div>

            <div className="flex flex-col items-center justify-center gap-2">
              <div className="flow-hub-node">
                <KassaLogo size={42} />
              </div>
              <span className="font-mono text-xs font-semibold text-[var(--color-accent-deep)]">
                1Click
              </span>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[var(--color-muted)]">Settle &amp; prove</p>
              <Link href="/deposit" className="flow-rail-pill no-underline">
                <span>Parano1d Mainnet</span>
                <span className="font-mono text-xs text-[var(--color-accent-deep)]">o1… NOID</span>
              </Link>
              <Link href="/escrow" className="flow-rail-pill no-underline">
                <span>Z3 Pruv Escrow</span>
                <span className="font-mono text-xs text-[var(--color-accent-deep)]">ABI 3</span>
              </Link>
              <Link href="/verify" className="flow-rail-pill no-underline">
                <span>Forever Receipt</span>
                <span className="font-mono text-xs text-[var(--color-accent-deep)]">699B O(1)</span>
              </Link>
              <Link href="/vault" className="flow-rail-pill no-underline">
                <span>Parano1dX Vault</span>
                <span className="font-mono text-xs text-[var(--color-accent-deep)]">Base FRI</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 2-Column Editorial Human Joy + Mint Unified Balance Stage */}
      <section className="kassa-container py-8" aria-labelledby="human-heading">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="human-photo-card">
              <img
                src="/images/kassa-human-joy.jpg"
                width={1152}
                height={864}
                alt="Two independent craft store founders smiling together over a laptop and wrapped order in a sunlit studio"
              />
              <div className="human-photo-chips">
                <span className="human-photo-chip">
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent-deep)]" />
                  Z3-verified escrow protects every order
                </span>
                <span className="human-photo-chip">
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent-deep)]" />
                  Receipts verify offline forever
                </span>
              </div>
            </div>
            <div>
              <h2 id="human-heading" className="!text-2xl">
                One balance, every chain
              </h2>
              <p className="mt-1.5 text-sm text-[var(--color-muted)]">
                Orders settle into Parano1d NOID whichever chain your customer pays from.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="mint-stage-card">
              <div className="mint-stage-wallet">
                <p className="text-xs text-[var(--color-device-muted)]">Merchant treasury balance</p>
                <p className="font-mono-fig mt-1.5 text-4xl font-bold tracking-tight text-[var(--color-device-ink)]">
                  2,480 <span className="text-base text-[var(--color-device-accent)]">NOID</span>
                </p>
                <p className="font-mono-fig mt-1 text-xs text-[var(--color-device-accent)]">
                  {noidUsd > 0
                    ? `Live rate $${noidUsd.toFixed(4)} · About $${(2480 * noidUsd).toFixed(2)} USD`
                    : 'Synced live on Parano1d Mainnet'}
                </p>

                <div className="mt-6 space-y-3 border-t border-[var(--color-device-rule)] pt-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5 text-[var(--color-device-muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full bg-[var(--color-chain-base)]"
                        aria-hidden="true"
                      />
                      Base USDC
                    </span>
                    <span className="font-mono-fig font-medium text-[var(--color-device-ink)]">
                      1,200 NOID
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5 text-[var(--color-device-muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full bg-[var(--color-chain-sol)]"
                        aria-hidden="true"
                      />
                      Solana
                    </span>
                    <span className="font-mono-fig font-medium text-[var(--color-device-ink)]">
                      780 NOID
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5 text-[var(--color-device-muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full bg-[var(--color-chain-btc)]"
                        aria-hidden="true"
                      />
                      Direct Paramo1d QR
                    </span>
                    <span className="font-mono-fig font-medium text-[var(--color-device-ink)]">
                      500 NOID
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <h3 className="!text-2xl">Instant checkout, zero archive servers</h3>
              <p className="mt-1.5 text-sm text-[var(--color-muted)]">
                Pair online storefronts with raw Paramo1d Counter QR Tills and Base Sepolia PQ
                vaults.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Daylight 3D Holographic Kassa1d Forever Proof Showcase */}
      <section className="kassa-container py-20" aria-labelledby="holo-heading">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
          <div className="holo-stage-frame">
            <img
              src="/images/kassa-holo-card-light.jpg"
              width={1152}
              height={864}
              alt="Brushed metallic holographic verification card floating on a bright white studio background"
              className="w-full object-cover"
            />
          </div>

          <div className="space-y-6">
            <h2 id="holo-heading">Proof that stays yours forever</h2>
            <p className="lead text-[var(--color-ink-2)]">
              Parano1d prunes old block bodies to stay light. Kassa1d packs 699-byte NOIDOBJ3
              openings and Z3-verified ABI 3 proofs into portable receipts anyone can check offline
              in under a second.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/verify" className="btn btn--secondary">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[var(--color-accent-deep)]" />
                Verify a receipt
              </Link>
              <Link href="/escrow" className="btn btn--quiet">
                Inspect Z3 Pruv Studio
              </Link>
              <Link href="/vault" className="btn btn--quiet">
                Parano1dX Vault
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Bold Electric Mint Textured Proof Bento Grid */}
      <section className="kassa-container py-8" aria-labelledby="proof-grid-heading">
        <h2 id="proof-grid-heading" className="mb-8 text-center">
          Where the stack stands today
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="mint-bento-card">
            <span className="text-xs font-semibold text-[var(--color-field-muted)]">
              Cross-chain onboarding
            </span>
            <div className="mt-8">
              <p className="font-mono-fig text-5xl font-bold tracking-tight sm:text-6xl">
                {chainCount} chains
              </p>
              <p className="mt-2 text-sm text-[var(--color-field-muted)]">
                {tokenCount} live assets via Ed25519-signed 1Click Mainnet routing with fail-closed
                refunds.
              </p>
            </div>
          </div>

          <div className="mint-bento-card">
            <span className="text-xs font-semibold text-[var(--color-field-muted)]">
              Live Parano1d Mainnet sync
            </span>
            <div className="mt-8">
              <p className="font-mono-fig text-5xl font-bold tracking-tight sm:text-6xl">
                {currentHeight > 0 ? `#${currentHeight.toLocaleString()}` : 'Live'}
              </p>
              <p className="mt-2 text-sm text-[var(--color-field-muted)]">
                Real-time NoidExplorer state sync preserving lossless 64-bit creation_id UTXOs.
              </p>
            </div>
          </div>

          <div className="mint-bento-card">
            <span className="text-xs font-semibold text-[var(--color-field-muted)]">
              Formal verification
            </span>
            <div className="mt-8">
              <p className="font-mono-fig text-5xl font-bold tracking-tight sm:text-6xl">
                {PRUV_TEMPLATES.length} Z3 proofs
              </p>
              <p className="mt-2 text-sm text-[var(--color-field-muted)]">
                Delivery escrow, capped prepaid passes, and milestone payouts verified sat and unsat
                inside 16 ABI 3 ops.
              </p>
            </div>
          </div>

          <div className="mint-bento-card">
            <span className="text-xs font-semibold text-[var(--color-field-muted)]">
              Offline O(1) verification
            </span>
            <div className="mt-8">
              <p className="font-mono-fig text-5xl font-bold tracking-tight sm:text-6xl">
                699 bytes
              </p>
              <p className="mt-2 text-sm text-[var(--color-field-muted)]">
                Canonical NOIDOBJ3 openings and 17,713-byte Base Sepolia FRI VVerifier integration.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Live Storefronts & Counter Checkout + Printable Receipt Preview */}
      <section className="kassa-container pt-20" aria-labelledby="stores-heading">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="stores-heading">Live storefronts and Counter QR Tills</h2>
            <p className="mt-2 max-w-2xl text-[var(--color-muted)]">
              Open any demo storefront below to test direct Paramo1d QR checkout, live 39-chain
              quotes, or launch your own in Merchant Studio.
            </p>
          </div>
          <Link href="/dashboard" className="btn btn--secondary shrink-0">
            Launch your store
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {db.shops.map((shop) => (
            <div key={shop.slug} className="dusk-panel flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-2xl">{shop.name}</h3>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">
                      {shop.category} · {shop.city}
                    </p>
                  </div>
                  {shop.escrowEnabled ? (
                    <span className="dusk-pill-signal">Z3 Pruv Escrow</span>
                  ) : null}
                </div>

                <p className="font-mono text-xs text-[var(--color-muted)] break-all">
                  {shop.payoutAddress}
                </p>

                <ul className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] text-sm">
                  {shop.products.slice(0, 3).map((prod) => (
                    <li key={prod.id} className="flex items-baseline justify-between gap-4 py-3">
                      <span className="text-[var(--color-ink-2)]">{prod.name}</span>
                      <span className="font-mono-fig shrink-0 font-semibold text-[var(--color-accent-deep)]">
                        {formatCleanNumber(prod.price)} {prod.asset}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-[var(--color-rule)] pt-5">
                <Link href={`/store/${shop.slug}`} className="btn btn--secondary">
                  <Store aria-hidden="true" className="h-4 w-4" />
                  Open Storefront
                </Link>
                <Link href={`/till/${shop.slug}`} className="btn btn--quiet">
                  <QrCode aria-hidden="true" className="h-4 w-4" />
                  Counter QR Till
                </Link>
              </div>
            </div>
          ))}
        </div>

        {/* Counter Checkout Photo + Live Printable Receipt */}
        <div className="mt-12 grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
          <div className="human-photo-card">
            <img
              src="/images/kassa-merchant-human.jpg"
              width={1152}
              height={864}
              alt="Artisan ceramic shop merchant handing a stoneware pour-over dripper to a customer scanning a tabletop QR code"
            />
            <div className="human-photo-chips">
              <span className="human-photo-chip">
                <QrCode aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent-deep)]" />
                Raw Paramo1d Android QR + 39-chain Web QR
              </span>
            </div>
          </div>

          <ReceiptSpecimen currentHeight={currentHeight} noidUsdPrice={noidUsd} />
        </div>
      </section>
    </div>
  );
}
