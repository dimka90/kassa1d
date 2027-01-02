'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';
import type { Parano1dXVaultLookup } from '@/lib/parano1dx-vault';

const REFERENCE_AUTHORITY = '0xf8c6160b8ab3dd4b75be94ee80237e5807d2e2241127de452c7c69513da5d7d7';

interface VaultClientProps {
  initialVault: Parano1dXVaultLookup | null;
}

function shortHex(addr: string): string {
  if (!addr || addr.length < 14) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
}

function VaultClientInner({ initialVault }: VaultClientProps) {
  const { account } = useKassaAuth();
  const [authority, setAuthority] = useState(REFERENCE_AUTHORITY);
  const [index, setIndex] = useState('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vault, setVault] = useState<Parano1dXVaultLookup | null>(initialVault);
  const [copiedVault, setCopiedVault] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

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
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load vault details.');
      setVault(data.vault);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load vault details.');
    } finally {
      setLoading(false);
    }
  }

  const isOwnWallet = Boolean(account?.walletAddress && authority === account.walletAddress);
  const isReference = authority === REFERENCE_AUTHORITY;

  return (
    <div className="kassa-container pt-6 pb-16">
      <div className="mx-auto max-w-[920px] space-y-5">
        <section className="dash-card">
          {/* Velvet Indigo Treasury Header */}
          <div className="dash-balance-hero">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-[var(--color-field-muted)]">
                Post-quantum treasury · Base Sepolia
              </p>

              {vault ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-field-chip)] px-3 py-1 text-xs font-semibold text-[var(--color-field-ink)] whitespace-nowrap">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {vault.isDeployed ? 'Deployed on-chain' : 'Ready to fund'}
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-editorial flex items-baseline gap-2 !text-4xl font-bold tracking-tight tabular-nums text-[var(--color-field-ink)] sm:!text-5xl">
                  {loading ? (
                    'Syncing…'
                  ) : vault ? (
                    <>
                      <span>{vault.usdcBalance}</span>
                      <span className="text-2xl font-semibold tracking-normal opacity-85 sm:text-3xl">
                        USDC
                      </span>
                    </>
                  ) : (
                    'Syncing…'
                  )}
                </h1>
                <p className="mt-2.5 text-sm font-semibold tabular-nums text-[var(--color-field-muted)]">
                  {loading ? 'Querying Base Sepolia…' : vault ? `${vault.ethBalance} ETH` : 'Base Sepolia testnet'}
                </p>
              </div>

              {vault ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(vault.vaultAddress);
                      setCopiedVault(true);
                      setTimeout(() => setCopiedVault(false), 1800);
                    }}
                    className="dash-hero-chip"
                  >
                    <span>{shortHex(vault.vaultAddress)}</span>
                    {copiedVault ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                    )}
                  </button>

                  <a
                    href={vault.basescanVaultUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="dash-hero-chip no-underline"
                  >
                    <span>BaseScan</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </div>
          </div>

          {/* Source & Vault Slot Bar */}
          <div className="dash-info-row flex-wrap">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!account?.walletAddress) return;
                  setAuthority(account.walletAddress);
                  setIndex('0');
                  void runLookup(account.walletAddress, '0');
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isOwnWallet
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                    : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                }`}
              >
                My wallet
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthority(REFERENCE_AUTHORITY);
                  setIndex('0');
                  void runLookup(REFERENCE_AUTHORITY, '0');
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isReference
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                    : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                }`}
              >
                Live reference vault
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--color-muted)]">Vault slot</span>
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
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                      : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)]'
                  }`}
                >
                  #{slot}
                </button>
              ))}
            </div>
          </div>

          {/* Main Receive & Deposit Panel */}
          <div className="p-6 sm:p-7 space-y-5">
            {error ? <div className="dusk-alert-error">{error}</div> : null}

            {vault ? (
              <div className="flex flex-col items-start gap-6 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-5 sm:flex-row sm:items-center">
                <QrCodeBox value={vault.vaultAddress} size={136} label="Vault deposit QR" />

                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--color-muted)]">
                      Deterministic Base Sepolia vault address
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--color-ink)] break-all">
                      {vault.vaultAddress}
                    </p>
                  </div>

                  <p className="text-sm text-[var(--color-muted)]">
                    Derived directly from{' '}
                    <span className="font-medium text-[var(--color-ink)]">
                      {authority.startsWith('o1')
                        ? shortParano1dAddress(authority, 5)
                        : shortHex(authority)}
                    </span>{' '}
                    with zero ECDSA admin keys. Send Base Sepolia USDC or ETH here to fund this
                    treasury.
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
                      {copiedVault ? 'Copied address' : 'Copy vault address'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomOpen((v) => !v)}
                      className="btn btn--quiet"
                    >
                      Custom address
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-6 text-sm text-[var(--color-muted)]">
                Loading your Base Sepolia treasury…
              </p>
            )}

            {customOpen ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLookup();
                }}
                className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-4 sm:grid-cols-4"
              >
                <div className="sm:col-span-3">
                  <label
                    htmlFor="vault-authority"
                    className="block text-xs font-medium text-[var(--color-ink-2)]"
                  >
                    Parano1d o1… wallet or 32-byte 0x hash
                  </label>
                  <input
                    id="vault-authority"
                    type="text"
                    value={authority}
                    onChange={(e) => setAuthority(e.target.value)}
                    className="kassa-input mt-1.5 font-mono text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn btn--primary w-full"
                  >
                    {loading ? 'Checking…' : 'Look up'}
                  </button>
                </div>
              </form>
            ) : null}
          </div>

          {/* Collapsible On-Chain Technical Details */}
          <div className="border-t border-[var(--color-rule)] bg-[var(--color-paper)] px-6 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDetailsOpen((v) => !v)}
                aria-expanded={detailsOpen}
                className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-2)] cursor-pointer hover:text-[var(--color-accent-deep)]"
              >
                <span>Contract details</span>
                {detailsOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {vault ? (
                <span className="text-xs tabular-nums text-[var(--color-muted)]">
                  Base Sepolia (84532), {vault.verifierLiveBytes.toLocaleString()} B verifier
                </span>
              ) : null}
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
                  <dd className="font-mono text-xs break-all text-[var(--color-accent-deep)]">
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
                  <dd className="font-mono text-xs break-all text-[var(--color-accent-deep)]">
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
