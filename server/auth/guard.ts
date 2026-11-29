import 'server-only';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedUserVerified,
  type SessionUser,
} from '@/server/auth/session';
import {
  canUserPerform,
  invalidateRbacCache,
  type PolicyAction,
  type PolicyModule,
} from '@/server/policies/permissions';

export type GuardResult =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

export type WorkspaceGuardResult =
  | { ok: true; user: SessionUser; mode: 'authenticated' }
  | { ok: false; response: NextResponse };

export type ServiceGuardResult =
  | { ok: true; mode: 'admin-session'; user: SessionUser }
  | { ok: true; mode: 'service-key' }
  | { ok: false; response: NextResponse };

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export function invalidateWorkspaceAuthCache(): void {
  invalidateRbacCache();
}

export async function isWorkspaceAuthEnforced(): Promise<boolean> {
  // TM-Admin enforces authenticated TM-Hub sessions on all workspace endpoints (fail-closed)
  return true;
}

/**
 * Verifies a Bearer/cookie session token (including persistent MongoDB revocation)
 * and returns the authenticated user or a 401 response.
 */
export async function requireAuthenticatedUser(req: NextRequest): Promise<GuardResult> {
  const user = await getAuthenticatedUserVerified(req);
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
 * Verifies authentication and DB-backed module/action RBAC policy on server-side routes.
 */
export async function requirePermission(
  req: NextRequest,
  moduleName: PolicyModule,
  action: PolicyAction
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth;

  const allowed = await canUserPerform(auth.user, moduleName, action);
  if (!allowed) {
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
 * Enforces TM-Hub session authentication (401) and DB-backed RBAC (403) on Admin Workspace APIs.
 * Strictly fail-closed with no unauthenticated preview bypass.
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

  const user = await getAuthenticatedUserVerified(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required' },
        { status: 401, headers }
      ),
    };
  }

  const allowed = await canUserPerform(user, moduleName, action);
  if (!allowed) {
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
 * 2) Authenticated `admin` Bearer/cookie session token.
 */
export async function requireAdminOrServiceKey(req: NextRequest): Promise<ServiceGuardResult> {
  if (verifyServiceKey(req)) {
    return { ok: true, mode: 'service-key' };
  }

  const user = await getAuthenticatedUserVerified(req);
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
