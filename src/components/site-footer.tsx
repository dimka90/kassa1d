import Link from 'next/link';
import { BRAND } from '@/config/brand';

export function SiteFooter() {
  return (
    <footer className="kassa-footer">
      <div className="kassa-container">
        <p className="kassa-footer-mast" aria-hidden="true">
          {BRAND.name}
        </p>

        <div className="kassa-footer-bar">
          <p className="text-sm text-[var(--color-muted)]">
            Proof-native commerce on Parano1d. Built for BEYONDQUANTUM Finance and Payments.
          </p>

          <nav className="kassa-footer-links" aria-label="Footer navigation">
            <Link href="/deposit">Deposit</Link>
            <Link href="/escrow">Pruv Escrow</Link>
            <Link href="/verify">Verify Receipt</Link>
            <Link href="/vault">Parano1dX Vault</Link>
            <Link href="/dashboard">Merchant Studio</Link>
            <a href={BRAND.explorerBaseUrl} target="_blank" rel="noreferrer">
              NoidExplorer
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
