/**
 * Lightweight browser-cache hygiene helper for `/media`.
 *
 * Media assets are NOT synced into localStorage, sessionStorage, or IndexedDB.
 * Images rely solely on native browser HTTP caching (`Cache-Control`, `ETag`,
 * CDN transforms, and `loading="lazy"`).
 *
 * This module performs a one-time cleanup of any legacy media/Cloudinary sync
 * artifacts left behind by older versions, without touching UI preferences,
 * auth state, or other unrelated client storage keys.
 */

const LEGACY_STORAGE_KEY_PATTERNS: readonly RegExp[] = [
  /^(tm[-_]?admin[-_]?|nuxt4?[-_]?cms[-_]?)?(media|cloudinary)[-_]?(sync|cache|library|assets?|index|snapshot|store|db|meta|items?)([-_].*)?$/i,
  /^tm[-_]?media([-_].*)?$/i,
];

const LEGACY_DB_NAME_PATTERNS: readonly RegExp[] = [
  /^(tm[-_]?admin[-_]?|nuxt4?[-_]?cms[-_]?)?(media|cloudinary)([-_].*)?$/i,
  /(media|cloudinary)[-_]?(sync|cache|library|assets?|store)/i,
];

const LEGACY_CACHE_NAME_PATTERNS: readonly RegExp[] = [
  /(media|cloudinary)[-_]?(sync|cache|library|assets?|images?)/i,
];

const KNOWN_LEGACY_DB_NAMES: readonly string[] = [
  'tm-admin-media',
  'tm-admin-media-cache',
  'tm-admin-media-sync',
  'tm-media',
  'tm-media-cache',
  'tm-media-sync',
  'media-cache',
  'media-sync',
  'media-library',
  'cloudinary-cache',
  'cloudinary-sync',
];

const PROTECTED_STORAGE_KEYS = new Set<string>([
  'tm-admin-theme',
  'tm-admin-appearance',
  'tm-admin-locale',
  'tm-admin-languages',
  'tm-admin-iframe-session',
  'tm-admin-prefer-chrome-ai',
  'tm-admin-pricing-config',
  'tm-admin-noti-prefs',
  'tm-admin-ai-chat-threads',
]);

export function isLegacyMediaSyncStorageKey(key: string): boolean {
  const clean = key.trim();
  if (!clean || PROTECTED_STORAGE_KEYS.has(clean)) return false;
  return LEGACY_STORAGE_KEY_PATTERNS.some((pattern) => pattern.test(clean));
}

export function isLegacyMediaSyncDbName(name: string): boolean {
  const clean = name.trim();
  if (!clean) return false;
  return LEGACY_DB_NAME_PATTERNS.some((pattern) => pattern.test(clean));
}

export function isLegacyMediaSyncCacheName(name: string): boolean {
  const clean = name.trim();
  if (!clean || /^tm-admin-pwa-v\d+$/i.test(clean)) return false;
  return LEGACY_CACHE_NAME_PATTERNS.some((pattern) => pattern.test(clean));
}

let cleanupPromise: Promise<{
  removedKeys: number;
  removedDbs: number;
  removedCaches: number;
}> | null = null;

function cleanWebStorage(storage: Storage | undefined): number {
  if (!storage) return 0;
  let removed = 0;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && isLegacyMediaSyncStorageKey(k)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      storage.removeItem(k);
      removed += 1;
    }
  } catch {
    // Ignore storage access errors (private browsing / iframe restrictions)
  }
  return removed;
}

function deleteIndexedDb(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Purges legacy media/Cloudinary sync data from browser storage once per tab session.
 */
export function purgeLegacyMediaSyncStorageOnce(): Promise<{
  removedKeys: number;
  removedDbs: number;
  removedCaches: number;
}> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ removedKeys: 0, removedDbs: 0, removedCaches: 0 });
  }
  if (cleanupPromise) return cleanupPromise;

  cleanupPromise = (async () => {
    let removedKeys = 0;
    let removedDbs = 0;
    let removedCaches = 0;

    removedKeys += cleanWebStorage(window.localStorage);
    removedKeys += cleanWebStorage(window.sessionStorage);

    if ('indexedDB' in window && window.indexedDB) {
      const candidateNames = new Set<string>(KNOWN_LEGACY_DB_NAMES);
      const idb = window.indexedDB as IDBFactory & {
        databases?: () => Promise<Array<{ name?: string }>>;
      };
      if (typeof idb.databases === 'function') {
        try {
          const list = await idb.databases();
          for (const entry of list) {
            if (entry?.name && isLegacyMediaSyncDbName(entry.name)) {
              candidateNames.add(entry.name);
            }
          }
        } catch {
          // Ignore browsers that block indexedDB.databases()
        }
      }
      for (const dbName of candidateNames) {
        const deleted = await deleteIndexedDb(dbName);
        if (deleted) removedDbs += 1;
      }
    }

    if ('caches' in window && window.caches) {
      try {
        const names = await window.caches.keys();
        for (const name of names) {
          if (isLegacyMediaSyncCacheName(name)) {
            const deleted = await window.caches.delete(name);
            if (deleted) removedCaches += 1;
          }
        }
      } catch {
        // Ignore CacheStorage errors
      }
    }

    return { removedKeys, removedDbs, removedCaches };
  })();

  return cleanupPromise;
}
