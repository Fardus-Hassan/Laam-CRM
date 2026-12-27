'use client';

import * as React from 'react';

import type { createTtlCache } from '@/lib/ttl-cache';

type TtlCache<T> = ReturnType<typeof createTtlCache<T>>;

/**
 * List/detail fetch with a TTL cache.
 * - A page saved in memory paints immediately during this visit.
 * - The same query then refreshes in the background.
 * - `version > 0` (top-bar Refresh / mutation bump) bypasses cache.
 */
export function useTtlList<TQuery, TData>(options: {
  query: TQuery;
  version?: number;
  cache: TtlCache<TData>;
  fetcher: (query: TQuery) => Promise<TData>;
  errorMessage: string;
}) {
  const { query, version = 0, cache, fetcher, errorMessage } = options;
  const [data, setData] = React.useState<TData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const queryKey = JSON.stringify(query);
  const queryRef = React.useRef(query);
  queryRef.current = query;
  const fetcherRef = React.useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = React.useCallback(
    async (key: string, force: boolean, quiet = false) => {
      if (!force) {
        const cached = cache.get(key);
        if (cached) {
          setData(cached);
          setIsLoading(false);
          setError(null);
          return;
        }
      }

      if (!quiet) {
        setIsLoading(true);
        setError(null);
      }
      try {
        const response = await fetcherRef.current(queryRef.current);
        cache.set(key, response);
        setData(response);
      } catch {
        if (!quiet) setError(errorMessage);
      } finally {
        if (!quiet) setIsLoading(false);
      }
    },
    [cache, errorMessage],
  );

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = cache.get(queryKey);
      if (cached) {
        if (!cancelled) {
          setData(cached);
          setIsLoading(false);
          setError(null);
          await load(queryKey, true, true);
        }
        return;
      }
      if (!cancelled) {
        await load(queryKey, true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryKey, cache, load]);

  React.useEffect(() => {
    if (version === 0) return;
    void load(queryKey, true);
    // Bypass only when Refresh / mutation bumps version — not on every filter change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, load]);

  const refresh = React.useCallback(async () => {
    await load(queryKey, true);
  }, [load, queryKey]);

  return { data, isLoading, error, refresh };
}

/** Keep the numbers already on screen until the fresh totals arrive. */
function holdSummary<TData>(rows: TData, previous: TData | null): TData {
  if (!previous || typeof previous !== 'object' || typeof rows !== 'object' || !rows) {
    return rows;
  }
  const prev = previous as { total?: unknown; summary?: unknown };
  const next = { ...(rows as object) } as { total?: unknown; summary?: unknown };
  if ('total' in prev) next.total = prev.total;
  if ('summary' in prev) next.summary = prev.summary;
  return next as TData;
}

/**
 * Show the page of rows as soon as they arrive. Totals and badges load
 * in a second request and must not keep the table blank.
 */
export function useSplitList<TQuery, TData>(options: {
  query: TQuery;
  version?: number;
  /** Background refresh. Keeps the current rows on screen; no loading flash. */
  liveVersion?: number;
  cache: TtlCache<TData>;
  fetchRows: (query: TQuery) => Promise<TData>;
  fetchSummary: (query: TQuery) => Promise<TData>;
  merge: (rows: TData, summary: TData) => TData;
  errorMessage: string;
}) {
  const {
    query,
    version = 0,
    liveVersion = 0,
    cache,
    fetchRows,
    fetchSummary,
    merge,
    errorMessage,
  } = options;
  const [data, setData] = React.useState<TData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [summaryLoading, setSummaryLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const dataRef = React.useRef<TData | null>(null);

  const queryKey = JSON.stringify(query);
  const queryRef = React.useRef(query);
  queryRef.current = query;
  const fetchRowsRef = React.useRef(fetchRows);
  const fetchSummaryRef = React.useRef(fetchSummary);
  const mergeRef = React.useRef(merge);
  fetchRowsRef.current = fetchRows;
  fetchSummaryRef.current = fetchSummary;
  mergeRef.current = merge;

  const requestRef = React.useRef(0);

  function publish(next: TData) {
    dataRef.current = next;
    setData(next);
  }

  const load = React.useCallback(
    async (key: string, force: boolean, quiet = false) => {
      if (!force) {
        const cached = cache.get(key);
        if (cached) {
          dataRef.current = cached;
          setData(cached);
          setIsLoading(false);
          setSummaryLoading(false);
          setError(null);
          return;
        }
      }

      const request = ++requestRef.current;
      const keepVisible = quiet && dataRef.current != null;
      if (!keepVisible) {
        setIsLoading(true);
        setSummaryLoading(true);
        setError(null);
      }
      const current = queryRef.current;
      let rows: TData;
      try {
        rows = await fetchRowsRef.current(current);
        if (requestRef.current !== request) return;
        publish(keepVisible ? holdSummary(rows, dataRef.current) : rows);
      } catch {
        if (requestRef.current !== request) return;
        if (!keepVisible) setError(errorMessage);
        setIsLoading(false);
        setSummaryLoading(false);
        return;
      }
      setIsLoading(false);
      try {
        // Totals scan the whole list. Start them only after the page of rows
        // is on screen, so they cannot hold the table blank.
        const summary = await fetchSummaryRef.current(current);
        if (requestRef.current !== request) return;
        const merged = mergeRef.current(rows, summary);
        cache.set(key, merged);
        publish(merged);
      } catch {
        if (requestRef.current !== request) return;
      } finally {
        if (requestRef.current === request) setSummaryLoading(false);
      }
    },
    [cache, errorMessage],
  );

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = cache.get(queryKey);
      if (cached) {
        if (!cancelled) {
          dataRef.current = cached;
          setData(cached);
          setIsLoading(false);
          setSummaryLoading(false);
          setError(null);
          await load(queryKey, true, true);
        }
        return;
      }
      if (!cancelled) await load(queryKey, true);
    })();
    return () => {
      cancelled = true;
    };
  }, [queryKey, cache, load]);

  React.useEffect(() => {
    if (version === 0) return;
    void load(queryKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, load]);

  React.useEffect(() => {
    if (liveVersion === 0) return;
    void load(queryKey, true, true);
    // Live events refresh in place. queryKey is read from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveVersion, load]);

  const refresh = React.useCallback(async () => {
    await load(queryKey, true);
  }, [load, queryKey]);

  return { data, isLoading, summaryLoading, error, refresh };
}
