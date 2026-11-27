import 'server-only';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  extractBearerToken,
  getAuthenticatedUser,
  getFallbackAccounts,
  isAdminPasscodeConfigured,
  type SessionUser,
} from '@/server/auth/session';
import { getTmHubStatus } from '@/server/auth/tmHub';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import {
  canPerform,
  type PolicyAction,
  type PolicyModule,
} from '@/server/policies/permissions';

export type GuardResult =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

export type WorkspaceGuardResult =
  | { ok: true; user: SessionUser; mode: 'authenticated' }
  | { ok: true; user: null; mode: 'bootstrap-preview' }
  | { ok: false; response: NextResponse };

export type ServiceGuardResult =
  | { ok: true; mode: 'admin-session'; user: SessionUser }
  | { ok: true; mode: 'service-key' }
  | { ok: false; response: NextResponse };

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const AUTH_STATUS_CACHE_TTL_MS = 5_000;

declare global {
  var __tmWorkspaceAuthCache: { enforced: boolean; expiresAt: number } | undefined;
}

export function invalidateWorkspaceAuthCache(): void {
  global.__tmWorkspaceAuthCache = undefined;
}

/**
 * Determines whether strict workspace authentication is active.
 * True whenever ENFORCE_WORKSPACE_AUTH=true, ADMIN_PASSCODE is set, TM-Hub SSO is configured,
 * or at least one active administrator account exists.
 */
export async function isWorkspaceAuthEnforced(): Promise<boolean> {
  if (
    process.env.ENFORCE_WORKSPACE_AUTH?.trim().toLowerCase() === 'true' ||
    isAdminPasscodeConfigured() ||
    getTmHubStatus().configured
  ) {
    return true;
  }

  const now = Date.now();
  const cached = global.__tmWorkspaceAuthCache;
  if (cached && cached.expiresAt > now) {
    return cached.enforced;
  }

  let hasAdmin = false;
  const conn = await getMongoConnection();
  if (conn) {
    try {
      const Account = getAccountModel(conn);
      hasAdmin = Boolean(await Account.exists({ role: 'admin', active: true }));
    } catch {
      // Fail closed if DB check fails while DB connection exists
      hasAdmin = true;
    }
  }

  if (!hasAdmin) {
    for (const acc of getFallbackAccounts().values()) {
      if (acc.role === 'admin') {
        hasAdmin = true;
        break;
      }
    }
  }

  global.__tmWorkspaceAuthCache = {
    enforced: hasAdmin,
    expiresAt: now + AUTH_STATUS_CACHE_TTL_MS,
  };
  return hasAdmin;
}

/**
 * Verifies a Bearer session token and returns the authenticated user or a 401 response.
 */
export function requireAuthenticatedUser(req: NextRequest): GuardResult {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }
  return { ok: true, user };
}

/**
 * Verifies authentication and module/action RBAC policy on server-side routes.
 */
export function requirePermission(
  req: NextRequest,
  moduleName: PolicyModule,
  action: PolicyAction
): GuardResult {
  const auth = requireAuthenticatedUser(req);
  if (!auth.ok) return auth;

  if (!canPerform(auth.user.role, moduleName, action)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: insufficient permissions' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }
  return auth;
}

/**
 * Enforces RBAC on Admin Workspace APIs:
 * - If an Authorization header is present, ALWAYS verifies the Bearer token (401)
 *   and enforces module/action RBAC (403) even during initial setup preview.
 * - If no Authorization header is present, fails closed with 401 whenever an admin
 *   account, ADMIN_PASSCODE, TM-Hub SSO, or ENFORCE_WORKSPACE_AUTH=true is configured;
 *   only allows first-run preview access prior to initial admin setup.
 */
export async function requireWorkspacePermission(
  req: NextRequest,
  moduleName: PolicyModule,
  action: PolicyAction,
  requestId?: string
): Promise<WorkspaceGuardResult> {
  const headers: Record<string, string> = requestId
    ? { ...NO_STORE_HEADERS, 'X-Request-Id': requestId }
    : NO_STORE_HEADERS;

  const hasAuthHeader = Boolean(req.headers.get('authorization')?.trim());
  if (hasAuthHeader) {
    const token = extractBearerToken(req);
    const user = token ? getAuthenticatedUser(req) : null;
    if (!user) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Authentication required' },
          { status: 401, headers }
        ),
      };
    }
    if (!canPerform(user.role, moduleName, action)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Forbidden: insufficient permissions' },
          { status: 403, headers }
        ),
      };
    }
    return { ok: true, user, mode: 'authenticated' };
  }

  const enforced = await isWorkspaceAuthEnforced();
  if (enforced) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required' },
        { status: 401, headers }
      ),
    };
  }

  return { ok: true, user: null, mode: 'bootstrap-preview' };
}

/**
 * Verifies a server-to-server X-Service-Key header using constant-time digest comparison.
 * Returns false if TM_ADMIN_SERVICE_KEY is unset or empty.
 */
export function verifyServiceKey(req: NextRequest): boolean {
  const configured = process.env.TM_ADMIN_SERVICE_KEY?.trim();
  if (!configured || configured.length < 16) return false;

  const provided = req.headers.get('x-service-key')?.trim();
  if (!provided) return false;

  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Protects /api/v1/service/* endpoints. Accepts either:
 * 1) Server-to-server `X-Service-Key` matching `process.env.TM_ADMIN_SERVICE_KEY`, OR
 * 2) Authenticated `admin` Bearer session token.
 */
export function requireAdminOrServiceKey(req: NextRequest): ServiceGuardResult {
  if (verifyServiceKey(req)) {
    return { ok: true, mode: 'service-key' };
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Service key or administrator session required' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (user.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Administrator permission required' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, mode: 'admin-session', user };
}
