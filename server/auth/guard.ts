import 'server-only';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimitAsync } from '@/server/security/rateLimit';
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
import {
  invalidateModuleRegistryCache,
  isModuleEnabledForTenant,
} from '@/server/modules/registry';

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
  invalidateModuleRegistryCache();
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

async function enforceMutationRateLimit(
  req: NextRequest,
  bucketSuffix: string,
  requestId?: string
): Promise<NextResponse | null> {
  if (!MUTATION_METHODS.has(req.method.toUpperCase())) return null;
  const pathname =
    typeof req.nextUrl?.pathname === 'string' && req.nextUrl.pathname
      ? req.nextUrl.pathname
      : bucketSuffix;
  return enforceRateLimitAsync(
    req,
    `write:${pathname}:${req.method.toUpperCase()}`,
    120,
    60_000,
    requestId
  );
}

export function isCrossOriginCookieMutation(req: NextRequest): boolean {
  if (!MUTATION_METHODS.has(req.method.toUpperCase())) return false;
  // Bearer-authenticated API calls are not vulnerable to ambient-cookie CSRF
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) return false;
  const originHeader = req.headers.get('origin')?.trim();
  if (!originHeader) return false;
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!host) return false;
  try {
    const parsedOrigin = new URL(originHeader);
    return parsedOrigin.host.toLowerCase() !== host;
  } catch {
    return true;
  }
}

/**
 * Verifies a Bearer/cookie session token (including persistent MongoDB revocation)
 * and returns the authenticated user or a 401 response.
 */
async function authenticateRequest(
  req: NextRequest,
  headers: Record<string, string>
): Promise<GuardResult> {
  if (isCrossOriginCookieMutation(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Cross-origin cookie mutation rejected' },
        { status: 403, headers }
      ),
    };
  }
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
  return { ok: true, user };
}

export async function requireAuthenticatedUser(req: NextRequest): Promise<GuardResult> {
  const limited = await enforceMutationRateLimit(req, 'authenticated');
  if (limited) return { ok: false, response: limited };
  return authenticateRequest(req, NO_STORE_HEADERS);
}

/**
 * Verifies authentication and strictly requires `role === 'root'` (Super Administrator).
 * All other roles (including `admin`, `staff`, `customer`, `supplier`) are rejected with 403.
 */
export async function requireRootUser(
  req: NextRequest,
  requestId?: string
): Promise<GuardResult> {
  const headers: Record<string, string> = requestId
    ? { ...NO_STORE_HEADERS, 'X-Request-Id': requestId }
    : NO_STORE_HEADERS;

  const limited = await enforceMutationRateLimit(req, 'root', requestId);
  if (limited) return { ok: false, response: limited };

  if (isCrossOriginCookieMutation(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Cross-origin cookie mutation rejected' },
        { status: 403, headers }
      ),
    };
  }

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

  if (user.role !== 'root') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: root permission required' },
        { status: 403, headers }
      ),
    };
  }

  return { ok: true, user };
}

/**
 * Verifies authentication and strictly requires `role === 'root' || role === 'admin'`.
 * Used for sensitive administrative routes (accounts, system maintenance, legacy migration,
 * module registry writes) so `staff` users with general `settings` permissions are always denied (F-09).
 */
export async function requireAdminUser(
  req: NextRequest,
  requestId?: string
): Promise<GuardResult> {
  const headers: Record<string, string> = requestId
    ? { ...NO_STORE_HEADERS, 'X-Request-Id': requestId }
    : NO_STORE_HEADERS;

  const limited = await enforceMutationRateLimit(req, 'admin', requestId);
  if (limited) return { ok: false, response: limited };

  if (isCrossOriginCookieMutation(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Cross-origin cookie mutation rejected' },
        { status: 403, headers }
      ),
    };
  }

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

  if (user.role !== 'root' && user.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: administrator permission required' },
        { status: 403, headers }
      ),
    };
  }

  return { ok: true, user };
}

/**
 * Verifies authentication, DB-backed module/action RBAC policy, and tenant Module Registry state.
 */
export async function requirePermission(
  req: NextRequest,
  moduleName: PolicyModule,
  action: PolicyAction
): Promise<GuardResult> {
  const limited = await enforceMutationRateLimit(req, `${moduleName}:${action}`);
  if (limited) return { ok: false, response: limited };

  const auth = await authenticateRequest(req, NO_STORE_HEADERS);
  if (!auth.ok) return auth;

  const allowed = await canUserPerform(auth.user, moduleName, action);
  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            action === 'delete'
              ? 'Forbidden: only root accounts can permanently delete data'
              : 'Forbidden: insufficient permissions',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const moduleEnabled = await isModuleEnabledForTenant(moduleName);
  if (!moduleEnabled) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Module "${moduleName}" is disabled for this tenant`,
          code: 'MODULE_DISABLED',
          module: moduleName,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return auth;
}

/**
 * Enforces standalone session authentication (401), DB-backed RBAC (403),
 * and tenant-scoped Module Registry enablement (403 MODULE_DISABLED) on Admin Workspace APIs.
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

  const limited = await enforceMutationRateLimit(req, `${moduleName}:${action}`, requestId);
  if (limited) return { ok: false, response: limited };

  if (isCrossOriginCookieMutation(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Cross-origin cookie mutation rejected' },
        { status: 403, headers }
      ),
    };
  }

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
        {
          error:
            action === 'delete'
              ? 'Forbidden: only root accounts can permanently delete data'
              : 'Forbidden: insufficient permissions',
        },
        { status: 403, headers }
      ),
    };
  }

  const moduleEnabled = await isModuleEnabledForTenant(moduleName);
  if (!moduleEnabled) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Module "${moduleName}" is disabled for this tenant`,
          code: 'MODULE_DISABLED',
          module: moduleName,
        },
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
 * 2) Authenticated `root` or `admin` Bearer/cookie session token.
 */
export async function requireAdminOrServiceKey(req: NextRequest): Promise<ServiceGuardResult> {
  const limited = await enforceMutationRateLimit(req, 'service');
  if (limited) return { ok: false, response: limited };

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

  if (user.role !== 'root' && user.role !== 'admin') {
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
