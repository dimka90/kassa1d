'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, FileUp } from 'lucide-react';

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
      if (!res.ok || !data.ok) throw new Error(data.error || 'Verification failed.');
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
      setError('File exceeds 4 MB ABI 3 receipt upload cap.');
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
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Offline O(1) receipt verifier.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Decode 699-byte NOIDOBJ3 openings offline, inspect SHA-256 commerce receipts, or verify
            any 64-character Mainnet txid live.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Opening format</p>
            <p className="font-mono-fig mt-1 text-xl text-[var(--color-ink)]">699-byte NOIDOBJ3</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Upload limit</p>
            <p className="font-mono-fig mt-1 text-xl text-[var(--color-accent-hi)]">4 MB cap</p>
          </div>
        </div>
      </div>

      <div className="audit-work-grid audit-work-grid--even">
        <section className="dusk-panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule)] pb-3">
            <label htmlFor="verify-payload" className="text-sm font-medium text-[var(--color-ink)]">
              Receipt JSON, NOIDOBJ3 hex, or Mainnet txid
            </label>
            <label className="btn btn--quiet cursor-pointer">
              <FileUp aria-hidden="true" className="h-4 w-4" />
              Upload .receipt / .json
              <input
                type="file"
                accept=".json,.receipt,.hex,.txt"
                className="visually-hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <textarea
            id="verify-payload"
            name="payload"
            rows={11}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Paste a 64-character Parano1d txid, a 699-byte NOIDOBJ3 hex opening, or a Kassa1d {"schema":"kassa1d-receipt-v1",…} receipt'
            className="kassa-input font-mono text-xs"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => runVerify()}
              disabled={verifying || !input.trim()}
              className="btn btn--primary"
            >
              {verifying ? 'Verifying…' : 'Verify proof'}
            </button>

            <button type="button" onClick={loadSampleReceipt} className="btn btn--quiet">
              Sample sealed receipt
            </button>

            <button type="button" onClick={loadSampleOpening} className="btn btn--quiet">
              Sample 699-byte NOIDOBJ3
            </button>
          </div>

          <p className="helper-slot">
            Edit any character inside a sealed receipt and re-verify to test instant tamper
            rejection.
          </p>

          {error ? <div className="dusk-alert-error">{error}</div> : null}
        </section>

        <section className="dusk-panel space-y-5">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Verification verdict</h2>
          </div>

          {result ? (
            <div className="dusk-pane-fade space-y-4">
              <div
                className={
                  result.valid
                    ? 'dusk-alert-success'
                    : result.verificationScope === 'structural-integrity-only'
                      ? 'dusk-alert-warn'
                      : 'dusk-alert-error'
                }
              >
                <p className="font-semibold">
                  {result.valid
                    ? 'Verified'
                    : result.verificationScope === 'structural-integrity-only'
                      ? 'Integrity intact (unconfirmed on Mainnet)'
                      : 'Rejected or unverified'}
                </p>
                <p className="mt-1 text-sm text-[var(--color-ink)]">{result.summary}</p>
                <p className="mt-2 font-mono text-xs text-[var(--color-muted)]">
                  Kind: {result.kind} | Scope: {result.verificationScope}
                </p>
              </div>

              {result.explorerUrl ? (
                <p>
                  <a
                    href={result.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-accent-hi)]"
                  >
                    Inspect transaction on NoidExplorer
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                  </a>
                </p>
              ) : null}

              <pre className="dusk-code max-h-[380px]">
                {JSON.stringify(result.details, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="dusk-subwell py-12 text-center">
              <p className="font-editorial text-xl text-[var(--color-ink)]">
                Waiting for proof payload.
              </p>
              <p className="mt-2 text-sm text-[var(--color-muted)]">
                Load either sample proof on the left, upload a receipt file, or paste a Mainnet
                transaction hash.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
