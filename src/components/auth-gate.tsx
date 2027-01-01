'use client';

import Link from 'next/link';
import { Lock, QrCode, ShieldCheck, Wallet } from 'lucide-react';
import { useKassaAuth } from '@/components/kassa-auth-provider';

interface AuthGateProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

export function AuthGate({ title, description, children }: AuthGateProps) {
  const { ready, authenticated, provisioning, account, authError, privyConfigured, signIn } =
    useKassaAuth();

  if (!ready || (authenticated && provisioning && !account)) {
    return (
      <div className="audit-shell">
        <div className="kassa-container">
          <div className="mx-auto max-w-lg dusk-panel py-12 text-center">
            <p className="text-base font-semibold text-[var(--color-ink)]">
              {authenticated ? 'Setting up your Parano1d wallet...' : 'Checking your session...'}
            </p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Just a second while we prepare your account.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!authenticated || !account) {
    return (
      <div className="audit-shell">
        <div className="kassa-container">
          <div className="mx-auto max-w-xl dusk-panel p-8 sm:p-10">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[var(--color-ink)]">
              {title}
            </h1>
            <p className="mt-3 text-base text-[var(--color-ink-2)]">{description}</p>

            <ul className="mt-6 space-y-2.5 text-sm text-[var(--color-ink-2)]">
              <li className="flex items-start gap-2.5">
                <Wallet
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-deep)]"
                  aria-hidden="true"
                />
                <span>
                  Sign in with Google or a 6-digit email code. No passwords to remember.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-deep)]"
                  aria-hidden="true"
                />
                <span>
                  We automatically create a real Parano1d wallet for your account and bind your
                  storefronts to it.
                </span>
              </li>
            </ul>

            {authError ? <div className="dusk-alert-error mt-5">{authError}</div> : null}

            {!privyConfigured ? (
              <div className="dusk-alert-warn mt-5">
                Add your Privy App ID to <code>NEXT_PUBLIC_PRIVY_APP_ID</code> in{' '}
                <code>.env.local</code> and restart to turn on Google and email sign-in.
              </div>
            ) : null}

            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={signIn} className="btn btn--primary">
                Continue with Email or Google
              </button>
            </div>

            <div className="mt-8 border-t border-[var(--color-rule)] pt-5 text-sm text-[var(--color-muted)]">
              <p>Paying a merchant or checking a receipt? No account needed.</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Link href="/store/kola-studio" className="btn btn--quiet">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Pay a demo shop
                </Link>
                <Link href="/verify" className="btn btn--quiet">
                  Verify a receipt
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
