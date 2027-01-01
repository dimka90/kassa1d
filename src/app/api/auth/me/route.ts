import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { DISPOSABLE_EMAIL_ERROR, isDisposableEmail } from '@/lib/abuse-guards';
import { deriveParano1dAddressFromMasterSecret } from '@/lib/parano1d-poseidon2b';
import { sealMasterSecretForUser, setSessionCookie, verifyPrivyRequest } from '@/lib/privy-auth';
import { mutateKitDb, readKitDb, type KitUserAccount } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function publicProfile(account: KitUserAccount) {
  return {
    userId: account.userId,
    email: account.email || null,
    walletAddress: account.walletAddress,
    walletSource: account.walletSource,
    createdAt: account.createdAt,
  };
}

async function provisionOrFetchAccount(req: NextRequest, emailHint?: string) {
  const session = await verifyPrivyRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: 'Please sign in to access your Kassa1d account.' },
      { status: 401 }
    );
  }

  const cleanEmail = emailHint?.trim().toLowerCase() || undefined;
  if (cleanEmail && isDisposableEmail(cleanEmail)) {
    return NextResponse.json({ ok: false, error: DISPOSABLE_EMAIL_ERROR }, { status: 403 });
  }

  const existing = readKitDb().users[session.userId];
  if (existing && (!cleanEmail || existing.email === cleanEmail)) {
    const res = NextResponse.json(
      { ok: true, account: publicProfile(existing), newlyCreated: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    setSessionCookie(res, session.userId, req);
    return res;
  }

  let newlyCreated = false;
  const account = await mutateKitDb((db) => {
    const found = db.users[session.userId];
    if (found) {
      if (cleanEmail && found.email !== cleanEmail) {
        found.email = cleanEmail;
        found.updatedAt = new Date().toISOString();
      }
      return found;
    }

    newlyCreated = true;
    const rawSecret = crypto.randomBytes(32);
    const walletAddress = deriveParano1dAddressFromMasterSecret(new Uint8Array(rawSecret), 0);
    const sealedMasterSecret = sealMasterSecretForUser(new Uint8Array(rawSecret), session.userId);
    rawSecret.fill(0);

    const now = new Date().toISOString();
    const created: KitUserAccount = {
      userId: session.userId,
      email: cleanEmail,
      walletAddress,
      walletSource: 'auto-created',
      sealedMasterSecret,
      createdAt: now,
      updatedAt: now,
    };
    db.users[session.userId] = created;
    return created;
  });

  const res = NextResponse.json(
    { ok: true, account: publicProfile(account), newlyCreated },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  setSessionCookie(res, session.userId, req);
  return res;
}

export async function GET(req: NextRequest) {
  return provisionOrFetchAccount(req);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  return provisionOrFetchAccount(req, typeof body.email === 'string' ? body.email : undefined);
}
