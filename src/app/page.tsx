import Link from 'next/link';
import { DuskHeroStage } from '@/components/dusk-hero-stage';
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
      {/* 1. Stage Hero over Golden-Hour Dusk Photograph + Smoked-Glass Live Settlement Desk */}
      <DuskHeroStage
        chainCount={chainCount}
        tokenCount={tokenCount}
        currentHeight={currentHeight}
        noidUsd={noidUsd}
        pruvCount={PRUV_TEMPLATES.length}
      />

      {/* 2. Dusk Narrative Tour: Ruled List beside One Smoked-Glass Pane */}
      <section className="section-block" aria-labelledby="tour-heading">
        <div className="kassa-container">
          <div className="section-head-split">
            <h2 id="tour-heading">Every payment, proven end to end.</h2>
            <p className="lead text-[var(--color-muted)]">
              Four live protocol layers working as one checkout, from 39-chain deposit to offline
              O(1) proof.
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

      {/* 3. Human Craft Counter Photography beside Active Storefronts & Counter Tills */}
      <section
        className="section-block--short border-t border-[var(--color-rule)]"
        aria-labelledby="stores-heading"
      >
        <div className="kassa-container grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,5.5fr)_minmax(0,6.5fr)]">
          <figure className="min-w-0 space-y-3">
            <div className="dusk-photo-frame">
              <img
                src="/images/kassa-merchant-human.jpg"
                width={1152}
                height={864}
                alt="Independent ceramic studio merchant handing a handmade pour-over dripper to a customer scanning a tabletop QR stand"
              />
            </div>
            <figcaption className="text-sm text-[var(--color-muted)]">
              Counter checkout with raw Paramo1d QR scanning and a 39-chain mobile web fallback.
            </figcaption>
          </figure>

          <div className="min-w-0 space-y-6">
            <div>
              <h2 id="stores-heading">Real counters, online and in person.</h2>
              <p className="lead mt-4 text-[var(--color-muted)]">
                Each merchant storefront ships with a web catalog and a raw Paramo1d QR Counter
                Till.
              </p>
            </div>

            <div className="divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)]">
              {db.shops.map((shop) => (
                <div
                  key={shop.slug}
                  className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3>{shop.name}</h3>
                      {shop.escrowEnabled ? (
                        <span className="dusk-pill-signal">Z3 Pruv</span>
                      ) : null}
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">
                      {shop.category}, {shop.city} · Starting from{' '}
                      <span className="font-mono-fig text-[var(--color-ink-2)]">
                        {shop.products[0]
                          ? `${formatCleanNumber(shop.products[0].price)} ${shop.products[0].asset}`
                          : '0 NOID'}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2.5">
                    <Link href={`/store/${shop.slug}`} className="btn btn--quiet">
                      Storefront
                    </Link>
                    <Link href={`/till/${shop.slug}`} className="btn btn--quiet">
                      Counter QR Till
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <p>
              <Link href="/dashboard" className="btn btn--secondary">
                Create your storefront
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* 4. Warm Bone Well Hand-off beside Protocol Destinations */}
      <section
        className="section-block border-t border-[var(--color-rule)]"
        aria-labelledby="handoff-heading"
      >
        <div className="kassa-container grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="min-w-0 space-y-6">
            <h2 id="handoff-heading">Receipts that outlive pruned blocks.</h2>
            <p className="lead text-[var(--color-muted)]">
              Parano1d prunes old block bodies to stay light. Every Kassa1d receipt carries its own
              offline proof so buyers never rely on an archive server.
            </p>

            <dl className="divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)] text-sm">
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[var(--color-muted)]">Onboarding desk</dt>
                <dd>
                  <Link href="/deposit" className="text-[var(--color-accent-hi)]">
                    {chainCount}-chain 1Click deposit
                  </Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[var(--color-muted)]">Formal escrow</dt>
                <dd>
                  <Link href="/escrow" className="text-[var(--color-accent-hi)]">
                    Pruv ABI 3 &amp; Z3 Studio
                  </Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[var(--color-muted)]">Offline proofs</dt>
                <dd>
                  <Link href="/verify" className="text-[var(--color-accent-hi)]">
                    NOIDOBJ3 &amp; receipt verifier
                  </Link>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[var(--color-muted)]">EVM treasury</dt>
                <dd>
                  <Link href="/vault" className="text-[var(--color-accent-hi)]">
                    Parano1dX Base Sepolia vault
                  </Link>
                </dd>
              </div>
            </dl>
          </div>

          <div className="min-w-0">
            <ReceiptSpecimen currentHeight={currentHeight} noidUsdPrice={noidUsd} />
          </div>
        </div>
      </section>
    </div>
  );
}
