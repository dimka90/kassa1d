'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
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

function defaultsForTemplate(tpl: PruvTemplateMeta): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of tpl.params) {
    out[p.key] = p.defaultValue;
  }
  return out;
}

function EscrowStudioInner({
  initialTemplates,
  initialResult,
  initialTipHeight,
}: EscrowStudioClientProps) {
  const { account } = useKassaAuth();
  const [selectedId, setSelectedId] = useState<PruvTemplateId>(
    initialResult?.templateId || 'kassa_escrow'
  );
  const initialTpl = initialTemplates.find((t) => t.id === selectedId) || initialTemplates[0];
  const [paramValues, setParamValues] = useState<Record<string, string>>(() =>
    initialTpl ? defaultsForTemplate(initialTpl) : {}
  );
  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PruvCompileResult | null>(initialResult);
  const [viewTab, setViewTab] = useState<'source' | 'compiled' | 'smt2' | 'cli'>('source');

  useEffect(() => {
    if (!account?.walletAddress) return;
    setParamValues((prev) => {
      if ('merchant' in prev) {
        return { ...prev, merchant: account.walletAddress };
      }
      return prev;
    });
  }, [account?.walletAddress, selectedId]);

  const activeTemplate = initialTemplates.find((t) => t.id === selectedId) || null;

  async function selectTemplate(tpl: PruvTemplateMeta) {
    const defaults = defaultsForTemplate(tpl);
    setSelectedId(tpl.id);
    setParamValues(defaults);
    setError('');
    setCompiling(true);
    try {
      const res = await fetch('/api/pruv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: tpl.id,
          params: defaults,
          saveInstance: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.result) {
        setResult(data.result);
      }
    } catch {
      // User can re-run via compile button
    } finally {
      setCompiling(false);
    }
  }

  async function runCompileAndVerify() {
    setCompiling(true);
    setError('');
    try {
      const res = await fetch('/api/pruv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: selectedId,
          params: paramValues,
          saveInstance: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Compilation failed.');
      setResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compilation failed.');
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

  return (
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Z3-verified Pruv ABI 3 studio.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Every commerce contract compiles inside Parano1d&apos;s 16-instruction integer core and
            proves its invariants across all 64-bit inputs in Z3 SMT-LIB2.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Instruction cap</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-ink)]">16 ABI 3 ops</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Mainnet height</p>
            <p className="font-mono-fig mt-1 text-2xl text-[var(--color-accent-hi)]">
              {initialTipHeight > 0 ? `#${initialTipHeight.toLocaleString()}` : 'Live sync'}
            </p>
          </div>
        </div>
      </div>

      {/* 3-Contract Selector */}
      <div
        className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3"
        role="tablist"
        aria-label="Pruv ABI 3 contract templates"
      >
        {initialTemplates.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTemplate(tpl)}
              className={`rounded-[var(--radius-card)] border p-5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                  : 'border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono-fig text-xs text-[var(--color-muted)]">
                  {tpl.instructionCount}/{tpl.maxInstructions} ops
                </span>
                <span className="dusk-pill-signal">
                  {tpl.postconditions.length} Z3 proofs
                </span>
              </div>
              <p className="font-editorial mt-3 text-xl text-[var(--color-ink)]">{tpl.title}</p>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{tpl.subtitle}</p>
            </button>
          );
        })}
      </div>

      {activeTemplate ? (
        <div className="audit-work-grid">
          {/* Parameters Form */}
          <section className="dusk-panel space-y-5">
            <div className="border-b border-[var(--color-rule)] pb-3">
              <h2>{activeTemplate.contractName}</h2>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{activeTemplate.useCase}</p>
            </div>

            <div className="space-y-4">
              {activeTemplate.params.map((spec) => (
                <div key={spec.key}>
                  <label
                    htmlFor={`param-${spec.key}`}
                    className="block text-sm font-medium text-[var(--color-ink-2)]"
                  >
                    {spec.label}
                  </label>
                  <input
                    id={`param-${spec.key}`}
                    name={spec.key}
                    type="text"
                    value={paramValues[spec.key] ?? ''}
                    onChange={(e) =>
                      setParamValues((prev) => ({ ...prev, [spec.key]: e.target.value }))
                    }
                    className="kassa-input mt-2 font-mono text-xs"
                  />
                  <p className="helper-slot">{spec.help}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--color-rule)] pt-4">
              <p className="text-sm font-medium text-[var(--color-ink)]">
                Declared formal postconditions
              </p>
              <ul className="mt-2 space-y-1">
                {activeTemplate.postconditions.map((cond) => (
                  <li key={cond} className="font-mono text-xs text-[var(--color-accent-hi)]">
                    {cond}
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={runCompileAndVerify}
              disabled={compiling}
              className="btn btn--primary w-full"
            >
              {compiling
                ? 'Running Pruv compiler and Z3 solver…'
                : 'Compile to ABI 3 and verify with Z3'}
            </button>

            {error ? <div className="dusk-alert-error">{error}</div> : null}
          </section>

          {/* Proof & Compiled Output Panel */}
          <section className="dusk-panel space-y-5">
            {result ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule)] pb-4">
                  <span
                    className={result.verified ? 'dusk-pill-signal' : 'dusk-pill-apricot'}
                  >
                    {result.verified
                      ? `Z3 ${result.z3Result} (${
                          result.verificationMode === 'live-pruv-z3'
                            ? 'Live Pruv + Z3'
                            : result.verificationMode === 'live-z3-solver'
                              ? 'Live Z3 solver'
                              : 'Verified artifact'
                        })`
                      : 'Custom params require local pruv'}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `${result.templateId}.smt2`,
                          result.smt2Proof,
                          'text/plain'
                        )
                      }
                      className="btn btn--quiet"
                    >
                      <Download aria-hidden="true" className="h-4 w-4" />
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
                      <Download aria-hidden="true" className="h-4 w-4" />
                      ABI 3 JSON
                    </button>
                  </div>
                </div>

                <div className="dusk-subwell space-y-2 font-mono text-xs">
                  <p className="text-[var(--color-ink)]">{result.checkSummary}</p>
                  <p className="text-[var(--color-accent-hi)]">{result.verifySummary}</p>
                  <p className="text-[var(--color-muted)] break-all">
                    SHA-256 digest: {result.artifactDigest}
                  </p>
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
                  <pre className="dusk-code dusk-pane-fade max-h-[440px]">{result.sourceCode}</pre>
                ) : null}

                {viewTab === 'compiled' ? (
                  <pre className="dusk-code dusk-pane-fade max-h-[440px]">
                    {JSON.stringify(result.compiledProgram, null, 2)}
                  </pre>
                ) : null}

                {viewTab === 'smt2' ? (
                  <pre className="dusk-code dusk-pane-fade max-h-[440px]">{result.smt2Proof}</pre>
                ) : null}

                {viewTab === 'cli' ? (
                  <div className="dusk-code dusk-pane-fade space-y-2">
                    <p className="text-[var(--color-muted)]">
                      Run locally with parano1d-cli and pruv:
                    </p>
                    {result.cliWorkflow.map((line) => (
                      <p key={line} className="break-all">
                        $ {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="dusk-subwell py-12 text-center">
                <p className="font-editorial text-xl text-[var(--color-ink)]">
                  Ready to compile and verify.
                </p>
                <p className="mt-2 text-sm text-[var(--color-muted)]">
                  Run the compiler to inspect the bounded ABI 3 output and Z3 SMT-LIB2 proof.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}

export function EscrowStudioClient(props: EscrowStudioClientProps) {
  return (
    <AuthGate
      title="Sign in to create verified escrow rules"
      description="Continue with Google or an email code. Your Kassa1d wallet address is pre-filled automatically for delivery escrow, prepaid passes, and milestone payouts."
    >
      <EscrowStudioInner {...props} />
    </AuthGate>
  );
}
