'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, QrCode, RefreshCw, Store, Wallet } from 'lucide-react';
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

  const [myShops, setMyShops] = useState<ShopItem[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState(false);

  // Create Storefront state (automatically uses the user's Kassa1d wallet!)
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
  const [createMsg, setCreateMsg] = useState('');
  const [createErr, setCreateErr] = useState('');

  // Live Balance & UTXOs for the user's wallet (or any looked-up address)
  const [lookupAddr, setLookupAddr] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupErr, setLookupErr] = useState('');
  const [snapshot, setSnapshot] = useState<AddressSnapshot | null>(null);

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

  const inspectAddress = useCallback(async (target: string) => {
    const addr = target.trim();
    if (!addr) return;
    setLookupLoading(true);
    setLookupErr('');
    try {
      const res = await fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not check address balance.');
      setSnapshot(data.snapshot);
    } catch (err) {
      setLookupErr(err instanceof Error ? err.message : 'Could not check address balance.');
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!walletAddress) return;
    setLookupAddr(walletAddress);
    void refreshMyShops();
    void inspectAddress(walletAddress);
  }, [walletAddress, refreshMyShops, inspectAddress]);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateMsg('');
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
      setCreateMsg(`Your store "${data.shop.name}" is live at /store/${data.shop.slug}`);
      setShopName('');
      await refreshMyShops();
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Could not create storefront.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Merchant dashboard.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Every storefront you launch settles directly into the Parano1d wallet created for your
            account. Buyers pay without ever needing to sign in.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Your balance</p>
            <p className="font-mono-fig mt-1 text-2xl font-bold text-[var(--color-accent-hi)]">
              {snapshot && snapshot.address === walletAddress
                ? `${formatCleanNumber(snapshot.balanceNoid)} NOID`
                : '0 NOID'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Your storefronts</p>
            <p className="font-mono-fig mt-1 text-2xl font-bold text-[var(--color-ink)]">
              {myShops.length}
            </p>
          </div>
        </div>
      </div>

      {/* Auto-Created Wallet Banner */}
      <section className="dusk-panel mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="dusk-pill-signal">
              {account?.walletSource === 'imported' ? 'Imported Parano1d wallet' : 'Auto-created Parano1d wallet'}
            </span>
            {account?.email ? (
              <span className="text-xs text-[var(--color-muted)]">{account.email}</span>
            ) : null}
          </div>
          <p className="font-mono text-xs break-all text-[var(--color-ink)] sm:text-sm">
            {walletAddress}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            Every shop you open automatically receives payouts here. Export your secret key anytime
            to open this exact wallet in the Parano1d app.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(walletAddress);
              setCopiedAddr(true);
              setTimeout(() => setCopiedAddr(false), 1800);
            }}
            className="btn btn--secondary"
          >
            {copiedAddr ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy address
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setWalletDrawerOpen(true)}
            className="btn btn--primary"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            Manage wallet
          </button>
        </div>
      </section>

      {/* Main 2-Column Workspace: Create Storefront + Your Storefronts */}
      <div className="audit-work-grid audit-work-grid--even">
        {/* Launch a Storefront */}
        <section className="dusk-panel space-y-5">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Launch a storefront</h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Payouts automatically route to your Kassa1d wallet ({shortParano1dAddress(walletAddress, 5)}).
            </p>
          </div>

          <form onSubmit={handleCreateShop} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Plateau Roasters"
                  className="kassa-input mt-2"
                />
              </div>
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
                  className="kassa-input mt-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  className="kassa-input mt-2"
                />
              </div>
              <div>
                <label
                  htmlFor="shop-escrow"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Default buyer protection
                </label>
                <select
                  id="shop-escrow"
                  value={escrowTemplate}
                  onChange={(e) => setEscrowTemplate(e.target.value)}
                  className="kassa-input mt-2"
                >
                  <option value="kassa_escrow">Delivery protection (recommended)</option>
                  <option value="kassa_pass">Prepaid visit pass</option>
                  <option value="kassa_milestone">Staged milestone payouts</option>
                </select>
              </div>
            </div>

            <div className="dusk-subwell space-y-3">
              <p className="text-xs font-medium text-[var(--color-muted)]">First item to sell</p>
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
            {createMsg ? <div className="dusk-alert-success">{createMsg}</div> : null}

            <button type="submit" disabled={creating} className="btn btn--primary w-full">
              {creating ? 'Creating storefront...' : 'Launch storefront with my wallet'}
            </button>
          </form>
        </section>

        {/* Your Storefronts */}
        <section className="dusk-panel space-y-5">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Your storefronts</h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Share your storefront link online or open the Counter QR Till for in-person payments.
            </p>
          </div>

          {shopsLoading ? (
            <p className="py-8 text-center text-sm text-[var(--color-muted)]">
              Loading your storefronts…
            </p>
          ) : myShops.length === 0 ? (
            <div className="dusk-subwell py-8 text-center">
              <p className="text-sm font-medium text-[var(--color-ink)]">No storefronts yet</p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Create your first store on the left. It automatically connects to your Kassa1d
                wallet.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Link href="/store/kola-studio" className="btn btn--quiet">
                  Preview sample store
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {myShops.map((shop) => (
                <div
                  key={shop.slug}
                  className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold text-[var(--color-ink)]">{shop.name}</p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {shop.category} · {shop.city} · {shop.products.length} item
                        {shop.products.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="dusk-pill-signal">Escrow active</span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/store/${shop.slug}`} className="btn btn--secondary">
                      <Store className="h-4 w-4" aria-hidden="true" />
                      Open Storefront
                    </Link>
                    <Link href={`/till/${shop.slug}`} className="btn btn--quiet">
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      Counter QR Till
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live Parano1d Mainnet Balance Lookup */}
      <section className="dusk-panel mt-10 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
          <div>
            <h2>Live Parano1d balance inspector</h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Check real-time confirmed NOID balances directly from Parano1d Mainnet.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={lookupAddr}
            onChange={(e) => setLookupAddr(e.target.value)}
            aria-label="Parano1d address to inspect"
            className="kassa-input flex-1 font-mono text-xs"
          />
          <button
            type="button"
            onClick={() => void inspectAddress(lookupAddr)}
            disabled={lookupLoading}
            className="btn btn--secondary shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${lookupLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {lookupLoading ? 'Checking...' : 'Check balance'}
          </button>
        </div>

        {lookupErr ? <div className="dusk-alert-error">{lookupErr}</div> : null}

        {snapshot ? (
          <div className="dusk-subwell flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--color-muted)]">Confirmed balance</p>
              <p className="font-mono-fig mt-1 text-2xl font-bold text-[var(--color-ink)]">
                {formatCleanNumber(snapshot.balanceNoid)}{' '}
                <span className="text-sm font-medium text-[var(--color-accent-hi)]">NOID</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--color-muted)]">Unspent outputs</p>
              <p className="font-mono-fig mt-1 text-lg font-semibold text-[var(--color-ink)]">
                {snapshot.utxoCount}
              </p>
            </div>
          </div>
        ) : null}
      </section>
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
