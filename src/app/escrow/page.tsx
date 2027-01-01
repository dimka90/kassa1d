import { EscrowStudioClient } from '@/components/escrow-studio-client';
import { fetchParano1dStats } from '@/lib/parano1d-client';
import { compileAndVerifyPruvContract, PRUV_TEMPLATES } from '@/lib/pruv-contracts';

export const dynamic = 'force-dynamic';

export default async function EscrowStudioPage() {
  const defaultTemplate = PRUV_TEMPLATES[0];
  const defaultParams: Record<string, string> = {};
  for (const p of defaultTemplate.params) {
    defaultParams[p.key] = p.defaultValue;
  }

  const [initialResult, stats] = await Promise.all([
    compileAndVerifyPruvContract(defaultTemplate.id, defaultParams).catch(() => null),
    fetchParano1dStats().catch(() => null),
  ]);

  return (
    <EscrowStudioClient
      initialTemplates={PRUV_TEMPLATES}
      initialResult={initialResult}
      initialTipHeight={stats?.height ?? 0}
    />
  );
}
