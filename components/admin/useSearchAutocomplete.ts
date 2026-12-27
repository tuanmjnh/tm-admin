'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { subscribeClientDataInvalidation } from '@/lib/clientApiCache';
import { DEFAULT_SEARCH_DEBOUNCE_MS, useDebouncedValue } from '@/lib/useDebouncedValue';

export interface SearchAutocompleteOptions {
  endpoint: string;
  enabled: boolean;
  query: string;
  /** Currently committed list search query; skips redundant fetch when unchanged and uncached. */
  submittedQuery?: string;
  filters?: Record<string, string | number | boolean | undefined | null>;
  limit?: number;
  minLength?: number;
  debounceMs?: number;
}

export interface SearchAutocompleteState<T> {
  items: T[];
  loading: boolean;
  debouncedQuery: string;
  hasFetched: boolean;
}

const MAX_CACHE_ENTRIES = 24;

/**
 * Reusable lightweight API autocomplete hook (debounced 300ms by default).
 * Only fetches a compact top-N suggestion list (`limit=8`) with AbortController
 * cancellation and an in-memory bounded cache — never reloads the main table/grid.
 */
export function useSearchAutocomplete<T>({
  endpoint,
  enabled,
  query,
  submittedQuery = '',
  filters,
  limit = 8,
  minLength = 1,
  debounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
}: SearchAutocompleteOptions): SearchAutocompleteState<T> {
  const debouncedQuery = useDebouncedValue(query, debounceMs);
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [cacheVersion, setCacheVersion] = useState(0);
  const cacheRef = useRef<Map<string, T[]>>(new Map());

  const filterKey = useMemo(() => {
    if (!filters) return '';
    const entries = Object.entries(filters)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
      .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify(entries);
  }, [filters]);

  useEffect(() => {
    return subscribeClientDataInvalidation(() => {
      cacheRef.current.clear();
      setCacheVersion((v) => v + 1);
    });
  }, []);

  const trimmedQuery = debouncedQuery.trim();
  const trimmedSubmitted = submittedQuery.trim();
  const cacheKey = `${endpoint}|${limit}|${filterKey}|${trimmedQuery.toLowerCase()}`;

  useEffect(() => {
    if (!enabled || trimmedQuery.length < minLength) {
      setItems([]);
      setLoading(false);
      setHasFetched(false);
      return;
    }

    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setItems(cached);
      setLoading(false);
      setHasFetched(true);
      return;
    }

    // Avoid firing a redundant autocomplete request right after the user submits the exact same term.
    if (trimmedSubmitted && trimmedQuery === trimmedSubmitted) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const params = new URLSearchParams({
      page: '1',
      limit: String(limit),
      q: trimmedQuery,
    });
    if (filterKey) {
      try {
        const parsed = JSON.parse(filterKey) as Array<[string, string | number | boolean]>;
        for (const [k, v] of parsed) {
          params.set(k, String(v));
        }
      } catch {
        // ignore invalid filter JSON
      }
    }

    async function run() {
      setLoading(true);
      try {
        const res = await apiFetch(`${endpoint}?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (cancelled) return;
        if (!res.ok) {
          setItems([]);
          setHasFetched(true);
          return;
        }
        const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (cancelled || !data) return;
        const incoming = Array.isArray(data.items) ? (data.items as T[]) : [];
        if (cacheRef.current.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = cacheRef.current.keys().next().value;
          if (oldestKey !== undefined) cacheRef.current.delete(oldestKey);
        }
        cacheRef.current.set(cacheKey, incoming);
        setItems(incoming);
        setHasFetched(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!cancelled) {
          setItems([]);
          setHasFetched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, endpoint, filterKey, limit, minLength, trimmedQuery, trimmedSubmitted, cacheKey, cacheVersion]);

  const clearIfEmpty = query.trim().length < minLength;
  const isWaitingDebounce =
    enabled && !clearIfEmpty && query.trim() !== trimmedQuery && query.trim() !== trimmedSubmitted;

  return {
    items: clearIfEmpty ? [] : items,
    loading: clearIfEmpty ? false : loading || isWaitingDebounce,
    debouncedQuery,
    hasFetched: clearIfEmpty ? false : hasFetched,
  };
}

/**
 * Helper managing decoupled draft input (`query`) vs committed API search query (`submittedQuery`).
 * List APIs only re-fetch when `submit`, `select`, `clear`, or `apply` is invoked.
 */
export function useDeferredSearch(initial = '') {
  const [query, setQuery] = useState(initial);
  const [submittedQuery, setSubmittedQuery] = useState(initial);

  const submit = useCallback((next?: string) => {
    const val = (next ?? '').trim();
    setSubmittedQuery(val);
    if (next !== undefined) setQuery(next);
  }, []);

  const clear = useCallback(() => {
    setQuery('');
    setSubmittedQuery('');
  }, []);

  const apply = useCallback((next: string) => {
    setQuery(next);
    setSubmittedQuery(next.trim());
  }, []);

  return {
    query,
    setQuery,
    submittedQuery,
    setSubmittedQuery,
    submit,
    clear,
    apply,
  };
}
