import Link from 'next/link';
import { TillClient } from '@/components/till-client';
import { readKitDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function CounterQrTillPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = readKitDb();
  const shop = db.shops.find((s) => s.slug === slug) || null;

  if (!shop) {
    return (
      <div className="kassa-container audit-shell space-y-4">
        <h1>Counter QR Till not found.</h1>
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

  return <TillClient shop={shop} />;
}
