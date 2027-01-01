import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getActiveChainAdapter } from '@/lib/chain-adapter';
import { formatCleanNumber } from '@/lib/parano1d-bech32';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { buildPortableCommerceReceipt } from '@/lib/receipt-verifier';
import { mutateKitDb, readKitDb, type KitOrder } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim();
  const db = readKitDb();
  if (id) {
    const order = db.orders.find((o) => o.id === id);
    if (!order) {
      return NextResponse.json({ ok: false, error: 'Order not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, order });
  }
  return NextResponse.json({ ok: true, orders: db.orders.slice(0, 50) });
}

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'orders-post', 20, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many order verification requests.' },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      shopSlug?: string;
      item?: string;
      amount?: number;
      asset?: string;
      txHash?: string;
      payer?: string;
      paymentRail?: string;
    };

    const adapter = getActiveChainAdapter();
    const shopSlug = String(body.shopSlug || '').trim();
    const txHash = String(body.txHash || '').trim().toLowerCase().replace(/^0x/, '');
    const amount = Number(body.amount);
    const asset = String(body.asset || adapter.defaultAsset).trim().slice(0, 16);
    const paymentRail = String(body.paymentRail || 'Parano1d Direct NOID').trim().slice(0, 48);

    if (!shopSlug || !txHash) {
      return NextResponse.json(
        { ok: false, error: 'shopSlug and txHash are required.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Valid positive order amount is required.' },
        { status: 400 }
      );
    }

    const dbSnapshot = readKitDb();
    const shop = dbSnapshot.shops.find((s) => s.slug === shopSlug);
    if (!shop) {
      return NextResponse.json({ ok: false, error: 'Shop not found.' }, { status: 404 });
    }

    // Fail-closed live Parano1d Mainnet verification before issuing a receipt
    const verification = await adapter.verifyTransaction({
      txHash,
      expectedRecipient: shop.payoutAddress,
      expectedAmount: amount,
      expectedAsset: asset,
    });

    if (!verification.verified) {
      return NextResponse.json(
        {
          ok: false,
          error:
            verification.reason ||
            'Transaction could not be verified on Parano1d Mainnet for this merchant.',
        },
        { status: 422 }
      );
    }

    const result = await mutateKitDb((db) => {
      const duplicate = db.orders.find(
        (o) =>
          o.txHash.toLowerCase() === txHash.toLowerCase() &&
          o.shopSlug.toLowerCase() === shop.slug.toLowerCase()
      );
      if (duplicate) {
        return { conflict: true as const, existingId: duplicate.id };
      }

      const orderId = `KS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const issuedAt = new Date().toISOString();
      const itemLabel = String(body.item || 'Checkout order').trim().slice(0, 160);
      const cleanAmount = Number(amount.toFixed(4));

      const receipt = buildPortableCommerceReceipt({
        receiptId: `rcpt_${crypto.randomBytes(6).toString('hex')}`,
        orderId,
        shopSlug: shop.slug,
        shopName: shop.name,
        item: itemLabel,
        amountNoid: `${formatCleanNumber(cleanAmount)} ${asset}`,
        merchantAddress: shop.payoutAddress,
        txHash,
        paymentRail,
        issuedAt,
      });

      const order: KitOrder = {
        id: orderId,
        shopSlug: shop.slug,
        item: itemLabel,
        amount: cleanAmount,
        asset,
        txHash,
        payer: verification.payer || body.payer?.trim(),
        paymentRail,
        verifiedOnChain: true,
        receipt,
        createdAt: issuedAt,
      };
      db.orders.unshift(order);
      return { conflict: false as const, order };
    });

    if (result.conflict) {
      return NextResponse.json(
        { ok: false, error: 'This transaction has already been claimed by an order.' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { ok: true, order: result.order, explorerUrl: verification.explorerUrl },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Order creation failed.' },
      { status: 400 }
    );
  }
}
