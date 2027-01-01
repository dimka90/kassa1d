'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import type { Parano1dXVaultLookup } from '@/lib/parano1dx-vault';

const REFERENCE_AUTHORITY = '0xf8c6160b8ab3dd4b75be94ee80237e5807d2e2241127de452c7c69513da5d7d7';

interface VaultClientProps {
  initialVault: Parano1dXVaultLookup | null;
}

function VaultClientInner({ initialVault }: VaultClientProps) {
  const { account } = useKassaAuth();
  const [authority, setAuthority] = useState(REFERENCE_AUTHORITY);
  const [index, setIndex] = useState('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vault, setVault] = useState<Parano1dXVaultLookup | null>(initialVault);

  useEffect(() => {
    if (!account?.walletAddress) return;
    setAuthority(account.walletAddress);
    void runLookup(account.walletAddress, '0');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.walletAddress]);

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

  return (
    <div className="kassa-container audit-shell">
      <div className="audit-head">
        <div>
          <h1>Parano1dX post-quantum vault.</h1>
          <p className="lead mt-4 text-[var(--color-muted)]">
            Derive deterministic CREATE2 Base Sepolia treasuries directly from any Parano1d o1…
            authority with zero ECDSA admin keys.
          </p>
        </div>

        <div className="dusk-panel flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Network</p>
            <p className="font-mono-fig mt-1 text-xl text-[var(--color-ink)]">
              Base Sepolia (84532)
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">VVerifier code size</p>
            <p className="font-mono-fig mt-1 text-xl text-[var(--color-accent-hi)]">
              {vault ? `${vault.verifierLiveBytes.toLocaleString()} B` : 'Live RPC'}
            </p>
          </div>
        </div>
      </div>

      <div className="audit-work-grid">
        <section className="dusk-panel space-y-5">
          <div className="border-b border-[var(--color-rule)] pb-3">
            <h2>Derive CREATE2 treasury</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="vault-authority"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                Parano1d authority (canonical o1… address or 32-byte 0x hash)
              </label>
              <input
                id="vault-authority"
                name="authority"
                type="text"
                value={authority}
                onChange={(e) => setAuthority(e.target.value)}
                className="kassa-input mt-2 font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="vault-index"
                className="block text-sm font-medium text-[var(--color-ink-2)]"
              >
                Vault index (CREATE2 salt nonce)
              </label>
              <input
                id="vault-index"
                name="vaultIndex"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={index}
                onChange={(e) => setIndex(e.target.value)}
                className="kassa-input font-mono-fig mt-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => runLookup()}
              disabled={loading}
              className="btn btn--primary"
            >
              {loading ? 'Querying Base Sepolia…' : 'Query live factory'}
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthority(REFERENCE_AUTHORITY);
                setIndex('0');
                runLookup(REFERENCE_AUTHORITY, '0');
              }}
              className="btn btn--quiet"
            >
              Deployed reference vault
            </button>

            <button
              type="button"
              onClick={() => {
                if (!account?.walletAddress) return;
                setAuthority(account.walletAddress);
                setIndex('0');
                runLookup(account.walletAddress, '0');
              }}
              className="btn btn--quiet"
            >
              My Kassa1d wallet
            </button>
          </div>

          {error ? <div className="dusk-alert-error">{error}</div> : null}

          <div className="dusk-subwell space-y-2 text-sm text-[var(--color-ink-2)]">
            <p className="font-medium text-[var(--color-ink)]">
              Kassa1dTreasuryVault.sol extension
            </p>
            <p className="text-[var(--color-muted)]">
              Reuses the immutable Base Sepolia <code className="font-mono text-xs">VVerifier</code>{' '}
              (64-query FRI across 7 stepwise transactions) and adds domain-separated ERC-20 USDC
              authorization for 39-chain merchant treasuries.
            </p>
          </div>
        </section>

        <section className="dusk-panel space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
            <h2>Live on-chain state</h2>
            {vault ? (
              <span className={vault.isDeployed ? 'dusk-pill-signal' : 'dusk-pill-apricot'}>
                {vault.isDeployed ? 'Deployed on Base Sepolia' : 'Counterfactual CREATE2'}
              </span>
            ) : null}
          </div>

          {vault ? (
            <div className="space-y-6">
              <div className="dusk-subwell flex flex-col items-start gap-6 sm:flex-row sm:items-center">
                <QrCodeBox value={vault.vaultAddress} size={136} label="Vault CREATE2 QR" />
                <div className="min-w-0 flex-1 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-[var(--color-muted)]">
                      Deterministic vault address
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--color-ink)] break-all">
                      {vault.vaultAddress}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 border-t border-[var(--color-rule)] pt-4">
                    <div>
                      <p className="text-xs text-[var(--color-muted)]">Base Sepolia ETH</p>
                      <p className="font-mono-fig mt-1 text-lg text-[var(--color-ink)]">
                        {vault.ethBalance} ETH
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--color-muted)]">Base Sepolia USDC</p>
                      <p className="font-mono-fig mt-1 text-lg text-[var(--color-accent-hi)]">
                        {vault.usdcBalance} USDC
                      </p>
                    </div>
                  </div>

                  {vault.nonce !== null ? (
                    <p className="font-mono-fig text-xs text-[var(--color-muted)]">
                      Consumed authorization nonce: {vault.nonce}
                    </p>
                  ) : null}
                </div>
              </div>

              <dl className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] text-sm">
                <div className="audit-pair-row">
                  <dt className="text-[var(--color-muted)]">32-byte authority</dt>
                  <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                    {vault.authorityHex}
                  </dd>
                </div>
                <div className="audit-pair-row">
                  <dt className="text-[var(--color-muted)]">Parano1dFactory</dt>
                  <dd className="font-mono text-xs break-all text-[var(--color-accent-hi)]">
                    <a
                      href={vault.basescanFactoryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1"
                    >
                      {vault.factoryAddress}
                      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </dd>
                </div>
                <div className="audit-pair-row">
                  <dt className="text-[var(--color-muted)]">Immutable VVerifier</dt>
                  <dd className="font-mono text-xs break-all text-[var(--color-accent-hi)]">
                    <a
                      href={vault.basescanVerifierUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1"
                    >
                      {vault.verifierAddress}
                      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </dd>
                </div>
                <div className="audit-pair-row">
                  <dt className="text-[var(--color-muted)]">Parameters hash</dt>
                  <dd className="font-mono text-xs text-[var(--color-muted)] break-all">
                    {vault.parametersHash}
                  </dd>
                </div>
              </dl>

              <p>
                <a
                  href={vault.basescanVaultUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--secondary whitespace-nowrap"
                >
                  View on BaseScan
                  <ExternalLink aria-hidden="true" className="h-4 w-4" />
                </a>
              </p>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">
              Query the live Base Sepolia Parano1dFactory to inspect vault state.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export function VaultClient(props: VaultClientProps) {
  return (
    <AuthGate
      title="Sign in to open your post-quantum vault"
      description="Continue with Google or an email code to derive a Base Sepolia vault directly from the Parano1d wallet created for your account."
    >
      <VaultClientInner {...props} />
    </AuthGate>
  );
}
