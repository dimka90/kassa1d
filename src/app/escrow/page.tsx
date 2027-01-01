'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Code2, Download, ShieldCheck, Terminal } from 'lucide-react';

interface ParamSpec {
  key: string;
  label: string;
  type: 'address' | 'u64';
  help: string;
  defaultValue: string;
}

interface TemplateMeta {
  id: 'kassa_escrow' | 'kassa_pass' | 'kassa_milestone';
  contractName: string;
  title: string;
  subtitle: string;
  useCase: string;
  instructionCount: number;
  maxInstructions: number;
  stateRegisters: number;
  postconditions: string[];
  params: ParamSpec[];
}

interface CompileResult {
  templateId: string;
  contractName: string;
  verificationMode:
    | 'live-pruv-z3'
    | 'live-z3-solver'
    | 'verified-artifact'
    | 'custom-params-require-pruv';
  checkSummary: string;
  verifySummary: string;
  z3Result: string;
  verified: boolean;
  compiledProgram: Record<string, unknown>;
  smt2Proof: string;
  sourceCode: string;
  params: Record<string, string>;
  artifactDigest: string;
  cliWorkflow: string[];
}

export default function EscrowStudioPage() {
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [selectedId, setSelectedId] = useState<'kassa_escrow' | 'kassa_pass' | 'kassa_milestone'>(
    'kassa_escrow'
  );
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CompileResult | null>(null);
  const [viewTab, setViewTab] = useState<'source' | 'compiled' | 'smt2' | 'cli'>('source');
  const [tipHeight, setTipHeight] = useState<number>(0);

  useEffect(() => {
    Promise.all([
      fetch('/api/pruv').then((r) => r.json()),
      fetch('/api/parano1d/network')
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([pruvData, netData]) => {
      if (pruvData.ok && Array.isArray(pruvData.templates)) {
        setTemplates(pruvData.templates);
      }
      if (netData?.ok && netData.stats?.height) {
        setTipHeight(Number(netData.stats.height));
      }
    });
  }, []);

  const activeTemplate = templates.find((t) => t.id === selectedId) || null;

  useEffect(() => {
    if (!activeTemplate) return;
    const defaults: Record<string, string> = {};
    for (const p of activeTemplate.params) {
      defaults[p.key] = p.defaultValue;
    }
    setParamValues(defaults);
    setError('');

    let cancelled = false;
    setCompiling(true);
    fetch('/api/pruv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateId: activeTemplate.id,
        params: defaults,
        saveInstance: false,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.ok && data.result) {
          setResult(data.result);
        }
      })
      .catch(() => {
        // User can retry manually via Compile button
      })
      .finally(() => {
        if (!cancelled) setCompiling(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTemplate]);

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
    <div className="kassa-container py-10">
      <div className="max-w-3xl">
        <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
          Z3-verified Pruv ABI 3 Contract Studio
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
          Every Kassa1d commerce contract compiles into Parano1d&apos;s bounded 16-instruction ABI 3
          integer core and proves its safety invariants across all 64-bit unsigned executions using
          Z3 SMT-LIB2 (<code className="font-mono">QF_BV</code>).
        </p>
      </div>

      {/* Template Selector Cards */}
      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        {templates.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setSelectedId(tpl.id)}
              className={`rounded-[6px] border p-5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-cotton)]'
                  : 'border-[var(--color-rule)] bg-[var(--color-cotton)] text-[var(--color-ink)] hover:border-[var(--color-ink-2)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold">
                  {tpl.instructionCount}/{tpl.maxInstructions} ops
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    active ? 'text-[#84e1b1]' : 'text-[var(--color-accent)]'
                  }`}
                >
                  {tpl.postconditions.length} Z3 proofs
                </span>
              </div>
              <h2 className="mt-2.5 text-base font-bold">{tpl.title}</h2>
              <p
                className={`mt-1.5 text-xs leading-relaxed ${
                  active ? 'text-[var(--color-paper-2)]' : 'text-[var(--color-muted)]'
                }`}
              >
                {tpl.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {activeTemplate ? (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Parameters Form */}
          <section className="kassa-card p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--color-ink)]">
                {activeTemplate.contractName} parameters
              </h2>
              {tipHeight > 0 ? (
                <span className="fig font-mono text-xs text-[var(--color-muted)]">
                  Tip #{tipHeight.toLocaleString()}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">{activeTemplate.useCase}</p>

            <div className="mt-5 space-y-4">
              {activeTemplate.params.map((spec) => (
                <div key={spec.key}>
                  <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                    {spec.label}
                  </label>
                  <input
                    type="text"
                    value={paramValues[spec.key] ?? ''}
                    onChange={(e) =>
                      setParamValues((prev) => ({ ...prev, [spec.key]: e.target.value }))
                    }
                    className="kassa-input mt-1 font-mono text-xs"
                  />
                  <p className="mt-1 text-[11px] text-[var(--color-muted)]">{spec.help}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 border-t border-[var(--color-rule)] pt-4">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Declared formal postconditions
              </p>
              <ul className="mt-2 space-y-1">
                {activeTemplate.postconditions.map((cond) => (
                  <li
                    key={cond}
                    className="font-mono text-xs text-[var(--color-accent)]"
                  >
                    {cond}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={runCompileAndVerify}
                disabled={compiling}
                className="kassa-btn-accent w-full"
              >
                <ShieldCheck className="h-4 w-4" />
                {compiling
                  ? 'Running Pruv compiler & Z3 solver...'
                  : 'Compile to ABI 3 & Verify with Z3'}
              </button>
            </div>

            {error ? (
              <div className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
                {error}
              </div>
            ) : null}
          </section>

          {/* Proof & Compiled Output Panel */}
          <section className="kassa-card p-6">
            {result ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] pb-4">
                  <span
                    className={
                      result.verified
                        ? 'kassa-seal'
                        : 'inline-flex items-center gap-1.5 rounded border border-[#e3b978] bg-[var(--color-warn-soft)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--color-warn)]'
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {result.verified
                      ? `Z3 ${result.z3Result} (${
                          result.verificationMode === 'live-pruv-z3'
                            ? 'Live Pruv + Z3'
                            : result.verificationMode === 'live-z3-solver'
                              ? 'Live Z3 Solver'
                              : 'Verified Artifact'
                        })`
                      : 'Custom Params Require Local pruv'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `${result.templateId}.smt2`,
                          result.smt2Proof,
                          'text/plain'
                        )
                      }
                      className="kassa-btn-secondary !min-h-8 !px-3 !text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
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
                      className="kassa-btn-secondary !min-h-8 !px-3 !text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      ABI 3 JSON
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-3.5 font-mono text-xs text-[var(--color-ink)]">
                  <p>{result.checkSummary}</p>
                  <p className="font-semibold text-[var(--color-accent)]">{result.verifySummary}</p>
                  <p className="text-[11px] text-[var(--color-muted)] break-all">
                    SHA-256 Artifact Digest: {result.artifactDigest}
                  </p>
                </div>

                <div className="kassa-tab-bar mt-5">
                  {(
                    [
                      ['source', 'Pruv Source'],
                      ['compiled', 'ABI 3 JSON'],
                      ['smt2', 'Z3 SMT-LIB2'],
                      ['cli', 'Node CLI'],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      data-active={viewTab === tab}
                      onClick={() => setViewTab(tab)}
                      className="kassa-tab"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-4">
                  {viewTab === 'source' ? (
                    <pre className="max-h-[420px] overflow-auto rounded bg-[var(--color-ink)] p-4 font-mono text-xs leading-relaxed text-[var(--color-paper)]">
                      {result.sourceCode}
                    </pre>
                  ) : null}

                  {viewTab === 'compiled' ? (
                    <pre className="max-h-[420px] overflow-auto rounded bg-[var(--color-ink)] p-4 font-mono text-xs leading-relaxed text-[var(--color-paper)]">
                      {JSON.stringify(result.compiledProgram, null, 2)}
                    </pre>
                  ) : null}

                  {viewTab === 'smt2' ? (
                    <pre className="max-h-[420px] overflow-auto rounded bg-[var(--color-ink)] p-4 font-mono text-xs leading-relaxed text-[var(--color-paper)]">
                      {result.smt2Proof}
                    </pre>
                  ) : null}

                  {viewTab === 'cli' ? (
                    <div className="space-y-2 rounded bg-[var(--color-ink)] p-4 font-mono text-xs text-[var(--color-paper)]">
                      <p className="flex items-center gap-1.5 text-[#84e1b1]">
                        <Terminal className="h-3.5 w-3.5" />
                        Run locally with parano1d-cli &amp; pruv:
                      </p>
                      {result.cliWorkflow.map((line) => (
                        <p key={line} className="break-all">
                          $ {line}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center">
                <Code2 className="h-8 w-8 text-[var(--color-muted)]" />
                <p className="mt-3 text-base font-bold text-[var(--color-ink)]">
                  Ready to compile &amp; formally verify
                </p>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-muted)]">
                  Click &ldquo;Compile to ABI 3 &amp; Verify with Z3&rdquo; to validate every
                  parameter, run the Pruv integer core check, and inspect the reproducible Z3
                  SMT-LIB2 proof.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
