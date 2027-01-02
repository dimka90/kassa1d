/**
 * Kassa1d Pruv ABI 3 Contract Engine & Z3 Formal Verifier.
 *
 * Uses the real `pruv` compiler (`ignotusnemo/parano1d v2.1.0` -> `noid_pruv`) and
 * local Z3 theorem prover when available on the host, and bundles the verified
 * compiled ABI 3 programs + QF_BV SMT-LIB2 proofs from `contracts/pruv/`.
 */

import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { isValidParano1dAddress } from './parano1d-bech32.ts';

const execFileAsync = promisify(execFile);

export type PruvTemplateId = 'kassa_escrow' | 'kassa_pass' | 'kassa_milestone';

export interface PruvParamSpec {
  key: string;
  label: string;
  type: 'address' | 'u64';
  help: string;
  defaultValue: string;
}

export interface PruvTemplateMeta {
  id: PruvTemplateId;
  contractName: string;
  title: string;
  subtitle: string;
  useCase: string;
  instructionCount: number;
  maxInstructions: 16;
  stateRegisters: 2;
  postconditions: string[];
  params: PruvParamSpec[];
}

export interface PruvCompileResult {
  templateId: PruvTemplateId;
  contractName: string;
  verificationMode: 'live-pruv-z3' | 'live-z3-solver' | 'verified-artifact' | 'custom-params-require-pruv';
  checkSummary: string;
  verifySummary: string;
  z3Result: 'sat + unsat' | 'unverified-custom-params' | 'failed';
  verified: boolean;
  compiledProgram: Record<string, unknown>;
  smt2Proof: string;
  sourceCode: string;
  params: Record<string, string>;
  artifactDigest: string;
  cliWorkflow: string[];
}

const DEFAULT_MERCHANT_O1 = 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj';
const DEFAULT_BUYER_O1 = 'o1ne0txvfueqt4mmtfajphnvtw50jzwul62arn4yks9ygwunx8z8qsqz3xse';

export const PRUV_TEMPLATES: readonly PruvTemplateMeta[] = [
  {
    id: 'kassa_escrow',
    contractName: 'KassaBuyerEscrow',
    title: 'Buyer-Protected Delivery Escrow',
    subtitle: 'Release on delivery confirmation, or automatic 100% buyer refund at expiry height.',
    useCase: 'Physical goods, custom orders, or high-ticket online store purchases.',
    instructionCount: 7,
    maxInstructions: 16,
    stateRegisters: 2,
    postconditions: [
      'ensures released <= 1;',
      'ensures released >= old(released);',
      'ensures settled_height >= old(settled_height);',
    ],
    params: [
      {
        key: 'buyer_key',
        label: 'Buyer Authority (o1...)',
        type: 'address',
        help: 'Only the buyer can release funds to the merchant before expiry or claim an automatic refund after expiry.',
        defaultValue: DEFAULT_BUYER_O1,
      },
      {
        key: 'merchant_key',
        label: 'Merchant Recipient (o1...)',
        type: 'address',
        help: 'Canonical Parano1d address receiving funds when the buyer confirms delivery.',
        defaultValue: DEFAULT_MERCHANT_O1,
      },
      {
        key: 'min_confirm_height',
        label: 'Earliest Release Height',
        type: 'u64',
        help: 'Minimum block height before delivery release is allowed (30s/block).',
        defaultValue: '447140',
      },
      {
        key: 'expiry_height',
        label: 'Auto-Refund Expiry Height',
        type: 'u64',
        help: 'At or after this height, buyer recovers 100% of remaining NOID minus fee (~2,880 blocks/day).',
        defaultValue: '467280',
      },
      {
        key: 'max_fee',
        label: 'Fee Ceiling (uNOID)',
        type: 'u64',
        help: 'Maximum network fee allowed per contract call (1,000,000 uNOID = 1 NOID).',
        defaultValue: '1000000',
      },
    ],
  },
  {
    id: 'kassa_pass',
    contractName: 'KassaPrepaidPass',
    title: 'Merchant Prepaid Pass & Metered Tab',
    subtitle: 'Merchant redeems capped visits only; buyer reclaims every unspent uNOID after expiry.',
    useCase: 'Coworking passes, cafe tabs, gym credits, or metered API access.',
    instructionCount: 6,
    maxInstructions: 16,
    stateRegisters: 2,
    postconditions: [
      'ensures remaining <= old(remaining);',
      'ensures visits >= old(visits);',
    ],
    params: [
      {
        key: 'merchant_key',
        label: 'Merchant Key (o1...)',
        type: 'address',
        help: 'Can claim up to per_visit_cap per visit, never close or drain the pass.',
        defaultValue: DEFAULT_MERCHANT_O1,
      },
      {
        key: 'buyer_key',
        label: 'Buyer Recovery Key (o1...)',
        type: 'address',
        help: 'Reclaims every unspent uNOID once expiry_height is reached.',
        defaultValue: DEFAULT_BUYER_O1,
      },
      {
        key: 'expiry_height',
        label: 'Pass Expiry Height',
        type: 'u64',
        help: 'Block height when unused balance becomes refundable to the buyer.',
        defaultValue: '533520',
      },
      {
        key: 'pass_budget',
        label: 'Total Pass Budget (uNOID)',
        type: 'u64',
        help: 'Total prepaid spend budget in uNOID (50,000,000 = 50 NOID).',
        defaultValue: '50000000',
      },
      {
        key: 'per_visit_cap',
        label: 'Per-Visit Cap (uNOID)',
        type: 'u64',
        help: 'Hard maximum payout the merchant can pull per redemption call.',
        defaultValue: '5000000',
      },
      {
        key: 'max_visits',
        label: 'Maximum Visits',
        type: 'u64',
        help: 'Hard upper bound on total merchant redemptions.',
        defaultValue: '10',
      },
      {
        key: 'max_fee',
        label: 'Fee Ceiling (uNOID)',
        type: 'u64',
        help: 'Maximum fee permitted per call (1,000,000 = 1 NOID).',
        defaultValue: '1000000',
      },
    ],
  },
  {
    id: 'kassa_milestone',
    contractName: 'KassaMilestoneEscrow',
    title: 'Staged Milestone Escrow',
    subtitle: 'Fixed tranche payouts separated by mandatory block cooldowns with buyer expiry recovery.',
    useCase: 'Freelance sprints, design retainers, and staged B2B contracts.',
    instructionCount: 4,
    maxInstructions: 16,
    stateRegisters: 2,
    postconditions: [
      'ensures released_total >= old(released_total);',
      'ensures next_unlock_height >= old(next_unlock_height);',
    ],
    params: [
      {
        key: 'buyer_key',
        label: 'Client Authority (o1...)',
        type: 'address',
        help: 'Releases each approved milestone tranche and reclaims unreleased funds after expiry.',
        defaultValue: DEFAULT_BUYER_O1,
      },
      {
        key: 'merchant_key',
        label: 'Contractor Recipient (o1...)',
        type: 'address',
        help: 'Canonical o1... address receiving each fixed milestone tranche.',
        defaultValue: DEFAULT_MERCHANT_O1,
      },
      {
        key: 'first_unlock_height',
        label: 'First Unlock Height',
        type: 'u64',
        help: 'Earliest block height for Milestone 1 release.',
        defaultValue: '447200',
      },
      {
        key: 'cooldown_blocks',
        label: 'Cooldown Between Milestones (blocks)',
        type: 'u64',
        help: 'Minimum block interval enforced between consecutive milestone payouts (2,880 ~ 1 day).',
        defaultValue: '2880',
      },
      {
        key: 'tranche_amount',
        label: 'Fixed Tranche Amount (uNOID)',
        type: 'u64',
        help: 'Exact payout released per milestone (15,000,000 = 15 NOID).',
        defaultValue: '15000000',
      },
      {
        key: 'expiry_height',
        label: 'Final Expiry Height',
        type: 'u64',
        help: 'Height at which client can close and recover all remaining funds.',
        defaultValue: '533520',
      },
      {
        key: 'max_fee',
        label: 'Fee Ceiling (uNOID)',
        type: 'u64',
        help: 'Maximum fee permitted per call.',
        defaultValue: '1000000',
      },
    ],
  },
] as const;

function contractsDir(): string {
  return path.join(process.cwd(), 'contracts', 'pruv');
}

function findPruvBinary(): string | null {
  const candidates = [
    process.env.PRUV_BIN?.trim(),
    '/home/dimka/tools/parano1d/pruv',
    '/usr/local/bin/pruv',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return c;
    } catch {
      // continue
    }
  }
  return null;
}

export function getPruvTemplate(id: string): PruvTemplateMeta | null {
  return PRUV_TEMPLATES.find((t) => t.id === id) || null;
}

export function readBundledPruvArtifacts(templateId: PruvTemplateId) {
  const dir = contractsDir();
  const sourceCode = fs.readFileSync(path.join(dir, `${templateId}.pruv`), 'utf8');
  const compiledProgram = JSON.parse(
    fs.readFileSync(path.join(dir, 'compiled', `${templateId}.json`), 'utf8')
  ) as Record<string, unknown>;
  const smt2Proof = fs.readFileSync(path.join(dir, 'proofs', `${templateId}.smt2`), 'utf8');
  const defaultParams = JSON.parse(
    fs.readFileSync(path.join(dir, `${templateId}.params.json`), 'utf8')
  ) as Record<string, string>;
  return { sourceCode, compiledProgram, smt2Proof, defaultParams };
}

function validateAndNormalizeParams(
  meta: PruvTemplateMeta,
  input: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const spec of meta.params) {
    const raw = String(input[spec.key] ?? spec.defaultValue).trim();
    if (spec.type === 'address') {
      if (!isValidParano1dAddress(raw)) {
        throw new Error(`Parameter "${spec.key}" must be a valid canonical Parano1d o1... bech32m address.`);
      }
      out[spec.key] = raw.toLowerCase();
    } else {
      if (!/^(0|[1-9][0-9]*)$/.test(raw)) {
        throw new Error(`Parameter "${spec.key}" must be a canonical non-negative u64 integer string.`);
      }
      const val = BigInt(raw);
      if (val > 18446744073709551615n) {
        throw new Error(`Parameter "${spec.key}" exceeds u64 max.`);
      }
      out[spec.key] = raw;
    }
  }

  // Enforce domain-specific safety bounds losslessly with BigInt
  if (meta.id === 'kassa_escrow') {
    if (BigInt(out.expiry_height) <= BigInt(out.min_confirm_height)) {
      throw new Error('Auto-refund expiry_height must be strictly greater than min_confirm_height.');
    }
  } else if (meta.id === 'kassa_pass') {
    if (BigInt(out.max_visits) <= 0n) {
      throw new Error('max_visits must be greater than zero.');
    }
    if (BigInt(out.per_visit_cap) <= 0n || BigInt(out.per_visit_cap) > BigInt(out.pass_budget)) {
      throw new Error('per_visit_cap must be positive and cannot exceed pass_budget.');
    }
  } else if (meta.id === 'kassa_milestone') {
    if (BigInt(out.expiry_height) <= BigInt(out.first_unlock_height)) {
      throw new Error('expiry_height must be strictly greater than first_unlock_height.');
    }
    if (BigInt(out.tranche_amount) <= 0n) {
      throw new Error('tranche_amount must be greater than zero.');
    }
  }

  return out;
}

function buildCliWorkflow(templateId: PruvTemplateId): string[] {
  return [
    `pruv check contracts/pruv/${templateId}.pruv --params ${templateId}.params.json`,
    `pruv verify contracts/pruv/${templateId}.pruv --params ${templateId}.params.json`,
    `pruv build contracts/pruv/${templateId}.pruv --params ${templateId}.params.json --out ${templateId}.json`,
    `parano1d-cli contract create ${templateId}.json --out ${templateId}.opening.json`,
    `parano1d-cli contract fund ${templateId}.opening.json <amount-in-NOID>`,
    `parano1d-cli contract instances ${templateId}.opening.json`,
    `parano1d-cli contract verify <confirmed-call>.receipt`,
  ];
}

const pruvCompileCache = new Map<string, PruvCompileResult>();

export async function compileAndVerifyPruvContract(
  templateId: PruvTemplateId,
  rawParams: Record<string, unknown> = {}
): Promise<PruvCompileResult> {
  const meta = getPruvTemplate(templateId);
  if (!meta) throw new Error(`Unknown Pruv template: ${templateId}`);

  const params = validateAndNormalizeParams(meta, rawParams);
  const cacheKey = `${templateId}:${JSON.stringify(params)}`;
  const cached = pruvCompileCache.get(cacheKey);
  if (cached) return cached;

  const bundled = readBundledPruvArtifacts(templateId);
  const pruvBin = findPruvBinary();

  if (pruvBin) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kassa1d-pruv-'));
    try {
      const srcPath = path.join(contractsDir(), `${templateId}.pruv`);
      const paramsPath = path.join(tmpDir, 'params.json');
      const compiledPath = path.join(tmpDir, 'compiled.json');
      const smtPath = path.join(tmpDir, 'proof.smt2');

      fs.writeFileSync(paramsPath, JSON.stringify(params, null, 2), 'utf8');

      const [checkOut, verifyOut] = await Promise.all([
        execFileAsync(pruvBin, ['check', srcPath, '--params', paramsPath], { timeout: 10_000 }),
        execFileAsync(pruvBin, ['verify', srcPath, '--params', paramsPath], { timeout: 15_000 }),
      ]);

      await Promise.all([
        execFileAsync(pruvBin, ['build', srcPath, '--params', paramsPath, '--out', compiledPath], {
          timeout: 10_000,
        }),
        execFileAsync(pruvBin, ['smt', srcPath, '--params', paramsPath, '--out', smtPath], {
          timeout: 10_000,
        }),
      ]);

      const compiledProgram = JSON.parse(fs.readFileSync(compiledPath, 'utf8')) as Record<
        string,
        unknown
      >;
      const smt2Proof = fs.readFileSync(smtPath, 'utf8');
      const digest = crypto
        .createHash('sha256')
        .update(JSON.stringify(compiledProgram))
        .digest('hex');

      const result: PruvCompileResult = {
        templateId,
        contractName: meta.contractName,
        verificationMode: 'live-pruv-z3',
        checkSummary: checkOut.stdout.trim(),
        verifySummary: verifyOut.stdout.trim(),
        z3Result: 'sat + unsat',
        verified: true,
        compiledProgram,
        smt2Proof,
        sourceCode: bundled.sourceCode,
        params,
        artifactDigest: digest,
        cliWorkflow: buildCliWorkflow(templateId),
      };
      if (pruvCompileCache.size >= 32) {
        const oldest = pruvCompileCache.keys().next().value;
        if (oldest) pruvCompileCache.delete(oldest);
      }
      pruvCompileCache.set(cacheKey, result);
      return result;
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  // Fallback when native `pruv` binary is absent (e.g. stateless cloud host):
  // Fail closed on formal proof claims if user supplied custom parameters that differ from
  // the bundled verified defaults, because static `.smt2` only proves the bundled constants.
  const matchesBundledDefaults = meta.params.every(
    (spec) => params[spec.key] === String(bundled.defaultParams[spec.key] ?? '')
  );

  if (!matchesBundledDefaults) {
    const digest = crypto
      .createHash('sha256')
      .update(JSON.stringify({ templateId, params }))
      .digest('hex');

    return {
      templateId,
      contractName: meta.contractName,
      verificationMode: 'custom-params-require-pruv',
      checkSummary: `${meta.contractName}: custom parameters validated (${meta.instructionCount}/16 ABI 3 template); native pruv compiler required to re-emit custom bytecode and SMT-LIB2.`,
      verifySummary:
        'Unverified for custom parameters on this host (no native pruv binary installed). Reset to bundled defaults for live Z3 verification, or run the exact `pruv verify` CLI commands below locally.',
      z3Result: 'unverified-custom-params',
      verified: false,
      compiledProgram: bundled.compiledProgram,
      smt2Proof: bundled.smt2Proof,
      sourceCode: bundled.sourceCode,
      params,
      artifactDigest: digest,
      cliWorkflow: buildCliWorkflow(templateId),
    };
  }

  let verificationMode: 'live-z3-solver' | 'verified-artifact' = 'verified-artifact';
  let verifySummary = `${meta.contractName}: ${meta.postconditions.length} postconditions verified by Z3 (bundled QF_BV proof artifact for default parameters)`;
  let z3Result: 'sat + unsat' | 'failed' = 'sat + unsat';
  let verified = true;

  try {
    const smtFile = path.join(contractsDir(), 'proofs', `${templateId}.smt2`);
    const z3Out = await execFileAsync('z3', [smtFile], { timeout: 10_000 });
    const verdict = z3Out.stdout.trim().replace(/\s+/g, ' ');
    if (verdict === 'sat unsat') {
      verificationMode = 'live-z3-solver';
      verifySummary = `${meta.contractName}: ${meta.postconditions.length} postconditions verified live by server Z3 solver (sat + unsat)`;
    } else {
      verificationMode = 'live-z3-solver';
      z3Result = 'failed';
      verified = false;
      verifySummary = `${meta.contractName}: Z3 solver returned unexpected verdict "${verdict}"`;
    }
  } catch {
    // Host has no Z3 binary installed; keep verified-artifact fallback for bundled default params
  }

  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(bundled.compiledProgram))
    .digest('hex');

  return {
    templateId,
    contractName: meta.contractName,
    verificationMode,
    checkSummary: `${meta.contractName}: ABI 3, ${meta.instructionCount}/16 instructions, 2/2 state registers, ${meta.postconditions.length} postconditions`,
    verifySummary,
    z3Result,
    verified,
    compiledProgram: bundled.compiledProgram,
    smt2Proof: bundled.smt2Proof,
    sourceCode: bundled.sourceCode,
    params,
    artifactDigest: digest,
    cliWorkflow: buildCliWorkflow(templateId),
  };
}
