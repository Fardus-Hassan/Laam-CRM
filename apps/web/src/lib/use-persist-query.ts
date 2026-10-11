'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export type PersistEntry = {
  key: string;
  value: string;
  /** This value is the page default, so it stays out of the URL. */
  omit?: string;
};

function shown(entry: PersistEntry): string {
  const text = entry.value.trim();
  if (!text || text === (entry.omit ?? '')) return '';
  return text;
}

export function queryParam(
  params: { get(key: string): string | null },
  key: string,
  fallback = '',
): string {
  const value = params.get(key);
  return value == null || value.trim() === '' ? fallback : value;
}

/**
 * Writes filter fields into the query string and restores them on reload
 * and browser back/forward. Defaults are omitted so a clean page stays clean.
 */
export function usePersistQuery(
  entries: PersistEntry[],
  onExternal?: (values: Record<string, string>) => void,
): void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const entriesRef = React.useRef(entries);
  entriesRef.current = entries;
  const onExternalRef = React.useRef(onExternal);
  onExternalRef.current = onExternal;
  const wroteRef = React.useRef<string | null>(null);
  const signature = entries.map((entry) => `${entry.key}:${shown(entry)}`).join('|');

  React.useEffect(() => {
    const current = entriesRef.current;
    const params = new URLSearchParams(searchParamsKey);
    const urlSig = current.map((entry) => `${entry.key}:${params.get(entry.key) ?? ''}`).join('|');

    if (wroteRef.current == null) {
      wroteRef.current = signature;
      return;
    }

    if (wroteRef.current === signature && urlSig !== signature) {
      wroteRef.current = urlSig;
      const values: Record<string, string> = {};
      for (const entry of current) {
        values[entry.key] = params.get(entry.key) ?? entry.omit ?? '';
      }
      onExternalRef.current?.(values);
      return;
    }

    const timer = window.setTimeout(() => {
      const nextParams = new URLSearchParams(searchParamsKey);
      for (const entry of entriesRef.current) {
        const text = shown(entry);
        if (!text) nextParams.delete(entry.key);
        else nextParams.set(entry.key, text);
      }
      wroteRef.current = entriesRef.current
        .map((entry) => `${entry.key}:${shown(entry)}`)
        .join('|');
      const next = nextParams.toString();
      if (next !== searchParamsKey) {
        router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [pathname, router, searchParamsKey, signature]);
}
