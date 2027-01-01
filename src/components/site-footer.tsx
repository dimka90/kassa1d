import Link from 'next/link';
import { BRAND } from '@/config/brand';

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-[var(--color-rule)] bg-[var(--color-paper-hi)]">
      <div className="kassa-container py-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-editorial text-lg font-bold text-[var(--color-ink)]">{BRAND.name}</p>
          <p className="mt-1 max-w-md text-sm text-[var(--color-muted)]">
            Proof-native commerce on Parano1d. Built for BEYONDQUANTUM Finance & Payments.
          </p>
        </div>

        <div className="flex flex-wrap gap-5 text-sm text-[var(--color-ink-2)]">
          <Link href="/deposit" className="hover:text-[var(--color-ink)] no-underline">
            39-Chain Deposit
          </Link>
          <Link href="/escrow" className="hover:text-[var(--color-ink)] no-underline">
            Pruv Escrow
          </Link>
          <Link href="/verify" className="hover:text-[var(--color-ink)] no-underline">
            Verify Receipt
          </Link>
          <Link href="/vault" className="hover:text-[var(--color-ink)] no-underline">
            Parano1dX Vault
          </Link>
          <a
            href={BRAND.explorerBaseUrl}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[var(--color-ink)] no-underline"
          >
            NoidExplorer
          </a>
        </div>
      </div>
    </footer>
  );
}
