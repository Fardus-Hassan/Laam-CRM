'use client';

import * as React from 'react';

/**
 * Persist table column-hide prefs per browser (screen + PDF share the same set).
 * Invalid / empty storage falls back to `defaults`.
 */
export function usePersistedHiddenColumns(
  storageKey: string,
  defaults: Iterable<string> = [],
): [Set<string>, (next: Set<string>) => void] {
  const defaultSet = React.useMemo(
    () => new Set(Array.from(defaults)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults snapshotted once
    [],
  );

  const [hidden, setHidden] = React.useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set(defaultSet);
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return new Set(defaultSet);
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return new Set(defaultSet);
      return new Set(
        parsed.filter((v): v is string => typeof v === 'string' && v.length > 0),
      );
    } catch {
      return new Set(defaultSet);
    }
  });

  const setAndPersist = React.useCallback(
    (next: Set<string>) => {
      setHidden(next);
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify(Array.from(next)),
        );
      } catch {
        // quota / private mode — keep in-memory only
      }
    },
    [storageKey],
  );

  return [hidden, setAndPersist];
}
