'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';
import type { Parano1dXVaultLookup } from '@/lib/parano1dx-vault';

const REFERENCE_AUTHORITY = '0xf8c6160b8ab3dd4b75be94ee80237e5807d2e2241127de452c7c69513da5d7d7';

function vaultCacheKey(auth: string, idx: string): string {
  return `kassa1d_vault_${auth.trim().toLowerCase()}_${idx.trim() || '0'}`;
}

function readCachedVault(auth: string, idx: string): Parano1dXVaultLookup | null {
  if (typeof window === 'undefined' || !auth.trim()) return null;
  try {
    const raw = window.sessionStorage.getItem(vaultCacheKey(auth, idx));
    if (!raw) return null;
    return JSON.parse(raw) as Parano1dXVaultLookup;
  } catch {
    return null;
  }
}

function writeCachedVault(auth: string, idx: string, vault: Parano1dXVaultLookup): void {
  if (typeof window === 'undefined' || !auth.trim()) return;
  try {
    window.sessionStorage.setItem(vaultCacheKey(auth, idx), JSON.stringify(vault));
  } catch {
    // Ignore storage quota errors
  }
}

interface VaultClientProps {
  initialVault: Parano1dXVaultLookup | null;
}

function VaultClientInner({ initialVault }: VaultClientProps) {
  const { account } = useKassaAuth();
  const initialAuth = account?.walletAddress || REFERENCE_AUTHORITY;
  const [authority, setAuthority] = useState(initialAuth);
  const [index, setIndex] = useState('0');
  const [vault, setVault] = useState<Parano1dXVaultLookup | null>(
    () => readCachedVault(initialAuth, '0') || initialVault
  );
  const [loading, setLoading] = useState(() => !(readCachedVault(initialAuth, '0') || initialVault));
  const [error, setError] = useState('');
  const [copiedVault, setCopiedVault] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    const targetAuth = account?.walletAddress || REFERENCE_AUTHORITY;
    setAuthority(targetAuth);
    const cached = readCachedVault(targetAuth, '0');
    if (cached) {
      setVault(cached);
      setLoading(false);
      void runLookup(targetAuth, '0', true);
    } else {
      void runLookup(targetAuth, '0', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.walletAddress]);

  async function runLookup(targetAuth?: string, targetIdx?: string, silent = false) {
    const authVal = (targetAuth ?? authority).trim();
    const idxVal = (targetIdx ?? index).trim() || '0';
    if (!authVal) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/vault?authority=${encodeURIComponent(authVal)}&index=${encodeURIComponent(idxVal)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load vault.');
      setVault(data.vault);
      writeCachedVault(authVal, idxVal, data.vault);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Could not load vault.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  const isOwnWallet = Boolean(account?.walletAddress && authority === account.walletAddress);
  const isReference = authority === REFERENCE_AUTHORITY;

  return (
    <div className="mx-auto max-w-[760px] px-5 py-7 sm:px-8 sm:py-9">
      {/* Compact Header */}
      <div>
        <h1 className="!text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:!text-2xl">
          PQ Vault
        </h1>
        <p className="mt-1 text-xs text-[var(--color-muted)] sm:text-sm">
          Your post-quantum treasury on Base Sepolia.
        </p>
      </div>

      {/* Single Clean White Treasury Card */}
      <section className="dash-card mt-5">
        {/* Balance Section */}
        <div className="p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">Treasury balance</p>

            {vault ? (
              <a
                href={vault.basescanVaultUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-muted)] no-underline hover:text-[var(--color-ink)]"
              >
                <span>View on BaseScan</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          <p className="font-editorial mt-2 flex items-baseline gap-2 text-4xl font-bold tracking-tight tabular-nums text-[var(--color-ink)]">
            {loading ? (
              'Syncing…'
            ) : vault ? (
              <>
                <span>{vault.usdcBalance}</span>
                <span className="text-xl font-semibold tracking-normal text-[var(--color-muted)]">
                  USDC
                </span>
              </>
            ) : (
              'Syncing…'
            )}
          </p>

          <p className="mt-1.5 text-sm font-medium tabular-nums text-[var(--color-muted)]">
            {loading ? 'Checking Base Sepolia…' : vault ? `${vault.ethBalance} ETH` : ''}
          </p>

          {error ? <div className="dusk-alert-error mt-4">{error}</div> : null}
        </div>

        {/* Clean Receive & QR Section (Directly inside card, zero nested box clutter) */}
        {vault ? (
          <div className="flex flex-col items-start gap-6 border-t border-[var(--color-rule)] p-6 sm:flex-row sm:items-center sm:p-7">
            <QrCodeBox value={vault.vaultAddress} size={132} />

            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <p className="text-xs font-medium text-[var(--color-muted)]">
                  Deposit address (Base Sepolia · Vault #{index})
                </p>
                <p className="mt-1 font-mono text-xs text-[var(--color-ink)] break-all">
                  {vault.vaultAddress}
                </p>
              </div>

              <p className="text-xs text-[var(--color-muted)]">
                Linked to{' '}
                <span className="font-medium text-[var(--color-ink)]">
                  {authority.startsWith('o1')
                    ? shortParano1dAddress(authority, 5)
                    : 'Reference vault'}
                </span>
                . Send Base Sepolia USDC or ETH here to fund.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(vault.vaultAddress);
                    setCopiedVault(true);
                    setTimeout(() => setCopiedVault(false), 1800);
                  }}
                  className="btn btn--primary"
                >
                  {copiedVault ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy address
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSwitcherOpen((v) => !v)}
                  className="btn btn--quiet"
                >
                  {switcherOpen ? 'Hide options' : 'Switch vault'}
                </button>
              </div>
            </div>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-start gap-6 border-t border-[var(--color-rule)] p-6 sm:flex-row sm:items-center sm:p-7">
            <div
              aria-hidden="true"
              className="h-[156px] w-[156px] shrink-0 animate-pulse rounded-2xl bg-[var(--color-paper-2)]"
            />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="h-3 w-48 animate-pulse rounded-full bg-[var(--color-paper-2)]" />
              <div className="h-4 w-72 max-w-full animate-pulse rounded-full bg-[var(--color-paper-2)]" />
              <div className="h-3 w-64 max-w-full animate-pulse rounded-full bg-[var(--color-paper-2)]" />
              <div className="h-11 w-36 animate-pulse rounded-full bg-[var(--color-paper-2)]" />
            </div>
          </div>
        ) : null}

        {/* Optional Vault Switcher (Only opens when requested) */}
        {switcherOpen ? (
          <div className="space-y-4 border-t border-[var(--color-rule)] bg-[var(--color-paper)] px-6 py-5 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="kassa-groove" role="tablist" aria-label="Vault owner">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isOwnWallet}
                  onClick={() => {
                    if (!account?.walletAddress) return;
                    setAuthority(account.walletAddress);
                    setIndex('0');
                    void runLookup(account.walletAddress, '0');
                  }}
                  className="kassa-groove-item"
                >
                  My wallet
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isReference}
                  onClick={() => {
                    setAuthority(REFERENCE_AUTHORITY);
                    setIndex('0');
                    void runLookup(REFERENCE_AUTHORITY, '0');
                  }}
                  className="kassa-groove-item"
                >
                  Reference vault
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[var(--color-muted)]">Slot</span>
                {['0', '1', '2'].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setIndex(slot);
                      void runLookup(authority, slot);
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition cursor-pointer ${
                      index === slot
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper)]'
                        : 'border-[var(--color-rule)] bg-[var(--color-light)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                    }`}
                  >
                    #{slot}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runLookup();
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4"
            >
              <div className="sm:col-span-3">
                <label
                  htmlFor="vault-authority"
                  className="block text-xs font-medium text-[var(--color-ink-2)]"
                >
                  Custom Parano1d wallet or 0x authority
                </label>
                <input
                  id="vault-authority"
                  type="text"
                  value={authority}
                  onChange={(e) => setAuthority(e.target.value)}
                  className="app-input mt-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex items-end">
                <button type="submit" disabled={loading} className="btn btn--primary w-full">
                  {loading ? 'Checking…' : 'Look up'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Quiet Collapsible Technical Footer */}
        <div className="border-t border-[var(--color-rule)] px-6 py-3.5 sm:px-7">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
            >
              <span>Contract details</span>
              {detailsOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <span className="text-xs text-[var(--color-muted)]">Base Sepolia</span>
          </div>

          {detailsOpen && vault ? (
            <dl className="mt-4 divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] text-sm">
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">32-byte authority</dt>
                <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                  {vault.authorityHex}
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Parano1dFactory</dt>
                <dd className="font-mono text-xs break-all text-[var(--color-ink)]">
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
                <dd className="font-mono text-xs break-all text-[var(--color-ink)]">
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
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function VaultClient(props: VaultClientProps) {
  return (
    <AuthGate
      title="Sign in to open your vault"
      description="Continue with Google or a 6-digit email code to access the Base Sepolia vault linked to your Parano1d wallet."
    >
      <VaultClientInner {...props} />
    </AuthGate>
  );
}
