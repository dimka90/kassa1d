import Link from 'next/link';
import { LandingWorkbench } from '@/components/landing-workbench';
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
  const chainCount = chains.length || 39;
  const tokenCount = tokens.length || 235;

  return (
    <div>
      {/* 1. Banner Hero */}
      <section className="hero-banner">
        <div className="kassa-container hero-grid">
          <div className="min-w-0">
            <h1>Commerce that proves itself.</h1>

            <p className="lead mt-6 text-[var(--color-ink-2)]">
              Deposit from {chainCount} chains into NOID with Z3 escrow and forever receipts.
            </p>

            <div className="hero-actions">
              <Link href="/deposit" className="btn btn--primary">
                Deposit into NOID
              </Link>
              <Link href="/dashboard" className="btn btn--secondary">
                Open a storefront
              </Link>
            </div>
          </div>

          <dl className="metric-specimen" aria-label="Live Parano1d protocol telemetry">
            <div className="metric-specimen-row">
              <dt className="metric-specimen-label">Mainnet height</dt>
              <dd className="metric-specimen-value">
                {currentHeight > 0 ? `#${currentHeight.toLocaleString()}` : 'Live sync'}
              </dd>
            </div>
            <div className="metric-specimen-row">
              <dt className="metric-specimen-label">Market rate</dt>
              <dd className="metric-specimen-value">
                {noidUsd > 0 ? `$${noidUsd.toFixed(4)}` : 'Live feed'}
              </dd>
            </div>
            <div className="metric-specimen-row">
              <dt className="metric-specimen-label">Deposit rails</dt>
              <dd className="metric-specimen-value metric-specimen-value--signal">
                {chainCount} chains
              </dd>
            </div>
            <div className="metric-specimen-row">
              <dt className="metric-specimen-label">Z3 Pruv contracts</dt>
              <dd className="metric-specimen-value metric-specimen-value--signal">
                {PRUV_TEMPLATES.length} proven
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 2. Before and After on the ONE inverted ink band */}
      <section className="specimen-band-ink" aria-labelledby="compare-heading">
        <div className="kassa-container">
          <div className="section-head-split">
            <h2 id="compare-heading">Receipts that outlive pruned blocks.</h2>
            <p className="lead text-[var(--color-ink-muted)]">
              Parano1d prunes old block bodies to stay light. Kassa1d keeps settlement proof
              portable without trusting an archive server.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-10 border-t border-[var(--color-rule-inv)] pt-10 md:grid-cols-2">
            <div className="space-y-4">
              <h3 className="italic text-[var(--color-ink-muted)]">Ordinary crypto checkout</h3>
              <ul className="divide-y divide-[var(--color-rule-inv)] text-[var(--color-ink-muted)]">
                <li className="py-3">Requires buyers to hold native gas before paying</li>
                <li className="py-3">Depends on third-party RPC archives to prove past orders</li>
                <li className="py-3">Leaves escrow payout limits untested across edge cases</li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-[var(--color-paper)]">Kassa1d on Parano1d</h3>
              <ul className="divide-y divide-[var(--color-rule-inv)] text-[var(--color-paper)]">
                <li className="py-3">Routes {chainCount} chains into NOID with fail-closed refunds</li>
                <li className="py-3">Verifies 699-byte NOIDOBJ3 openings offline in O(1)</li>
                <li className="py-3">Proves 16-op ABI 3 escrow invariants with Z3 sat and unsat</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Interactive Workbench Switcher */}
      <section className="section-block" aria-labelledby="workbench-heading">
        <div className="kassa-container">
          <div className="section-head-split">
            <h2 id="workbench-heading">Inspect the live stack.</h2>
            <p className="lead text-[var(--color-ink-2)]">
              Every tab below reads live Mainnet, 1Click, Z3, or Base Sepolia data.
            </p>
          </div>

          <LandingWorkbench
            chainCount={chainCount}
            tokenCount={tokenCount}
            currentHeight={currentHeight}
            noidUsdPrice={noidUsd}
          />
        </div>
      </section>

      {/* 4. Ruled Storefronts & Counter Tills Ledger (THE ONE double-rule table) */}
      <section className="section-block--short border-t border-[var(--color-rule)]" aria-labelledby="ledger-heading">
        <div className="kassa-container">
          <div className="section-head-split">
            <h2 id="ledger-heading">Active storefronts and tills.</h2>
            <div className="flex flex-col items-start gap-3 md:items-end">
              <p className="text-[var(--color-ink-2)] md:text-right">
                Each merchant runs a web storefront and a raw Paramo1d QR counter till.
              </p>
              <Link href="/dashboard" className="text-sm font-medium text-[var(--color-ink)]">
                Create a storefront in Merchant Studio
              </Link>
            </div>
          </div>

          <table className="ledger-table">
            <thead>
              <tr>
                <th scope="col">Storefront</th>
                <th scope="col">Settlement address</th>
                <th scope="col">Catalog sample</th>
                <th scope="col">Protection</th>
                <th scope="col">Open</th>
              </tr>
            </thead>
            <tbody>
              {db.shops.map((shop) => (
                <tr key={shop.slug}>
                  <td data-label="Storefront">
                    <p className="font-editorial text-xl text-[var(--color-ink)]">{shop.name}</p>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">
                      {shop.category}, {shop.city}
                    </p>
                  </td>
                  <td data-label="Settlement address">
                    <span className="font-mono text-xs text-[var(--color-ink-2)] break-all">
                      {shop.payoutAddress}
                    </span>
                  </td>
                  <td data-label="Catalog sample">
                    <ul className="space-y-1 text-sm">
                      {shop.products.slice(0, 2).map((prod) => (
                        <li
                          key={prod.id}
                          className="flex items-baseline justify-between gap-4"
                        >
                          <span className="text-[var(--color-ink-2)]">{prod.name}</span>
                          <span className="font-mono-fig shrink-0 text-xs text-[var(--color-ink)]">
                            {formatCleanNumber(prod.price)} {prod.asset}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td data-label="Protection" className="whitespace-nowrap">
                    <span className="font-mono text-xs text-[var(--color-accent)]">
                      {shop.escrowEnabled ? 'Z3 Pruv ABI 3' : 'Direct NOID'}
                    </span>
                  </td>
                  <td data-label="Open" className="whitespace-nowrap">
                    <div className="flex flex-wrap gap-4 text-sm font-medium">
                      <Link href={`/store/${shop.slug}`}>Storefront</Link>
                      <Link href={`/till/${shop.slug}`}>Counter QR Till</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Platforms, Requirements & Close beside one last screen */}
      <section className="specimen-band-paper" aria-labelledby="close-heading">
        <div className="kassa-container grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-6">
            <h2 id="close-heading">Ready for Parano1d Mainnet.</h2>
            <p className="lead text-[var(--color-ink-2)]">
              Connect a Paramo1d mobile wallet, run local Z3 checks, or derive a Base Sepolia
              treasury vault.
            </p>

            <dl className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] text-sm">
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-[var(--color-muted)]">Onboarding desk</dt>
                <dd>
                  <Link href="/deposit">{chainCount}-chain 1Click deposit</Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-[var(--color-muted)]">Formal escrow</dt>
                <dd>
                  <Link href="/escrow">Pruv ABI 3 &amp; Z3 Studio</Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-[var(--color-muted)]">Offline proofs</dt>
                <dd>
                  <Link href="/verify">NOIDOBJ3 &amp; receipt verifier</Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-[var(--color-muted)]">EVM treasury</dt>
                <dd>
                  <Link href="/vault">Parano1dX Base Sepolia vault</Link>
                </dd>
              </div>
            </dl>

            <div className="pt-2">
              <Link href="/dashboard" className="btn btn--secondary">
                Launch Merchant Studio
              </Link>
            </div>
          </div>

          <div className="min-w-0">
            <ReceiptSpecimen currentHeight={currentHeight} noidUsdPrice={noidUsd} />
          </div>
        </div>
      </section>
    </div>
  );
}
