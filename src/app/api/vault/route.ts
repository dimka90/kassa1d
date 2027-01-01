import { NextRequest, NextResponse } from 'next/server';
import { lookupParano1dXVault, PARANO1DX_BASE_SEPOLIA } from '@/lib/parano1dx-vault';
import { checkApiRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!checkApiRateLimit(req, 'vault-lookup', 30, 60_000)) {
    return NextResponse.json({ ok: false, error: 'Too many vault lookups.' }, { status: 429 });
  }

  const authority =
    req.nextUrl.searchParams.get('authority')?.trim() ||
    PARANO1DX_BASE_SEPOLIA.referenceAuthorityHex;
  const index = Number(req.nextUrl.searchParams.get('index') || 0);

  try {
    const vault = await lookupParano1dXVault(authority, index);
    return NextResponse.json({
      ok: true,
      network: {
        chainId: PARANO1DX_BASE_SEPOLIA.chainId,
        name: PARANO1DX_BASE_SEPOLIA.networkName,
        friAuthorizationTxs: PARANO1DX_BASE_SEPOLIA.friAuthorizationTxs,
        friQueriesTotal: PARANO1DX_BASE_SEPOLIA.friQueriesTotal,
        referenceVaultAddress: PARANO1DX_BASE_SEPOLIA.referenceVaultAddress,
      },
      vault,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Base Sepolia vault lookup failed.' },
      { status: 400 }
    );
  }
}
