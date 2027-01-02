'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Home,
  KeyRound,
  Landmark,
  LogOut,
  Menu,
  PlusCircle,
  QrCode,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { KassaLogo } from '@/components/kassa-logo';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { WalletDrawer } from '@/components/wallet-drawer';
import { BRAND } from '@/config/brand';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';

const WORKSPACE_PREFIXES = ['/dashboard', '/deposit', '/escrow', '/shops', '/vault'];

const PRIMARY_NAV = [
  { href: '/dashboard', label: 'Overview', icon: Home },
  { href: '/deposit', label: 'Deposit', icon: PlusCircle },
  { href: '/escrow', label: 'Escrow', icon: ShieldCheck },
  { href: '/vault', label: 'PQ Vault', icon: Landmark },
];

const BUSINESS_NAV = [
  { href: '/shops', label: 'My Shops', icon: Store },
  { href: '/till/kola-studio', label: 'QR Till', icon: QrCode },
  { href: '/verify', label: 'Verify Receipt', icon: Check },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { authenticated, account, setWalletDrawerOpen, signOut } = useKassaAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isHome = pathname === '/';
  const isWorkspaceRoute =
    WORKSPACE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    (pathname === '/verify' && authenticated && Boolean(account));

  const walletAddress = account?.walletAddress || '';
  const userLabel = account?.email || 'Parano1d wallet';
  const userInitial = (account?.email?.[0] || 'K').toUpperCase();

  function copyAddress() {
    if (!walletAddress) return;
    navigator.clipboard.writeText(walletAddress);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  }

  // Public marketing homepage (Velvet Indigo) & public buyer checkout pages (clean monochrome)
  if (!isWorkspaceRoute || !authenticated || !account) {
    return (
      <div
        className={
          isHome
            ? 'flex min-h-screen flex-col'
            : 'kassa-app-surface flex min-h-screen flex-col'
        }
      >
        <a className="skip" href="#main">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <WalletDrawer />
      </div>
    );
  }

  // Logged-in App Workspace Shell (Docked White Left Sidebar matching Nogah, 10kobo & TekPay)
  return (
    <div className="kassa-app-surface flex min-h-screen bg-[var(--color-paper)]">
      <a className="skip" href="#main">
        Skip to content
      </a>

      {/* Persistent Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 flex-col justify-between border-r border-[var(--color-rule)] bg-[var(--color-light)] px-3.5 py-5 lg:flex">
        <div>
          <Link
            href="/"
            aria-label={`${BRAND.name} home`}
            className="inline-flex items-center gap-2.5 px-3 no-underline text-[var(--color-ink)]"
          >
            <KassaLogo size={26} />
            <span className="kassa-wordmark-text">{BRAND.name}</span>
          </Link>

          <nav aria-label="Workspace navigation" className="mt-6 space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-full px-3.5 py-2 text-sm no-underline transition-colors ${
                    active
                      ? 'bg-[var(--color-paper-2)] font-semibold text-[var(--color-ink)]'
                      : 'font-medium text-[var(--color-muted)] hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-5 border-t border-[var(--color-rule)] pt-4">
            <p className="px-3.5 pb-1.5 text-xs font-medium text-[var(--color-muted)]">
              Commerce
            </p>
            <div className="space-y-1">
              {BUSINESS_NAV.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-full px-3.5 py-2 text-sm no-underline transition-colors ${
                      active
                        ? 'bg-[var(--color-paper-2)] font-semibold text-[var(--color-ink)]'
                        : 'font-medium text-[var(--color-muted)] hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--color-rule)] pt-4">
            <p className="px-3.5 pb-1.5 text-xs font-medium text-[var(--color-muted)]">
              Account
            </p>
            <button
              type="button"
              onClick={() => setWalletDrawerOpen(true)}
              className="flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-sm font-medium text-[var(--color-muted)] transition-colors cursor-pointer hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)]"
            >
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Wallet &amp; key</span>
            </button>
          </div>
        </div>

        {/* Sidebar Account Footer */}
        <div className="border-t border-[var(--color-rule)] pt-4">
          <div className="space-y-3 px-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--color-muted)]">Wallet</span>
              <button
                type="button"
                onClick={copyAddress}
                className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--color-ink-2)] cursor-pointer hover:opacity-75"
              >
                <span>{shortParano1dAddress(walletAddress, 4)}</span>
                {copiedKey ? (
                  <Check className="h-3 w-3 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setWalletDrawerOpen(true)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer hover:opacity-80"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-xs font-semibold text-[var(--color-paper)]">
                  {userInitial}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[var(--color-ink)]">
                    {userLabel}
                  </span>
                  <span className="block truncate text-xs text-[var(--color-muted)]">
                    Parano1d Mainnet
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-full p-1.5 text-[var(--color-muted)] transition-colors cursor-pointer hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Workspace Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-light)] px-4 lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 no-underline text-[var(--color-ink)]"
          >
            <KassaLogo size={24} />
            <span className="kassa-wordmark-text">{BRAND.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWalletDrawerOpen(true)}
              className="dash-hero-chip"
            >
              {shortParano1dAddress(walletAddress, 4)}
            </button>
            <button
              type="button"
              aria-label="Toggle navigation"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-ink)] cursor-pointer hover:bg-[var(--color-paper-2)]"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {mobileOpen ? (
          <div className="border-b border-[var(--color-rule)] bg-[var(--color-light)] px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile workspace navigation">
              {[...PRIMARY_NAV, ...BUSINESS_NAV].map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-xl px-3 py-2 text-sm no-underline ${
                      active
                        ? 'bg-[var(--color-paper-2)] font-semibold text-[var(--color-ink)]'
                        : 'font-medium text-[var(--color-muted)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-1 flex items-center gap-2 border-t border-[var(--color-rule)] px-3 pt-2.5 text-left text-sm font-medium text-[var(--color-ink-2)] cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </nav>
          </div>
        ) : null}

        <main id="main" className="flex-1">
          {children}
        </main>
      </div>

      <WalletDrawer />
    </div>
  );
}
