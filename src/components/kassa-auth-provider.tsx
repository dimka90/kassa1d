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
import { PrivyProvider, useLogin, usePrivy, type PrivyClientConfig } from '@privy-io/react-auth';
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

const ACCOUNT_CACHE_KEY = 'kassa1d.account.cache.v1';

// Hoisted module-level Privy config so PrivyProvider never resets across re-renders
const PRIVY_CONFIG: PrivyClientConfig = {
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
};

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

function readCachedAccount(): KassaAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ACCOUNT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KassaAccount>;
    if (parsed.userId && parsed.walletAddress) return parsed as KassaAccount;
    return null;
  } catch {
    return null;
  }
}

function writeCachedAccount(acc: KassaAccount | null) {
  if (typeof window === 'undefined') return;
  try {
    if (acc) window.sessionStorage.setItem(ACCOUNT_CACHE_KEY, JSON.stringify(acc));
    else window.sessionStorage.removeItem(ACCOUNT_CACHE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

function PrivyBackedAuthInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { ready: privyReady, authenticated: privyAuthed, user, logout, getAccessToken } = usePrivy();

  const [account, setAccountState] = useState<KassaAccount | null>(null);
  const [cookieChecked, setCookieChecked] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [authError, setAuthError] = useState('');
  const [walletDrawerOpen, setWalletDrawerOpen] = useState(false);
  const lastProvisionedSubRef = useRef<string | null>(null);
  const signedOutExplicitlyRef = useRef(false);

  const setAccount = useCallback((next: KassaAccount | null) => {
    setAccountState(next);
    writeCachedAccount(next);
  }, []);

  const consumePostLoginRedirect = useCallback(() => {
    try {
      const target = window.sessionStorage.getItem('kassa1d.postLoginRedirect');
      if (target) {
        window.sessionStorage.removeItem('kassa1d.postLoginRedirect');
        router.push(target);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [router]);

  // 1. Immediately hydrate from our signed HttpOnly `kassa1d_session` cookie on page refresh
  useEffect(() => {
    let active = true;
    const cached = readCachedAccount();
    if (cached) setAccountState(cached);

    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.ok && data.ok && data.account) {
          setAccount(data.account as KassaAccount);
          lastProvisionedSubRef.current = data.account.userId;
        } else if (!privyAuthed) {
          setAccount(null);
        }
      } catch {
        // Keep silent; Privy sync below can still authenticate
      } finally {
        if (active) setCookieChecked(true);
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { login } = useLogin({
    onComplete: () => {
      signedOutExplicitlyRef.current = false;
      try {
        const target = window.sessionStorage.getItem('kassa1d.postLoginRedirect');
        if (target) {
          window.sessionStorage.removeItem('kassa1d.postLoginRedirect');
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
    const email = getPrivyEmail(user);
    if (email && isDisposableEmail(email)) {
      setAuthError(DISPOSABLE_EMAIL_ERROR);
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      await logout().catch(() => {});
      setAccount(null);
      return null;
    }

    setProvisioning(true);
    setAuthError('');
    try {
      const token = privyAuthed ? await getAccessToken().catch(() => null) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/auth/me', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.account) {
        if (res.status === 403) {
          await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
          await logout().catch(() => {});
        }
        throw new Error(data.error || 'Could not set up your Kassa1d wallet.');
      }
      setAccount(data.account as KassaAccount);
      lastProvisionedSubRef.current = data.account.userId;
      consumePostLoginRedirect();
      return data.account as KassaAccount;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not set up your Kassa1d wallet.');
      return null;
    } finally {
      setProvisioning(false);
    }
  }, [privyAuthed, getAccessToken, logout, user, setAccount, consumePostLoginRedirect]);

  // 2. Whenever Privy finishes authenticating a new user, provision & mint HttpOnly session cookie
  useEffect(() => {
    if (!privyReady || !privyAuthed || signedOutExplicitlyRef.current) return;
    const sub = user?.id || null;
    if (sub && lastProvisionedSubRef.current === sub && account) return;
    if (sub) lastProvisionedSubRef.current = sub;
    void provisionAccount();
  }, [privyReady, privyAuthed, user?.id, account, provisionAccount]);

  const signIn = useCallback(() => {
    signedOutExplicitlyRef.current = false;
    setAuthError('');
    try {
      if (pathname === '/') {
        window.sessionStorage.setItem('kassa1d.postLoginRedirect', '/dashboard');
      }
    } catch {
      // Ignore storage restrictions
    }
    login();
  }, [login, pathname]);

  const signOut = useCallback(async () => {
    signedOutExplicitlyRef.current = true;
    setWalletDrawerOpen(false);
    setAccount(null);
    lastProvisionedSubRef.current = null;
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    await logout().catch(() => {});
  }, [logout, setAccount]);

  const exportMasterSecret = useCallback(async () => {
    const token = privyAuthed ? await getAccessToken().catch(() => null) : null;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/auth/wallet/export', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.masterSecretHex) {
      throw new Error(data.error || 'Could not reveal your wallet secret key.');
    }
    return {
      walletAddress: String(data.walletAddress),
      masterSecretHex: String(data.masterSecretHex),
    };
  }, [privyAuthed, getAccessToken]);

  const importMasterSecret = useCallback(
    async (masterSecretHex: string) => {
      const token = privyAuthed ? await getAccessToken().catch(() => null) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/auth/wallet/import', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          masterSecretHex,
          email: getPrivyEmail(user) || account?.email || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.account) {
        throw new Error(data.error || 'Could not import that Parano1d secret key.');
      }
      setAccount(data.account as KassaAccount);
      return data.account as KassaAccount;
    },
    [privyAuthed, getAccessToken, user, account?.email, setAccount]
  );

  // Consider the user authenticated if EITHER our verified HttpOnly cookie restored `account` OR Privy is authenticated
  const effectiveAuthenticated = Boolean(account) || privyAuthed;
  const effectiveReady = cookieChecked && (Boolean(account) || privyReady);

  const value = useMemo<KassaAuthContextValue>(
    () => ({
      privyConfigured: true,
      ready: effectiveReady,
      authenticated: effectiveAuthenticated,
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
      effectiveReady,
      effectiveAuthenticated,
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
    <PrivyProvider appId={appId} config={PRIVY_CONFIG}>
      <PrivyBackedAuthInner>{children}</PrivyBackedAuthInner>
    </PrivyProvider>
  );
}
