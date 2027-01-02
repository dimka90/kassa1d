'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Download } from 'lucide-react';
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
  buyerLabel: string;
  buyerPlaceholder: string;
  releaseRule: string;
  refundRule: (days: number) => string;
}

const FRIENDLY_RULES: Record<PruvTemplateId, FriendlyRuleMeta> = {
  kassa_escrow: {
    name: 'Delivery Escrow',
    buyerLabel: 'Buyer Parano1d wallet',
    buyerPlaceholder: 'Paste buyer o1... address',
    releaseRule: 'Single release on buyer confirmation',
    refundRule: (days) => `100% auto-refund after ${days} days`,
  },
  kassa_pass: {
    name: 'Prepaid Pass',
    buyerLabel: 'Customer Parano1d wallet',
    buyerPlaceholder: 'Paste customer o1... address',
    releaseRule: 'Capped merchant claim per visit',
    refundRule: (days) => `Unused balance refunded after ${days} days`,
  },
  kassa_milestone: {
    name: 'Milestone Payouts',
    buyerLabel: 'Client Parano1d wallet',
    buyerPlaceholder: 'Paste client o1... address',
    releaseRule: 'Fixed payout per milestone with cooldown',
    refundRule: (days) => `Remaining funds return after ${days} days`,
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
  const [editingMerchant, setEditingMerchant] = useState(false);
  const [buyerWallet, setBuyerWallet] = useState('');

  const [expiryDays, setExpiryDays] = useState<number>(7);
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

  function buildContractParams(templateId: PruvTemplateId): Record<string, string> {
    const merchant = (merchantWallet || account?.walletAddress || '').trim();
    const buyer = (buyerWallet || SAMPLE_BUYER_ADDRESS).trim();
    const maxFee = String(UNOID_PER_NOID);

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
    if (!buyerWallet.trim()) {
      setError('Enter the buyer Parano1d wallet address or click Use sample.');
      return;
    }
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
      setSavedNotice(`${activeMeta.name} verified and ready for your wallet.`);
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

  const dayOptions = selectedId === 'kassa_escrow' ? [3, 7, 14, 30] : [7, 14, 30, 60];
  const isCurrentResult = result && result.templateId === selectedId;
  const activeMerchant = merchantWallet || account?.walletAddress || '';

  return (
    <div className="mx-auto max-w-[660px] px-5 py-7 sm:px-8 sm:py-9">
      {/* Compact Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
            Escrow
          </h1>
          <p className="mt-1 text-xs text-[var(--color-muted)] sm:text-sm">
            Create buyer-protected payment rules on Parano1d.
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--color-success-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-success)] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {isCurrentResult && result.verified ? 'Verified rule' : 'Protected'}
        </span>
      </div>

      {/* Full-Width Segmented Groove */}
      <div className="mt-5">
        <div
          className="kassa-groove flex w-full"
          role="tablist"
          aria-label="Escrow rule type"
        >
          {initialTemplates.map((tpl) => {
            const meta = FRIENDLY_RULES[tpl.id];
            const active = tpl.id === selectedId;
            return (
              <button
                key={tpl.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTemplate(tpl.id)}
                className="kassa-groove-item flex-1"
              >
                {meta.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Single Focused White Studio Card */}
      <section className="dash-card mt-4">
        <form onSubmit={runCreateAndVerify}>
          <div className="space-y-5 p-6">
            {/* Buyer Wallet Input (Full width, clean, never pre-filled with garbage) */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="escrow-buyer"
                  className="text-xs font-medium text-[var(--color-ink-2)]"
                >
                  {activeMeta.buyerLabel}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setBuyerWallet(SAMPLE_BUYER_ADDRESS);
                    setError('');
                  }}
                  className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                >
                  Use sample
                </button>
              </div>
              <input
                id="escrow-buyer"
                type="text"
                value={buyerWallet}
                onChange={(e) => {
                  setBuyerWallet(e.target.value);
                  if (error) setError('');
                }}
                placeholder={activeMeta.buyerPlaceholder}
                className="app-input mt-1.5 font-mono text-xs"
              />
            </div>

            {/* Prepaid Pass Terms */}
            {selectedId === 'kassa_pass' ? (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="pass-budget"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Pass budget (NOID)
                  </label>
                  <input
                    id="pass-budget"
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={passBudgetNoid}
                    onChange={(e) => setPassBudgetNoid(e.target.value)}
                    className="app-input mt-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pass-cap"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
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
                    className="app-input mt-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pass-visits"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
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
                    className="app-input mt-1.5 tabular-nums"
                  />
                </div>
              </div>
            ) : null}

            {/* Milestone Payout Terms */}
            {selectedId === 'kassa_milestone' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="milestone-amount"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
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
                    className="app-input mt-1.5 tabular-nums"
                  />
                </div>

                <div>
                  <p className="text-xs font-medium text-[var(--color-ink-2)]">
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
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]'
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

            {/* Auto-Refund Window */}
            <div>
              <p className="text-xs font-medium text-[var(--color-ink-2)]">Auto-refund window</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {dayOptions.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExpiryDays(d)}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                      expiryDays === d
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                    }`}
                  >
                    {d} days
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Custom Payout Input */}
            {editingMerchant ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="escrow-merchant"
                    className="text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Payout Parano1d wallet
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (account?.walletAddress) setMerchantWallet(account.walletAddress);
                      setEditingMerchant(false);
                    }}
                    className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                  >
                    Reset to mine
                  </button>
                </div>
                <input
                  id="escrow-merchant"
                  type="text"
                  required
                  value={merchantWallet}
                  onChange={(e) => setMerchantWallet(e.target.value)}
                  className="app-input mt-1.5 font-mono text-xs"
                />
              </div>
            ) : null}
          </div>

          {/* Crisp Hairline Summary Rows (Exact Nogah Rhythm, Zero Nested Boxes) */}
          <div className="dash-info-row">
            <span className="text-[var(--color-muted)]">Payout wallet</span>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-medium text-[var(--color-ink)]">
                {activeMerchant ? shortParano1dAddress(activeMerchant, 5) : 'Your wallet'}
              </span>
              <button
                type="button"
                onClick={() => setEditingMerchant((v) => !v)}
                className="text-xs font-semibold text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
              >
                {editingMerchant ? 'Done' : 'Change'}
              </button>
            </div>
          </div>

          <div className="dash-info-row">
            <span className="text-[var(--color-muted)]">Release condition</span>
            <span className="text-right font-medium text-[var(--color-ink)]">
              {activeMeta.releaseRule}
            </span>
          </div>

          <div className="dash-info-row">
            <span className="text-[var(--color-muted)]">Buyer protection</span>
            <span className="text-right font-medium text-[var(--color-ink)]">
              {activeMeta.refundRule(expiryDays)}
            </span>
          </div>

          {/* Primary Action */}
          <div className="border-t border-[var(--color-rule)] p-6 space-y-3">
            {savedNotice ? <div className="dusk-alert-success">{savedNotice}</div> : null}
            {error ? <div className="dusk-alert-error">{error}</div> : null}

            <button type="submit" disabled={compiling} className="btn btn--primary w-full">
              {compiling ? 'Verifying rule…' : 'Create & verify rule'}
            </button>
          </div>
        </form>

        {/* Quiet Collapsible Proof Footer */}
        <div className="border-t border-[var(--color-rule)] px-6 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setProofOpen((v) => !v)}
              aria-expanded={proofOpen}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
            >
              <span>Technical proof details</span>
              {proofOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <span className="text-xs text-[var(--color-muted)]">Z3 verified</span>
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
                <pre className="dusk-code dusk-pane-fade max-h-[340px]">{result.sourceCode}</pre>
              ) : null}

              {viewTab === 'compiled' ? (
                <pre className="dusk-code dusk-pane-fade max-h-[340px]">
                  {JSON.stringify(result.compiledProgram, null, 2)}
                </pre>
              ) : null}

              {viewTab === 'smt2' ? (
                <pre className="dusk-code dusk-pane-fade max-h-[340px]">{result.smt2Proof}</pre>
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
