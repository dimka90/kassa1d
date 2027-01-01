import { NextRequest, NextResponse } from 'next/server';
import { unsealMasterSecretForUser, verifyPrivyRequest } from '@/lib/privy-auth';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { readKitDb } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'wallet-export', 10, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many backup requests. Wait a minute and try again.' },
      { status: 429 }
    );
  }

  const session = await verifyPrivyRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  }

  const account = readKitDb().users[session.userId];
  if (!account) {
    return NextResponse.json({ ok: false, error: 'Wallet not provisioned yet.' }, { status: 404 });
  }

  try {
    const raw = unsealMasterSecretForUser(account.sealedMasterSecret, session.userId);
    const masterSecretHex = Buffer.from(raw).toString('hex');
    raw.fill(0);
    return NextResponse.json(
      {
        ok: true,
        walletAddress: account.walletAddress,
        masterSecretHex,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Could not unlock your saved wallet secret.' },
      { status: 500 }
    );
  }
}
