import { NextRequest, NextResponse } from 'next/server';
import { createCrossChainToNoidQuote } from '@/lib/multichain-39';
import { checkApiRateLimit } from '@/lib/rate-limit';
import {
  advanceSettlementByDepositAddress,
  registerSettlementJob,
} from '@/lib/settlement-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const depositAddress = req.nextUrl.searchParams.get('depositAddress')?.trim() || '';
  if (!depositAddress) {
    return NextResponse.json({ ok: false, error: 'depositAddress is required.' }, { status: 400 });
  }
  try {
    const status = await advanceSettlementByDepositAddress(depositAddress);
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Status check failed.' },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'multichain-quote', 30, 60_000)) {
    return NextResponse.json({ ok: false, error: 'Too many quote requests.' }, { status: 429 });
  }
  try {
    const body = (await req.json()) as {
      originAssetId?: string;
      amountIn?: number | string;
      destinationParano1dAddress?: string;
      originRefundAddress?: string;
      dry?: boolean;
    };

    const quote = await createCrossChainToNoidQuote({
      originAssetId: String(body.originAssetId || '').trim(),
      amountIn: typeof body.amountIn === 'string' ? body.amountIn.trim() : Number(body.amountIn),
      destinationParano1dAddress: String(body.destinationParano1dAddress || '').trim(),
      originRefundAddress: body.originRefundAddress ? String(body.originRefundAddress) : undefined,
      dry: Boolean(body.dry),
    });

    if (!body.dry && quote.depositAddress) {
      await registerSettlementJob(quote);
    }

    return NextResponse.json({ ok: true, quote });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Quote failed.' },
      { status: 400 }
    );
  }
}
