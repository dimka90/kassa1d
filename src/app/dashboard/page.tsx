'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  PlusCircle,
  QrCode,
  ShieldCheck,
  Store,
  Vault,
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
  createdAt?: string;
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

  const [displayUnit, setDisplayUnit] = useState<'USD' | 'NOID'>('USD');
  const [hideBalance, setHideBalance] = useState(false);
  const [myShops, setMyShops] = useState<ShopItem[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedShopSlug, setCopiedShopSlug] = useState<string | null>(null);
  const [noidUsd, setNoidUsd] = useState<number>(0);

  const [ownSnapshot, setOwnSnapshot] = useState<AddressSnapshot | null>(null);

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
    } catch {
      // Keep last known snapshot cleanly
    }
  }, []);

  useEffect(() => {
    if (!walletAddress) return;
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

  const ownBalanceNoid = Number(ownSnapshot?.balanceNoid || 0);
  const ownBalanceUsd = noidUsd > 0 ? ownBalanceNoid * noidUsd : 0;
  const formattedMainBalance = hideBalance
    ? '••••'
    : displayUnit === 'USD'
      ? `$${ownBalanceUsd.toFixed(2)}`
      : `${formatCleanNumber(ownBalanceNoid, 2)} NOID`;

  const createdDateLabel = account?.createdAt
    ? new Date(account.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : 'Today';

  return (
    <div className="kassa-container audit-shell">
      <div className="mx-auto max-w-[880px] space-y-5">
        {/* 1. Nogah-Style Balance & Info Card */}
        <section className="overflow-hidden rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)]">
          <div className="p-6 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-[var(--color-muted)]">Available balance</p>

              <div className="flex items-center gap-2">
                <div
                  className="inline-flex items-center rounded-full bg-[var(--color-paper-2)] p-1"
                  role="group"
                  aria-label="Balance display currency"
                >
                  <button
                    type="button"
                    onClick={() => setDisplayUnit('USD')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      displayUnit === 'USD'
                        ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    USD
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayUnit('NOID')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      displayUnit === 'NOID'
                        ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    NOID
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted)] cursor-pointer hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
                >
                  {hideBalance ? (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <p className="font-mono-fig mt-2 text-4xl font-bold tracking-tight text-[var(--color-ink)] sm:text-5xl">
              {formattedMainBalance}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[var(--color-muted)]">Parano1d</span>
              <span className="text-[var(--color-muted)]" aria-hidden="true">·</span>
              <span className="font-mono-fig font-medium text-[var(--color-ink)]">
                {hideBalance ? '•• NOID' : `${formatCleanNumber(ownBalanceNoid, 2)} NOID`}
              </span>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(walletAddress);
                  setCopiedAddr(true);
                  setTimeout(() => setCopiedAddr(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-2.5 py-0.5 font-mono text-xs text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)]"
              >
                <span>{shortParano1dAddress(walletAddress, 5)}</span>
                {copiedAddr ? (
                  <Check className="h-3 w-3 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-accent-deep)] hover:underline"
              >
                Wallet &amp; key
              </button>
            </div>
          </div>

          {/* Hairline Info Row 1: Live Exchange Rate */}
          <div className="flex items-center justify-between gap-4 border-t border-[var(--color-rule)] px-6 py-3.5 text-sm sm:px-7">
            <span className="text-[var(--color-muted)]">Live exchange rate</span>
            <span className="font-mono-fig font-semibold text-[var(--color-ink)]">
              {noidUsd > 0 ? `$${noidUsd.toFixed(4)} / NOID` : 'Syncing…'}
            </span>
          </div>

          {/* Hairline Info Row 2: Escrow & Storefronts Status */}
          <div className="flex items-center justify-between gap-4 border-t border-[var(--color-rule)] px-6 py-3.5 text-sm sm:px-7">
            <span className="text-[var(--color-muted)]">Buyer escrow protection</span>
            <div className="flex items-center gap-3">
              <span className="font-mono-fig font-semibold text-[var(--color-ink)]">
                3 rules ready
              </span>
              <Link
                href="/escrow"
                className="inline-flex items-center gap-0.5 font-medium text-[var(--color-ink-2)] no-underline hover:text-[var(--color-accent-deep)]"
              >
                Manage
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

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

        {/* 2. Iconic 4-Tile Launchpad Row (Exact Nogah Rhythm) */}
        <section
          className="grid grid-cols-2 gap-3.5 sm:grid-cols-4"
          aria-label="Quick actions"
        >
          <Link
            href="/deposit"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">Deposit</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">From 39 chains</p>
          </Link>

          <button
            type="button"
            onClick={() => {
              setCreateErr('');
              setCreateOpen(true);
            }}
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 text-left whitespace-nowrap transition cursor-pointer hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 truncate text-sm font-semibold text-[var(--color-ink)]">My Shops</p>
            <p className="mt-1 truncate text-xs text-[var(--color-muted)]">Create your storefront</p>
          </button>

          <Link
            href="/escrow"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">Escrow</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">Delivery &amp; passes</p>
          </Link>

          <Link
            href="/vault"
            className="group rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-5 no-underline transition hover:border-[var(--color-accent)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)] transition group-hover:bg-[var(--color-accent-soft)] group-hover:text-[var(--color-accent-deep)]">
              <Vault className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--color-ink)]">PQ Vault</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">Base Sepolia treasury</p>
          </Link>
        </section>

        {/* 3. Your Storefronts List Card (Clean Nogah Row Rhythm) */}
        <section className="rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <h2 className="!text-lg font-semibold text-[var(--color-ink)]">Your storefronts</h2>
            <button
              type="button"
              onClick={() => {
                setCreateErr('');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-accent-deep)] cursor-pointer hover:underline"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New store
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            {shopsLoading ? (
              <p className="py-4 text-sm text-[var(--color-muted)]">Loading storefronts…</p>
            ) : myShops.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-4">
                <div className="flex items-center gap-3.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink-2)]">
                    <Store className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-ink)]">
                      No storefronts yet
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      Create your first shop or preview Kola Studio Goods
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link href="/store/kola-studio" className="btn btn--quiet">
                    Sample store
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateErr('');
                      setCreateOpen(true);
                    }}
                    className="btn btn--primary"
                  >
                    Create shop
                  </button>
                </div>
              </div>
            ) : (
              myShops.map((shop) => (
                <div
                  key={shop.slug}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-3.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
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
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule)] bg-[var(--color-card)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] no-underline hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      QR till
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyStoreLink(shop.slug)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-rule)] bg-[var(--color-card)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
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
              ))
            )}
          </div>
        </section>

        {/* 4. Recent Activity Card (Exact Nogah Activity Feed Rhythm) */}
        <section className="rounded-[22px] border border-[var(--color-rule)] bg-[var(--color-card)] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <h2 className="!text-lg font-semibold text-[var(--color-ink)]">Recent activity</h2>
            <Link
              href="/verify"
              className="inline-flex items-center gap-0.5 text-sm font-medium text-[var(--color-ink-2)] no-underline hover:text-[var(--color-accent-deep)]"
            >
              Proof of payment
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 divide-y divide-[var(--color-rule)]">
            {ownSnapshot && ownSnapshot.utxos.length > 0
              ? ownSnapshot.utxos.slice(0, 5).map((u) => (
                  <div
                    key={`${u.slotIndex}-${u.creationId}`}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                        <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">
                          Payment received
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          Parano1d Mainnet · Slot #{u.slotIndex}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-mono-fig text-sm font-semibold text-[var(--color-success)]">
                        +{formatCleanNumber(u.valueNoid, 2)} NOID
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">Confirmed</p>
                    </div>
                  </div>
                ))
              : null}

            {/* Wallet Activation Activity Row (Always shows confirmed account readiness) */}
            <button
              type="button"
              onClick={() => setWalletDrawerOpen(true)}
              className="flex w-full items-center justify-between gap-4 py-3.5 text-left whitespace-nowrap transition cursor-pointer hover:opacity-85"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-soft)] text-[var(--color-success)]">
                  <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                    Wallet activated
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {account?.walletSource === 'imported'
                      ? `Imported secret key · ${createdDateLabel}`
                      : `Created by Kassa1d · ${createdDateLabel}`}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="text-right">
                  <p className="text-sm font-semibold text-[var(--color-success)]">Active</p>
                  <p className="text-xs text-[var(--color-muted)]">Confirmed</p>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Storefront Creation Modal */}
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
