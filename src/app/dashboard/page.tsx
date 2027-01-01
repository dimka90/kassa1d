'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Store,
  Trash2,
  Unlock,
} from 'lucide-react';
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
    inspectAddress(SAMPLE_LIVE_ADDR);
    setVaultEnv(loadStoredVaultEnvelope());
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
        'Encrypted locally with PBKDF2-SHA256 (600,000 iterations) + AES-256-GCM. Back up your 64-char hex secret safely.'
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
    <div className="kassa-container py-10 space-y-10">
      <div className="max-w-3xl">
        <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
          Merchant Studio &amp; Local Vault
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
          Launch a Parano1d storefront with Counter QR Till, inspect live Mainnet UTXO slots with
          exact 64-bit <code className="font-mono">creation_id</code> tracking, and manage your
          encrypted browser vault locally.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create Storefront */}
        <section className="kassa-card p-6">
          <h2 className="text-base font-bold text-[var(--color-ink)]">Launch a new storefront</h2>
          <form onSubmit={handleCreateShop} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  Storefront name
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Plateau Roasters"
                  className="kassa-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  Category
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="kassa-input mt-1"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  Parano1d payout address (o1...)
                </label>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    payoutValid ? 'text-[var(--color-accent)]' : 'text-[var(--color-error)]'
                  }`}
                >
                  {payoutValid ? 'Valid bech32m' : 'Invalid o1...'}
                </span>
              </div>
              <input
                type="text"
                required
                value={payoutAddress}
                onChange={(e) => setPayoutAddress(e.target.value)}
                className="kassa-input mt-1 font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  City / Shipping region
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="kassa-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  Default Pruv ABI 3 Escrow
                </label>
                <select
                  value={escrowTemplate}
                  onChange={(e) => setEscrowTemplate(e.target.value)}
                  className="kassa-input mt-1"
                >
                  <option value="kassa_escrow">KassaBuyerEscrow (Delivery + Refund)</option>
                  <option value="kassa_pass">KassaPrepaidPass (Capped Visits)</option>
                  <option value="kassa_milestone">KassaMilestoneEscrow (Staged Release)</option>
                </select>
              </div>
            </div>

            <div className="rounded border border-[var(--color-rule)] bg-[var(--color-paper-hi)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--color-ink)]">First catalog item</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Product name"
                  className="kassa-input"
                />
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={productPrice}
                  onChange={(e) => setProductPrice(e.target.value)}
                  placeholder="NOID"
                  className="kassa-input fig font-mono"
                />
              </div>
              <input
                type="text"
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                placeholder="Short item description"
                className="kassa-input text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={creating || !payoutValid || shopName.trim().length < 2}
              className="kassa-btn-primary w-full"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Publishing storefront...' : 'Create Storefront & Counter QR Till'}
            </button>

            {createMsg ? (
              <p className="rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-3 text-xs font-medium text-[var(--color-accent)]">
                {createMsg}
              </p>
            ) : null}
            {createErr ? (
              <p className="rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                {createErr}
              </p>
            ) : null}
          </form>
        </section>

        {/* Local Browser Vault */}
        <section className="kassa-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--color-ink)]">
                Local Browser Vault
              </h2>
              <span className="font-mono text-[11px] text-[var(--color-accent)]">
                parano1d-web3/master-secret-v1
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
              Matches the official Parano1d browser wallet encryption format: WebCrypto
              PBKDF2-SHA256 (600,000 iterations) + AES-256-GCM inside localStorage. Your 32-byte
              master secret never touches any server.
            </p>

            {vaultEnv ? (
              <div className="mt-5 space-y-4">
                <div className="rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-4 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--color-accent)]">
                    <Lock className="h-3.5 w-3.5" />
                    Encrypted vault sealed in this browser
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-[var(--color-ink)] break-all">
                    Preview o1 commitment: {vaultEnv.previewAddress}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--color-muted)]">
                    PBKDF2 iterations: {vaultEnv.iterations.toLocaleString()}
                  </p>
                </div>

                {unlockedSecret ? (
                  <div className="rounded border border-[var(--color-ink)] bg-[var(--color-ink)] p-4 font-mono text-xs text-[var(--color-paper)]">
                    <p className="text-[#84e1b1]">Master secret (64 hex chars, keep offline):</p>
                    <p className="mt-1.5 break-all select-all">{unlockedSecret}</p>
                    <button
                      type="button"
                      onClick={() => setUnlockedSecret('')}
                      className="mt-3 rounded border border-white/25 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                    >
                      Lock in memory
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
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
                      className="kassa-btn-primary w-full"
                    >
                      <Unlock className="h-4 w-4" />
                      {vaultBusy ? 'Deriving AES-256-GCM key...' : 'Unlock Local Vault'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleClearLocalVault}
                  className="kassa-btn-secondary !min-h-9 !text-xs text-[var(--color-error)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Wipe local browser vault
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                  Set vault passphrase (minimum 8 characters)
                </label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Choose a strong local passphrase"
                  className="kassa-input"
                />
                <button
                  type="button"
                  onClick={handleCreateLocalVault}
                  disabled={vaultBusy || passphrase.length < 8}
                  className="kassa-btn-accent w-full"
                >
                  <KeyRound className="h-4 w-4" />
                  {vaultBusy
                    ? 'Running 600,000 PBKDF2 rounds...'
                    : 'Generate & Seal Local Master Secret'}
                </button>
              </div>
            )}

            {vaultMsg ? (
              <p className="mt-4 rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-3 text-xs text-[var(--color-accent)]">
                {vaultMsg}
              </p>
            ) : null}
            {vaultErr ? (
              <p className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                {vaultErr}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      {/* Live Parano1d Mainnet Address & UTXO Inspector */}
      <section className="kassa-card p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--color-ink)]">
              Live Parano1d Mainnet Balance &amp; UTXO Slot Ledger
            </h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Direct NoidExplorer State lookup preserving lossless 64-bit{' '}
              <code className="font-mono">creation_id</code> tuples for ABI 3 contract calls.
            </p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto sm:min-w-[440px]">
            <input
              type="text"
              value={lookupAddr}
              onChange={(e) => setLookupAddr(e.target.value)}
              placeholder="Enter any o1... Parano1d address"
              className="kassa-input font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => inspectAddress()}
              disabled={lookupLoading}
              className="kassa-btn-primary shrink-0 !px-4"
            >
              <RefreshCw className={`h-4 w-4 ${lookupLoading ? 'animate-spin' : ''}`} />
              Inspect
            </button>
          </div>
        </div>

        {lookupErr ? (
          <p className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
            {lookupErr}
          </p>
        ) : null}

        {snapshot ? (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-[var(--color-rule)] bg-[var(--color-paper-hi)] p-4">
              <div>
                <p className="text-xs text-[var(--color-muted)]">Live confirmed balance</p>
                <p className="fig mt-0.5 font-editorial text-3xl font-bold text-[var(--color-ink)]">
                  {snapshot.balanceNoid}{' '}
                  <span className="font-mono text-sm text-[var(--color-accent)]">NOID</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--color-muted)]">Live UTXO slots</p>
                <p className="fig mt-0.5 font-mono text-lg font-bold text-[var(--color-ink)]">
                  {snapshot.utxoCount}
                </p>
              </div>
            </div>

            {snapshot.utxos.length > 0 ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-rule)] text-[var(--color-muted)]">
                      <th className="py-2 pr-4 font-semibold">slot_index</th>
                      <th className="py-2 pr-4 font-semibold">creation_id (exact u64)</th>
                      <th className="py-2 text-right font-semibold">value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.utxos.slice(0, 8).map((u) => (
                      <tr
                        key={`${u.slotIndex}-${u.creationId}`}
                        className="border-b border-[var(--color-rule)]/60"
                      >
                        <td className="fig py-2 pr-4 text-[var(--color-ink)]">{u.slotIndex}</td>
                        <td className="fig py-2 pr-4 text-[var(--color-ink-2)]">{u.creationId}</td>
                        <td className="fig py-2 text-right font-semibold text-[var(--color-accent)]">
                          {u.valueNoid} NOID
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--color-muted)]">
                No live UTXOs on this address yet.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Active Storefronts List */}
      <section>
        <h2 className="font-editorial text-2xl font-bold text-[var(--color-ink)]">
          Your live storefronts ({shops.length})
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {shops.map((s) => (
            <div key={s.slug} className="kassa-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[var(--color-ink)]">{s.name}</h3>
                  <span className="kassa-seal">
                    <CheckCircle2 className="h-3 w-3" />
                    {s.products.length} {s.products.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-[var(--color-muted)] break-all">
                  {s.payoutAddress}
                </p>
                <p className="mt-2 text-xs text-[var(--color-ink-2)]">
                  Items starting from{' '}
                  {s.products[0]
                    ? `${formatCleanNumber(s.products[0].price)} ${s.products[0].asset}`
                    : '0 NOID'}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/store/${s.slug}`}
                  className="kassa-btn-primary !min-h-9 !px-3.5 !text-xs no-underline"
                >
                  <Store className="h-3.5 w-3.5" />
                  Storefront
                </Link>
                <Link
                  href={`/till/${s.slug}`}
                  className="kassa-btn-secondary !min-h-9 !px-3.5 !text-xs no-underline"
                >
                  <QrCode className="h-3.5 w-3.5" />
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
