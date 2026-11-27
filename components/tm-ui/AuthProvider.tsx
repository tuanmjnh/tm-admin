'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setClientAuthToken } from '@/lib/apiClient';

export type ClientAccountRole = 'admin' | 'staff' | 'customer' | 'supplier';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: ClientAccountRole;
  linkedEntityCode: string;
  provider: 'local' | 'passcode' | 'tm-hub';
}

interface AuthResult {
  ok: boolean;
  totpRequired?: boolean;
  pendingTotpToken?: string;
  homeRoute?: '/' | '/portal' | '/supplier';
  error?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  authenticated: boolean;
  loading: boolean;
  setupRequired: boolean;
  passcodeConfigured: boolean;
  hubConfigured: boolean;
  hubLoginUrl: string | null;
  getAuthHeader: () => Record<string, string>;
  refreshStatus: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<AuthResult>;
  verifyTotp: (code: string, pendingTotpToken: string) => Promise<AuthResult>;
  setupAdmin: (email: string, displayName: string, password: string) => Promise<AuthResult>;
  registerPortal: (payload: {
    email: string;
    displayName: string;
    password: string;
    role: 'customer' | 'supplier';
    linkedEntityCode?: string;
  }) => Promise<AuthResult>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Keeps Bearer session tokens strictly in React memory (never localStorage or sessionStorage).
 * Uses client-side SPA routing so authenticated state persists cleanly across /, /portal, and /supplier.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean>(false);
  const [hubConfigured, setHubConfigured] = useState<boolean>(false);
  const [hubLoginUrl, setHubLoginUrl] = useState<string | null>(null);

  const updateSessionToken = useCallback((nextToken: string | null) => {
    setClientAuthToken(nextToken);
    setToken(nextToken);
  }, []);

  useEffect(() => {
    setClientAuthToken(token);
  }, [token]);

  const getAuthHeader = useCallback((): Record<string, string> => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token]);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setSetupRequired(Boolean(data.setupRequired));
      setPasscodeConfigured(Boolean(data.passcodeConfigured));
      setHubConfigured(Boolean(data.hubConfigured));
      setHubLoginUrl(typeof data.hubLoginUrl === 'string' ? data.hubLoginUrl : null);
      if (data.authenticated && data.user) {
        setUser(data.user as AuthUser);
      } else if (token) {
        updateSessionToken(null);
        setUser(null);
      }
    } catch {
      // Ignore transient offline status
    } finally {
      setLoading(false);
    }
  }, [token, updateSessionToken]);

  useEffect(() => {
    let cancelled = false;
    async function bootstrapAuthStatus() {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        setSetupRequired(Boolean(data.setupRequired));
        setPasscodeConfigured(Boolean(data.passcodeConfigured));
        setHubConfigured(Boolean(data.hubConfigured));
        setHubLoginUrl(typeof data.hubLoginUrl === 'string' ? data.hubLoginUrl : null);
        if (data.authenticated && data.user) {
          setUser(data.user as AuthUser);
        }
      } catch {
        // Ignore transient offline status
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void bootstrapAuthStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        });
        const data = await res.json();
        if (res.ok && data?.totpRequired && data?.pendingTotpToken) {
          return {
            ok: true,
            totpRequired: true,
            pendingTotpToken: data.pendingTotpToken as string,
          };
        }
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return { ok: false, error: data?.error || 'Sign-in failed' };
        }
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        setSetupRequired(false);
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to reach authentication service' };
      }
    },
    [updateSessionToken]
  );

  const verifyTotp = useCallback(
    async (code: string, pendingTotpToken: string): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/totp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, pendingTotpToken }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return { ok: false, error: data?.error || 'Invalid verification code' };
        }
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        setSetupRequired(false);
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to verify 2FA code' };
      }
    },
    [updateSessionToken]
  );

  const setupAdmin = useCallback(
    async (email: string, displayName: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, displayName, password }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return { ok: false, error: data?.error || 'Setup failed' };
        }
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        setSetupRequired(false);
        return { ok: true, homeRoute: '/' };
      } catch {
        return { ok: false, error: 'Unable to complete admin setup' };
      }
    },
    [updateSessionToken]
  );

  const registerPortal = useCallback(
    async (payload: {
      email: string;
      displayName: string;
      password: string;
      role: 'customer' | 'supplier';
      linkedEntityCode?: string;
    }): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/register-portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return { ok: false, error: data?.error || 'Registration failed' };
        }
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        return { ok: true, homeRoute: data.homeRoute as '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to register portal account' };
      }
    },
    [updateSessionToken]
  );

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status === 401) {
          updateSessionToken(null);
          setUser(null);
        }
        return false;
      }
      const data = await res.json();
      if (data?.ok && data.token && data.user) {
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [token, updateSessionToken]);

  const logout = useCallback(async () => {
    const activeToken = token;
    updateSessionToken(null);
    setUser(null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
      });
    } catch {
      // Ignore network error on logout
    }
  }, [token, updateSessionToken]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authenticated: Boolean(user),
      loading,
      setupRequired,
      passcodeConfigured,
      hubConfigured,
      hubLoginUrl,
      getAuthHeader,
      refreshStatus,
      login,
      verifyTotp,
      setupAdmin,
      registerPortal,
      refreshSession,
      logout,
    }),
    [
      user,
      loading,
      setupRequired,
      passcodeConfigured,
      hubConfigured,
      hubLoginUrl,
      getAuthHeader,
      refreshStatus,
      login,
      verifyTotp,
      setupAdmin,
      registerPortal,
      refreshSession,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
