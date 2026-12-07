'use client';

import { useCallback, useSyncExternalStore } from 'react';

interface CacheEntry<T> {
  raw: string | null;
  value: T;
}

const snapshotCache = new Map<string, CacheEntry<unknown>>();
const listenersByKey = new Map<string, Set<() => void>>();

function subscribeKey(key: string, cb: () => void): () => void {
  let set = listenersByKey.get(key);
  if (!set) {
    set = new Set();
    listenersByKey.set(key, set);
  }
  set.add(cb);

  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) {
      snapshotCache.delete(key);
      cb();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    set?.delete(cb);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function notifyKey(key: string) {
  const set = listenersByKey.get(key);
  if (!set) return;
  for (const cb of set) cb();
}

/**
 * Hydration-safe localStorage hook backed by useSyncExternalStore.
 * SSR and the initial hydration pass always receive `serverFallback`,
 * avoiding React hydration mismatches when browser storage already has data.
 */
export function useLocalStorageJson<T>(
  key: string,
  serverFallback: T,
  parse?: (raw: unknown) => T
): [T, (updater: T | ((prev: T) => T)) => void] {
  const getSnapshot = useCallback((): T => {
    if (typeof window === 'undefined') return serverFallback;
    try {
      const raw = window.localStorage.getItem(key);
      const cached = snapshotCache.get(key);
      if (cached && cached.raw === raw) {
        return cached.value as T;
      }
      if (raw === null) {
        snapshotCache.set(key, { raw: null, value: serverFallback });
        return serverFallback;
      }
      const parsedJson = JSON.parse(raw);
      const value = parse ? parse(parsedJson) : (parsedJson as T);
      snapshotCache.set(key, { raw, value });
      return value;
    } catch {
      return serverFallback;
    }
  }, [key, parse, serverFallback]);

  const subscribe = useCallback((cb: () => void) => subscribeKey(key, cb), [key]);
  const currentValue = useSyncExternalStore(subscribe, getSnapshot, () => serverFallback);

  const setValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const prev = getSnapshot();
      const next = typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater;
      if (typeof window !== 'undefined') {
        try {
          const serialized = JSON.stringify(next);
          window.localStorage.setItem(key, serialized);
          snapshotCache.set(key, { raw: serialized, value: next });
        } catch {
          // Ignore storage quota errors
        }
      }
      notifyKey(key);
    },
    [getSnapshot, key]
  );

  return [currentValue, setValue];
}
