import { NextRequest, NextResponse } from 'next/server';
import { fetchAddressSnapshot } from '@/lib/parano1d-client';
import { isValidParano1dAddress } from '@/lib/parano1d-bech32';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get('address')?.trim() || '';
  if (!isValidParano1dAddress(address)) {
    return NextResponse.json(
      { ok: false, error: 'Provide a valid canonical Parano1d o1... bech32m address.' },
      { status: 400 }
    );
  }
  try {
    const snapshot = await fetchAddressSnapshot(address);
    return NextResponse.json({ ok: true, snapshot });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Address lookup failed.' },
      { status: 502 }
    );
  }
}
