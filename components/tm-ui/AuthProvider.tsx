'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setClientAuthToken } from '@/lib/apiClient';

export type ClientAccountRole = 'admin' | 'staff' | 'customer' | 'supplier';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: ClientAccountRole;
  hubRoles?: string[];
  linkedEntityCode: string;
  provider: 'tm-hub';
}

export type ClientPermissionMatrix = Record<string, string[]>;

interface AuthResult {
  ok: boolean;
  totpRequired?: boolean;
  pendingTotpToken?: string;
  homeRoute?: '/' | '/portal' | '/supplier';
  error?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  permissions: ClientPermissionMatrix;
  can: (moduleName: string, action: string) => boolean;
  authenticated: boolean;
  loading: boolean;
  hubConfigured: boolean;
  getAuthHeader: () => Record<string, string>;
  refreshStatus: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<AuthResult>;
  verifyTotp: (code: string, pendingTotpToken: string) => Promise<AuthResult>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_TOKEN_KEY = 'tm-admin-session';
const IFRAME_TOKEN_KEY = 'tm-admin-iframe-session';

function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function readPersistedToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = window.sessionStorage.getItem(SESSION_TOKEN_KEY)?.trim();
    if (fromSession) return fromSession;
  } catch {
    // Ignore storage restriction
  }
  if (isEmbeddedIframe()) {
    try {
      const fromIframe = window.localStorage.getItem(IFRAME_TOKEN_KEY)?.trim();
      if (fromIframe) return fromIframe;
    } catch {
      // Ignore storage restriction
    }
  }
  return null;
}

function writePersistedToken(nextToken: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (nextToken) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, nextToken);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
  try {
    if (nextToken && isEmbeddedIframe()) {
      window.localStorage.setItem(IFRAME_TOKEN_KEY, nextToken);
    } else {
      window.localStorage.removeItem(IFRAME_TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Restores authenticated sessions via HttpOnly cookie first, with a same-tab
 * sessionStorage fallback (and iframe-scoped fallback inside embedded previews
 * where browsers block third-party cookies or recreate the iframe on reload).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<ClientPermissionMatrix>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [hubConfigured, setHubConfigured] = useState<boolean>(false);

  const updateSessionToken = useCallback((nextToken: string | null) => {
    setClientAuthToken(nextToken);
    writePersistedToken(nextToken);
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
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setHubConfigured(Boolean(data.hubConfigured));
      if (data.authenticated && data.user) {
        setUser(data.user as AuthUser);
        setPermissions(
          data.permissions && typeof data.permissions === 'object'
            ? (data.permissions as ClientPermissionMatrix)
            : {}
        );
      } else {
        updateSessionToken(null);
        setUser(null);
        setPermissions({});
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
      const persistedToken = readPersistedToken();
      if (persistedToken) {
        setClientAuthToken(persistedToken);
      }
      try {
        const res = await fetch('/api/auth/me', {
          headers: persistedToken ? { Authorization: `Bearer ${persistedToken}` } : undefined,
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        setHubConfigured(Boolean(data.hubConfigured));
        if (data.authenticated && data.user) {
          if (persistedToken) {
            setToken(persistedToken);
          }
          setUser(data.user as AuthUser);
          setPermissions(
            data.permissions && typeof data.permissions === 'object'
              ? (data.permissions as ClientPermissionMatrix)
              : {}
          );
        } else if (persistedToken) {
          updateSessionToken(null);
          setUser(null);
          setPermissions({});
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
  }, [updateSessionToken]);

  const login = useCallback(
    async (identifier: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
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
        setPermissions(
          data.permissions && typeof data.permissions === 'object'
            ? (data.permissions as ClientPermissionMatrix)
            : {}
        );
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
          credentials: 'include',
          body: JSON.stringify({ code, pendingTotpToken }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return { ok: false, error: data?.error || 'Invalid verification code' };
        }
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        setPermissions(
          data.permissions && typeof data.permissions === 'object'
            ? (data.permissions as ClientPermissionMatrix)
            : {}
        );
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to verify 2FA code' };
      }
    },
    [updateSessionToken]
  );

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status === 401) {
          updateSessionToken(null);
          setUser(null);
          setPermissions({});
        }
        return false;
      }
      const data = await res.json();
      if (data?.ok && data.token && data.user) {
        updateSessionToken(data.token as string);
        setUser(data.user as AuthUser);
        if (data.permissions && typeof data.permissions === 'object') {
          setPermissions(data.permissions as ClientPermissionMatrix);
        }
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
    setPermissions({});
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
        credentials: 'include',
      });
    } catch {
      // Ignore network error on logout
    }
  }, [token, updateSessionToken]);

  const can = useCallback(
    (moduleName: string, action: string): boolean => {
      if (!user) return false;
      if (user.role === 'admin') return true;
      return Boolean(permissions[moduleName]?.includes(action));
    },
    [permissions, user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissions,
      can,
      authenticated: Boolean(user),
      loading,
      hubConfigured,
      getAuthHeader,
      refreshStatus,
      login,
      verifyTotp,
      refreshSession,
      logout,
    }),
    [
      user,
      permissions,
      can,
      loading,
      hubConfigured,
      getAuthHeader,
      refreshStatus,
      login,
      verifyTotp,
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
