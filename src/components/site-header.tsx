'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { BRAND } from '@/config/brand';
import { KassaLogo } from './kassa-logo';

const NAV_ITEMS = [
  { href: '/deposit', label: 'Deposit' },
  { href: '/escrow', label: 'Pruv Escrow' },
  { href: '/verify', label: 'Verify' },
  { href: '/vault', label: 'PQ Vault' },
  { href: '/store/kola-studio', label: 'Storefront' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isMerchantMode =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/escrow') ||
    pathname.startsWith('/vault') ||
    pathname.startsWith('/till');

  return (
    <header className="kassa-header-wrap">
      <div className="kassa-pill-nav">
        <div className="flex items-center gap-4">
          <Link href="/" aria-label={`${BRAND.name} home`} className="kassa-wordmark">
            <KassaLogo size={30} />
            <span className="kassa-wordmark-text">{BRAND.name}</span>
          </Link>

          <div className="kassa-mode-switch" role="navigation" aria-label="Experience mode">
            <Link
              href="/deposit"
              data-active={!isMerchantMode}
              className="kassa-mode-btn"
            >
              Buyers
            </Link>
            <Link
              href="/dashboard"
              data-active={isMerchantMode}
              className="kassa-mode-btn"
            >
              Merchants
            </Link>
          </div>
        </div>

        <nav className="kassa-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href.startsWith('/store') && pathname.startsWith('/store'));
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
          <Link href="/dashboard" className="btn btn--nav hidden sm:inline-flex">
            <span>Launch Store</span>
            <span className="btn-nav-circle" aria-hidden="true">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </Link>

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
        <div className="lg:hidden pointer-events-auto mx-auto mt-2 max-w-[1120px] rounded-[24px] border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] p-4 shadow-2xl">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {[...NAV_ITEMS, { href: '/dashboard', label: 'Merchant Studio' }].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[var(--color-ink)] no-underline hover:bg-[var(--color-paper-3)]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
