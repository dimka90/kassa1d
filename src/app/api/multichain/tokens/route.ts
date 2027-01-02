import { NextResponse } from 'next/server';
import {
  curatePaymentTokens,
  fetchLiveOneClickTokens,
  summarizeChains,
} from '@/lib/multichain-39';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rawTokens = await fetchLiveOneClickTokens();
    const tokens = curatePaymentTokens(rawTokens);
    const chains = summarizeChains(tokens);
    return NextResponse.json({
      ok: true,
      chainCount: chains.length,
      tokenCount: tokens.length,
      chains,
      tokens,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load 1Click tokens.' },
      { status: 502 }
    );
  }
}
