'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { formatCleanNumber, shortParano1dAddress } from '@/lib/parano1d-bech32';

interface ShopItem {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  escrowEnabled: boolean;
  products: Array<{ id: string; name: string; price: number; asset: string }>;
}

interface AddressSnapshot {
  address: string;
  balanceNoid: string;
  utxoCount: number;
  utxos: Array<{ slotIndex: number; valueNoid: string; creationId: string }>;
}

function DashboardWorkspace() {
  const { account, getAccessToken, setWalletDrawerOpen } = useKassaAuth();
  const walletAddress = account?.walletAddress || '';

  const [activeTab, setActiveTab] = useState<'stores' | 'activity'>('stores');
  const [myShops, setMyShops] = useState<ShopItem[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedShopSlug, setCopiedShopSlug] = useState<string | null>(null);
  const [noidUsd, setNoidUsd] = useState<number>(0);

  // Own wallet live snapshot + optional explorer check inside Activity tab
  const [ownSnapshot, setOwnSnapshot] = useState<AddressSnapshot | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [lookupAddr, setLookupAddr] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupErr, setLookupErr] = useState('');
  const [lookupSnapshot, setLookupSnapshot] = useState<AddressSnapshot | null>(null);

  // Create Storefront modal state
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
  const [bannerMsg, setBannerMsg] = useState('');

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

  const refreshOwnBalance = useCallback(async (addr: string) => {
    if (!addr) return;
    setBalanceLoading(true);
    try {
      const [addrRes, netRes] = await Promise.all([
        fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`),
        fetch('/api/parano1d/network').catch(() => null),
      ]);
      const addrData = await addrRes.json();
      if (addrRes.ok && addrData.ok && addrData.snapshot) {
        setOwnSnapshot(addrData.snapshot);
      }
      if (netRes && netRes.ok) {
        const netData = await netRes.json();
        const usd = Number(netData?.price?.usdPerNoid || 0);
        if (Number.isFinite(usd) && usd > 0) setNoidUsd(usd);
      }
    } finally {
      setBalanceLoading(false);
    }
  }, []);

  const inspectOtherAddress = useCallback(async (target: string) => {
    const addr = target.trim();
    if (!addr) return;
    setLookupLoading(true);
    setLookupErr('');
    try {
      const res = await fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not check that address.');
      setLookupSnapshot(data.snapshot);
    } catch (err) {
      setLookupErr(err instanceof Error ? err.message : 'Could not check that address.');
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!walletAddress) return;
    setLookupAddr(walletAddress);
    void refreshMyShops();
    void refreshOwnBalance(walletAddress);
  }, [walletAddress, refreshMyShops, refreshOwnBalance]);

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
      setActiveTab('stores');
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

  const ownBalanceNum = Number(ownSnapshot?.balanceNoid || 0);
  const ownUsdText =
    noidUsd > 0 && ownBalanceNum > 0
      ? `About $${(ownBalanceNum * noidUsd).toFixed(2)} USD`
      : 'Parano1d Mainnet';

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-[920px] space-y-8">
        {/* 1. Unified Balance & Quick-Action Studio Card (Nogah / Mercury style) */}
        <section className="rounded-[28px] bg-[var(--color-card)] p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-semibold text-[var(--color-ink)]">
                {account?.email || 'Your Kassa1d account'}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(walletAddress);
                  setCopiedAddr(true);
                  setTimeout(() => setCopiedAddr(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-paper-2)] px-3 py-1 font-mono text-xs text-[var(--color-ink-2)] cursor-pointer hover:bg-[var(--color-paper-3)]"
              >
                <span>{shortParano1dAddress(walletAddress, 5)}</span>
                {copiedAddr ? (
                  <Check className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void refreshOwnBalance(walletAddress)}
              disabled={balanceLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${balanceLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)]">Available balance</p>
              <p className="font-mono-fig mt-1 text-4xl font-bold tracking-tight text-[var(--color-ink)] sm:text-5xl">
                {formatCleanNumber(ownBalanceNum, 2)}{' '}
                <span className="text-xl font-semibold text-[var(--color-accent-hi)]">NOID</span>
              </p>
              <p className="mt-1.5 text-xs text-[var(--color-muted)]">{ownUsdText}</p>
            </div>

            {/* Clean 4-Action Row */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCreateErr('');
                  setCreateOpen(true);
                }}
                className="btn btn--primary"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New storefront
              </button>
              <Link href="/deposit" className="btn btn--secondary">
                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                Add NOID
              </Link>
              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="btn btn--quiet"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Wallet &amp; key
              </button>
            </div>
          </div>
        </section>

        {bannerMsg ? (
          <div className="dusk-alert-success flex items-center justify-between gap-3">
            <span>{bannerMsg}</span>
            <button
              type="button"
              onClick={() => setBannerMsg('')}
              aria-label="Dismiss message"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* 2. Single-Focus Tabbed Workspace (Storefronts | Activity) */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-rule)]">
            <div className="dusk-tabs !border-b-0" role="tablist" aria-label="Dashboard sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'stores'}
                onClick={() => setActiveTab('stores')}
                className="dusk-tab"
              >
                Storefronts ({myShops.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'activity'}
                onClick={() => setActiveTab('activity')}
                className="dusk-tab"
              >
                Wallet activity
              </button>
            </div>

            <Link
              href="/escrow"
              className="inline-flex items-center gap-1.5 pb-2 text-xs font-medium text-[var(--color-accent-deep)] no-underline hover:underline"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Escrow rules
            </Link>
          </div>

          {activeTab === 'stores' ? (
            shopsLoading ? (
              <div className="dusk-panel py-12 text-center text-sm text-[var(--color-muted)]">
                Loading your storefronts…
              </div>
            ) : myShops.length === 0 ? (
              <div className="dusk-panel py-12 text-center">
                <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 !text-2xl">Launch your first storefront</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted)]">
                  Create a shop link and printable Counter QR Till in seconds. Every order settles
                  straight into your Kassa1d wallet, and buyers pay without signing up.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateErr('');
                      setCreateOpen(true);
                    }}
                    className="btn btn--primary"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create storefront
                  </button>
                  <Link href="/store/kola-studio" className="btn btn--quiet">
                    Preview sample store
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {myShops.map((shop) => (
                  <article
                    key={shop.slug}
                    className="dusk-panel flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-xl font-bold text-[var(--color-ink)]">{shop.name}</h3>
                          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                            {shop.category} · {shop.city}
                          </p>
                        </div>
                        <span className="dusk-pill-signal">Escrow on</span>
                      </div>

                      <div className="space-y-1.5 border-t border-[var(--color-rule)] pt-3 text-sm">
                        {shop.products.slice(0, 3).map((p) => (
                          <div key={p.id} className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-[var(--color-ink-2)]">{p.name}</span>
                            <span className="font-mono-fig shrink-0 font-semibold text-[var(--color-accent-deep)]">
                              {formatCleanNumber(p.price)} {p.asset}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-rule)] pt-4">
                      <Link href={`/store/${shop.slug}`} className="btn btn--secondary">
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        Open store
                      </Link>
                      <Link href={`/till/${shop.slug}`} className="btn btn--quiet">
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        QR till
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyStoreLink(shop.slug)}
                        className="btn btn--quiet"
                      >
                        {copiedShopSlug === shop.slug ? (
                          <>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            Link
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : (
            /* Wallet Activity & Address Lookup Tab */
            <div className="space-y-5">
              <div className="dusk-panel space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="!text-xl">Confirmed outputs</h2>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      Live Parano1d Mainnet state for your wallet ({shortParano1dAddress(walletAddress, 5)}).
                    </p>
                  </div>
                  <span className="font-mono-fig text-sm font-semibold text-[var(--color-ink)]">
                    {ownSnapshot?.utxoCount ?? 0} outputs
                  </span>
                </div>

                {ownSnapshot && ownSnapshot.utxos.length > 0 ? (
                  <div className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] text-sm">
                    {ownSnapshot.utxos.slice(0, 8).map((u) => (
                      <div
                        key={`${u.slotIndex}-${u.creationId}`}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        <span className="font-mono text-xs text-[var(--color-muted)]">
                          Slot #{u.slotIndex}
                        </span>
                        <span className="font-mono-fig font-semibold text-[var(--color-accent-deep)]">
                          +{formatCleanNumber(u.valueNoid, 2)} NOID
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="dusk-subwell py-6 text-center text-sm text-[var(--color-muted)]">
                    No confirmed payments yet. Add NOID from 39 chains or share your Receive QR to
                    fund this wallet.
                  </div>
                )}
              </div>

              <div className="dusk-panel space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[var(--color-ink)]">
                    Check another Parano1d address
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                    Inspect live confirmed balances for any public `o1…` address on Mainnet.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    value={lookupAddr}
                    onChange={(e) => setLookupAddr(e.target.value)}
                    aria-label="Parano1d address to check"
                    placeholder="o1…"
                    className="kassa-input flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void inspectOtherAddress(lookupAddr)}
                    disabled={lookupLoading}
                    className="btn btn--secondary shrink-0"
                  >
                    {lookupLoading ? 'Checking…' : 'Check balance'}
                  </button>
                </div>

                {lookupErr ? <div className="dusk-alert-error">{lookupErr}</div> : null}

                {lookupSnapshot ? (
                  <div className="dusk-subwell flex items-center justify-between gap-4">
                    <span className="font-mono text-xs text-[var(--color-muted)]">
                      {shortParano1dAddress(lookupSnapshot.address, 6)}
                    </span>
                    <span className="font-mono-fig text-base font-bold text-[var(--color-ink)]">
                      {formatCleanNumber(lookupSnapshot.balanceNoid, 2)} NOID ({lookupSnapshot.utxoCount}{' '}
                      outputs)
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 3. Clean Storefront Creation Modal (Never crowds the dashboard) */}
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
                  Payments settle automatically to your wallet ({shortParano1dAddress(walletAddress, 5)}).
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
                  placeholder="Plateau Roasters"
                  className="kassa-input mt-1.5"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="kassa-input mt-1.5"
                  />
                </div>
                <div>
                  <label
                    htmlFor="shop-city"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    City or region
                  </label>
                  <input
                    id="shop-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="kassa-input mt-1.5"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="shop-escrow"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Buyer protection
                </label>
                <div className="relative mt-1.5">
                  <select
                    id="shop-escrow"
                    value={escrowTemplate}
                    onChange={(e) => setEscrowTemplate(e.target.value)}
                    className="kassa-input appearance-none !pr-10 cursor-pointer"
                  >
                    <option value="kassa_escrow">Delivery escrow (recommended)</option>
                    <option value="kassa_pass">Prepaid visit pass</option>
                    <option value="kassa_milestone">Staged milestone payouts</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
                  />
                </div>
              </div>

              <div className="dusk-subwell space-y-3">
                <p className="text-xs font-medium text-[var(--color-ink-2)]">First item to sell</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Item name"
                    aria-label="First item name"
                    className="kassa-input sm:col-span-2"
                  />
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="any"
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    placeholder="Price (NOID)"
                    aria-label="First item price in NOID"
                    className="kassa-input font-mono-fig"
                  />
                </div>
                <input
                  type="text"
                  value={productDesc}
                  onChange={(e) => setProductDesc(e.target.value)}
                  placeholder="Short description"
                  aria-label="First item description"
                  className="kassa-input"
                />
              </div>

              {createErr ? <div className="dusk-alert-error">{createErr}</div> : null}

              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="btn btn--quiet"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn btn--primary">
                  {creating ? 'Creating…' : 'Create storefront'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGate
      title="Sign in to open your storefront"
      description="Continue with Google or an email code. We automatically create a Parano1d wallet for you so every store you launch pays straight into your account."
    >
      <DashboardWorkspace />
    </AuthGate>
  );
}
