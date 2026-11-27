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

export function getTmHubStatus(): TmHubStatus {
  const rawBase = process.env.TM_HUB_BASE_URL?.trim();
  const appId = process.env.TM_HUB_APP_ID?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!rawBase || !appId) {
    return { configured: false, loginUrl: null };
  }

  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { configured: false, loginUrl: null };
    }
    const callback = appUrl
      ? `${appUrl.replace(/\/$/, '')}/api/auth/hub-callback`
      : '/api/auth/hub-callback';
    const authorize = new URL('/oauth/authorize', parsed.origin);
    authorize.searchParams.set('client_id', appId);
    authorize.searchParams.set('redirect_uri', callback);
    authorize.searchParams.set('response_type', 'code');
    return {
      configured: true,
      loginUrl: authorize.toString(),
    };
  } catch {
    return { configured: false, loginUrl: null };
  }
}

export async function resolveTmHubConfig(): Promise<TmHubRuntimeConfig> {
  const runtime = await resolveProviderRuntime('infra:tm_hub');
  const baseUrl = (runtime.config.baseUrl || process.env.TM_HUB_BASE_URL || '').trim().replace(/\/+$/, '');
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

export function mapTmHubRole(hubUser: TmHubUserPayload): AccountRole {
  const roles = [
    ...(Array.isArray(hubUser.roles) ? hubUser.roles : []),
    ...(hubUser.role ? [hubUser.role] : []),
  ].map((r) => String(r).toLowerCase());

  if (roles.includes('root') || roles.includes('admin') || roles.includes('superadmin')) {
    return 'admin';
  }
  if (roles.includes('supplier') || roles.includes('partner')) {
    return 'supplier';
  }
  if (roles.includes('customer')) {
    return 'customer';
  }
  if (roles.includes('staff') || roles.includes('editor') || roles.includes('operator')) {
    return 'staff';
  }
  return 'staff';
}

export async function authenticateWithTmHub(params: {
  identifier: string;
  password: string;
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

    return {
      ok: true,
      totpRequired: false,
      user: {
        id: String(hubUser.id || hubUser.userId || `hub-${Date.now()}`),
        email: String(hubUser.email || params.identifier).toLowerCase(),
        displayName: String(hubUser.name || hubUser.username || params.identifier),
        role: mapTmHubRole(hubUser),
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
    return {
      ok: true,
      totpRequired: false,
      user: {
        id: String(hubUser.id || hubUser.userId || `hub-${Date.now()}`),
        email: String(hubUser.email || 'user@tm-hub').toLowerCase(),
        displayName: String(hubUser.name || hubUser.username || 'TM-Hub User'),
        role: mapTmHubRole(hubUser),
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
