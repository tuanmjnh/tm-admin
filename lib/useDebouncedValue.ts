'use client';

import { useEffect, useState } from 'react';

export const DEFAULT_SEARCH_DEBOUNCE_MS = 300;

/**
 * Returns a debounced copy of `value` that only updates after `delayMs`
 * milliseconds of inactivity (default 300ms).
 */
export function useDebouncedValue<T>(value: T, delayMs: number = DEFAULT_SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
