import type { Metadata } from 'next';
import { Geist_Mono, Wix_Madefor_Display, Wix_Madefor_Text } from 'next/font/google';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { BRAND } from '@/config/brand';
import './globals.css';

const wixDisplay = Wix_Madefor_Display({
  variable: '--font-wix-display',
  subsets: ['latin'],
  display: 'swap',
});

const wixText = Wix_Madefor_Text({
  variable: '--font-wix-text',
  subsets: ['latin'],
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
    <html
      lang="en"
      className={`${wixDisplay.variable} ${wixText.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen flex flex-col">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
