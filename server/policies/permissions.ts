import 'server-only';
import type { Connection } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  ALL_ROLE_ACTIONS,
  ALL_ROLE_MODULES,
  buildFullPermissionsMatrix,
  derivePermissionsFromLegacyRole,
  getRoleModel,
  loadSystemRouteLookup,
} from '@/server/models/Role';

export type AccountRole = 'admin' | 'staff' | 'customer' | 'supplier';

export type PolicyModule = (typeof ALL_ROLE_MODULES)[number];
export type PolicyAction = (typeof ALL_ROLE_ACTIONS)[number];
export type PermissionMatrix = Record<string, PolicyAction[]>;

interface RoleCacheEntry {
  byCode: Map<string, PermissionMatrix>;
  knownCodes: Set<string>;
  expiresAt: number;
}

const RBAC_CACHE_TTL_MS = 15_000;

declare global {
  var __tmRbacRoleCache: RoleCacheEntry | undefined;
}

export function invalidateRbacCache(): void {
  global.__tmRbacRoleCache = undefined;
}

async function getDbRoleMatrixCache(conn?: Connection | null): Promise<RoleCacheEntry | null> {
  const now = Date.now();
  const cached = global.__tmRbacRoleCache;
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  const activeConn = conn ?? (await getMongoConnection());
  if (!activeConn) return null;

  try {
    const Role = getRoleModel(activeConn);
    const [docs, routeLookup] = await Promise.all([
      Role.find({ isDeleted: { $ne: true } }).lean(),
      loadSystemRouteLookup(activeConn),
    ]);

    const byCode = new Map<string, PermissionMatrix>();
    const knownCodes = new Set<string>();

    for (const doc of docs) {
      const raw = doc as unknown as Record<string, unknown>;
      const codeLower = String(raw.code ?? '').trim().toLowerCase();
      if (!codeLower) continue;
      knownCodes.add(codeLower);
      byCode.set(codeLower, derivePermissionsFromLegacyRole(raw, routeLookup));
    }

    const entry: RoleCacheEntry = {
      byCode,
      knownCodes,
      expiresAt: now + RBAC_CACHE_TTL_MS,
    };
    global.__tmRbacRoleCache = entry;
    return entry;
  } catch {
    return null;
  }
}

export async function getKnownDbRoleCodes(conn?: Connection | null): Promise<Set<string>> {
  const cache = await getDbRoleMatrixCache(conn);
  return cache?.knownCodes ?? new Set<string>();
}

/**
 * Resolves the effective server-side permission matrix for an authenticated user
 * by combining their TM-Hub role claims with the MongoDB `roles` collection.
 * Fails closed (empty permissions) if no authorized role matches.
 */
export async function resolveUserPermissions(
  user: { role: AccountRole; hubRoles?: string[] },
  conn?: Connection | null
): Promise<PermissionMatrix> {
  if (user.role === 'admin') {
    return buildFullPermissionsMatrix();
  }
  if (user.role === 'customer' || user.role === 'supplier') {
    return {};
  }

  const cache = await getDbRoleMatrixCache(conn);
  const candidateCodes = Array.from(
    new Set(
      [
        ...(Array.isArray(user.hubRoles) ? user.hubRoles : []),
        user.role,
      ]
        .map((c) => String(c ?? '').trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const merged: Record<string, Set<PolicyAction>> = {};
  if (cache) {
    for (const code of candidateCodes) {
      const matrix = cache.byCode.get(code);
      if (!matrix) continue;
      for (const [mod, actions] of Object.entries(matrix)) {
        if (!merged[mod]) merged[mod] = new Set<PolicyAction>();
        for (const action of actions) {
          merged[mod].add(action);
        }
      }
    }
  }

  const out: PermissionMatrix = {};
  for (const [mod, set] of Object.entries(merged)) {
    if (set.size > 0) {
      out[mod] = Array.from(set);
    }
  }
  return out;
}

export async function canUserPerform(
  user: { role: AccountRole; hubRoles?: string[] },
  moduleName: PolicyModule,
  action: PolicyAction,
  conn?: Connection | null
): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (user.role === 'customer' || user.role === 'supplier') return false;
  const matrix = await resolveUserPermissions(user, conn);
  return matrix[moduleName]?.includes(action) ?? false;
}

/**
 * Synchronous helper retained for quick role checks where only admin vs non-admin is needed.
 * All route guards MUST use the async DB-backed `canUserPerform()`.
 */
export function canPerform(
  role: AccountRole,
  _moduleName: PolicyModule,
  _action: PolicyAction
): boolean {
  return role === 'admin';
}

export function getHomeRouteForRole(role: AccountRole): '/' | '/portal' | '/supplier' {
  if (role === 'customer') return '/portal';
  if (role === 'supplier') return '/supplier';
  return '/';
}
