'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Copy,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  QrCode,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { compressProductImage } from '@/lib/image-upload';
import { formatCleanNumber, shortParano1dAddress } from '@/lib/parano1d-bech32';

interface ShopProduct {
  id: string;
  name: string;
  price: number;
  asset: string;
  description?: string;
  escrowTemplate?: string;
  imageUrl?: string;
}

interface ShopItem {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  escrowEnabled: boolean;
  defaultEscrowTemplate?: string;
  products: ShopProduct[];
  createdAt?: string;
}

const PROTECTION_OPTIONS = [
  { id: 'kassa_escrow', label: 'Delivery escrow' },
  { id: 'kassa_pass', label: 'Prepaid pass' },
  { id: 'kassa_milestone', label: 'Milestone' },
] as const;

function ProductImageDropzone({
  preview,
  busy,
  onSelectFile,
  onClear,
  inputId,
}: {
  preview: string | null;
  busy: boolean;
  onSelectFile: (file: File) => void;
  onClear: () => void;
  inputId: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium text-[var(--color-ink-2)]">
          Product photo
        </label>
        {preview ? (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
          >
            Remove
          </button>
        ) : (
          <span className="text-xs text-[var(--color-muted)]">Optional · JPG, PNG, WebP</span>
        )}
      </div>

      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onSelectFile(f);
          e.target.value = '';
        }}
      />

      {preview ? (
        <div className="relative mt-2 w-full max-w-[260px] overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)]">
          <div className="aspect-[4/3] w-full">
            <img src={preview} alt="Product preview" className="h-full w-full object-cover" />
          </div>
          <label
            htmlFor={inputId}
            className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-light)] px-3 py-1 text-xs font-semibold text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper)]"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Change photo
          </label>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) onSelectFile(f);
          }}
          className="mt-2 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper)] px-4 py-5 text-center transition-colors cursor-pointer hover:border-[var(--color-ink)] hover:bg-[var(--color-light)]"
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-[var(--color-muted)]" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-5 w-5 text-[var(--color-muted)]" aria-hidden="true" />
          )}
          <span className="text-xs font-semibold text-[var(--color-ink)]">
            {busy ? 'Optimizing photo…' : 'Click or drop product image'}
          </span>
          <span className="text-xs text-[var(--color-muted)]">
            Auto-cropped cleanly to 4:3
          </span>
        </label>
      )}
    </div>
  );
}

function ShopsWorkspace() {
  const { account, getAccessToken } = useKassaAuth();
  const walletAddress = account?.walletAddress || '';

  const [myShops, setMyShops] = useState<ShopItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [shopsLoading, setShopsLoading] = useState(true);
  const [copiedShopSlug, setCopiedShopSlug] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState('');

  // Create Storefront modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [escrowTemplate, setEscrowTemplate] = useState<string>('kassa_escrow');
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productDesc, setProductDesc] = useState('');
  const [productImage, setProductImage] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState('');

  // Add Product to existing shop modal state
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdImage, setNewProdImage] = useState<string | null>(null);
  const [newProdImgBusy, setNewProdImgBusy] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [addProdErr, setAddProdErr] = useState('');
  const [removingId, setRemovingId] = useState<string | null>(null);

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
        setSelectedSlug((prev) => {
          if (prev && data.shops.some((s: ShopItem) => s.slug === prev)) return prev;
          return data.shops[0]?.slug || '';
        });
      }
    } finally {
      setShopsLoading(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (!walletAddress) return;
    void refreshMyShops();
  }, [walletAddress, refreshMyShops]);

  const activeShop = myShops.find((s) => s.slug === selectedSlug) || myShops[0] || null;

  async function handleCompressImage(
    file: File,
    setBusy: (v: boolean) => void,
    setPreview: (v: string | null) => void,
    setErr: (v: string) => void
  ) {
    setBusy(true);
    setErr('');
    try {
      const dataUrl = await compressProductImage(file);
      setPreview(dataUrl);
    } catch (err) {
      setErr(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateErr('');
    try {
      const token = await getAccessToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const products =
        productName.trim() && Number(productPrice) > 0
          ? [
              {
                name: productName.trim(),
                price: Number(productPrice),
                asset: 'NOID',
                description:
                  productDesc.trim() || 'Protected checkout with verifiable Parano1d receipt.',
                escrowTemplate,
                ...(productImage ? { imageUrl: productImage } : {}),
              },
            ]
          : [];

      const res = await fetch('/api/shops', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          name: shopName.trim(),
          category: category.trim() || 'Commerce',
          city: city.trim() || 'Global',
          escrowEnabled: true,
          defaultEscrowTemplate: escrowTemplate,
          products,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create storefront.');

      setShopName('');
      setCategory('');
      setCity('');
      setProductName('');
      setProductPrice('');
      setProductDesc('');
      setProductImage(null);
      setCreateOpen(false);
      setSelectedSlug(data.shop.slug);
      setBannerMsg(`"${data.shop.name}" is live and linked to your wallet.`);
      await refreshMyShops();
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Could not create storefront.');
    } finally {
      setCreating(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShop) return;
    setSavingProduct(true);
    setAddProdErr('');
    try {
      const token = await getAccessToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/shops', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          slug: activeShop.slug,
          action: 'add-product',
          product: {
            name: newProdName.trim(),
            price: Number(newProdPrice),
            asset: 'NOID',
            description:
              newProdDesc.trim() || 'Protected checkout with verifiable Parano1d receipt.',
            escrowTemplate: activeShop.defaultEscrowTemplate || 'kassa_escrow',
            ...(newProdImage ? { imageUrl: newProdImage } : {}),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not add product.');

      setNewProdName('');
      setNewProdPrice('');
      setNewProdDesc('');
      setNewProdImage(null);
      setAddProductOpen(false);
      setBannerMsg(`Added "${newProdName.trim()}" to ${activeShop.name}.`);
      await refreshMyShops();
    } catch (err) {
      setAddProdErr(err instanceof Error ? err.message : 'Could not add product.');
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleRemoveProduct(productId: string) {
    if (!activeShop) return;
    setRemovingId(productId);
    try {
      const token = await getAccessToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/shops', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          slug: activeShop.slug,
          action: 'remove-product',
          productId,
        }),
      });
      if (res.ok) await refreshMyShops();
    } finally {
      setRemovingId(null);
    }
  }

  function copyStoreLink(slug: string) {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(`${window.location.origin}/store/${slug}`);
    setCopiedShopSlug(slug);
    setTimeout(() => setCopiedShopSlug(null), 1800);
  }

  return (
    <div className="mx-auto max-w-[820px] px-5 py-7 sm:px-8 sm:py-9">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
              My Shops
            </h1>
            <p className="mt-1 text-xs text-[var(--color-muted)] sm:text-sm">
              Payments settle straight to {shortParano1dAddress(walletAddress, 5)}.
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

        {shopsLoading ? (
          <section className="dash-card p-6">
            <p className="text-sm text-[var(--color-muted)]">Loading storefronts…</p>
          </section>
        ) : myShops.length === 0 ? (
          <section className="dash-card p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)]">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    No storefronts yet
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    Launch your first store with product photos, or preview Kola Studio.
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
                  Create store
                </button>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Shop Selector Tabs (when merchant owns multiple stores) */}
            {myShops.length > 1 ? (
              <div className="overflow-x-auto pb-0.5">
                <div className="kassa-groove" role="tablist" aria-label="Your storefronts">
                  {myShops.map((shop) => (
                    <button
                      key={shop.slug}
                      type="button"
                      role="tab"
                      aria-selected={activeShop?.slug === shop.slug}
                      onClick={() => setSelectedSlug(shop.slug)}
                      className="kassa-groove-item"
                    >
                      {shop.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Selected Storefront + Product Catalog */}
            {activeShop ? (
              <section className="dash-card">
                <div className="flex flex-wrap items-center justify-between gap-4 p-6">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-paper-2)] text-[var(--color-ink)]">
                      <Store className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate !text-lg font-semibold text-[var(--color-ink)]">
                        {activeShop.name}
                      </h2>
                      <p className="truncate text-xs text-[var(--color-muted)]">
                        {activeShop.category} · {activeShop.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/till/${activeShop.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] no-underline hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      QR till
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyStoreLink(activeShop.slug)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                    >
                      {copiedShopSlug === activeShop.slug ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy link
                        </>
                      )}
                    </button>
                    <Link
                      href={`/store/${activeShop.slug}`}
                      className="inline-flex items-center gap-0.5 pl-1 text-xs font-semibold text-[var(--color-ink)] no-underline hover:underline"
                    >
                      Open store
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {/* Product Catalog Section */}
                <div className="border-t border-[var(--color-rule)] p-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-[var(--color-ink)]">
                      Products ({activeShop.products.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddProdErr('');
                        setAddProductOpen(true);
                      }}
                      className="btn btn--quiet"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add product
                    </button>
                  </div>

                  {activeShop.products.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper)] p-6 text-center">
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        No products listed yet
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted)]">
                        Upload your first item with a photo and NOID price.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {activeShop.products.map((item) => (
                        <div
                          key={item.id}
                          className="overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)]"
                        >
                          {item.imageUrl ? (
                            <div className="aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="flex aspect-[4/3] w-full items-center justify-center border-b border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-muted)]">
                              <Package className="h-7 w-7 opacity-40" aria-hidden="true" />
                            </div>
                          )}

                          <div className="flex items-start justify-between gap-3 p-4">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                                {item.name}
                              </p>
                              <p className="mt-0.5 text-xs font-semibold tabular-nums text-[var(--color-ink-2)]">
                                {formatCleanNumber(item.price, 2)} {item.asset}
                              </p>
                              {item.description ? (
                                <p className="mt-1 line-clamp-2 text-xs text-[var(--color-muted)]">
                                  {item.description}
                                </p>
                              ) : null}
                            </div>

                            <button
                              type="button"
                              disabled={removingId === item.id}
                              onClick={() => void handleRemoveProduct(item.id)}
                              aria-label={`Remove ${item.name}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)] cursor-pointer hover:bg-[var(--color-paper-2)] hover:text-[var(--color-error)]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>

      {/* Create New Storefront Modal */}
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
                <h2 className="!text-xl font-semibold">New storefront</h2>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Set up your store and upload your first product.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateShop} className="space-y-4">
              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-xs font-medium text-[var(--color-ink-2)]"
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
                  className="app-input mt-1.5"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="shop-category"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Category
                  </label>
                  <input
                    id="shop-category"
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Coffee, Merch, Digital"
                    className="app-input mt-1.5"
                  />
                </div>
                <div>
                  <label
                    htmlFor="shop-city"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Location
                  </label>
                  <input
                    id="shop-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Lagos, Remote"
                    className="app-input mt-1.5"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--color-ink-2)]">
                  Buyer protection rule
                </p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {PROTECTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEscrowTemplate(opt.id)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        escrowTemplate === opt.id
                          ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]'
                          : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--color-rule)] pt-4">
                <p className="text-xs font-semibold text-[var(--color-ink)]">First product</p>

                <ProductImageDropzone
                  inputId="create-product-photo"
                  preview={productImage}
                  busy={imageBusy}
                  onClear={() => setProductImage(null)}
                  onSelectFile={(f) =>
                    void handleCompressImage(f, setImageBusy, setProductImage, setCreateErr)
                  }
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="product-name"
                      className="block text-xs font-medium text-[var(--color-ink-2)]"
                    >
                      Product name
                    </label>
                    <input
                      id="product-name"
                      type="text"
                      required
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      placeholder="e.g. Ceramic Pour-Over"
                      className="app-input mt-1.5"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="product-price"
                      className="block text-xs font-medium text-[var(--color-ink-2)]"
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
                      placeholder="25"
                      className="app-input mt-1.5 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="product-desc"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Description
                  </label>
                  <textarea
                    id="product-desc"
                    rows={2}
                    value={productDesc}
                    onChange={(e) => setProductDesc(e.target.value)}
                    placeholder="What the buyer gets and how it is delivered."
                    className="app-input mt-1.5 !min-h-[76px]"
                  />
                </div>
              </div>

              {createErr ? <p className="dusk-alert-error">{createErr}</p> : null}

              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-rule)] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="btn btn--quiet"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || imageBusy}
                  className="btn btn--primary"
                >
                  {creating ? 'Publishing…' : 'Create storefront'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add Product Modal (for existing storefront) */}
      {addProductOpen && activeShop ? (
        <div
          className="kassa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add product"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddProductOpen(false);
          }}
        >
          <div className="kassa-modal-panel space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
              <div>
                <h2 className="!text-xl font-semibold">Add product</h2>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Adding to {activeShop.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddProductOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-4">
              <ProductImageDropzone
                inputId="add-product-photo"
                preview={newProdImage}
                busy={newProdImgBusy}
                onClear={() => setNewProdImage(null)}
                onSelectFile={(f) =>
                  void handleCompressImage(f, setNewProdImgBusy, setNewProdImage, setAddProdErr)
                }
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="new-prod-name"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Product name
                  </label>
                  <input
                    id="new-prod-name"
                    type="text"
                    required
                    autoFocus
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="e.g. Roasted Arabica 500g"
                    className="app-input mt-1.5"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-prod-price"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Price (NOID)
                  </label>
                  <input
                    id="new-prod-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="18"
                    className="app-input mt-1.5 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-prod-desc"
                  className="block text-xs font-medium text-[var(--color-ink-2)]"
                >
                  Description
                </label>
                <textarea
                  id="new-prod-desc"
                  rows={2}
                  value={newProdDesc}
                  onChange={(e) => setNewProdDesc(e.target.value)}
                  placeholder="Short details for buyers."
                  className="app-input mt-1.5 !min-h-[76px]"
                />
              </div>

              {addProdErr ? <p className="dusk-alert-error">{addProdErr}</p> : null}

              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-rule)] pt-4">
                <button
                  type="button"
                  onClick={() => setAddProductOpen(false)}
                  className="btn btn--quiet"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || newProdImgBusy}
                  className="btn btn--primary"
                >
                  {savingProduct ? 'Saving…' : 'Save product'}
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
