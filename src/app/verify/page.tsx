'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileUp,
  ShieldAlert,
} from 'lucide-react';

interface VerifyResult {
  valid: boolean;
  kind: string;
  verificationScope: string;
  summary: string;
  details: Record<string, unknown>;
  explorerUrl?: string;
}

async function createSampleSealedReceipt(): Promise<string> {
  const payload = {
    schema: 'kassa1d-receipt-v1',
    receiptId: 'rcpt_9f4a2bc21801',
    orderId: 'KS-4091',
    shopSlug: 'kola-studio',
    shopName: 'Kola Studio Goods',
    item: 'Studio Ceramic Pour-Over',
    amountNoid: '48 NOID',
    merchantAddress: 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj',
    txHash: '0'.repeat(64),
    paymentRail: 'Base USDC to NOID (1Click)',
    escrowContract: {
      templateId: 'kassa_escrow',
      contractName: 'KassaBuyerEscrow',
      expiryHeight: 467280,
      z3ProofDigest: 'sat-unsat-abi3-qf-bv',
    },
    issuedAt: '2027-01-01T10:00:00.000Z',
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return JSON.stringify({ ...payload, commitmentSha256: hex }, null, 2);
}

/**
 * Generates a valid canonical 699-byte NOIDOBJ3 sample opening hex in the browser
 * matching `noid_tx/src/experimental_object.rs` byte layout.
 */
function buildSampleNoidObj3Hex(): string {
  const buf = new Uint8Array(699);
  const view = new DataView(buf.buffer);
  const magic = 'NOIDOBJ3';
  for (let i = 0; i < 8; i++) buf[i] = magic.charCodeAt(i);
  view.setUint16(8, 3, true);
  view.setBigUint64(522, 0n, true);
  view.setBigUint64(530, 0n, true);
  for (let slot = 0; slot < 4; slot++) {
    const start = 538 + slot * 32;
    for (let j = 0; j < 32; j++) {
      buf[start + j] = (slot + 1) * 17 + j;
    }
  }
  view.setBigUint64(666, 467280n, true);
  view.setBigUint64(674, 1_000_000n, true);
  view.setBigUint64(682, 0n, true);
  view.setBigUint64(690, 5_000_000n, true);
  buf[698] = 0x02 | 0x08;
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function VerifyPage() {
  const [input, setInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  async function runVerify(override?: string) {
    const target = (override ?? input).trim();
    if (!target) return;
    setVerifying(true);
    setError('');
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: target }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not verify this proof.');
      setResult(data.verification);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification error.');
    } finally {
      setVerifying(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q')?.trim();
    if (q) {
      setInput(q);
      void runVerify(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleFileUpload(file: File | null) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('File is too large. Please upload a receipt under 4 MB.');
      return;
    }
    const text = await file.text();
    setInput(text.trim());
    await runVerify(text.trim());
  }

  async function loadSampleReceipt() {
    const sample = await createSampleSealedReceipt();
    setInput(sample);
    await runVerify(sample);
  }

  async function loadSampleOpening() {
    const hex = buildSampleNoidObj3Hex();
    setInput(hex);
    await runVerify(hex);
  }

  return (
    <div className="mx-auto max-w-[820px] px-5 py-7 sm:px-8 sm:py-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
            Verify Receipt
          </h1>
          <p className="mt-1 text-xs text-[var(--color-muted)] sm:text-sm">
            Check any Kassa1d receipt, Parano1d transaction ID, or offline contract proof.
          </p>
        </div>

        <label className="btn btn--quiet cursor-pointer">
          <FileUp aria-hidden="true" className="h-4 w-4" />
          Upload file
          <input
            type="file"
            accept=".json,.receipt,.hex,.txt"
            className="visually-hidden"
            onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
          />
        </label>
      </div>

      <section className="dash-card mt-5 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="verify-payload"
            className="text-xs font-medium text-[var(--color-ink-2)]"
          >
            Receipt JSON, proof hex, or Parano1d txid
          </label>
          {input ? (
            <button
              type="button"
              onClick={() => {
                setInput('');
                setResult(null);
                setError('');
              }}
              className="text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
            >
              Clear
            </button>
          ) : null}
        </div>

        <textarea
          id="verify-payload"
          name="payload"
          rows={6}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste a Parano1d transaction ID, a Kassa1d receipt JSON, or a contract proof…"
          className="app-input font-mono text-xs"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runVerify()}
            disabled={verifying || !input.trim()}
            className="btn btn--primary"
          >
            {verifying ? 'Checking…' : 'Verify proof'}
          </button>

          <button type="button" onClick={loadSampleReceipt} className="btn btn--quiet">
            Sample receipt
          </button>

          <button type="button" onClick={loadSampleOpening} className="btn btn--quiet">
            Sample offline proof
          </button>
        </div>

        <p className="text-xs text-[var(--color-muted)]">
          Edit any character inside a sample receipt and re-verify to test instant tamper rejection.
        </p>

        {error ? <div className="dusk-alert-error">{error}</div> : null}

        {result ? (
          <div className="dusk-pane-fade space-y-4 border-t border-[var(--color-rule)] pt-4">
            <div
              className={
                result.valid
                  ? 'dusk-alert-success'
                  : result.verificationScope === 'structural-integrity-only'
                    ? 'dusk-alert-warn'
                    : 'dusk-alert-error'
              }
            >
              <div className="flex items-start gap-2.5">
                {result.valid ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : result.verificationScope === 'structural-integrity-only' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {result.valid
                      ? 'Proof verified'
                      : result.verificationScope === 'structural-integrity-only'
                        ? 'Receipt intact (not yet settled on Mainnet)'
                        : 'Invalid or tampered proof'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-ink)]">{result.summary}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDetailsOpen((v) => !v)}
                aria-expanded={detailsOpen}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-ink)]"
              >
                <span>Decoded proof fields</span>
                {detailsOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              {result.explorerUrl ? (
                <a
                  href={result.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-ink)] no-underline hover:underline"
                >
                  View on NoidExplorer
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>

            {detailsOpen ? (
              <pre className="dusk-code max-h-[340px]">
                {JSON.stringify(result.details, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
