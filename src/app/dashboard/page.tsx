'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  clearStoredVaultEnvelope,
  generateMasterSecretHex,
  loadStoredVaultEnvelope,
  sealBrowserVault,
  unlockBrowserVault,
  type EncryptedVaultEnvelope,
} from '@/lib/browser-vault';
import { formatCleanNumber, isValidParano1dAddress } from '@/lib/parano1d-bech32';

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

const SAMPLE_LIVE_ADDR = 'o1sk6hjgwlwpmcakadasu5g7dwqcmdzvk74h687dc26ec6zd204teswyr5zm';

export default function DashboardPage() {
  const [shops, setShops] = useState<ShopItem[]>([]);

  // Create Storefront state
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('Digital & Merch');
  const [city, setCity] = useState('Global');
  const [payoutAddress, setPayoutAddress] = useState(
    'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj'
  );
  const [escrowTemplate, setEscrowTemplate] = useState('kassa_escrow');
  const [productName, setProductName] = useState('Verified Digital Pass');
  const [productPrice, setProductPrice] = useState('25');
  const [productDesc, setProductDesc] = useState(
    'Delivered with Z3-verified Pruv escrow and an offline O(1) receipt.'
  );
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState('');
  const [createErr, setCreateErr] = useState('');

  // Live Parano1d Address & UTXO Inspector
  const [lookupAddr, setLookupAddr] = useState(SAMPLE_LIVE_ADDR);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupErr, setLookupErr] = useState('');
  const [snapshot, setSnapshot] = useState<AddressSnapshot | null>(null);

  // Local Browser Vault (parano1d-web3/master-secret-v1)
  const [vaultEnv, setVaultEnv] = useState<EncryptedVaultEnvelope | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [unlockedSecret, setUnlockedSecret] = useState('');
  const [vaultMsg, setVaultMsg] = useState('');
  const [vaultErr, setVaultErr] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);

  async function refreshShops() {
    const res = await fetch('/api/shops');
    const data = await res.json();
    if (data.ok && Array.isArray(data.shops)) setShops(data.shops);
  }

  async function inspectAddress(target?: string) {
    const addr = (target ?? lookupAddr).trim();
    if (!addr) return;
    setLookupLoading(true);
    setLookupErr('');
    try {
      const res = await fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Address lookup failed.');
      setSnapshot(data.snapshot);
    } catch (err) {
      setLookupErr(err instanceof Error ? err.message : 'Address lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  }

  useEffect(() => {
    refreshShops();
    setVaultEnv(loadStoredVaultEnvelope());
    const params = new URLSearchParams(window.location.search);
    const addrParam = params.get('address')?.trim();
    if (addrParam) {
      setLookupAddr(addrParam);
      void inspectAddress(addrParam);
    } else {
      void inspectAddress(SAMPLE_LIVE_ADDR);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateMsg('');
    setCreateErr('');
    try {
      const res = await fetch('/api/shops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shopName,
          category,
          city,
          payoutAddress,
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
      setCreateMsg(`Storefront "${data.shop.name}" is live at /store/${data.shop.slug}`);
      setShopName('');
      await refreshShops();
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Could not create storefront.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateLocalVault() {
    setVaultBusy(true);
    setVaultErr('');
    setVaultMsg('');
    try {
      const secret = generateMasterSecretHex();
      const env = await sealBrowserVault(secret, passphrase);
      setVaultEnv(env);
      setUnlockedSecret(secret);
      setPassphrase('');
      setVaultMsg(
        'Encrypted locally with PBKDF2-SHA256 (600,000 iterations) and AES-256-GCM. Back up your 64-character hex secret offline.'
      );
    } catch (err) {
      setVaultErr(err instanceof Error ? err.message : 'Vault sealing failed.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleUnlockLocalVault() {
    if (!vaultEnv) return;
    setVaultBusy(true);
    setVaultErr('');
    setVaultMsg('');
    try {
      const res = await unlockBrowserVault(vaultEnv, passphrase);
      setUnlockedSecret(res.masterSecretHex);
      setPassphrase('');
      setVaultMsg('Vault unlocked in browser memory only.');
    } catch (err) {
      setVaultErr(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setVaultBusy(false);
    }
  }

  function handleClearLocalVault() {
    clearStoredVaultEnvelope();
    setVaultEnv(null);
    setUnlockedSecret('');
    setVaultMsg('Local browser vault wiped from localStorage.');
  }

  const payoutValid = isValidParano1dAddress(payoutAddress);

  return (
    <div className="kassa-container audit-shell space-y-14">
      <div className="audit-head">
        <div>
          <h1>Merchant studio and vault.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Open storefronts with raw Paramo1d QR tills, inspect lossless 64-bit Mainnet UTXOs, and
            seal local browser keys.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Active storefronts</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-accent-hi)]">
              {shops.length}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Vault KDF</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-ink)]">PBKDF2 600k</p>
          </div>
        </div>
      </div>

      <div className="audit-work-grid audit-work-grid--even !mt-0">
        {/* Create Storefront */}
        <section className="dusk-panel space-y-5">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Launch a storefront</h2>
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
                  name="shopName"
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
                  name="category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="kassa-input mt-2"
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor="shop-payout" className="text-sm font-medium text-[var(--color-ink-2)]">
                  Parano1d payout address (o1…)
                </label>
                <span
                  className={`font-mono text-xs ${
                    payoutValid ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
                  }`}
                >
                  {payoutValid ? 'Valid bech32m' : 'Invalid o1…'}
                </span>
              </div>
              <input
                id="shop-payout"
                name="payoutAddress"
                type="text"
                required
                value={payoutAddress}
                onChange={(e) => setPayoutAddress(e.target.value)}
                className="kassa-input mt-2 font-mono text-xs"
              />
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
                  name="city"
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
                  Default Pruv ABI 3 escrow
                </label>
                <select
                  id="shop-escrow"
                  name="escrowTemplate"
                  value={escrowTemplate}
                  onChange={(e) => setEscrowTemplate(e.target.value)}
                  className="kassa-input mt-2"
                >
                  <option value="kassa_escrow">KassaBuyerEscrow (Delivery + Refund)</option>
                  <option value="kassa_pass">KassaPrepaidPass (Capped Visits)</option>
                  <option value="kassa_milestone">KassaMilestoneEscrow (Staged Release)</option>
                </select>
              </div>
            </div>

            <div className="dusk-subwell space-y-3">
              <p className="text-sm font-medium text-[var(--color-ink)]">First catalog item</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_132px]">
                <input
                  aria-label="Product name"
                  name="productName"
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Product name"
                  className="kassa-input"
                />
                <input
                  aria-label="Price in NOID"
                  name="productPrice"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  value={productPrice}
                  onChange={(e) => setProductPrice(e.target.value)}
                  placeholder="NOID"
                  className="kassa-input font-mono-fig"
                />
              </div>
              <input
                aria-label="Item description"
                name="productDesc"
                type="text"
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                placeholder="Short item description"
                className="kassa-input text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={creating || !payoutValid || shopName.trim().length < 2}
              className="btn btn--primary w-full"
            >
              {creating ? 'Publishing storefront…' : 'Create storefront and Counter QR Till'}
            </button>

            {createMsg ? <div className="dusk-alert-success">{createMsg}</div> : null}
            {createErr ? <div className="dusk-alert-error">{createErr}</div> : null}
          </form>
        </section>

        {/* Local Browser Vault */}
        <section className="dusk-panel space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
            <h2>Local browser vault</h2>
            <span className="font-mono text-xs text-[var(--color-accent-hi)]">
              parano1d-web3/master-secret-v1
            </span>
          </div>

          <p className="text-sm text-[var(--color-muted)]">
            Matches the Parano1d browser wallet encryption schema using WebCrypto PBKDF2-SHA256
            (600,000 iterations) and AES-256-GCM inside localStorage. Your 32-byte master secret
            never leaves this browser.
          </p>

          {vaultEnv ? (
            <div className="space-y-4">
              <div className="dusk-subwell space-y-2 text-sm">
                <p className="font-medium text-[var(--color-ink)]">
                  Encrypted vault sealed in this browser.
                </p>
                <p className="font-mono text-xs text-[var(--color-ink-2)] break-all">
                  Preview o1 commitment: {vaultEnv.previewAddress}
                </p>
                <p className="font-mono-fig text-xs text-[var(--color-muted)]">
                  PBKDF2 iterations: {vaultEnv.iterations.toLocaleString()}
                </p>
              </div>

              {unlockedSecret ? (
                <div className="dusk-code space-y-3">
                  <p className="text-[var(--color-muted)]">
                    Master secret (64 hex characters, keep offline):
                  </p>
                  <p className="break-all select-all">{unlockedSecret}</p>
                  <button
                    type="button"
                    onClick={() => setUnlockedSecret('')}
                    className="btn btn--quiet"
                  >
                    Lock in memory
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="unlock-passphrase" className="visually-hidden">
                    Vault passphrase
                  </label>
                  <input
                    id="unlock-passphrase"
                    name="passphrase"
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Enter vault passphrase to unlock"
                    className="kassa-input"
                  />
                  <button
                    type="button"
                    onClick={handleUnlockLocalVault}
                    disabled={vaultBusy || passphrase.length < 8}
                    className="btn btn--secondary w-full"
                  >
                    {vaultBusy ? 'Deriving AES-256-GCM key…' : 'Unlock local vault'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleClearLocalVault}
                className="btn btn--quiet text-[var(--color-error)]"
              >
                Wipe local browser vault
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="new-passphrase"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Set vault passphrase (minimum 8 characters)
                </label>
                <input
                  id="new-passphrase"
                  name="newPassphrase"
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Choose a strong local passphrase"
                  className="kassa-input mt-2"
                />
              </div>
              <button
                type="button"
                onClick={handleCreateLocalVault}
                disabled={vaultBusy || passphrase.length < 8}
                className="btn btn--secondary w-full"
              >
                {vaultBusy
                  ? 'Running 600,000 PBKDF2 rounds…'
                  : 'Generate and seal local master secret'}
              </button>
            </div>
          )}

          {vaultMsg ? <div className="dusk-alert-success">{vaultMsg}</div> : null}
          {vaultErr ? <div className="dusk-alert-error">{vaultErr}</div> : null}
        </section>
      </div>

      {/* Live Parano1d Mainnet Address & UTXO Inspector */}
      <section className="dusk-panel space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2>Mainnet UTXO slot ledger.</h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Direct NoidExplorer lookup preserving lossless 64-bit{' '}
              <code className="font-mono text-xs">creation_id</code> tuples for ABI 3 contract
              calls.
            </p>
          </div>
          <div className="flex w-full gap-2 lg:w-auto lg:min-w-[460px]">
            <label htmlFor="utxo-lookup" className="visually-hidden">
              Parano1d address to inspect
            </label>
            <input
              id="utxo-lookup"
              name="lookupAddress"
              type="text"
              value={lookupAddr}
              onChange={(e) => setLookupAddr(e.target.value)}
              placeholder="Enter any o1… Parano1d address"
              className="kassa-input font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => inspectAddress()}
              disabled={lookupLoading}
              className="btn btn--secondary shrink-0"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${lookupLoading ? 'animate-spin keep-motion' : ''}`}
              />
              Inspect
            </button>
          </div>
        </div>

        {lookupErr ? <div className="dusk-alert-error">{lookupErr}</div> : null}

        {snapshot ? (
          <div className="space-y-6">
            <div className="dusk-subwell flex flex-wrap items-baseline justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-[var(--color-muted)]">
                  Live confirmed balance
                </p>
                <p className="font-mono-fig mt-1 text-3xl text-[var(--color-ink)]">
                  {snapshot.balanceNoid}{' '}
                  <span className="font-sans text-sm font-medium text-[var(--color-accent-hi)]">
                    NOID
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs font-medium text-[var(--color-muted)]">Live UTXO slots</p>
                <p className="font-mono-fig mt-1 text-2xl text-[var(--color-ink)]">
                  {snapshot.utxoCount}
                </p>
              </div>
            </div>

            {snapshot.utxos.length > 0 ? (
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th scope="col">Slot index</th>
                    <th scope="col">Creation ID (exact u64)</th>
                    <th scope="col">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.utxos.slice(0, 8).map((u) => (
                    <tr key={`${u.slotIndex}-${u.creationId}`}>
                      <td
                        data-label="Slot index"
                        className="font-mono-fig text-sm text-[var(--color-ink)]"
                      >
                        {u.slotIndex}
                      </td>
                      <td
                        data-label="Creation ID (exact u64)"
                        className="font-mono-fig text-sm text-[var(--color-ink-2)]"
                      >
                        {u.creationId}
                      </td>
                      <td
                        data-label="Value"
                        className="font-mono-fig text-sm text-[var(--color-accent-hi)]"
                      >
                        {u.valueNoid} NOID
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-[var(--color-muted)]">
                No live UTXOs on this address yet.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Active Storefronts List */}
      <section className="space-y-6">
        <h2>Live storefronts ({shops.length}).</h2>

        <table className="ledger-table">
          <thead>
            <tr>
              <th scope="col">Storefront</th>
              <th scope="col">Payout address</th>
              <th scope="col">Starting price</th>
              <th scope="col">Open</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.slug}>
                <td data-label="Storefront">
                  <p className="font-editorial text-lg text-[var(--color-ink)]">{s.name}</p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {s.products.length} {s.products.length === 1 ? 'item' : 'items'}
                  </p>
                </td>
                <td data-label="Payout address">
                  <span className="font-mono text-xs text-[var(--color-ink-2)] break-all">
                    {s.payoutAddress}
                  </span>
                </td>
                <td
                  data-label="Starting price"
                  className="font-mono-fig text-sm text-[var(--color-ink)] whitespace-nowrap"
                >
                  {s.products[0]
                    ? `${formatCleanNumber(s.products[0].price)} ${s.products[0].asset}`
                    : '0 NOID'}
                </td>
                <td data-label="Open" className="whitespace-nowrap">
                  <div className="flex flex-wrap gap-3 text-sm font-medium">
                    <Link href={`/store/${s.slug}`} className="text-[var(--color-accent-hi)]">
                      Storefront
                    </Link>
                    <Link href={`/till/${s.slug}`} className="text-[var(--color-accent-2)]">
                      Counter QR Till
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
