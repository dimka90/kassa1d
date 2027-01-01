import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  compileAndVerifyPruvContract,
  getPruvTemplate,
  PRUV_TEMPLATES,
  type PruvTemplateId,
} from '@/lib/pruv-contracts';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { mutateKitDb, readKitDb, type TrackedPruvInstance } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const db = readKitDb();
  return NextResponse.json({
    ok: true,
    templates: PRUV_TEMPLATES,
    instances: db.pruvInstances.slice(0, 30),
  });
}

export async function POST(req: NextRequest) {
  if (!checkApiRateLimit(req, 'pruv-compile', 20, 60_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many Pruv compilation requests. Please wait a minute.' },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      templateId?: string;
      params?: Record<string, unknown>;
      saveInstance?: boolean;
      slotIndex?: number;
      creationId?: string;
      openingHex?: string;
    };

    const template = getPruvTemplate(String(body.templateId || ''));
    if (!template) {
      return NextResponse.json(
        { ok: false, error: 'Select a valid Pruv template (kassa_escrow, kassa_pass, or kassa_milestone).' },
        { status: 400 }
      );
    }

    const compiled = await compileAndVerifyPruvContract(
      template.id as PruvTemplateId,
      body.params || {}
    );

    let saved: TrackedPruvInstance | undefined;
    if (body.saveInstance) {
      saved = await mutateKitDb((db) => {
        const entry: TrackedPruvInstance = {
          id: `pruv-${crypto.randomBytes(4).toString('hex')}`,
          templateId: compiled.templateId,
          contractName: compiled.contractName,
          openingHex: typeof body.openingHex === 'string' ? body.openingHex.trim() : undefined,
          slotIndex: Number.isFinite(Number(body.slotIndex)) ? Number(body.slotIndex) : undefined,
          creationId: typeof body.creationId === 'string' ? body.creationId.trim() : undefined,
          buyerAddress: compiled.params.buyer_key || '',
          merchantAddress: compiled.params.merchant_key || '',
          expiryHeight: Number(compiled.params.expiry_height || 0),
          artifactDigest: compiled.artifactDigest,
          verificationMode: compiled.verificationMode,
          createdAt: new Date().toISOString(),
        };
        db.pruvInstances.unshift(entry);
        return entry;
      });
    }

    return NextResponse.json({ ok: true, result: compiled, instance: saved });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Pruv compilation failed.' },
      { status: 400 }
    );
  }
}
