import 'server-only';
import {
  getRedisInstanceId,
  isRedisConfigured,
  publishRedisChannel,
  subscribeRedisChannel,
} from '@/server/cache/redisClient';

const CACHE_INVALIDATION_CHANNEL = 'tm:cache:invalidate';

export type CacheScope = 'rbac' | 'modules' | 'catalog';

interface CacheInvalidationMessage {
  scope: CacheScope;
  tenantCode?: string;
  originInstanceId: string;
  ts: number;
}

declare global {
  var __tmCacheInvalidationUnsub: (() => void) | undefined;
}

export function ensureCacheInvalidationListener(): void {
  if (!isRedisConfigured() || global.__tmCacheInvalidationUnsub) {
    return;
  }

  global.__tmCacheInvalidationUnsub = subscribeRedisChannel(
    CACHE_INVALIDATION_CHANNEL,
    (raw) => {
      try {
        const msg = JSON.parse(raw) as CacheInvalidationMessage;
        if (!msg || msg.originInstanceId === getRedisInstanceId()) {
          return;
        }
        if (msg.scope === 'rbac') {
          global.__tmRbacRoleCache = undefined;
        } else if (msg.scope === 'modules') {
          const modStore = global.__tmModuleRegistryCache;
          if (!modStore) return;
          if (msg.tenantCode) {
            modStore.delete(msg.tenantCode);
          } else {
            modStore.clear();
          }
        } else if (msg.scope === 'catalog') {
          global.__tmCatalogCacheStore?.clear();
        }
      } catch {
        // Ignore malformed cache invalidation messages
      }
    }
  );
}

export function publishCacheInvalidation(
  scope: CacheScope,
  tenantCode?: string
): void {
  if (!isRedisConfigured()) return;
  const payload: CacheInvalidationMessage = {
    scope,
    ...(tenantCode ? { tenantCode } : {}),
    originInstanceId: getRedisInstanceId(),
    ts: Date.now(),
  };
  void publishRedisChannel(CACHE_INVALIDATION_CHANNEL, JSON.stringify(payload));
}

export function resetCacheInvalidationListenerForTests(): void {
  if (global.__tmCacheInvalidationUnsub) {
    global.__tmCacheInvalidationUnsub();
    global.__tmCacheInvalidationUnsub = undefined;
  }
}
