'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, LogOut, RefreshCw, Store, Wallet, X } from 'lucide-react';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { QrCodeBox } from '@/components/ui/qr-code-box';
import { formatCleanNumber, shortParano1dAddress } from '@/lib/parano1d-bech32';

export function WalletDrawer() {
  const {
    authenticated,
    account,
    walletDrawerOpen,
    setWalletDrawerOpen,
    signOut,
    exportMasterSecret,
    importMasterSecret,
  } = useKassaAuth();

  const [balanceNoid, setBalanceNoid] = useState<string>('0');
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [revealedSecret, setRevealedSecret] = useState('');
  const [revealBusy, setRevealBusy] = useState(false);
  const [revealErr, setRevealErr] = useState('');

  const [showImport, setShowImport] = useState(false);
  const [importHex, setImportHex] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');

  const walletAddress = account?.walletAddress || '';

  async function refreshBalance(addr: string) {
    if (!addr) return;
    setBalanceLoading(true);
    try {
      const res = await fetch(`/api/parano1d/address?address=${encodeURIComponent(addr)}`);
      const data = await res.json();
      if (res.ok && data.ok && data.snapshot) {
        setBalanceNoid(String(data.snapshot.balanceNoid ?? '0'));
      }
    } catch {
      // Keep previous balance display if network is momentarily unreachable
    } finally {
      setBalanceLoading(false);
    }
  }

  useEffect(() => {
    if (walletDrawerOpen && walletAddress) {
      void refreshBalance(walletAddress);
    }
    if (!walletDrawerOpen) {
      setRevealedSecret('');
      setRevealErr('');
      setImportHex('');
      setImportErr('');
      setImportMsg('');
      setShowImport(false);
    }
  }, [walletDrawerOpen, walletAddress]);

  useEffect(() => {
    if (!revealedSecret) return;
    const timer = setTimeout(() => setRevealedSecret(''), 60_000);
    return () => clearTimeout(timer);
  }, [revealedSecret]);

  if (!walletDrawerOpen || !authenticated || !account) return null;

  async function handleCopyAddress() {
    await navigator.clipboard.writeText(walletAddress);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  }

  async function handleRevealSecret() {
    if (revealedSecret) {
      setRevealedSecret('');
      return;
    }
    setRevealBusy(true);
    setRevealErr('');
    try {
      const { masterSecretHex } = await exportMasterSecret();
      setRevealedSecret(masterSecretHex);
    } catch (err) {
      setRevealErr(err instanceof Error ? err.message : 'Could not reveal your secret key.');
    } finally {
      setRevealBusy(false);
    }
  }

  async function handleCopySecret() {
    if (!revealedSecret) return;
    await navigator.clipboard.writeText(revealedSecret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 1800);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImportBusy(true);
    setImportErr('');
    setImportMsg('');
    try {
      const updated = await importMasterSecret(importHex);
      setImportHex('');
      setShowImport(false);
      setRevealedSecret('');
      setImportMsg(`Wallet switched to ${shortParano1dAddress(updated.walletAddress)}.`);
      await refreshBalance(updated.walletAddress);
    } catch (err) {
      setImportErr(
        err instanceof Error ? err.message : 'Enter a valid 64-character Parano1d secret key.'
      );
    } finally {
      setImportBusy(false);
    }
  }

  return (
    <div
      className="kassa-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Your Kassa1d wallet"
      onClick={(e) => {
        if (e.target === e.currentTarget) setWalletDrawerOpen(false);
      }}
    >
      <div className="kassa-drawer-panel">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[var(--color-ink)]">Your Kassa1d Wallet</h2>
              <p className="text-xs text-[var(--color-muted)]">
                {account.email || 'Signed in with Privy'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWalletDrawerOpen(false)}
            aria-label="Close wallet"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Balance + Address */}
        <div className="mt-5 rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-muted)]">
              Parano1d Mainnet balance
            </span>
            <button
              type="button"
              onClick={() => void refreshBalance(walletAddress)}
              disabled={balanceLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent-deep)] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${balanceLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
          <p className="font-mono-fig mt-1.5 text-3xl font-bold text-[var(--color-ink)]">
            {formatCleanNumber(balanceNoid)}{' '}
            <span className="text-base font-semibold text-[var(--color-accent-deep)]">NOID</span>
          </p>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--color-rule)] bg-[var(--color-card)] px-3 py-2.5">
            <span className="font-mono text-xs text-[var(--color-ink-2)] truncate">
              {walletAddress}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-accent-deep)] cursor-pointer"
            >
              {copiedAddr ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {account.walletSource === 'imported'
              ? 'Imported from your Parano1d secret key. New shops use this address automatically.'
              : 'Created automatically for your account. Every shop you open settles straight here.'}
          </p>
        </div>

        {/* Receive QR */}
        <div className="mt-5 flex flex-col items-center rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-card)] p-4">
          <QrCodeBox
            value={walletAddress}
            size={156}
            label="Scan with the Parano1d wallet app"
            sublabel={shortParano1dAddress(walletAddress)}
          />
        </div>

        {/* Quick Actions */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Link
            href="/dashboard"
            onClick={() => setWalletDrawerOpen(false)}
            className="btn btn--primary"
          >
            <Store className="h-4 w-4" aria-hidden="true" />
            Dashboard
          </Link>
          <Link
            href="/deposit"
            onClick={() => setWalletDrawerOpen(false)}
            className="btn btn--secondary"
          >
            Deposit
          </Link>
        </div>

        {/* Secret Key Backup & Portability */}
        <div className="mt-6 space-y-3 border-t border-[var(--color-rule)] pt-5">
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            Use this wallet in the Parano1d app
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            Your 64-character secret key opens this exact same address in the official Parano1d
            desktop app, Android app, or hackathon site. Keep it private.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRevealSecret()}
              disabled={revealBusy}
              className="btn btn--quiet"
            >
              {revealedSecret ? (
                <>
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                  Hide secret key
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  {revealBusy ? 'Unlocking...' : 'Reveal secret key'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowImport((v) => !v);
                setImportErr('');
                setImportMsg('');
              }}
              className="btn btn--quiet"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Import existing key
            </button>
          </div>

          {revealErr ? <div className="dusk-alert-error">{revealErr}</div> : null}

          {revealedSecret ? (
            <div className="space-y-2 rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] p-3">
              <p className="font-mono text-xs break-all text-[var(--color-ink)]">
                {revealedSecret}
              </p>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--color-muted)]">Auto-hides in 60 seconds</span>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent-deep)] cursor-pointer"
                >
                  {copiedSecret ? 'Copied' : 'Copy secret key'}
                </button>
              </div>
            </div>
          ) : null}

          {importMsg ? <div className="dusk-alert-success">{importMsg}</div> : null}

          {showImport ? (
            <form
              onSubmit={handleImport}
              className="space-y-3 rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] p-3"
            >
              <label htmlFor="import-master-key" className="block text-xs font-medium text-[var(--color-ink)]">
                Paste your 64-character Parano1d secret key
              </label>
              <textarea
                id="import-master-key"
                rows={2}
                value={importHex}
                onChange={(e) => setImportHex(e.target.value)}
                placeholder="64 hex characters from the Parano1d app or hackathon wallet"
                className="kassa-input font-mono text-xs"
                required
              />
              {importErr ? <div className="dusk-alert-error">{importErr}</div> : null}
              <button type="submit" disabled={importBusy} className="btn btn--primary w-full">
                {importBusy ? 'Importing...' : 'Use this Parano1d wallet'}
              </button>
            </form>
          ) : null}
        </div>

        {/* Sign Out */}
        <div className="mt-6 border-t border-[var(--color-rule)] pt-4">
          <button
            type="button"
            onClick={() => void signOut()}
            className="btn btn--quiet w-full"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
