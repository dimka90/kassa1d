'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Plus,
  QrCode,
  Store,
  X,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';

interface ShopItem {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  escrowEnabled: boolean;
  products: Array<{ id: string; name: string; price: number; asset: string }>;
  createdAt?: string;
}

function ShopsWorkspace() {
  const { account, getAccessToken } = useKassaAuth();
  const walletAddress = account?.walletAddress || '';

  const [myShops, setMyShops] = useState<ShopItem[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [copiedShopSlug, setCopiedShopSlug] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('Digital & Merch');
  const [city, setCity] = useState('Global');
  const [escrowTemplate, setEscrowTemplate] = useState('kassa_escrow');
  const [productName, setProductName] = useState('Verified Digital Pass');
  const [productPrice, setProductPrice] = useState('25');
  const [productDesc, setProductDesc] = useState(
    'Protected by verified delivery escrow with an offline proof-of-purchase receipt.'
  );
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState('');

  const refreshMyShops = useCallback(async () => {
    setShopsLoading(true);
    try {
      const token = await getAccessToken().catch(() => null);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/shops?mine=1', {
        credentials: 'same-origin',
        headers,
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.shops)) {
        setMyShops(data.shops);
      }
    } finally {
      setShopsLoading(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (!walletAddress) return;
    void refreshMyShops();
  }, [walletAddress, refreshMyShops]);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateErr('');
    try {
      const token = await getAccessToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/shops', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          name: shopName,
          category,
          city,
          escrowEnabled: true,
          defaultEscrowTemplate: escrowTemplate,
          products: [
            {
              name: productName,
              price: Number(productPrice),
              asset: 'NOID',
              description: productDesc,
              escrowTemplate,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create storefront.');
      setShopName('');
      setCreateOpen(false);
      setBannerMsg(`"${data.shop.name}" is live and linked to your Kassa1d wallet.`);
      await refreshMyShops();
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Could not create storefront.');
    } finally {
      setCreating(false);
    }
  }

  function copyStoreLink(slug: string) {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(`${window.location.origin}/store/${slug}`);
    setCopiedShopSlug(slug);
    setTimeout(() => setCopiedShopSlug(null), 1800);
  }

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-[840px] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-muted)] no-underline hover:text-[var(--color-ink)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to dashboard
            </Link>
            <h1 className="mt-2 !text-3xl font-bold tracking-tight text-[var(--color-ink)]">
              My Shops
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Every storefront settles automatically to {shortParano1dAddress(walletAddress, 5)}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setCreateErr('');
              setCreateOpen(true);
            }}
            className="btn btn--primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New store
          </button>
        </div>

        {bannerMsg ? (
          <div className="dusk-alert-success flex items-center justify-between gap-3">
            <span>{bannerMsg}</span>
            <button
              type="button"
              onClick={() => setBannerMsg('')}
              aria-label="Dismiss notice"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <section className="rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)] p-6 sm:p-7">
          {shopsLoading ? (
            <p className="py-6 text-sm text-[var(--color-muted)]">Loading storefronts…</p>
          ) : myShops.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 py-2">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink-2)]">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    No storefronts yet
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    Create your first storefront or preview Kola Studio Goods.
                  </p>
                </div>
              </div>

              <Link href="/store/kola-studio" className="btn btn--quiet">
                Sample store
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-rule)]">
              {myShops.map((shop) => (
                <div
                  key={shop.slug}
                  className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]">
                      <Store className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                        {shop.name}
                      </p>
                      <p className="truncate text-xs text-[var(--color-muted)]">
                        {shop.category} · {shop.products.length} item
                        {shop.products.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/till/${shop.slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] no-underline hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      QR till
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyStoreLink(shop.slug)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      {copiedShopSlug === shop.slug ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                    <Link
                      href={`/store/${shop.slug}`}
                      className="inline-flex items-center gap-0.5 pl-1 text-xs font-semibold text-[var(--color-accent-deep)] no-underline hover:underline"
                    >
                      Open
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {createOpen ? (
        <div
          className="kassa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Create a storefront"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <div className="kassa-modal-panel space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
              <div>
                <h2 className="!text-2xl">New storefront</h2>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Payments settle automatically to {shortParano1dAddress(walletAddress, 5)}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateShop} className="space-y-4">
              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Storefront name
                </label>
                <input
                  id="shop-name"
                  type="text"
                  required
                  autoFocus
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Kola Coffee Roasters"
                  className="dusk-input mt-1.5"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="shop-category"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Category
                  </label>
                  <input
                    id="shop-category"
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="dusk-input mt-1.5"
                  />
                </div>
                <div>
                  <label
                    htmlFor="shop-city"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Location
                  </label>
                  <input
                    id="shop-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="dusk-input mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="product-name"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    First product
                  </label>
                  <input
                    id="product-name"
                    type="text"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="dusk-input mt-1.5"
                  />
                </div>
                <div>
                  <label
                    htmlFor="product-price"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Price (NOID)
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    className="dusk-input mt-1.5 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="escrow-template"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Buyer protection rule
                </label>
                <div className="relative mt-1.5">
                  <select
                    id="escrow-template"
                    value={escrowTemplate}
                    onChange={(e) => setEscrowTemplate(e.target.value)}
                    className="dusk-input appearance-none pr-10"
                  >
                    <option value="kassa_escrow">Delivery escrow with timeout refund</option>
                    <option value="receipt_gate">Receipt-gated digital pass</option>
                    <option value="merchant_split">Merchant + affiliate split</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="product-desc"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Short description
                </label>
                <textarea
                  id="product-desc"
                  rows={2}
                  required
                  value={productDesc}
                  onChange={(e) => setProductDesc(e.target.value)}
                  className="dusk-input mt-1.5"
                />
              </div>

              {createErr ? <p className="dusk-alert-error">{createErr}</p> : null}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="btn btn--quiet"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn btn--primary">
                  {creating ? 'Publishing…' : 'Create storefront'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function ShopsPage() {
  return (
    <AuthGate
      title="Sign in to manage your shops"
      description="Continue with Google or a 6-digit email code to create and share Parano1d storefronts."
    >
      <ShopsWorkspace />
    </AuthGate>
  );
}
