'use client';

import * as React from 'react';
import type {
  OrderStatusTransitionShortcut,
  OrderStatusTransitionShortcutsResponse,
} from '@laam/types';

import { ORDERS_REALTIME_CHANGED } from '@/features/orders/data/order-realtime-store';
import { ORDER_NAV_COUNTS_REFRESH } from '@/features/orders/data/order-status-counts-store';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

/** Max Recent chips shown in list/detail quick access. */
export const FREQUENT_STATUS_LIMIT = 6;

const REFRESH_DEBOUNCE_MS = 350;

/**
 * Personal recent status shortcuts for the current from-status.
 * Only statuses this user has actually used (ranked by count).
 * Refetches live (no reload) when orders change — same signals as sidebar counts.
 */
export function useStatusTransitionShortcuts(fromStatus: string) {
  const from = fromStatus.trim().toLowerCase();
  const [items, setItems] = React.useState<OrderStatusTransitionShortcut[]>(
    [],
  );
  const [loading, setLoading] = React.useState(false);
  const [refreshToken, setRefreshToken] = React.useState(0);
  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  const fromRef = React.useRef(from);
  const fromChanged = fromRef.current !== from;
  fromRef.current = from;

  // Sidebar-style live refresh: local mutations + SSE order events.
  React.useEffect(() => {
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') return;

    let timer = 0;
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = 0;
        setRefreshToken((n) => n + 1);
      }, REFRESH_DEBOUNCE_MS);
    };

    window.addEventListener(ORDERS_REALTIME_CHANGED, schedule);
    window.addEventListener(ORDER_NAV_COUNTS_REFRESH, schedule);
    return () => {
      window.removeEventListener(ORDERS_REALTIME_CHANGED, schedule);
      window.removeEventListener(ORDER_NAV_COUNTS_REFRESH, schedule);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  React.useEffect(() => {
    if (!from || process.env.NEXT_PUBLIC_USE_API !== 'true') {
      setItems([]);
      setLoading(false);
      return;
    }

    let alive = true;
    // Hide chips only on first load / from-status switch — silent refresh otherwise.
    const silent = !fromChanged && itemsRef.current.length > 0;
    if (fromChanged) setItems([]);
    if (!silent) setLoading(true);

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
        if (!silent) setItems([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
    // fromChanged is derived each render; refreshToken drives live updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fromChanged intentionally paired with from
  }, [from, refreshToken]);

  return { fromStatus: from, items, loading };
}
