import Link from 'next/link';
import { StorefrontClient } from '@/components/storefront-client';
import {
  curatePaymentTokens,
  fetchLiveOneClickTokens,
  summarizeChains,
} from '@/lib/multichain-39';
import { fetchNoidUsdPrice } from '@/lib/parano1d-client';
import { readKitDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function StorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = readKitDb();
  const shop = db.shops.find((s) => s.slug === slug) || null;
  const [price, rawTokens] = await Promise.all([
    fetchNoidUsdPrice().catch(() => null),
    fetchLiveOneClickTokens().catch(() => []),
  ]);
  const liveTokens = curatePaymentTokens(rawTokens);
  const initialChains = summarizeChains(liveTokens).map((c) => ({
    id: c.id,
    label: c.label,
    tokenCount: c.tokenCount,
    sampleSymbols: c.sampleSymbols,
  }));
  const initialTokens = liveTokens.map((t) => ({
    assetId: t.assetId,
    blockchain: t.blockchain,
    symbol: t.symbol,
    price: t.price,
  }));

  if (!shop) {
    return (
      <div className="kassa-container audit-shell space-y-4">
        <h1>Storefront not found.</h1>
        <p className="text-[var(--color-muted)]">
          This store slug does not exist yet. Open one in Merchant Studio.
        </p>
        <p>
          <Link href="/dashboard" className="btn btn--primary">
            Open Merchant Studio
          </Link>
        </p>
      </div>
    );
  }

  return (
    <StorefrontClient
      shop={shop}
      initialNoidUsd={price?.usdPerNoid ?? 0}
      initialChains={initialChains}
      initialTokens={initialTokens}
    />
  );
}
