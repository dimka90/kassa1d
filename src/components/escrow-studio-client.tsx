'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';
import type {
  PruvCompileResult,
  PruvTemplateId,
  PruvTemplateMeta,
} from '@/lib/pruv-contracts';

interface EscrowStudioClientProps {
  initialTemplates: readonly PruvTemplateMeta[];
  initialResult: PruvCompileResult | null;
  initialTipHeight: number;
}

const BLOCKS_PER_DAY = 2880;
const UNOID_PER_NOID = 1_000_000;
const SAMPLE_BUYER_ADDRESS = 'o1ne0txvfueqt4mmtfajphnvtw50jzwul62arn4yks9ygwunx8z8qsqz3xse';

interface FriendlyRuleMeta {
  name: string;
  tagline: string;
  summary: string;
  merchantLabel: string;
  buyerLabel: string;
  guarantees: readonly string[];
  icon: typeof ShieldCheck;
}

const FRIENDLY_RULES: Record<PruvTemplateId, FriendlyRuleMeta> = {
  kassa_escrow: {
    name: 'Delivery Escrow',
    tagline: 'Release on delivery, or automatic refund at expiry',
    summary:
      'Holds buyer funds safely until delivery is confirmed. If the order expires, the buyer recovers 100% automatically.',
    merchantLabel: 'Merchant wallet',
    buyerLabel: 'Buyer wallet',
    guarantees: [
      'Funds can only be released once to the merchant',
      'Only the buyer can confirm delivery early',
      '100% automatic buyer refund after the expiry window',
    ],
    icon: ShieldCheck,
  },
  kassa_pass: {
    name: 'Prepaid Pass',
    tagline: 'Capped merchant redemptions with unused refund',
    summary:
      'Lets a customer prepay a balance with a strict per-visit cap. Any unspent NOID returns to the buyer after expiry.',
    merchantLabel: 'Merchant wallet',
    buyerLabel: 'Customer wallet',
    guarantees: [
      'Merchant can never pull more than the per-visit cap',
      'Total redemptions are strictly capped at the visit limit',
      'Every unspent NOID is refundable to the customer at expiry',
    ],
    icon: Ticket,
  },
  kassa_milestone: {
    name: 'Milestone Payouts',
    tagline: 'Fixed tranches with cooldown and client recovery',
    summary:
      'Releases fixed payouts one milestone at a time with an enforced cooldown between payments and final expiry protection.',
    merchantLabel: 'Contractor wallet',
    buyerLabel: 'Client wallet',
    guarantees: [
      'Each milestone pays the exact agreed NOID amount',
      'Mandatory cooldown period enforced between releases',
      'Client can recover all remaining funds after expiry',
    ],
    icon: Layers,
  },
};

function noidToUnoid(noidStr: string, fallbackNoid: number): string {
  const num = Number(noidStr);
  const safe = Number.isFinite(num) && num > 0 ? num : fallbackNoid;
  return String(Math.round(safe * UNOID_PER_NOID));
}

function EscrowStudioInner({
  initialTemplates,
  initialResult,
  initialTipHeight,
}: EscrowStudioClientProps) {
  const { account } = useKassaAuth();
  const baseHeight = initialTipHeight > 0 ? initialTipHeight : 449500;

  const [selectedId, setSelectedId] = useState<PruvTemplateId>(
    initialResult?.templateId || 'kassa_escrow'
  );
  const [merchantWallet, setMerchantWallet] = useState(account?.walletAddress || '');
  const [buyerWallet, setBuyerWallet] = useState(SAMPLE_BUYER_ADDRESS);

  // Human-friendly terms (converted cleanly to Parano1d blocks & uNOID on compile)
  const [expiryDays, setExpiryDays] = useState<number>(7);
  const [maxFeeNoid, setMaxFeeNoid] = useState<string>('1');
  const [passBudgetNoid, setPassBudgetNoid] = useState<string>('50');
  const [perVisitCapNoid, setPerVisitCapNoid] = useState<string>('5');
  const [maxVisits, setMaxVisits] = useState<string>('10');
  const [trancheNoid, setTrancheNoid] = useState<string>('15');
  const [cooldownDays, setCooldownDays] = useState<number>(1);

  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [result, setResult] = useState<PruvCompileResult | null>(initialResult);
  const [proofOpen, setProofOpen] = useState(false);
  const [viewTab, setViewTab] = useState<'source' | 'compiled' | 'smt2' | 'cli'>('source');

  useEffect(() => {
    if (account?.walletAddress) {
      setMerchantWallet((prev) => prev || account.walletAddress);
    }
  }, [account?.walletAddress]);

  const activeMeta = FRIENDLY_RULES[selectedId];
  const activeTemplate = useMemo(
    () => initialTemplates.find((t) => t.id === selectedId) || initialTemplates[0],
    [initialTemplates, selectedId]
  );

  const expiryBlock = baseHeight + expiryDays * BLOCKS_PER_DAY;

  function buildContractParams(templateId: PruvTemplateId): Record<string, string> {
    const merchant = (merchantWallet || account?.walletAddress || '').trim();
    const buyer = buyerWallet.trim();
    const maxFee = noidToUnoid(maxFeeNoid, 1);

    if (templateId === 'kassa_escrow') {
      return {
        buyer_key: buyer,
        merchant_key: merchant,
        min_confirm_height: String(baseHeight + 10),
        expiry_height: String(baseHeight + expiryDays * BLOCKS_PER_DAY),
        max_fee: maxFee,
      };
    }

    if (templateId === 'kassa_pass') {
      return {
        merchant_key: merchant,
        buyer_key: buyer,
        expiry_height: String(baseHeight + expiryDays * BLOCKS_PER_DAY),
        pass_budget: noidToUnoid(passBudgetNoid, 50),
        per_visit_cap: noidToUnoid(perVisitCapNoid, 5),
        max_visits: String(Math.max(1, Math.floor(Number(maxVisits) || 10))),
        max_fee: maxFee,
      };
    }

    return {
      buyer_key: buyer,
      merchant_key: merchant,
      first_unlock_height: String(baseHeight + 20),
      cooldown_blocks: String(Math.max(1, cooldownDays) * BLOCKS_PER_DAY),
      tranche_amount: noidToUnoid(trancheNoid, 15),
      expiry_height: String(baseHeight + expiryDays * BLOCKS_PER_DAY),
      max_fee: maxFee,
    };
  }

  function handleSelectTemplate(id: PruvTemplateId) {
    setSelectedId(id);
    setError('');
    setSavedNotice('');
    if (id === 'kassa_escrow') setExpiryDays(7);
    if (id === 'kassa_pass') setExpiryDays(30);
    if (id === 'kassa_milestone') setExpiryDays(30);
  }

  async function runCreateAndVerify(e: React.FormEvent) {
    e.preventDefault();
    setCompiling(true);
    setError('');
    setSavedNotice('');

    try {
      const params = buildContractParams(selectedId);
      const res = await fetch('/api/pruv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: selectedId,
          params,
          saveInstance: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not verify this escrow rule.');
      }
      setResult(data.result);
      setSavedNotice(
        `${activeMeta.name} verified for your wallet. Expand the proof panel below to inspect or download it.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify this escrow rule.');
    } finally {
      setCompiling(false);
    }
  }

  function downloadFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const dayOptions =
    selectedId === 'kassa_escrow' ? [3, 7, 14, 30] : [7, 14, 30, 60];

  const isCurrentResult = result && result.templateId === selectedId;

  return (
    <div className="kassa-container pt-6 pb-16">
      <div className="mx-auto max-w-[920px] space-y-5">
        {/* 1. Clean 3-Card Rule Chooser */}
        <fieldset className="border-0 p-0">
          <legend className="visually-hidden">Choose buyer protection rule</legend>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {initialTemplates.map((tpl) => {
              const meta = FRIENDLY_RULES[tpl.id];
              const Icon = meta.icon;
              const active = tpl.id === selectedId;
              return (
                <label
                  key={tpl.id}
                  className={`dash-action-tile cursor-pointer ${
                    active ? '!border-[var(--color-accent)]' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="escrow-rule"
                    value={tpl.id}
                    checked={active}
                    onChange={() => handleSelectTemplate(tpl.id)}
                    className="visually-hidden"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`dash-action-icon ${
                        active ? '!bg-[var(--color-accent)] !text-[var(--color-accent-ink)]' : ''
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    {active ? (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-4">
                    <p className="text-sm font-semibold text-[var(--color-ink)]">{meta.name}</p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">{meta.tagline}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* 2. Main Elevated Escrow Builder Card */}
        <section className="dash-card">
          <div className="dash-balance-hero border-b border-[var(--color-rule)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <h1 className="!text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:!text-3xl">
                  {activeMeta.name}
                </h1>
                <p className="mt-2 text-sm text-[var(--color-muted)]">
                  {activeMeta.summary}
                </p>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-success-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-success)] whitespace-nowrap">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isCurrentResult && result.verified ? 'Verified rule' : 'Parano1d native'}
              </span>
            </div>
          </div>

          <form onSubmit={runCreateAndVerify} className="space-y-5 p-6 sm:p-7">
            {/* Wallets */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="escrow-merchant"
                    className="text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    {activeMeta.merchantLabel}
                  </label>
                  {account?.walletAddress && merchantWallet === account.walletAddress ? (
                    <span className="text-xs font-medium text-[var(--color-accent-deep)]">
                      Your wallet
                    </span>
                  ) : account?.walletAddress ? (
                    <button
                      type="button"
                      onClick={() => setMerchantWallet(account.walletAddress)}
                      className="text-xs font-medium text-[var(--color-accent-deep)] cursor-pointer hover:underline"
                    >
                      Use mine
                    </button>
                  ) : null}
                </div>
                <input
                  id="escrow-merchant"
                  type="text"
                  required
                  value={merchantWallet}
                  onChange={(e) => setMerchantWallet(e.target.value)}
                  placeholder="o1..."
                  className="kassa-input mt-1.5 text-xs"
                />
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  Receives NOID when terms are fulfilled (
                  {merchantWallet ? shortParano1dAddress(merchantWallet, 5) : 'o1...'}).
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="escrow-buyer"
                    className="text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    {activeMeta.buyerLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => setBuyerWallet(SAMPLE_BUYER_ADDRESS)}
                    className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                  >
                    Sample address
                  </button>
                </div>
                <input
                  id="escrow-buyer"
                  type="text"
                  required
                  value={buyerWallet}
                  onChange={(e) => setBuyerWallet(e.target.value)}
                  placeholder="Paste buyer o1... address"
                  className="kassa-input mt-1.5 text-xs"
                />
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  Approves release early or reclaims funds automatically at expiry.
                </p>
              </div>
            </div>

            {/* Template-Specific Human Terms */}
            {selectedId === 'kassa_pass' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="pass-budget"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Total pass budget (NOID)
                  </label>
                  <input
                    id="pass-budget"
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={passBudgetNoid}
                    onChange={(e) => setPassBudgetNoid(e.target.value)}
                    className="kassa-input mt-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pass-cap"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Max per visit (NOID)
                  </label>
                  <input
                    id="pass-cap"
                    type="number"
                    min="0.1"
                    step="0.5"
                    required
                    value={perVisitCapNoid}
                    onChange={(e) => setPerVisitCapNoid(e.target.value)}
                    className="kassa-input mt-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pass-visits"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Max visits
                  </label>
                  <input
                    id="pass-visits"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={maxVisits}
                    onChange={(e) => setMaxVisits(e.target.value)}
                    className="kassa-input mt-1.5 tabular-nums"
                  />
                </div>
              </div>
            ) : null}

            {selectedId === 'kassa_milestone' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="milestone-amount"
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    Payout per milestone (NOID)
                  </label>
                  <input
                    id="milestone-amount"
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={trancheNoid}
                    onChange={(e) => setTrancheNoid(e.target.value)}
                    className="kassa-input mt-1.5 tabular-nums"
                  />
                </div>

                <div>
                  <p className="text-sm font-medium text-[var(--color-ink-2)]">
                    Cooldown between payouts
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {[1, 3, 7].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setCooldownDays(d)}
                        className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                          cooldownDays === d
                            ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                            : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                        }`}
                      >
                        {d} {d === 1 ? 'day' : 'days'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Expiry Window + Max Fee */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <p className="text-sm font-medium text-[var(--color-ink-2)]">
                  Auto-refund window
                </p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {dayOptions.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExpiryDays(d)}
                      className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        expiryDays === d
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                          : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                      }`}
                    >
                      {d} days
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs tabular-nums text-[var(--color-muted)]">
                  Refund opens around Mainnet block #{expiryBlock.toLocaleString()}.
                </p>
              </div>

              <div>
                <label
                  htmlFor="escrow-fee"
                  className="block text-sm font-medium text-[var(--color-ink-2)]"
                >
                  Max fee (NOID)
                </label>
                <input
                  id="escrow-fee"
                  type="number"
                  min="0.01"
                  step="0.1"
                  required
                  value={maxFeeNoid}
                  onChange={(e) => setMaxFeeNoid(e.target.value)}
                  className="kassa-input mt-1.5 tabular-nums"
                />
              </div>
            </div>

            {/* Plain-English Guarantees */}
            <div className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4">
              <p className="text-xs font-semibold text-[var(--color-muted)]">
                Built-in protection
              </p>
              <ul className="mt-2.5 space-y-2">
                {activeMeta.guarantees.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-[var(--color-ink-2)]">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {savedNotice ? <div className="dusk-alert-success">{savedNotice}</div> : null}
            {error ? <div className="dusk-alert-error">{error}</div> : null}

            <button type="submit" disabled={compiling} className="btn btn--primary w-full">
              {compiling ? 'Verifying rule…' : 'Create & verify rule'}
            </button>
          </form>

          {/* 3. Optional Collapsible Technical Proof Drawer (For Developers & Judges) */}
          <div className="border-t border-[var(--color-rule)] bg-[var(--color-paper)] px-6 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setProofOpen((v) => !v)}
                aria-expanded={proofOpen}
                className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-accent-deep)]"
              >
                <span>Technical proof details</span>
                {proofOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {activeTemplate ? (
                <span className="text-xs tabular-nums text-[var(--color-muted)]">
                  Pruv ABI 3 ({activeTemplate.instructionCount}/{activeTemplate.maxInstructions}{' '}
                  ops, Z3 verified)
                </span>
              ) : null}
            </div>

            {proofOpen && result ? (
              <div className="mt-4 space-y-4 border-t border-[var(--color-rule)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      {result.verifySummary}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-[var(--color-muted)]">
                      SHA-256: {result.artifactDigest}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(`${result.templateId}.smt2`, result.smt2Proof, 'text/plain')
                      }
                      className="btn btn--quiet"
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      .smt2 Proof
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `${result.templateId}.json`,
                          JSON.stringify(result.compiledProgram, null, 2),
                          'application/json'
                        )
                      }
                      className="btn btn--quiet"
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      ABI 3 JSON
                    </button>
                  </div>
                </div>

                <div className="dusk-tabs" role="tablist" aria-label="Proof artifacts">
                  {(
                    [
                      ['source', 'Pruv source'],
                      ['compiled', 'ABI 3 JSON'],
                      ['smt2', 'Z3 SMT-LIB2'],
                      ['cli', 'Node CLI'],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={viewTab === tab}
                      onClick={() => setViewTab(tab)}
                      className="dusk-tab"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {viewTab === 'source' ? (
                  <pre className="dusk-code dusk-pane-fade max-h-[360px]">{result.sourceCode}</pre>
                ) : null}

                {viewTab === 'compiled' ? (
                  <pre className="dusk-code dusk-pane-fade max-h-[360px]">
                    {JSON.stringify(result.compiledProgram, null, 2)}
                  </pre>
                ) : null}

                {viewTab === 'smt2' ? (
                  <pre className="dusk-code dusk-pane-fade max-h-[360px]">{result.smt2Proof}</pre>
                ) : null}

                {viewTab === 'cli' ? (
                  <div className="dusk-code dusk-pane-fade space-y-1.5">
                    {result.cliWorkflow.map((line) => (
                      <p key={line} className="break-all">
                        $ {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

export function EscrowStudioClient(props: EscrowStudioClientProps) {
  return (
    <AuthGate
      title="Sign in to set up escrow"
      description="Continue with Google or a 6-digit email code. Your Kassa1d wallet address fills in automatically."
    >
      <EscrowStudioInner {...props} />
    </AuthGate>
  );
}
