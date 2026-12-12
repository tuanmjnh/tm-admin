import 'server-only';
import { publishCacheInvalidation } from '@/server/cache/cacheInvalidation';

interface CatalogCacheEntry {
  value?: unknown;
  pending?: Promise<unknown>;
  expiresAt: number;
}

declare global {
  var __tmCatalogCacheStore: Map<string, CatalogCacheEntry> | undefined;
}

const DEFAULT_TTL_MS = 30_000;
const MAX_ENTRIES = 200;

function getStore(): Map<string, CatalogCacheEntry> {
  if (!global.__tmCatalogCacheStore) {
    global.__tmCatalogCacheStore = new Map();
  }
  return global.__tmCatalogCacheStore;
}

function trimStore(store: Map<string, CatalogCacheEntry>): void {
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) return;
    store.delete(oldest);
  }
}

export function buildCatalogCacheKey(
  connectionName: string,
  resource: string,
  params: Record<string, unknown>
): string {
  const stable = Object.keys(params)
    .sort()
    .map((key) => `${key}=${String(params[key] ?? '')}`)
    .join('&');
  return `${connectionName}:${resource}:${stable}`;
}

export async function getCatalogCached<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<{ value: T; hit: boolean }> {
  const store = getStore();
  const now = Date.now();
  const existing = store.get(key) as CatalogCacheEntry | undefined;

  if (existing && existing.expiresAt > now) {
    if (existing.pending) {
      return { value: (await existing.pending) as T, hit: true };
    }
    if ('value' in existing) {
      return { value: existing.value as T, hit: true };
    }
  }

  const pending = loader();
  store.set(key, { pending, expiresAt: now + ttlMs });
  try {
    const value = await pending;
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
    trimStore(store);
    return { value, hit: false };
  } catch (err) {
    store.delete(key);
    throw err;
  }
}

export function invalidateCatalogCache(prefix?: string): void {
  const store = getStore();
  if (prefix) {
    for (const key of store.keys()) {
      if (key.startsWith(prefix)) store.delete(key);
    }
  } else {
    store.clear();
  }
  publishCacheInvalidation('catalog');
}
