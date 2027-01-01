import { NextRequest, NextResponse } from 'next/server';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { verifyReceiptInput } from '@/lib/receipt-verifier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ABI 3 contract receipts can reach 1,110,624 bytes decoded (~2.22 MB hex). Cap cleanly at 4 MB.
const MAX_BODY_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'verify-receipt', 40, 60_000)) {
    return NextResponse.json({ ok: false, error: 'Too many verification requests.' }, { status: 429 });
  }

  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Receipt payload exceeds 4 MB limit.' },
        { status: 413 }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Receipt payload exceeds 4 MB limit.' },
        { status: 413 }
      );
    }

    let payload = rawText;
    try {
      const parsed = JSON.parse(rawText) as { input?: string };
      if (typeof parsed.input === 'string') {
        payload = parsed.input;
      }
    } catch {
      // Allow raw hex/JSON posted directly
    }

    const result = await verifyReceiptInput(payload);
    return NextResponse.json({ ok: true, verification: result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Verification failed.' },
      { status: 400 }
    );
  }
}
