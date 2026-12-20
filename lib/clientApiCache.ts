'use client';

import { apiFetch } from '@/lib/apiClient';

interface ClientCacheEntry {
  value: unknown;
  expiresAt: number;
}

export class ApiRequestError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.payload = payload;
  }
}

const cache = new Map<string, ClientCacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const invalidationListeners = new Set<() => void>();
let cacheGeneration = 0;
const DEFAULT_TTL_MS = 20_000;
const MAX_ENTRIES = 100;

function trimCache(): void {
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) return;
    cache.delete(oldest);
  }
}

export async function fetchJsonCached<T>(
  url: string,
  ttlMs = DEFAULT_TTL_MS,
  options?: { force?: boolean }
): Promise<T> {
  if (!options?.force) {
    const hit = cache.get(url);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value as T;
    }
    const pending = inflight.get(url);
    if (pending) return (await pending) as T;
  }

  const reqGen = cacheGeneration;
  const promise = (async () => {
    const res = await apiFetch(url, { cache: 'no-store' });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const message =
        payload && typeof payload === 'object' && 'error' in payload
          ? String((payload as { error?: unknown }).error || '')
          : '';
      throw new ApiRequestError(message || `Request failed (${res.status})`, res.status, payload);
    }
    if (ttlMs > 0 && reqGen === cacheGeneration) {
      cache.set(url, { value: payload, expiresAt: Date.now() + ttlMs });
      trimCache();
    }
    return payload as T;
  })();

  inflight.set(url, promise);
  try {
    return await promise;
  } finally {
    if (inflight.get(url) === promise) {
      inflight.delete(url);
    }
  }
}

export function invalidateClientApiCache(prefix?: string): void {
  if (!prefix) {
    cacheGeneration += 1;
    cache.clear();
    inflight.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
  for (const key of inflight.keys()) {
    if (key.startsWith(prefix)) inflight.delete(key);
  }
}

export function subscribeClientDataInvalidation(listener: () => void): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

export function notifyClientDataInvalidated(options?: { clearApiCache?: boolean }): void {
  if (options?.clearApiCache !== false) {
    invalidateClientApiCache();
  }
  for (const listener of invalidationListeners) {
    listener();
  }
}
