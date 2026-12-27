'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { subscribeClientDataInvalidation } from '@/lib/clientApiCache';
import { DEFAULT_SEARCH_DEBOUNCE_MS, useDebouncedValue } from '@/lib/useDebouncedValue';

export interface ServerPaginatedOptions<T> {
  endpoint: string;
  enabled: boolean;
  fallbackItems: T[];
  defaultLimit?: number;
  query?: string;
  /** Debounce delay in ms for `query`. Pass `0` when caller commits search explicitly (e.g. on Enter). */
  debounceMs?: number;
  filters?: Record<string, string | number | boolean | undefined | null>;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  /** Append subsequent pages instead of replacing (infinite scroll). */
  accumulate?: boolean;
}

export interface ServerPaginatedState<T> {
  items: T[];
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
  page: number;
  setPage: (next: number) => void;
  limit: number;
  setLimit: (next: number) => void;
  total: number;
  totalPages: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

/**
 * Reusable client hook connecting GridList/Table views to the standardized
 * server-side paginated GET endpoints (`page`, `limit`, `q`, `sort`, `order`, plus filters).
 * Automatically falls back to `fallbackItems` when database mode is disabled.
 */
export function useServerPaginatedResource<T>({
  endpoint,
  enabled,
  fallbackItems,
  defaultLimit = 50,
  query = '',
  debounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
  filters,
  sortKey,
  sortDir = 'desc',
  accumulate = false,
}: ServerPaginatedOptions<T>): ServerPaginatedState<T> {
  const [serverItems, setServerItems] = useState<T[] | null>(null);
  const [loadState, setLoadState] = useState<'pending' | 'connected' | 'fallback'>('pending');
  const rawDebouncedQuery = useDebouncedValue(query, debounceMs);
  const debouncedQuery = debounceMs === 0 ? query : rawDebouncedQuery;
  const [limitState, setLimitState] = useState(defaultLimit);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const [reloadNonce, setReloadNonce] = useState(0);
  const generationRef = useRef(0);
  const fallbackRef = useRef(fallbackItems);
  useEffect(() => {
    fallbackRef.current = fallbackItems;
  }, [fallbackItems]);

  const filterKey = useMemo(() => {
    if (!filters) return '';
    const entries = Object.entries(filters)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
      .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify(entries);
  }, [filters]);

  const criteriaSig = `${debouncedQuery.trim()}|${filterKey}|${sortKey ?? ''}|${sortDir}|${limitState}`;
  const [pageState, setPageState] = useState<{ page: number; sig: string }>({
    page: 1,
    sig: criteriaSig,
  });

  const activePage = pageState.sig === criteriaSig ? pageState.page : 1;

  const setPage = useCallback(
    (next: number) => {
      setPageState({ page: Math.max(1, next), sig: criteriaSig });
    },
    [criteriaSig]
  );

  const setLimit = useCallback(
    (next: number) => {
      const nextLimit = Math.max(10, next);
      const nextSig = `${debouncedQuery.trim()}|${filterKey}|${sortKey ?? ''}|${sortDir}|${nextLimit}`;
      setLimitState(nextLimit);
      setPageState({ page: 1, sig: nextSig });
    },
    [debouncedQuery, filterKey, sortKey, sortDir]
  );

  const refresh = useCallback(() => {
    setPageState({ page: 1, sig: criteriaSig });
    setReloadNonce((n) => n + 1);
  }, [criteriaSig]);

  useEffect(() => {
    return subscribeClientDataInvalidation(() => {
      generationRef.current += 1;
      setServerItems(null);
      setLoadState('pending');
      setTotal(0);
      setTotalPages(1);
      setHasMore(false);
      setLoading(enabled);
      setPageState((prev) => ({ page: 1, sig: prev.sig }));
      setReloadNonce((n) => n + 1);
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();
    const reqGen = generationRef.current;
    const params = new URLSearchParams({
      page: String(activePage),
      limit: String(limitState),
    });
    const trimmedQ = debouncedQuery.trim();
    if (trimmedQ) params.set('q', trimmedQ);
    if (sortKey) {
      params.set('sort', sortKey);
      params.set('order', sortDir);
    }
    if (filterKey) {
      try {
        const parsed = JSON.parse(filterKey) as Array<[string, string | number | boolean]>;
        for (const [k, v] of parsed) {
          params.set(k, String(v));
        }
      } catch {
        // ignore
      }
    }

    let cancelled = false;
    async function fetchPage() {
      setLoading(true);
      try {
        const res = await apiFetch(`${endpoint}?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (cancelled || reqGen !== generationRef.current) return;
        if (!res.ok) {
          setLoadState((prev) => (prev === 'connected' ? prev : 'fallback'));
          return;
        }
        const data = (await res.json()) as Record<string, unknown> | null;
        if (cancelled || reqGen !== generationRef.current || !data) return;
        if (data.connected && Array.isArray(data.items)) {
          const pageItems = data.items as T[];
          setServerItems((prev) => {
            if (!accumulate || activePage <= 1 || !prev) return pageItems;
            const seen = new Set(
              prev.map((item) => String((item as { id?: unknown }).id ?? ''))
            );
            const appended = pageItems.filter(
              (item) => !seen.has(String((item as { id?: unknown }).id ?? ''))
            );
            return [...prev, ...appended];
          });
          setLoadState('connected');
          const nextTotal = Number(data.total);
          const nextTotalPages = Number(data.totalPages);
          setTotal(Number.isFinite(nextTotal) ? nextTotal : pageItems.length);
          setTotalPages(
            Number.isFinite(nextTotalPages) && nextTotalPages >= 1 ? nextTotalPages : 1
          );
          setHasMore(Boolean(data.hasMore));
        } else {
          setLoadState((prev) => (prev === 'connected' ? prev : 'fallback'));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (cancelled || reqGen !== generationRef.current) return;
        // Fall back only if no live server page has loaded yet
        setLoadState((prev) => (prev === 'connected' ? prev : 'fallback'));
      } finally {
        if (!cancelled && reqGen === generationRef.current) setLoading(false);
      }
    }
    void fetchPage();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    enabled,
    endpoint,
    activePage,
    limitState,
    debouncedQuery,
    filterKey,
    sortKey,
    sortDir,
    reloadNonce,
    accumulate,
  ]);

  const setItems: React.Dispatch<React.SetStateAction<T[]>> = useCallback(
    (updater) => {
      setServerItems((prev) => {
        const base = prev ?? fallbackRef.current;
        return typeof updater === 'function'
          ? (updater as (curr: T[]) => T[])(base)
          : updater;
      });
    },
    []
  );

  const hasServerData = enabled && serverItems !== null;
  const awaitingInitialServerData = enabled && serverItems === null && loadState === 'pending';
  const useFallback = !enabled || (!hasServerData && loadState === 'fallback');
  const items = hasServerData ? serverItems : useFallback ? fallbackItems : [];
  const effectiveTotal = hasServerData ? total : useFallback ? fallbackItems.length : 0;
  const effectiveTotalPages = hasServerData
    ? totalPages
    : useFallback
      ? Math.max(1, Math.ceil(fallbackItems.length / limitState))
      : 1;

  const effectiveHasMore = hasServerData
    ? hasMore
    : useFallback
      ? activePage < effectiveTotalPages
      : false;
  const loadMore = useCallback(() => {
    if (!effectiveHasMore || loading) return;
    setPage(activePage + 1);
  }, [activePage, effectiveHasMore, loading, setPage]);

  return {
    items,
    setItems,
    page: activePage,
    setPage,
    limit: limitState,
    setLimit,
    total: effectiveTotal,
    totalPages: effectiveTotalPages,
    hasMore: effectiveHasMore,
    loading: enabled ? awaitingInitialServerData || loading : false,
    loadingMore: enabled && loading && activePage > 1,
    loadMore,
    refresh,
  };
}
