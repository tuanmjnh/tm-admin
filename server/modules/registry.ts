import 'server-only';
import type { Connection } from 'mongoose';
import {
  buildDefaultEnabledModuleMap,
  isKnownRegistryModuleKey,
  isLockedModuleKey,
  MODULE_REGISTRY_CATALOG,
  type ModuleSettingItemDTO,
  type RegistryModuleKey,
} from '@/lib/moduleRegistry';
import { resolveTenantCode } from '@/lib/tenantBranding.server';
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
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getModuleSettingModel } from '@/server/models/ModuleSetting';

interface TenantModuleCacheEntry {
  enabledMap: Record<RegistryModuleKey, boolean>;
  metaByKey: Map<string, { updatedBy: string; updatedAt: string | null }>;
  expiresAt: number;
}

const MODULE_CACHE_TTL_MS = 15_000;
const MODULE_REDIS_KEY_PREFIX = 'tm:modules:v1:';

declare global {
  var __tmModuleRegistryCache: Map<string, TenantModuleCacheEntry> | undefined;
}

function getCacheStore(): Map<string, TenantModuleCacheEntry> {
  if (!global.__tmModuleRegistryCache) {
    global.__tmModuleRegistryCache = new Map<string, TenantModuleCacheEntry>();
  }
  return global.__tmModuleRegistryCache;
}

export function getActiveTenantCode(rawTenantCode?: string): string {
  return resolveTenantCode(rawTenantCode).tenantCode;
}

export function invalidateModuleRegistryCache(tenantCode?: string): void {
  const store = getCacheStore();
  if (tenantCode) {
    const resolved = getActiveTenantCode(tenantCode);
    store.delete(resolved);
    if (isRedisConfigured()) {
      void redisDel(`${MODULE_REDIS_KEY_PREFIX}${resolved}`);
      publishCacheInvalidation('modules', resolved);
    }
    return;
  }
  const keysToDelete = Array.from(
    new Set([
      ...Array.from(store.keys()),
      getActiveTenantCode(),
      'default',
    ])
  ).map((code) => `${MODULE_REDIS_KEY_PREFIX}${code}`);
  store.clear();
  if (isRedisConfigured()) {
    void redisDel(...keysToDelete);
    publishCacheInvalidation('modules');
  }
}

async function loadTenantModuleCacheEntry(
  rawTenantCode?: string,
  conn?: Connection | null
): Promise<{ tenantCode: string; entry: TenantModuleCacheEntry }> {
  const tenantCode = getActiveTenantCode(rawTenantCode);
  const now = Date.now();
  const store = getCacheStore();
  const cached = store.get(tenantCode);
  if (cached && cached.expiresAt > now) {
    return { tenantCode, entry: cached };
  }

  ensureCacheInvalidationListener();

  const redisKey = `${MODULE_REDIS_KEY_PREFIX}${tenantCode}`;
  if (isRedisConfigured()) {
    const rawRedis = await redisGet(redisKey);
    if (rawRedis) {
      try {
        const parsed = JSON.parse(rawRedis) as {
          enabledMap: Record<RegistryModuleKey, boolean>;
          metaByKey: Array<[string, { updatedBy: string; updatedAt: string | null }]>;
        };
        if (parsed.enabledMap && Array.isArray(parsed.metaByKey)) {
          const entry: TenantModuleCacheEntry = {
            enabledMap: parsed.enabledMap,
            metaByKey: new Map(parsed.metaByKey),
            expiresAt: now + MODULE_CACHE_TTL_MS,
          };
          store.set(tenantCode, entry);
          return { tenantCode, entry };
        }
      } catch {
        // Ignore malformed Redis module entry and reload from MongoDB
      }
    }
  }

  const enabledMap = buildDefaultEnabledModuleMap();
  const metaByKey = new Map<string, { updatedBy: string; updatedAt: string | null }>();

  const activeConn = conn ?? (await getMongoConnection());
  if (!activeConn) {
    return {
      tenantCode,
      entry: { enabledMap, metaByKey, expiresAt: now + 3_000 },
    };
  }

  try {
    const ModuleSetting = getModuleSettingModel(activeConn);
    const docs = await ModuleSetting.find({ tenantCode }).lean();
    for (const doc of docs) {
      const key = String(doc.moduleKey ?? '').trim().toLowerCase();
      if (!isKnownRegistryModuleKey(key)) continue;
      enabledMap[key] = isLockedModuleKey(key) ? true : Boolean(doc.enabled);
      metaByKey.set(key, {
        updatedBy: typeof doc.updatedBy === 'string' ? doc.updatedBy : '',
        updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
      });
    }

    const entry: TenantModuleCacheEntry = {
      enabledMap,
      metaByKey,
      expiresAt: now + MODULE_CACHE_TTL_MS,
    };
    store.set(tenantCode, entry);

    if (isRedisConfigured()) {
      const payload = JSON.stringify({
        enabledMap,
        metaByKey: Array.from(metaByKey.entries()),
      });
      void redisSet(redisKey, payload, MODULE_CACHE_TTL_MS);
    }

    return { tenantCode, entry };
  } catch {
    return {
      tenantCode,
      entry: { enabledMap, metaByKey, expiresAt: now + 3_000 },
    };
  }
}

export async function getTenantModuleMap(
  rawTenantCode?: string,
  conn?: Connection | null
): Promise<{ tenantCode: string; enabledMap: Record<RegistryModuleKey, boolean> }> {
  const { tenantCode, entry } = await loadTenantModuleCacheEntry(rawTenantCode, conn);
  return { tenantCode, enabledMap: { ...entry.enabledMap } };
}

export async function isModuleEnabledForTenant(
  moduleKey: string,
  rawTenantCode?: string,
  conn?: Connection | null
): Promise<boolean> {
  const normalized = String(moduleKey ?? '').trim().toLowerCase();
  if (!normalized || isLockedModuleKey(normalized)) {
    return true;
  }
  if (!isKnownRegistryModuleKey(normalized)) {
    return true;
  }
  const { entry } = await loadTenantModuleCacheEntry(rawTenantCode, conn);
  return entry.enabledMap[normalized] !== false;
}

export async function listTenantModuleSettings(
  rawTenantCode?: string,
  conn?: Connection | null
): Promise<{
  tenantCode: string;
  enabledMap: Record<RegistryModuleKey, boolean>;
  items: ModuleSettingItemDTO[];
}> {
  const { tenantCode, entry } = await loadTenantModuleCacheEntry(rawTenantCode, conn);
  const items: ModuleSettingItemDTO[] = MODULE_REGISTRY_CATALOG.map((def) => {
    const meta = entry.metaByKey.get(def.key);
    return {
      key: def.key,
      tenantCode,
      enabled: def.locked ? true : entry.enabledMap[def.key] !== false,
      locked: def.locked,
      group: def.group,
      tabs: def.tabs,
      updatedBy: meta?.updatedBy ?? '',
      updatedAt: meta?.updatedAt ?? null,
    };
  });
  return {
    tenantCode,
    enabledMap: { ...entry.enabledMap },
    items,
  };
}

export async function setTenantModuleEnabled(
  params: {
    moduleKey: string;
    enabled: boolean;
    updatedBy: string;
    tenantCode?: string;
  },
  conn: Connection
): Promise<{
  ok: true;
  tenantCode: string;
  enabledMap: Record<RegistryModuleKey, boolean>;
  items: ModuleSettingItemDTO[];
} | {
  ok: false;
  status: number;
  error: string;
}> {
  const normalizedKey = String(params.moduleKey ?? '').trim().toLowerCase();
  if (!isKnownRegistryModuleKey(normalizedKey)) {
    return { ok: false, status: 400, error: `Unknown module key "${normalizedKey}"` };
  }
  if (isLockedModuleKey(normalizedKey) && !params.enabled) {
    return {
      ok: false,
      status: 400,
      error: `Core module "${normalizedKey}" is locked and cannot be disabled`,
    };
  }

  const tenantCode = getActiveTenantCode(params.tenantCode);
  const ModuleSetting = getModuleSettingModel(conn);

  await ModuleSetting.findOneAndUpdate(
    { tenantCode, moduleKey: normalizedKey },
    {
      $set: {
        enabled: isLockedModuleKey(normalizedKey) ? true : Boolean(params.enabled),
        updatedBy: params.updatedBy,
      },
    },
    { upsert: true, new: true }
  );

  invalidateModuleRegistryCache(tenantCode);

  try {
    const AuditLog = getAuditLogModel(conn);
    await AuditLog.create({
      actor: params.updatedBy,
      module: 'settings',
      action: params.enabled ? 'enable_module' : 'disable_module',
      targetCode: `${tenantCode}:${normalizedKey}`,
      summary: `${params.enabled ? 'Enabled' : 'Disabled'} module "${normalizedKey}" for tenant "${tenantCode}"`,
      severity: params.enabled ? 'info' : 'warning',
    });
  } catch {
    // Non-blocking audit log write
  }

  const state = await listTenantModuleSettings(tenantCode, conn);
  return { ok: true, ...state };
}

export async function resetTenantModulesToDefault(
  params: { updatedBy: string; tenantCode?: string },
  conn: Connection
): Promise<{
  tenantCode: string;
  enabledMap: Record<RegistryModuleKey, boolean>;
  items: ModuleSettingItemDTO[];
}> {
  const tenantCode = getActiveTenantCode(params.tenantCode);
  const ModuleSetting = getModuleSettingModel(conn);

  await ModuleSetting.deleteMany({ tenantCode });
  invalidateModuleRegistryCache(tenantCode);

  try {
    const AuditLog = getAuditLogModel(conn);
    await AuditLog.create({
      actor: params.updatedBy,
      module: 'settings',
      action: 'reset_modules',
      targetCode: `${tenantCode}:all`,
      summary: `Reset all module enablement overrides to default (all enabled) for tenant "${tenantCode}"`,
      severity: 'warning',
    });
  } catch {
    // Non-blocking audit log write
  }

  return listTenantModuleSettings(tenantCode, conn);
}
