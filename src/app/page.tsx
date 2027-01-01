import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Globe2,
  QrCode,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { ReceiptSpecimen } from '@/components/receipt-specimen';
import { formatCleanNumber } from '@/lib/parano1d-bech32';
import { fetchLiveOneClickTokens, summarizeChains } from '@/lib/multichain-39';
import { fetchNoidUsdPrice, fetchParano1dStats } from '@/lib/parano1d-client';
import { PRUV_TEMPLATES } from '@/lib/pruv-contracts';
import { readKitDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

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

  return (
    <div className="pb-12">
      {/* Hero */}
      <section className="border-b border-[var(--color-rule)] bg-[var(--color-paper-hi)] py-12 md:py-16">
        <div className="kassa-container grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="min-w-0">
            <h1 className="font-editorial text-5xl font-bold leading-[1.03] tracking-tight text-[var(--color-ink)] sm:text-6xl">
              Commerce that proves itself.
            </h1>

            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--color-ink-2)]">
              Deposit assets from Bitcoin, Ethereum, Solana, Base, and 35 other chains into NOID on
              Parano1d. Open storefronts with Z3-verified Pruv escrow and receipts anyone can verify
              forever.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/deposit" className="kassa-btn-primary no-underline">
                Deposit from 39 Chains
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="kassa-btn-secondary no-underline">
                Open a Storefront
              </Link>
              <Link href="/escrow" className="kassa-btn-secondary no-underline">
                Inspect Pruv Proofs
              </Link>
            </div>

            {/* Live verified network ledger strip */}
            <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-[var(--color-rule)] pt-6 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Mainnet height</dt>
                <dd className="fig mt-1 font-mono text-base font-bold text-[var(--color-ink)]">
                  {currentHeight > 0 ? `#${currentHeight.toLocaleString()}` : 'Live sync'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Market rate</dt>
                <dd className="fig mt-1 font-mono text-base font-bold text-[var(--color-ink)]">
                  {noidUsd > 0 ? `$${noidUsd.toFixed(4)}` : 'Live feed'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Deposit rails</dt>
                <dd className="fig mt-1 font-mono text-base font-bold text-[var(--color-accent)]">
                  {chains.length > 0 ? `${chains.length} chains` : '39 chains'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Z3 Pruv contracts</dt>
                <dd className="fig mt-1 font-mono text-base font-bold text-[var(--color-accent)]">
                  {PRUV_TEMPLATES.length} verified
                </dd>
              </div>
            </dl>
          </div>

          <div className="min-w-0">
            <ReceiptSpecimen currentHeight={currentHeight} noidUsdPrice={noidUsd} />
          </div>
        </div>
      </section>

      {/* Four Protocol-Native Pillars */}
      <section className="kassa-container pt-14">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-editorial text-3xl font-bold tracking-tight text-[var(--color-ink)]">
              Built for Parano1d from the proof layer up
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--color-ink-2)]">
              Every module uses real Parano1d Mainnet feeds, the real Pruv ABI 3 compiler with Z3
              4.12.5 formal verification, live 1Click cross-chain routing, and Parano1dX on Base
              Sepolia.
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Link
            href="/deposit"
            className="kassa-card group flex flex-col justify-between p-6 no-underline transition-colors hover:border-[var(--color-ink)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <Globe2 className="h-5 w-5 text-[var(--color-accent)]" />
                <span className="font-mono text-xs text-[var(--color-muted)]">
                  {chains.length || 39} chains / {tokens.length || 235} tokens
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-[var(--color-ink)]">
                Any-Chain to NOID Onboarding
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-2)]">
                Buyers do not need NOID before checkout. Route Bitcoin, Ethereum, Solana, Base,
                Arbitrum, Zcash, TRON, TON, Stellar, and 30 more chains directly into NOID with
                fail-closed origin refund protection.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-accent)]">
              Open 39-chain deposit desk
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/escrow"
            className="kassa-card group flex flex-col justify-between p-6 no-underline transition-colors hover:border-[var(--color-ink)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <ShieldCheck className="h-5 w-5 text-[var(--color-accent)]" />
                <span className="font-mono text-xs text-[var(--color-muted)]">
                  ABI 3 + Z3 4.12.5
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-[var(--color-ink)]">
                Formally Verified Pruv Commerce Contracts
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-2)]">
                Compile and Z3-prove buyer delivery escrow, capped prepaid passes, and staged
                milestone payouts inside Parano1d&apos;s 16-instruction integer core. Export
                reproducible SMT-LIB2 proofs and CLI openings.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-accent)]">
              Launch Pruv contract studio
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/verify"
            className="kassa-card group flex flex-col justify-between p-6 no-underline transition-colors hover:border-[var(--color-ink)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <CheckCircle2 className="h-5 w-5 text-[var(--color-accent)]" />
                <span className="font-mono text-xs text-[var(--color-muted)]">
                  4 MB cap / NOIDOBJ3
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-[var(--color-ink)]">
                Offline O(1) Forever Receipt Verifier
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-2)]">
                Decode canonical 699-byte NOIDOBJ3 openings offline, inspect SHA-256 sealed Kassa1d
                commerce receipts, or cross-check any 64-char Mainnet transaction hash against
                NoidExplorer without running a full archive node.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-accent)]">
              Verify a receipt or opening
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/vault"
            className="kassa-card group flex flex-col justify-between p-6 no-underline transition-colors hover:border-[var(--color-ink)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <Cpu className="h-5 w-5 text-[var(--color-accent)]" />
                <span className="font-mono text-xs text-[var(--color-muted)]">
                  Base Sepolia / 64-Query FRI
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-[var(--color-ink)]">
                Parano1dX Post-Quantum EVM Vault
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-2)]">
                Derive a deterministic CREATE2 post-quantum treasury vault on Base Sepolia directly
                from any Parano1d o1... authority using the live deployed Parano1dFactory and
                immutable VVerifier. Zero ECDSA admin keys.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-accent)]">
              Inspect live Base Sepolia vault
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </div>
      </section>

      {/* Live Merchant Storefronts & Counter Tills */}
      <section className="kassa-container pt-14">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-editorial text-3xl font-bold tracking-tight text-[var(--color-ink)]">
              Active storefronts &amp; Counter QR Tills
            </h2>
            <p className="mt-1.5 text-sm text-[var(--color-ink-2)]">
              Every storefront pairs a buyer-ready web checkout with a dual-mode Counter QR Till
              compatible with the Paramo1d Android wallet scanner.
            </p>
          </div>
          <Link href="/dashboard" className="kassa-btn-secondary !min-h-10 no-underline">
            Create your store
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {db.shops.map((shop) => (
            <div key={shop.slug} className="kassa-card flex flex-col justify-between p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--color-ink)]">{shop.name}</h3>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      {shop.category} in {shop.city}
                    </p>
                  </div>
                  {shop.escrowEnabled ? (
                    <span className="kassa-seal">Pruv Escrow</span>
                  ) : null}
                </div>

                <p className="mt-3 font-mono text-xs text-[var(--color-muted)] break-all">
                  Payout: {shop.payoutAddress}
                </p>

                <ul className="mt-4 space-y-2 border-t border-[var(--color-rule)] pt-4">
                  {shop.products.slice(0, 3).map((prod) => (
                    <li
                      key={prod.id}
                      className="flex items-baseline justify-between gap-4 text-sm"
                    >
                      <span className="text-[var(--color-ink-2)]">{prod.name}</span>
                      <span className="fig shrink-0 font-mono font-semibold text-[var(--color-ink)]">
                        {formatCleanNumber(prod.price)} {prod.asset}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5 border-t border-[var(--color-rule)] pt-4">
                <Link
                  href={`/store/${shop.slug}`}
                  className="kassa-btn-primary !min-h-10 !px-4 no-underline"
                >
                  <Store className="h-4 w-4" />
                  Open Storefront
                </Link>
                <Link
                  href={`/till/${shop.slug}`}
                  className="kassa-btn-secondary !min-h-10 !px-4 no-underline"
                >
                  <QrCode className="h-4 w-4" />
                  Counter QR Till
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
