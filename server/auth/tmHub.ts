import 'server-only';
import { resolveProviderRuntime } from '@/server/providers/runtime';
import type { AccountRole } from '@/server/policies/permissions';

export interface TmHubStatus {
  configured: boolean;
  loginUrl: string | null;
}

export interface TmHubRuntimeConfig {
  configured: boolean;
  baseUrl: string;
  appId: string;
  appSecret: string;
}

export interface TmHubUserPayload {
  id?: string;
  userId?: string;
  email?: string;
  name?: string;
  username?: string;
  roles?: string[];
  role?: string;
  linkedEntityCode?: string;
}

export type TmHubLoginOutcome =
  | {
      ok: true;
      totpRequired: false;
      user: {
        id: string;
        email: string;
        displayName: string;
        role: AccountRole;
        hubRoles: string[];
        linkedEntityCode: string;
      };
    }
  | {
      ok: true;
      totpRequired: true;
      pendingTotpToken: string;
      user: {
        id: string;
        email: string;
        displayName: string;
      };
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

const ADMIN_ROLE_CODES = new Set([
  'root',
  'super_root',
  'superadmin',
  'super_admin',
  'admin',
  'administrator',
]);

const SUPPLIER_ROLE_CODES = new Set(['supplier', 'partner', 'vendor']);
const CUSTOMER_ROLE_CODES = new Set(['customer', 'client', 'buyer']);
const STAFF_ROLE_CODES = new Set([
  'staff',
  'editor',
  'operator',
  'manager',
  'sales',
  'warehouse',
  'accountant',
  'hr',
  'cashier',
  'content',
  'support',
  'moderator',
  'employee',
]);

export function getTmHubStatus(): TmHubStatus {
  const rawBase = process.env.TM_HUB_BASE_URL?.trim();
  const appId = process.env.TM_HUB_APP_ID?.trim();

  if (!rawBase || !appId) {
    return { configured: false, loginUrl: null };
  }

  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { configured: false, loginUrl: null };
    }
    // TM-Admin uses TM-Hub Direct API + TOTP exclusively (no OAuth redirect loginUrl)
    return {
      configured: true,
      loginUrl: null,
    };
  } catch {
    return { configured: false, loginUrl: null };
  }
}

export async function resolveTmHubConfig(): Promise<TmHubRuntimeConfig> {
  const runtime = await resolveProviderRuntime('infra:tm_hub');
  const baseUrl = (runtime.config.baseUrl || process.env.TM_HUB_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const appId = (runtime.config.appId || process.env.TM_HUB_APP_ID || '').trim();
  const appSecret = (runtime.secrets.appSecret || process.env.TM_HUB_APP_SECRET || '').trim();

  if (!baseUrl || !appId) {
    return { configured: false, baseUrl: '', appId: '', appSecret: '' };
  }

  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { configured: false, baseUrl: '', appId: '', appSecret: '' };
    }
    return {
      configured: true,
      baseUrl: parsed.origin,
      appId,
      appSecret,
    };
  } catch {
    return { configured: false, baseUrl: '', appId: '', appSecret: '' };
  }
}

export function extractTmHubRoles(hubUser: TmHubUserPayload): string[] {
  const raw = [
    ...(Array.isArray(hubUser.roles) ? hubUser.roles : []),
    ...(hubUser.role ? [hubUser.role] : []),
  ]
    .map((r) => String(r ?? '').trim())
    .filter((r) => r.length > 0);
  return Array.from(new Set(raw));
}

/**
 * Maps TM-Hub roles to a TM-Admin AccountRole with strict fail-closed behavior.
 * Returns null if the user has no recognized role and no matching DB role code.
 */
export function mapTmHubRole(
  hubUser: TmHubUserPayload,
  knownDbRoleCodes?: Set<string>
): AccountRole | null {
  const roles = extractTmHubRoles(hubUser).map((r) => r.toLowerCase());
  if (roles.length === 0) return null;

  if (roles.some((r) => ADMIN_ROLE_CODES.has(r))) {
    return 'admin';
  }
  if (roles.some((r) => SUPPLIER_ROLE_CODES.has(r))) {
    return 'supplier';
  }
  if (roles.some((r) => CUSTOMER_ROLE_CODES.has(r))) {
    return 'customer';
  }
  if (roles.some((r) => STAFF_ROLE_CODES.has(r))) {
    return 'staff';
  }
  if (knownDbRoleCodes && roles.some((r) => knownDbRoleCodes.has(r))) {
    return 'staff';
  }
  return null;
}

export async function authenticateWithTmHub(params: {
  identifier: string;
  password: string;
  knownDbRoleCodes?: Set<string>;
}): Promise<TmHubLoginOutcome> {
  const cfg = await resolveTmHubConfig();
  if (!cfg.configured) {
    return { ok: false, status: 503, error: 'TM-Hub is not configured.' };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Id': cfg.appId,
        ...(cfg.appSecret ? { 'X-App-Secret': cfg.appSecret } : {}),
      },
      body: JSON.stringify({
        email: params.identifier,
        username: params.identifier,
        password: params.password,
        appId: cfg.appId,
      }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      message?: string;
      error?: string;
      data?: {
        totpRequired?: boolean;
        pendingTotpToken?: string;
        user?: TmHubUserPayload;
      };
    } | null;

    if (!res.ok || !json?.data) {
      return {
        ok: false,
        status: res.status === 401 || res.status === 403 ? res.status : 401,
        error: json?.message || json?.error || 'Invalid TM-Hub credentials.',
      };
    }

    const data = json.data;
    const hubUser = data.user ?? {};

    if (data.totpRequired && data.pendingTotpToken) {
      return {
        ok: true,
        totpRequired: true,
        pendingTotpToken: data.pendingTotpToken,
        user: {
          id: String(hubUser.id || hubUser.userId || 'hub-user'),
          email: String(hubUser.email || params.identifier),
          displayName: String(hubUser.name || hubUser.username || params.identifier),
        },
      };
    }

    const hubRoles = extractTmHubRoles(hubUser);
    const mappedRole = mapTmHubRole(hubUser, params.knownDbRoleCodes);
    if (!mappedRole) {
      return {
        ok: false,
        status: 403,
        error: 'Account does not have an authorized TM-Admin role.',
      };
    }

    return {
      ok: true,
      totpRequired: false,
      user: {
        id: String(hubUser.id || hubUser.userId || `hub-${Date.now()}`),
        email: String(hubUser.email || params.identifier).toLowerCase(),
        displayName: String(hubUser.name || hubUser.username || params.identifier),
        role: mappedRole,
        hubRoles,
        linkedEntityCode: String(hubUser.linkedEntityCode || ''),
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'TM-Hub identity service is unreachable.',
    };
  }
}

export async function verifyTotpWithTmHub(params: {
  code: string;
  pendingTotpToken: string;
  knownDbRoleCodes?: Set<string>;
}): Promise<TmHubLoginOutcome> {
  const cfg = await resolveTmHubConfig();
  if (!cfg.configured) {
    return { ok: false, status: 503, error: 'TM-Hub is not configured.' };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/auth/totp/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Id': cfg.appId,
        ...(cfg.appSecret ? { 'X-App-Secret': cfg.appSecret } : {}),
      },
      body: JSON.stringify({
        code: params.code,
        pendingTotpToken: params.pendingTotpToken,
        appId: cfg.appId,
      }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    const json = (await res.json().catch(() => null)) as {
      message?: string;
      error?: string;
      data?: { user?: TmHubUserPayload };
    } | null;

    if (!res.ok || !json?.data?.user) {
      return {
        ok: false,
        status: 401,
        error: json?.message || json?.error || 'Invalid verification code.',
      };
    }

    const hubUser = json.data.user;
    const hubRoles = extractTmHubRoles(hubUser);
    const mappedRole = mapTmHubRole(hubUser, params.knownDbRoleCodes);
    if (!mappedRole) {
      return {
        ok: false,
        status: 403,
        error: 'Account does not have an authorized TM-Admin role.',
      };
    }

    return {
      ok: true,
      totpRequired: false,
      user: {
        id: String(hubUser.id || hubUser.userId || `hub-${Date.now()}`),
        email: String(hubUser.email || 'user@tm-hub').toLowerCase(),
        displayName: String(hubUser.name || hubUser.username || 'TM-Hub User'),
        role: mappedRole,
        hubRoles,
        linkedEntityCode: String(hubUser.linkedEntityCode || ''),
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'TM-Hub identity service is unreachable.',
    };
  }
}
