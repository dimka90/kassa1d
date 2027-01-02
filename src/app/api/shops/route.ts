import { NextRequest, NextResponse } from 'next/server';
import { getActiveChainAdapter } from '@/lib/chain-adapter';
import { verifyPrivyRequest } from '@/lib/privy-auth';
import { getPruvTemplate, type PruvTemplateId } from '@/lib/pruv-contracts';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { mutateKitDb, readKitDb, type KitProduct, type KitShop } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PRODUCTS_PER_SHOP = 50;
const MAX_IMAGE_DATA_URL_LENGTH = 550_000;

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 500) {
    return trimmed;
  }
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) &&
    trimmed.length <= MAX_IMAGE_DATA_URL_LENGTH
  ) {
    return trimmed;
  }
  return undefined;
}

function sanitizeProducts(raw: unknown, defaultAsset: string): KitProduct[] {
  if (!Array.isArray(raw)) return [];
  const out: KitProduct[] = [];
  for (const item of raw.slice(0, MAX_PRODUCTS_PER_SHOP)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = String(obj.name || '').trim().slice(0, 120);
    const price = Number(obj.price);
    if (!name || !Number.isFinite(price) || price <= 0 || price > 1_000_000) continue;
    const imageUrl = sanitizeImageUrl(obj.imageUrl);
    const tpl =
      typeof obj.escrowTemplate === 'string' && getPruvTemplate(obj.escrowTemplate)
        ? (obj.escrowTemplate as PruvTemplateId)
        : undefined;
    out.push({
      id: String(obj.id || `prod-${Date.now()}-${out.length + 1}`).trim().slice(0, 64),
      name,
      price: Number(price.toFixed(4)),
      asset: String(obj.asset || defaultAsset).trim().slice(0, 16) || defaultAsset,
      description: String(obj.description || '').trim().slice(0, 400),
      ...(tpl ? { escrowTemplate: tpl } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    });
  }
  return out;
}

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')?.trim();
  const mine = req.nextUrl.searchParams.get('mine') === '1';
  const db = readKitDb();

  if (slug) {
    const shop = db.shops.find((s) => s.slug === slug);
    if (!shop) {
      return NextResponse.json({ ok: false, error: 'Shop not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, shop });
  }

  if (mine) {
    const session = await verifyPrivyRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    }
    const mineShops = db.shops.filter((s) => s.ownerUserId === session.userId);
    return NextResponse.json(
      { ok: true, shops: mineShops },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json({ ok: true, shops: db.shops });
}

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'shops-post', 10, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many shop creation requests. Please wait a minute.' },
      { status: 429 }
    );
  }

  const session = await verifyPrivyRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: 'Please sign in before launching a storefront.' },
      { status: 401 }
    );
  }

  const dbSnapshot = readKitDb();
  const userAccount = dbSnapshot.users[session.userId];
  if (!userAccount?.walletAddress) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Your Kassa1d wallet is still initializing. Refresh and try again.',
      },
      { status: 409 }
    );
  }

  try {
    const body = (await req.json()) as Partial<KitShop>;
    const adapter = getActiveChainAdapter();
    const name = String(body.name || '').trim().slice(0, 80);

    // Default automatically to the user's auto-created Parano1d wallet address
    const payoutAddress = userAccount.walletAddress;

    if (name.length < 2) {
      return NextResponse.json({ ok: false, error: 'Shop name is required.' }, { status: 400 });
    }
    if (!adapter.validateAddress(payoutAddress)) {
      return NextResponse.json(
        { ok: false, error: 'Your account wallet address is invalid.' },
        { status: 400 }
      );
    }

    const baseSlug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'shop';

    const products = sanitizeProducts(body.products, adapter.defaultAsset);
    const defaultEscrowTemplate: PruvTemplateId =
      typeof body.defaultEscrowTemplate === 'string' && getPruvTemplate(body.defaultEscrowTemplate)
        ? (body.defaultEscrowTemplate as PruvTemplateId)
        : 'kassa_escrow';

    const created = await mutateKitDb((db) => {
      let slug = baseSlug;
      let i = 2;
      while (db.shops.some((s) => s.slug === slug)) {
        slug = `${baseSlug}-${i++}`;
      }
      const shop: KitShop = {
        slug,
        name,
        category: String(body.category || 'Commerce').trim().slice(0, 48),
        city: String(body.city || 'Global').trim().slice(0, 48),
        payoutAddress,
        ownerUserId: session.userId,
        verified: false,
        escrowEnabled: body.escrowEnabled !== false,
        defaultEscrowTemplate,
        products,
        createdAt: new Date().toISOString(),
      };
      db.shops.unshift(shop);
      return shop;
    });

    return NextResponse.json({ ok: true, shop: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Could not create shop.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (!checkApiRateLimit(req, 'shops-patch', 30, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many catalog updates. Please wait a minute.' },
      { status: 429 }
    );
  }

  const session = await verifyPrivyRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: 'Please sign in to manage your storefront products.' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      slug?: string;
      action?: 'add-product' | 'remove-product';
      product?: Record<string, unknown>;
      productId?: string;
    };
    const slug = String(body.slug || '').trim();
    if (!slug) {
      return NextResponse.json({ ok: false, error: 'Shop slug is required.' }, { status: 400 });
    }

    const adapter = getActiveChainAdapter();

    if (body.action === 'add-product') {
      const sanitized = sanitizeProducts([body.product], adapter.defaultAsset);
      if (sanitized.length === 0) {
        return NextResponse.json(
          { ok: false, error: 'Provide a valid product name and positive NOID price.' },
          { status: 400 }
        );
      }
      const nextProduct = sanitized[0];

      const updated = await mutateKitDb((db) => {
        const shop = db.shops.find((s) => s.slug === slug);
        if (!shop) return { error: 'Storefront not found.', status: 404 as const };
        if (shop.ownerUserId !== session.userId) {
          return { error: 'You can only update your own storefronts.', status: 403 as const };
        }
        if (shop.products.length >= MAX_PRODUCTS_PER_SHOP) {
          return { error: 'Maximum product limit reached for this storefront.', status: 400 as const };
        }
        shop.products.push(nextProduct);
        return { shop };
      });

      if ('error' in updated) {
        return NextResponse.json({ ok: false, error: updated.error }, { status: updated.status });
      }
      return NextResponse.json({ ok: true, shop: updated.shop });
    }

    if (body.action === 'remove-product') {
      const productId = String(body.productId || '').trim();
      if (!productId) {
        return NextResponse.json({ ok: false, error: 'Product ID is required.' }, { status: 400 });
      }

      const updated = await mutateKitDb((db) => {
        const shop = db.shops.find((s) => s.slug === slug);
        if (!shop) return { error: 'Storefront not found.', status: 404 as const };
        if (shop.ownerUserId !== session.userId) {
          return { error: 'You can only update your own storefronts.', status: 403 as const };
        }
        shop.products = shop.products.filter((p) => p.id !== productId);
        return { shop };
      });

      if ('error' in updated) {
        return NextResponse.json({ ok: false, error: updated.error }, { status: updated.status });
      }
      return NextResponse.json({ ok: true, shop: updated.shop });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Could not update storefront.' },
      { status: 500 }
    );
  }
}
