import { NextResponse } from 'next/server';
import {
  fetchNativeAssets,
  fetchNoidUsdPrice,
  fetchParano1dStats,
  isLocalNodeConfigured,
} from '@/lib/parano1d-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [stats, price, nativeAssets] = await Promise.all([
      fetchParano1dStats(),
      fetchNoidUsdPrice(),
      fetchNativeAssets(8).catch(() => []),
    ]);
    return NextResponse.json({
      ok: true,
      stats,
      price,
      nativeAssets,
      localNodeConnected: isLocalNodeConfigured(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Parano1d Mainnet feeds.',
      },
      { status: 502 }
    );
  }
}
