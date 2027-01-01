'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { BRAND } from '@/config/brand';
import { KassaLogo } from './kassa-logo';

const NAV_ITEMS = [
  { href: '/deposit', label: 'Deposit' },
  { href: '/store/kola-studio', label: 'Storefront' },
  { href: '/escrow', label: 'Pruv Escrow' },
  { href: '/verify', label: 'Verify Receipt' },
  { href: '/vault', label: 'PQ Vault' },
  { href: '/dashboard', label: 'Merchant Studio' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-rule)] bg-[var(--color-paper)]/95 backdrop-blur-sm">
      <div className="kassa-container flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 text-[var(--color-ink)] no-underline">
          <KassaLogo size={30} />
          <span className="font-editorial text-xl font-bold tracking-tight">{BRAND.name}</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href.startsWith('/store') && pathname.startsWith('/store'));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded px-3 py-2 text-sm font-medium no-underline transition-colors ${
                  active
                    ? 'bg-[var(--color-cotton)] text-[var(--color-ink)] border border-[var(--color-rule)]'
                    : 'text-[var(--color-ink-2)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <Link href="/dashboard" className="kassa-btn-primary !min-h-9 !px-4 !text-xs no-underline">
            Launch Store
          </Link>
        </div>

        <button
          type="button"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded border border-[var(--color-rule)] bg-[var(--color-cotton)] text-[var(--color-ink)]"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div className="md:hidden border-t border-[var(--color-rule)] bg-[var(--color-paper-hi)] px-5 py-4">
          <nav className="flex flex-col gap-1.5" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded px-3 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] no-underline"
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
