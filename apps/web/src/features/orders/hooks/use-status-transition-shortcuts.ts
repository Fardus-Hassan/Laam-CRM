'use client';

import * as React from 'react';
import type {
  OrderStatusTransitionShortcut,
  OrderStatusTransitionShortcutsResponse,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

/** Max Recent chips shown in list/detail quick access. */
export const FREQUENT_STATUS_LIMIT = 6;

/**
 * Personal recent status shortcuts for the current from-status.
 * Only statuses this user has actually used (ranked by count).
 */
export function useStatusTransitionShortcuts(fromStatus: string) {
  const from = fromStatus.trim().toLowerCase();
  const [items, setItems] = React.useState<OrderStatusTransitionShortcut[]>(
    [],
  );
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!from || process.env.NEXT_PUBLIC_USE_API !== 'true') {
      setItems([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams({
      fromStatus: from,
      limit: String(FREQUENT_STATUS_LIMIT),
    });
    void apiRequest<OrderStatusTransitionShortcutsResponse>(
      `${crmEndpoints.orders}/meta/status-transition-shortcuts?${params}`,
      { timeoutMs: 12_000 },
    )
      .then((res) => {
        if (!alive) return;
        setItems(
          (res.items ?? [])
            .filter((item) => item.status !== from && item.count > 0)
            .slice(0, FREQUENT_STATUS_LIMIT),
        );
      })
      .catch(() => {
        if (!alive) return;
        setItems([]);
      })
      .finally(() => {
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [from]);

  return { fromStatus: from, items, loading };
}
