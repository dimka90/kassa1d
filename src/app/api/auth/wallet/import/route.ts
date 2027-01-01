import { NextRequest, NextResponse } from 'next/server';
import {
  deriveParano1dAddressFromMasterSecret,
  parseMasterSecretHex,
} from '@/lib/parano1d-poseidon2b';
import { sealMasterSecretForUser, verifyPrivyRequest } from '@/lib/privy-auth';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { mutateKitDb } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'wallet-import', 10, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many wallet import attempts. Wait a minute.' },
      { status: 429 }
    );
  }

  const session = await verifyPrivyRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      masterSecretHex?: string;
      email?: string;
    };
    const secretBytes = parseMasterSecretHex(String(body.masterSecretHex || ''));
    const walletAddress = deriveParano1dAddressFromMasterSecret(secretBytes, 0);
    const sealedMasterSecret = sealMasterSecretForUser(secretBytes, session.userId);
    secretBytes.fill(0);

    const updated = await mutateKitDb((db) => {
      const now = new Date().toISOString();
      const prev = db.users[session.userId];
      const next = {
        userId: session.userId,
        email: prev?.email || (typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined),
        walletAddress,
        walletSource: 'imported' as const,
        sealedMasterSecret,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
      };
      db.users[session.userId] = next;
      return next;
    });

    return NextResponse.json(
      {
        ok: true,
        account: {
          userId: updated.userId,
          email: updated.email || null,
          walletAddress: updated.walletAddress,
          walletSource: updated.walletSource,
          createdAt: updated.createdAt,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Enter a valid 64-character Parano1d master secret.',
      },
      { status: 400 }
    );
  }
}
