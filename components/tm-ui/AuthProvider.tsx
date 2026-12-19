'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AuthErrorCode,
  MfaChallengeMode,
  PasskeyStartResult,
} from '@tuanmjnh/tm-auth';
import { hasModuleAction } from '@/lib/adminRbac';
import { setClientAuthToken } from '@/lib/apiClient';

export type ClientAccountRole = 'root' | 'admin' | 'staff' | 'customer' | 'supplier';

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  displayName: string;
  avatar?: string;
  phone?: string;
  bio?: string;
  role: ClientAccountRole;
  roleCodes?: string[];
  linkedEntityCode: string;
  provider: 'local';
}

export type ClientPermissionMatrix = Record<string, string[]>;

interface AuthResult {
  ok: boolean;
  homeRoute?: '/' | '/portal' | '/supplier';
  mfaRequired?: boolean;
  mfaMode?: MfaChallengeMode;
  challengeToken?: string;
  email?: string;
  error?: string;
  errorCode?: AuthErrorCode;
}

interface AuthContextValue {
  user: AuthUser | null;
  isRoot: boolean;
  isAdminOrRoot: boolean;
  permissions: ClientPermissionMatrix;
  can: (moduleName: string, action: string) => boolean;
  authenticated: boolean;
  loading: boolean;
  getAuthHeader: () => Record<string, string>;
  refreshStatus: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<AuthResult>;
  signInWithPasskey: (email?: string) => Promise<AuthResult>;
  verifyMfa: (
    challengeToken: string,
    payload: { code?: string; recoveryCode?: string }
  ) => Promise<AuthResult>;
  completeSession: (data: {
    token: string;
    user: AuthUser;
    permissions?: ClientPermissionMatrix;
    homeRoute?: '/' | '/portal' | '/supplier';
  }) => void;
  updateUser: (patch: Partial<Pick<AuthUser, 'displayName' | 'username' | 'avatar' | 'phone' | 'bio'>>) => void;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LEGACY_SESSION_TOKEN_KEY = 'tm-admin-session';
const LEGACY_IFRAME_TOKEN_KEY = 'tm-admin-iframe-session';

function purgeLegacyBrowserTokenStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
  try {
    window.localStorage.removeItem(LEGACY_IFRAME_TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Standalone session provider restoring sessions via HttpOnly Partitioned cookies
 * while keeping the active Bearer token strictly in JS/React memory for SPA requests.
 * Evaluates permissions through `@tuanmjnh/tm-core`'s canonical `grantsCapability`.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<ClientPermissionMatrix>({});
  const [loading, setLoading] = useState<boolean>(true);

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
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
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
    purgeLegacyBrowserTokenStorage();

    async function bootstrapAuthStatus() {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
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

  const completeSession = useCallback(
    (data: {
      token: string;
      user: AuthUser;
      permissions?: ClientPermissionMatrix;
    }) => {
      updateSessionToken(data.token);
      setUser(data.user);
      setPermissions(
        data.permissions && typeof data.permissions === 'object' ? data.permissions : {}
      );
    },
    [updateSessionToken]
  );

  const login = useCallback(
    async (identifier: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ identifier, password }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.ok && data?.ok && data.mfaRequired && typeof data.challengeToken === 'string') {
          return {
            ok: false,
            mfaRequired: true,
            mfaMode: data.mfaMode === 'setup' ? 'setup' : 'verify',
            challengeToken: data.challengeToken,
            email: typeof data.email === 'string' ? data.email : identifier,
          };
        }
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return {
            ok: false,
            error:
              typeof data?.error === 'string' && data.error
                ? data.error
                : res.status === 429
                  ? 'Too many sign-in attempts. Please wait.'
                  : 'Sign-in failed',
          };
        }
        completeSession({
          token: data.token as string,
          user: data.user as AuthUser,
          permissions:
            data.permissions && typeof data.permissions === 'object'
              ? (data.permissions as ClientPermissionMatrix)
              : {},
        });
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to reach authentication service' };
      }
    },
    [completeSession]
  );

  const verifyMfa = useCallback(
    async (
      challengeToken: string,
      payload: { code?: string; recoveryCode?: string }
    ): Promise<AuthResult> => {
      try {
        const res = await fetch('/api/auth/mfa/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ challengeToken, ...payload }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok || !data?.ok || !data.token || !data.user) {
          return {
            ok: false,
            error:
              typeof data?.error === 'string' && data.error
                ? data.error
                : 'Invalid verification code',
          };
        }
        completeSession({
          token: data.token as string,
          user: data.user as AuthUser,
          permissions:
            data.permissions && typeof data.permissions === 'object'
              ? (data.permissions as ClientPermissionMatrix)
              : {},
        });
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch {
        return { ok: false, error: 'Unable to reach authentication service' };
      }
    },
    [completeSession]
  );

  const signInWithPasskey = useCallback(
    async (email?: string): Promise<AuthResult> => {
      try {
        if (typeof window === 'undefined' || !window.PublicKeyCredential) {
          return {
            ok: false,
            errorCode: 'auth.passkey_failed',
            error: 'Passkeys are not supported in this browser.',
          };
        }
        const { startAuthentication } = await import('@simplewebauthn/browser');
        const startRes = await fetch('/api/auth/passkey/login/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(email?.trim() ? { email: email.trim() } : {}),
        });
        const startData = (await startRes.json().catch(() => ({}))) as Partial<PasskeyStartResult> & {
          ok?: boolean;
          error?: string;
          errorCode?: AuthErrorCode;
        };
        if (!startRes.ok || !startData.ok || !startData.challengeId || !startData.options) {
          return {
            ok: false,
            errorCode: startData.errorCode ?? 'auth.passkey_failed',
            error: startData.error || 'Unable to start passkey sign-in.',
          };
        }

        const assertion = await startAuthentication({
          optionsJSON: startData.options as unknown as Parameters<
            typeof startAuthentication
          >[0]['optionsJSON'],
        });

        const finishRes = await fetch('/api/auth/passkey/login/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            challengeId: startData.challengeId,
            response: assertion,
          }),
        });
        const data = (await finishRes.json().catch(() => ({}))) as Record<string, unknown>;
        if (!finishRes.ok || !data?.ok || !data.token || !data.user) {
          return {
            ok: false,
            errorCode: (data.errorCode as AuthErrorCode) ?? 'auth.passkey_failed',
            error:
              typeof data?.error === 'string' && data.error
                ? data.error
                : 'Passkey sign-in failed.',
          };
        }
        completeSession({
          token: data.token as string,
          user: data.user as AuthUser,
          permissions:
            data.permissions && typeof data.permissions === 'object'
              ? (data.permissions as ClientPermissionMatrix)
              : {},
        });
        return { ok: true, homeRoute: data.homeRoute as '/' | '/portal' | '/supplier' };
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          return {
            ok: false,
            errorCode: 'auth.passkey_failed',
            error:
              'Passkey prompt was cancelled or blocked by this window. Try opening the app in its own tab.',
          };
        }
        return {
          ok: false,
          errorCode: 'auth.passkey_failed',
          error: 'Passkey sign-in failed.',
        };
      }
    },
    [completeSession]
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
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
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

  const isRoot = Boolean(user && user.role === 'root');
  const isAdminOrRoot = Boolean(user && (user.role === 'root' || user.role === 'admin'));

  const can = useCallback(
    (moduleName: string, action: string): boolean => {
      if (!user) return false;
      // Permanent hard-delete is strictly reserved for `root`
      if (action === 'delete' && user.role !== 'root') return false;
      if (user.role === 'root') return true;
      if (user.role === 'admin') return true;
      return hasModuleAction(permissions, moduleName, action, false);
    },
    [permissions, user]
  );

  const updateUser = useCallback(
    (patch: Partial<Pick<AuthUser, 'displayName' | 'username' | 'avatar' | 'phone' | 'bio'>>) => {
      setUser((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isRoot,
      isAdminOrRoot,
      permissions,
      can,
      authenticated: Boolean(user),
      loading,
      getAuthHeader,
      refreshStatus,
      login,
      signInWithPasskey,
      verifyMfa,
      completeSession,
      updateUser,
      refreshSession,
      logout,
    }),
    [
      user,
      isRoot,
      isAdminOrRoot,
      permissions,
      can,
      loading,
      getAuthHeader,
      refreshStatus,
      login,
      signInWithPasskey,
      verifyMfa,
      completeSession,
      updateUser,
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
