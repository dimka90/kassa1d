'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { useKassaAuth } from '@/components/kassa-auth-provider';
import { BRAND } from '@/config/brand';
import { shortParano1dAddress } from '@/lib/parano1d-bech32';
import { KassaLogo } from './kassa-logo';

const NAV_ITEMS = [
  { href: '/deposit', label: 'Deposit' },
  { href: '/escrow', label: 'Escrow' },
  { href: '/verify', label: 'Verify' },
  { href: '/vault', label: 'Vault' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { authenticated, account, signIn, setWalletDrawerOpen } = useKassaAuth();
  const navItems =
    authenticated && account
      ? [{ href: '/dashboard', label: 'Dashboard' }, ...NAV_ITEMS]
      : NAV_ITEMS;

  return (
    <header className="kassa-header-wrap">
      <div className="kassa-pill-nav">
        <Link href="/" aria-label={`${BRAND.name} home`} className="kassa-wordmark">
          <KassaLogo size={30} />
          <span className="kassa-wordmark-text">{BRAND.name}</span>
        </Link>

        <nav className="kassa-nav" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className="kassa-nav-link"
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {authenticated && account ? (
            <button
              type="button"
              onClick={() => setWalletDrawerOpen(true)}
              className="btn btn--primary btn--nav hidden sm:inline-flex"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>{shortParano1dAddress(account.walletAddress, 4)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={signIn}
              className="btn btn--primary btn--nav hidden sm:inline-flex"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper)] text-[var(--color-ink)] cursor-pointer"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {open ? (
        <div className="lg:hidden pointer-events-auto mx-auto mt-2 max-w-[920px] rounded-[24px] border border-[var(--color-rule-2)] bg-[var(--color-card)] p-4">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {[
              ...NAV_ITEMS,
              { href: '/dashboard', label: 'Merchant Dashboard' },
              { href: '/store/kola-studio', label: 'Demo Storefront' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[var(--color-ink)] no-underline hover:bg-[var(--color-paper-3)]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-[var(--color-rule)] pt-2">
              {authenticated && account ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setWalletDrawerOpen(true);
                  }}
                  className="btn btn--primary w-full whitespace-nowrap"
                >
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                  My wallet ({shortParano1dAddress(account.walletAddress, 4)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    signIn();
                  }}
                  className="btn btn--primary w-full whitespace-nowrap"
                >
                  Sign in
                </button>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
