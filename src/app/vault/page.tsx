import { VaultClient } from '@/components/vault-client';
import { lookupParano1dXVault, PARANO1DX_BASE_SEPOLIA } from '@/lib/parano1dx-vault';

export const dynamic = 'force-dynamic';

export default async function VaultPage() {
  const initialVault = await lookupParano1dXVault(
    PARANO1DX_BASE_SEPOLIA.referenceAuthorityHex,
    0
  ).catch(() => null);

  return <VaultClient initialVault={initialVault} />;
}
