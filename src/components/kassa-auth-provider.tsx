'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PrivyProvider, useLogin, usePrivy } from '@privy-io/react-auth';
import { DISPOSABLE_EMAIL_ERROR, isDisposableEmail } from '@/lib/abuse-guards';

export interface KassaAccount {
  userId: string;
  email: string | null;
  walletAddress: string;
  walletSource: 'auto-created' | 'imported';
  createdAt: string;
}

interface KassaAuthContextValue {
  privyConfigured: boolean;
  ready: boolean;
  authenticated: boolean;
  provisioning: boolean;
  account: KassaAccount | null;
  authError: string;
  walletDrawerOpen: boolean;
  setWalletDrawerOpen: (open: boolean) => void;
  signIn: () => void;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  refreshAccount: () => Promise<KassaAccount | null>;
  exportMasterSecret: () => Promise<{ walletAddress: string; masterSecretHex: string }>;
  importMasterSecret: (masterSecretHex: string) => Promise<KassaAccount>;
}

const KassaAuthContext = createContext<KassaAuthContextValue | null>(null);

export function useKassaAuth(): KassaAuthContextValue {
  const ctx = useContext(KassaAuthContext);
  if (!ctx) {
    throw new Error('useKassaAuth must be used inside KassaAuthProvider.');
  }
  return ctx;
}

function getPrivyEmail(user: ReturnType<typeof usePrivy>['user']): string | null {
  if (!user) return null;
  if (user.email?.address) return user.email.address.trim().toLowerCase();
  if (user.google?.email) return user.google.email.trim().toLowerCase();
  return null;
}

function PrivyBackedAuthInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { ready, authenticated, user, logout, getAccessToken } = usePrivy();
  const [account, setAccount] = useState<KassaAccount | null>(null);
  const [provisioning, setProvisioning] = useState(false);
  const [authError, setAuthError] = useState('');
  const [walletDrawerOpen, setWalletDrawerOpen] = useState(false);
  const lastProvisionedSubRef = useRef<string | null>(null);

  const { login } = useLogin({
    onComplete: () => {
      try {
        const target = sessionStorage.getItem('kassa1d.postLoginRedirect');
        if (target) {
          sessionStorage.removeItem('kassa1d.postLoginRedirect');
          router.push(target);
          return;
        }
      } catch {
        // Ignore storage restrictions
      }
      if (pathname === '/') {
        router.push('/dashboard');
      }
    },
    onError: (err) => {
      if (String(err).includes('exited_auth_flow')) return;
      setAuthError('Sign-in did not finish. Please try again.');
    },
  });

  const provisionAccount = useCallback(async (): Promise<KassaAccount | null> => {
    if (!authenticated) {
      setAccount(null);
      return null;
    }

    const email = getPrivyEmail(user);
    if (email && isDisposableEmail(email)) {
      setAuthError(DISPOSABLE_EMAIL_ERROR);
      await logout();
      setAccount(null);
      return null;
    }

    setProvisioning(true);
    setAuthError('');
    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Could not read your sign-in session. Please sign in again.');

      const res = await fetch('/api/auth/me', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.account) {
        if (res.status === 403) {
          await logout();
        }
        throw new Error(data.error || 'Could not set up your Kassa1d wallet.');
      }
      setAccount(data.account);
      try {
        const target = sessionStorage.getItem('kassa1d.postLoginRedirect');
        if (target) {
          sessionStorage.removeItem('kassa1d.postLoginRedirect');
          router.push(target);
        }
      } catch {
        // Ignore storage restrictions
      }
      return data.account as KassaAccount;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not set up your Kassa1d wallet.');
      return null;
    } finally {
      setProvisioning(false);
    }
  }, [authenticated, getAccessToken, logout, user]);

  useEffect(() => {
    if (!ready) return;
    if (!authenticated) {
      lastProvisionedSubRef.current = null;
      setAccount(null);
      setWalletDrawerOpen(false);
      return;
    }
    const sub = user?.id || null;
    if (sub && lastProvisionedSubRef.current === sub && account) return;
    lastProvisionedSubRef.current = sub;
    void provisionAccount();
  }, [ready, authenticated, user?.id, account, provisionAccount]);

  const signIn = useCallback(() => {
    setAuthError('');
    try {
      if (pathname === '/') {
        sessionStorage.setItem('kassa1d.postLoginRedirect', '/dashboard');
      }
    } catch {
      // Ignore storage restrictions
    }
    login();
  }, [login, pathname]);

  const signOut = useCallback(async () => {
    setWalletDrawerOpen(false);
    setAccount(null);
    lastProvisionedSubRef.current = null;
    await logout();
  }, [logout]);

  const exportMasterSecret = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error('Please sign in again before revealing your secret key.');
    const res = await fetch('/api/auth/wallet/export', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.masterSecretHex) {
      throw new Error(data.error || 'Could not reveal your wallet secret key.');
    }
    return {
      walletAddress: String(data.walletAddress),
      masterSecretHex: String(data.masterSecretHex),
    };
  }, [getAccessToken]);

  const importMasterSecret = useCallback(
    async (masterSecretHex: string) => {
      const token = await getAccessToken();
      if (!token) throw new Error('Please sign in again before importing a wallet.');
      const res = await fetch('/api/auth/wallet/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          masterSecretHex,
          email: getPrivyEmail(user),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.account) {
        throw new Error(data.error || 'Could not import that Parano1d secret key.');
      }
      setAccount(data.account);
      try {
        const target = sessionStorage.getItem('kassa1d.postLoginRedirect');
        if (target) {
          sessionStorage.removeItem('kassa1d.postLoginRedirect');
          router.push(target);
        }
      } catch {
        // Ignore storage restrictions
      }
      return data.account as KassaAccount;
    },
    [getAccessToken, user]
  );

  const value = useMemo<KassaAuthContextValue>(
    () => ({
      privyConfigured: true,
      ready,
      authenticated,
      provisioning,
      account,
      authError,
      walletDrawerOpen,
      setWalletDrawerOpen,
      signIn,
      signOut,
      getAccessToken,
      refreshAccount: provisionAccount,
      exportMasterSecret,
      importMasterSecret,
    }),
    [
      ready,
      authenticated,
      provisioning,
      account,
      authError,
      walletDrawerOpen,
      signIn,
      signOut,
      getAccessToken,
      provisionAccount,
      exportMasterSecret,
      importMasterSecret,
    ]
  );

  return <KassaAuthContext.Provider value={value}>{children}</KassaAuthContext.Provider>;
}

function UnconfiguredAuthProvider({ children }: { children: React.ReactNode }) {
  const [authError, setAuthError] = useState('');
  const [walletDrawerOpen, setWalletDrawerOpen] = useState(false);

  const value = useMemo<KassaAuthContextValue>(
    () => ({
      privyConfigured: false,
      ready: true,
      authenticated: false,
      provisioning: false,
      account: null,
      authError,
      walletDrawerOpen,
      setWalletDrawerOpen,
      signIn: () =>
        setAuthError(
          'Sign-in is almost ready. Add your Privy App ID to NEXT_PUBLIC_PRIVY_APP_ID in .env.local and restart.'
        ),
      signOut: async () => {
        setWalletDrawerOpen(false);
      },
      getAccessToken: async () => null,
      refreshAccount: async () => null,
      exportMasterSecret: async () => {
        throw new Error('Sign in is not configured yet.');
      },
      importMasterSecret: async () => {
        throw new Error('Sign in is not configured yet.');
      },
    }),
    [authError, walletDrawerOpen]
  );

  return <KassaAuthContext.Provider value={value}>{children}</KassaAuthContext.Provider>;
}

export function KassaAuthProvider({ children }: { children: React.ReactNode }) {
  const appId = (process.env.NEXT_PUBLIC_PRIVY_APP_ID || '').trim();

  if (!appId) {
    return <UnconfiguredAuthProvider>{children}</UnconfiguredAuthProvider>;
  }

  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['email', 'google'],
        appearance: {
          theme: 'light',
          accentColor: '#5242B8',
          landingHeader: 'Sign in to Kassa1d',
          loginMessage:
            'Continue with Google or an email code. We automatically create a Parano1d wallet for your account.',
        },
        embeddedWallets: {
          ethereum: { createOnLogin: 'off' },
          solana: { createOnLogin: 'off' },
        },
      }}
    >
      <PrivyBackedAuthInner>{children}</PrivyBackedAuthInner>
    </PrivyProvider>
  );
}
