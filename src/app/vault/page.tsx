'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, ExternalLink, ShieldCheck } from 'lucide-react';
import { QrCodeBox } from '@/components/ui/qr-code-box';

interface VaultLookup {
  authorityHex: string;
  authorityInput: string;
  vaultIndex: number;
  vaultAddress: string;
  isDeployed: boolean;
  ethBalance: string;
  usdcBalance: string;
  nonce: string | null;
  verifierLiveBytes: number;
  verifierHealthy: boolean;
  factoryAddress: string;
  verifierAddress: string;
  parametersHash: string;
  basescanVaultUrl: string;
  basescanFactoryUrl: string;
  basescanVerifierUrl: string;
}

const REFERENCE_AUTHORITY = '0xf8c6160b8ab3dd4b75be94ee80237e5807d2e2241127de452c7c69513da5d7d7';
const MERCHANT_O1_SAMPLE = 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj';

export default function VaultPage() {
  const [authority, setAuthority] = useState(REFERENCE_AUTHORITY);
  const [index, setIndex] = useState('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vault, setVault] = useState<VaultLookup | null>(null);

  async function runLookup(targetAuth?: string, targetIdx?: string) {
    const authVal = (targetAuth ?? authority).trim();
    const idxVal = (targetIdx ?? index).trim() || '0';
    if (!authVal) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/vault?authority=${encodeURIComponent(authVal)}&index=${encodeURIComponent(idxVal)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Vault lookup failed.');
      setVault(data.vault);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vault lookup failed.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runLookup(REFERENCE_AUTHORITY, '0');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="kassa-container py-10">
      <div className="max-w-3xl">
        <h1 className="font-editorial text-4xl font-bold tracking-tight text-[var(--color-ink)]">
          Parano1dX Post-Quantum EVM Vault
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
          Live integration with the deployed <code className="font-mono">Parano1dFactory</code> and
          immutable <code className="font-mono">VVerifier</code> on Base Sepolia (chainId 84532).
          Derive a deterministic CREATE2 merchant treasury address directly from any Parano1d{' '}
          <code className="font-mono">o1...</code> authority commitment with zero ECDSA admin keys.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <section className="kassa-card p-6">
          <h2 className="text-base font-bold text-[var(--color-ink)]">
            Derive deterministic Base Sepolia vault
          </h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                Parano1d authority (canonical o1... address or 32-byte 0x hash)
              </label>
              <input
                type="text"
                value={authority}
                onChange={(e) => setAuthority(e.target.value)}
                className="kassa-input mt-1.5 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-2)]">
                Vault index (CREATE2 salt nonce)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={index}
                onChange={(e) => setIndex(e.target.value)}
                className="kassa-input fig mt-1.5 font-mono"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => runLookup()}
              disabled={loading}
              className="kassa-btn-primary"
            >
              <Cpu className="h-4 w-4" />
              {loading ? 'Querying Base Sepolia...' : 'Query Live Factory'}
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthority(REFERENCE_AUTHORITY);
                setIndex('0');
                runLookup(REFERENCE_AUTHORITY, '0');
              }}
              className="kassa-btn-secondary !text-xs"
            >
              Load Deployed Reference Vault
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthority(MERCHANT_O1_SAMPLE);
                setIndex('0');
                runLookup(MERCHANT_O1_SAMPLE, '0');
              }}
              className="kassa-btn-secondary !text-xs"
            >
              Derive from Kola Studio o1...
            </button>
          </div>

          {error ? (
            <div className="mt-4 rounded border border-[var(--color-error)] bg-[var(--color-error-soft)] p-3 text-xs text-[var(--color-error)]">
              {error}
            </div>
          ) : null}

          <div className="mt-6 rounded border border-[var(--color-rule)] bg-[var(--color-paper-hi)] p-4 text-xs leading-relaxed text-[var(--color-ink-2)]">
            <p className="font-semibold text-[var(--color-ink)]">
              How Kassa1d extends Parano1dX for commerce
            </p>
            <p className="mt-1.5">
              Our <code className="font-mono">contracts/parano1dx/Kassa1dTreasuryVault.sol</code>{' '}
              reuses the exact same immutable Base Sepolia{' '}
              <code className="font-mono">VVerifier</code> (64-query post-quantum FRI across 7
              stepwise transactions) and adds domain-separated ERC-20 USDC authorization so 39-chain
              1Click treasury balances remain quantum-resistant end to end.
            </p>
          </div>
        </section>

        <section className="kassa-card p-6">
          <h2 className="text-base font-bold text-[var(--color-ink)]">
            Live Base Sepolia on-chain state
          </h2>

          {vault ? (
            <div className="mt-4 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="kassa-seal">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  VVerifier Live ({vault.verifierLiveBytes.toLocaleString()} bytes)
                </span>
                <span className="font-mono text-xs font-semibold text-[var(--color-ink)]">
                  {vault.isDeployed ? 'Vault Deployed on Base Sepolia' : 'Counterfactual CREATE2 Ready'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-4 rounded border border-[var(--color-rule)] bg-[var(--color-paper-hi)] p-4 sm:flex-row">
                <QrCodeBox value={vault.vaultAddress} size={132} label="Vault CREATE2 QR" />
                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <div>
                    <p className="text-[var(--color-muted)]">Deterministic CREATE2 Vault</p>
                    <p className="mt-0.5 font-mono font-bold text-[var(--color-ink)] break-all">
                      {vault.vaultAddress}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="text-[var(--color-muted)]">Base Sepolia ETH</p>
                      <p className="fig font-mono text-base font-bold text-[var(--color-ink)]">
                        {vault.ethBalance} ETH
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--color-muted)]">Base Sepolia USDC</p>
                      <p className="fig font-mono text-base font-bold text-[var(--color-accent)]">
                        {vault.usdcBalance} USDC
                      </p>
                    </div>
                  </div>
                  {vault.nonce !== null ? (
                    <p className="font-mono text-[11px] text-[var(--color-muted)]">
                      Consumed authorization nonce: {vault.nonce}
                    </p>
                  ) : null}
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex flex-col gap-0.5 border-b border-[var(--color-rule)] pb-2">
                  <dt className="text-[var(--color-muted)]">32-byte authority commitment</dt>
                  <dd className="font-mono text-[var(--color-ink)] break-all">
                    {vault.authorityHex}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 border-b border-[var(--color-rule)] pb-2">
                  <dt className="text-[var(--color-muted)]">Deployed Parano1dFactory</dt>
                  <dd className="font-mono text-[var(--color-ink)] break-all">
                    <a
                      href={vault.basescanFactoryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-[var(--color-accent)]"
                    >
                      {vault.factoryAddress}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 border-b border-[var(--color-rule)] pb-2">
                  <dt className="text-[var(--color-muted)]">Immutable VVerifier</dt>
                  <dd className="font-mono text-[var(--color-ink)] break-all">
                    <a
                      href={vault.basescanVerifierUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-[var(--color-accent)]"
                    >
                      {vault.verifierAddress}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[var(--color-muted)]">Parameters commitment</dt>
                  <dd className="font-mono text-[var(--color-muted)] break-all">
                    {vault.parametersHash}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href={vault.basescanVaultUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="kassa-btn-secondary !min-h-9 !px-3.5 !text-xs no-underline"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                  Inspect Vault on BaseScan Sepolia
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <p className="mt-6 text-xs text-[var(--color-muted)]">
              Loading live Base Sepolia contract state...
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
