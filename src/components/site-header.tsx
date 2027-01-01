'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { BRAND } from '@/config/brand';
import { KassaLogo } from './kassa-logo';

const NAV_ITEMS = [
  { href: '/deposit', label: 'Deposit' },
  { href: '/escrow', label: 'Pruv Escrow' },
  { href: '/verify', label: 'Verify' },
  { href: '/vault', label: 'PQ Vault' },
  { href: '/dashboard', label: 'Studio' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      router.push('/verify');
      setOpen(false);
      return;
    }
    if (cleaned.toLowerCase().startsWith('o1') && cleaned.length >= 50) {
      router.push(`/dashboard?address=${encodeURIComponent(cleaned)}`);
    } else {
      router.push(`/verify?q=${encodeURIComponent(cleaned)}`);
    }
    setOpen(false);
  }

  return (
    <header className="kassa-header">
      <div className="kassa-container kassa-header-inner">
        <Link href="/" aria-label={`${BRAND.name} home`} className="kassa-wordmark">
          <KassaLogo size={28} />
          <span className="kassa-wordmark-text">{BRAND.name}</span>
        </Link>

        <nav className="kassa-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href === '/dashboard' &&
                (pathname.startsWith('/store') || pathname.startsWith('/till')));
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

        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Inspect Parano1d address or transaction"
          className="kassa-search-bar"
        >
          <label htmlFor="header-lookup" className="visually-hidden">
            Parano1d address or transaction hash
          </label>
          <input
            id="header-lookup"
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Inspect o1… or txid"
            className="kassa-search-input"
          />
          <button type="submit" className="kassa-search-submit">
            Inspect
          </button>
        </form>

        <button
          type="button"
          className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] text-[var(--color-ink)] cursor-pointer"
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

      {open ? (
        <div className="lg:hidden border-t border-[var(--color-rule)] bg-[var(--color-paper)] py-4">
          <div className="kassa-container space-y-4">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <label htmlFor="mobile-lookup" className="visually-hidden">
                Parano1d address or transaction hash
              </label>
              <input
                id="mobile-lookup"
                name="q"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Inspect o1… address or txid"
                className="kassa-input"
              />
              <button type="submit" className="btn btn--secondary">
                Inspect
              </button>
            </form>

            <nav
              className="flex flex-col border-t border-[var(--color-rule)] pt-2"
              aria-label="Mobile navigation"
            >
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center border-b border-[var(--color-rule)] text-sm font-medium text-[var(--color-ink)] no-underline"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      ) : null}
    </header>
  );
}
