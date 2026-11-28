'use client';

import { useEffect } from 'react';

export function PwaServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const isDevRuntime =
      process.env.NODE_ENV !== 'production' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.startsWith('ais-dev-');

    if (isDevRuntime) {
      // Unregister any previously installed SW and purge stale caches during development
      // so Next.js dev webpack chunks are never served from an outdated SW cache.
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
        .catch(() => undefined);
      if ('caches' in window) {
        window.caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((key) => key.startsWith('tm-admin-pwa-'))
                .map((key) => window.caches.delete(key))
            )
          )
          .catch(() => undefined);
      }
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => undefined))
      .catch(() => undefined);
  }, []);

  return null;
}
