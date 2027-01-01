import Link from 'next/link';
import { BRAND } from '@/config/brand';
import { KassaLogo } from './kassa-logo';

export function SiteFooter() {
  return (
    <footer className="kassa-footer">
      <div className="kassa-container">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3">
            <Link href="/" className="kassa-wordmark">
              <KassaLogo size={32} />
              <span className="font-editorial text-2xl font-bold text-[var(--color-ink)]">
                {BRAND.name}
              </span>
            </Link>
            <p className="max-w-md text-sm text-[var(--color-muted)]">
              Proof-native commerce and cross-chain settlement on Parano1d. Built for BEYONDQUANTUM
              Finance and Payments.
            </p>
          </div>

          <nav className="flex flex-wrap gap-6 text-sm text-[var(--color-ink-2)]" aria-label="Footer navigation">
            <Link href="/deposit" className="no-underline hover:text-[var(--color-accent)]">
              Deposit
            </Link>
            <Link href="/escrow" className="no-underline hover:text-[var(--color-accent)]">
              Pruv Escrow
            </Link>
            <Link href="/verify" className="no-underline hover:text-[var(--color-accent)]">
              Verify Receipt
            </Link>
            <Link href="/vault" className="no-underline hover:text-[var(--color-accent)]">
              Parano1dX Vault
            </Link>
            <Link href="/store/kola-studio" className="no-underline hover:text-[var(--color-accent)]">
              Storefront
            </Link>
            <Link href="/dashboard" className="no-underline hover:text-[var(--color-accent)]">
              Merchant Studio
            </Link>
            <a
              href={BRAND.explorerBaseUrl}
              target="_blank"
              rel="noreferrer"
              className="no-underline hover:text-[var(--color-accent)]"
            >
              NoidExplorer
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
