import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  compileAndVerifyPruvContract,
  getPruvTemplate,
  PRUV_TEMPLATES,
  type PruvTemplateId,
} from '@/lib/pruv-contracts';
import { checkApiRateLimit } from '@/lib/rate-limit';
import { decodeNoidObj3Opening } from '@/lib/receipt-verifier';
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
      let validatedOpeningHex: string | undefined;
      if (typeof body.openingHex === 'string' && body.openingHex.trim()) {
        const decodedOpening = decodeNoidObj3Opening(body.openingHex.trim());
        if (!decodedOpening || !decodedOpening.valid) {
          return NextResponse.json(
            { ok: false, error: 'Provided openingHex is not a valid canonical 699-byte NOIDOBJ3 opening.' },
            { status: 400 }
          );
        }
        validatedOpeningHex = body.openingHex.trim().toLowerCase();
      }
      const validatedSlotIndex =
        body.slotIndex !== undefined && Number.isInteger(Number(body.slotIndex)) && Number(body.slotIndex) >= 0
          ? Number(body.slotIndex)
          : undefined;
      const validatedCreationId =
        typeof body.creationId === 'string' && /^(0|[1-9][0-9]*)$/.test(body.creationId.trim())
          ? body.creationId.trim()
          : undefined;

      saved = await mutateKitDb((db) => {
        const entry: TrackedPruvInstance = {
          id: `pruv-${crypto.randomBytes(4).toString('hex')}`,
          templateId: compiled.templateId,
          contractName: compiled.contractName,
          openingHex: validatedOpeningHex,
          slotIndex: validatedSlotIndex,
          creationId: validatedCreationId,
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
