import 'server-only';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, type SessionUser } from '@/server/auth/session';
import {
  canPerform,
  type PolicyAction,
  type PolicyModule,
} from '@/server/policies/permissions';

export type GuardResult =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

export type ServiceGuardResult =
  | { ok: true; mode: 'admin-session'; user: SessionUser }
  | { ok: true; mode: 'service-key' }
  | { ok: false; response: NextResponse };

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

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
