import type { Metadata } from 'next';
import { Geist_Mono, Public_Sans } from 'next/font/google';
import { AppShell } from '@/components/app-shell';
import { KassaAuthProvider } from '@/components/kassa-auth-provider';
import { BRAND } from '@/config/brand';
import './globals.css';

const publicSans = Public_Sans({
  variable: '--font-public-sans',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: `${BRAND.name} | ${BRAND.tagline}`,
  description: BRAND.description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${publicSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen">
        <KassaAuthProvider>
          <AppShell>{children}</AppShell>
        </KassaAuthProvider>
      </body>
    </html>
  );
}
