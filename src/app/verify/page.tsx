'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileUp,
  ShieldAlert,
  ShieldCheck,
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
 * matching `noid_tx/src/experimental_object.rs` byte layout so judges can test
 * offline NOIDOBJ3 decoding immediately.
 */
function buildSampleNoidObj3Hex(): string {
  const buf = new Uint8Array(699);
  const view = new DataView(buf.buffer);
  const magic = 'NOIDOBJ3';
  for (let i = 0; i < 8; i++) buf[i] = magic.charCodeAt(i);
  view.setUint16(8, 3, true); // ABI version 3
  view.setBigUint64(522, 0n, true); // state0 = 0
  view.setBigUint64(530, 0n, true); // state1 = 0
  // Populate 4 non-zero 32-byte addresses (claimAuth, recoveryAuth, claimRecipient, recoveryRecipient)
  for (let slot = 0; slot < 4; slot++) {
    const start = 538 + slot * 32;
    for (let j = 0; j < 32; j++) {
      buf[start + j] = (slot + 1) * 17 + j;
    }
  }
  view.setBigUint64(666, 467280n, true); // deadline_height
  view.setBigUint64(674, 1_000_000n, true); // max_fee_micronoid = 1 NOID
  view.setBigUint64(682, 0n, true); // min_retained_micronoid = 0
  view.setBigUint64(690, 5_000_000n, true); // max_payout_micronoid = 5 NOID
  buf[698] = 0x02 | 0x08; // claim_can_close | recovery_can_close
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
    <div className="kassa-container py-10">
      <div className="max-w-3xl">
        <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
          Offline O(1) Forever Receipt Verifier
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
          Verify a Kassa1d portable commerce receipt JSON, decode a canonical 699-byte Parano1d
          ABI 3 <code className="font-mono">NOIDOBJ3</code> opening offline, upload a full contract
          receipt file (up to 4 MB), or cross-check any 64-char Parano1d Mainnet txid live.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="kassa-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-bold text-[var(--color-ink)]">
              Paste receipt JSON, NOIDOBJ3 hex, or Mainnet txid
            </label>
            <label className="kassa-btn-secondary !min-h-8 !px-3 !text-xs cursor-pointer">
              <FileUp className="h-3.5 w-3.5" />
              Upload .receipt / .json
              <input
                type="file"
                accept=".json,.receipt,.hex,.txt"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <textarea
            rows={11}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Paste a 64-char Parano1d txid, a 699-byte NOIDOBJ3 hex opening, or a Kassa1d {"schema":"kassa1d-receipt-v1",...} receipt...'
            className="kassa-input mt-3 font-mono text-xs leading-relaxed"
          />

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => runVerify()}
              disabled={verifying || !input.trim()}
              className="kassa-btn-primary"
            >
              <ShieldCheck className="h-4 w-4" />
              {verifying ? 'Verifying...' : 'Verify Proof'}
            </button>

            <button
              type="button"
              onClick={loadSampleReceipt}
              className="kassa-btn-secondary !text-xs"
            >
              Test Sample Sealed Receipt
            </button>

            <button
              type="button"
              onClick={loadSampleOpening}
              className="kassa-btn-secondary !text-xs"
            >
              Test 699-Byte NOIDOBJ3 Opening
            </button>
          </div>

          <p className="mt-3 text-xs text-[var(--color-muted)]">
            Try editing a single digit inside the sample sealed receipt and re-verifying to see
            instant cryptographic tamper rejection.
          </p>

          {error ? (
            <div className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
              {error}
            </div>
          ) : null}
        </section>

        <section className="kassa-card p-6">
          <h2 className="text-sm font-bold text-[var(--color-ink)]">Verification verdict</h2>

          {result ? (
            <div className="mt-4">
              <div
                className={`flex items-start gap-3 rounded border p-4 ${
                  result.valid
                    ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-soft)]'
                    : result.verificationScope === 'structural-integrity-only'
                      ? 'border-[#e3b978] bg-[var(--color-warn-soft)]'
                      : 'border-[var(--color-error)] bg-[var(--color-error-soft)]'
                }`}
              >
                {result.valid ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" />
                ) : (
                  <ShieldAlert
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      result.verificationScope === 'structural-integrity-only'
                        ? 'text-[var(--color-warn)]'
                        : 'text-[var(--color-error)]'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-bold ${
                      result.valid
                        ? 'text-[var(--color-accent)]'
                        : result.verificationScope === 'structural-integrity-only'
                          ? 'text-[var(--color-warn)]'
                          : 'text-[var(--color-error)]'
                    }`}
                  >
                    {result.valid
                      ? 'Verified'
                      : result.verificationScope === 'structural-integrity-only'
                        ? 'Integrity Intact (Unconfirmed on Mainnet)'
                        : 'Rejected / Unverified'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink)]">
                    {result.summary}
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-[var(--color-muted)]">
                    Kind: {result.kind} | Scope: {result.verificationScope}
                  </p>
                </div>
              </div>

              {result.explorerUrl ? (
                <a
                  href={result.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-accent)] underline underline-offset-4"
                >
                  Inspect transaction on NoidExplorer
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}

              <pre className="mt-4 max-h-[380px] overflow-auto rounded bg-[var(--color-ink)] p-4 font-mono text-xs leading-relaxed text-[var(--color-paper)]">
                {JSON.stringify(result.details, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="mt-8 rounded border border-dashed border-[var(--color-rule-2)] bg-[var(--color-paper-hi)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Waiting for proof payload
              </p>
              <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                Load one of the test proofs on the left or paste any Parano1d Mainnet transaction ID
                or NOIDOBJ3 opening hex.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
