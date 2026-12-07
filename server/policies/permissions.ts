import 'server-only';
import type { Connection } from 'mongoose';
import { hasModuleAction } from '@/lib/adminRbac';
import {
  ensureCacheInvalidationListener,
  publishCacheInvalidation,
} from '@/server/cache/cacheInvalidation';
import {
  isRedisConfigured,
  redisDel,
  redisGet,
  redisSet,
} from '@/server/cache/redisClient';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  ALL_ROLE_ACTIONS,
  ALL_ROLE_MODULES,
  buildFullPermissionsMatrix,
  derivePermissionsFromLegacyRole,
  getRoleModel,
  loadSystemRouteLookup,
} from '@/server/models/Role';

export type AccountRole = 'root' | 'admin' | 'staff' | 'customer' | 'supplier';

export type PolicyModule = (typeof ALL_ROLE_MODULES)[number];
export type PolicyAction = (typeof ALL_ROLE_ACTIONS)[number];
export type PermissionMatrix = Record<string, PolicyAction[]>;

export function isRootRole(role: AccountRole | string | undefined | null): boolean {
  return role === 'root';
}

export function isAdminOrRootRole(role: AccountRole | string | undefined | null): boolean {
  return role === 'root' || role === 'admin';
}

const ADMIN_NON_DESTRUCTIVE_ACTIONS: PolicyAction[] = ALL_ROLE_ACTIONS.filter(
  (a): a is PolicyAction => a !== 'delete'
);

/**
 * Admin accounts receive full operational permissions across all modules
 * EXCEPT permanent hard-delete (`delete`), which is strictly reserved for `root`.
 */
export function buildAdminPermissionsMatrix(): PermissionMatrix {
  return Object.fromEntries(
    ALL_ROLE_MODULES.map((mod) => [mod, [...ADMIN_NON_DESTRUCTIVE_ACTIONS]])
  );
}

interface RoleCacheEntry {
  byCode: Map<string, PermissionMatrix>;
  knownCodes: Set<string>;
  expiresAt: number;
}

const RBAC_CACHE_TTL_MS = 15_000;
const RBAC_REDIS_KEY = 'tm:rbac:roles:v1';

declare global {
  var __tmRbacRoleCache: RoleCacheEntry | undefined;
}

export function invalidateRbacCache(): void {
  global.__tmRbacRoleCache = undefined;
  if (isRedisConfigured()) {
    void redisDel(RBAC_REDIS_KEY);
    publishCacheInvalidation('rbac');
  }
}

async function getDbRoleMatrixCache(conn?: Connection | null): Promise<RoleCacheEntry | null> {
  const now = Date.now();
  const cached = global.__tmRbacRoleCache;
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  ensureCacheInvalidationListener();

  if (isRedisConfigured()) {
    const rawRedis = await redisGet(RBAC_REDIS_KEY);
    if (rawRedis) {
      try {
        const parsed = JSON.parse(rawRedis) as {
          byCode: Array<[string, PermissionMatrix]>;
          knownCodes: string[];
        };
        if (Array.isArray(parsed.byCode) && Array.isArray(parsed.knownCodes)) {
          const entry: RoleCacheEntry = {
            byCode: new Map(parsed.byCode),
            knownCodes: new Set(parsed.knownCodes),
            expiresAt: now + RBAC_CACHE_TTL_MS,
          };
          global.__tmRbacRoleCache = entry;
          return entry;
        }
      } catch {
        // Ignore malformed Redis cache entry and rebuild from MongoDB
      }
    }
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

    if (isRedisConfigured()) {
      const payload = JSON.stringify({
        byCode: Array.from(byCode.entries()),
        knownCodes: Array.from(knownCodes.values()),
      });
      void redisSet(RBAC_REDIS_KEY, payload, RBAC_CACHE_TTL_MS);
    }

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
 * Resolves the effective server-side permission matrix for a standalone authenticated user
 * by combining their assigned `roleCodes` and base `role` against the MongoDB `roles` collection.
 * Hard security invariant: only `root` receives permanent `delete` capabilities.
 */
export async function resolveUserPermissions(
  user: { role: AccountRole; roleCodes?: string[] },
  conn?: Connection | null
): Promise<PermissionMatrix> {
  if (user.role === 'root') {
    return buildFullPermissionsMatrix();
  }
  if (user.role === 'admin') {
    return buildAdminPermissionsMatrix();
  }
  if (user.role === 'customer' || user.role === 'supplier') {
    return {};
  }

  const cache = await getDbRoleMatrixCache(conn);
  const assignedCodes = Array.isArray(user.roleCodes) ? user.roleCodes : [];

  const candidateCodes = Array.from(
    new Set(
      [...assignedCodes, user.role]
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
          // Permanent hard-delete is exclusively reserved for `root`
          if (action === 'delete') continue;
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

/**
 * Server-side permission enforcement using `@tuanmjnh/tm-core`'s `grantsCapability`
 * via `hasModuleAction`, guaranteeing identical evaluation between Sidebar Menu and APIs.
 * Hard security invariant: `action === 'delete'` is strictly denied unless `user.role === 'root'`.
 */
export async function canUserPerform(
  user: { role: AccountRole; roleCodes?: string[] },
  moduleName: PolicyModule,
  action: PolicyAction,
  conn?: Connection | null
): Promise<boolean> {
  if (action === 'delete' && user.role !== 'root') {
    return false;
  }
  if (user.role === 'root') return true;
  if (user.role === 'admin') return true;
  if (user.role === 'customer' || user.role === 'supplier') return false;
  const matrix = await resolveUserPermissions(user, conn);
  return hasModuleAction(matrix, moduleName, action, false);
}

export function canPerform(
  role: AccountRole,
  _moduleName: PolicyModule,
  action: PolicyAction
): boolean {
  if (action === 'delete') return role === 'root';
  return role === 'root' || role === 'admin';
}

export function getHomeRouteForRole(role: AccountRole): '/' | '/portal' | '/supplier' {
  if (role === 'customer') return '/portal';
  if (role === 'supplier') return '/supplier';
  return '/';
}
