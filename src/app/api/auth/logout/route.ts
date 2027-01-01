import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/privy-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  clearSessionCookie(res, req);
  return res;
}
