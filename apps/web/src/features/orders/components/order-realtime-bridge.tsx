'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';

import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { orderPresenceApi } from '@/features/orders/api/order-presence-api';
import {
  applyOrderPresenceSnapshot,
  hydrateOrderPresence,
} from '@/features/orders/data/order-presence-store';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';
import {
  notifyOrdersRealtimeChanged,
  setOrderRealtimeConnected,
} from '@/features/orders/data/order-realtime-store';
import {
  mergeOrderRealtimePayloads,
  openOrderRealtimeStream,
  type OrderRealtimePayload,
} from '@/features/orders/lib/order-realtime-stream';

/** Every open tab refetches list + counts per flush; cap that DB load. */
const REALTIME_MIN_INTERVAL_MS = 5_000;
const REALTIME_SETTLE_MS = 300;

/**
 * Keeps one org-scoped order SSE open while the dashboard is mounted.
 * On events: refresh sidebar counts + notify list/detail pages.
 */
export function OrderRealtimeBridge() {
  const pathname = usePathname();
  const { permissions } = usePermissions();
  const canView = permissions.includes('orders.view');
  // Free an API connection on layout editor (browser caps ~6 per host).
  const pauseForLayoutEditor = pathname?.includes('/settings/dashboard-layout');

  React.useEffect(() => {
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') return;
    if (!canView) return;
    if (pauseForLayoutEditor) return;

    const ac = new AbortController();
    let retryTimer = 0;
    let attempt = 0;
    let flushTimer = 0;
    let lastFlushAt = 0;
    let pending: OrderRealtimePayload[] = [];

    function flushEvent() {
      flushTimer = 0;
      const payload = mergeOrderRealtimePayloads(pending);
      pending = [];
      if (!payload) return;
      lastFlushAt = Date.now();
      notifyOrdersRealtimeChanged(payload);
      requestOrderNavCountsRefresh(250);
    }

    function scheduleFlush() {
      if (flushTimer) return;
      const wait = Math.max(
        REALTIME_SETTLE_MS,
        lastFlushAt + REALTIME_MIN_INTERVAL_MS - Date.now(),
      );
      flushTimer = window.setTimeout(flushEvent, wait);
    }

    async function connect() {
      try {
        attempt = 0;
        await openOrderRealtimeStream({
          signal: ac.signal,
          onConnected: () => {
            setOrderRealtimeConnected(true);
            void orderPresenceApi
              .list()
              .then(hydrateOrderPresence)
              .catch(() => {
                /* soft */
              });
          },
          onEvent: (payload) => {
            if (payload.type === 'order_presence' && payload.orderId) {
              applyOrderPresenceSnapshot({
                orderId: payload.orderId,
                viewers: payload.viewers ?? [],
              });
              return;
            }
            pending.push(payload);
            scheduleFlush();
          },
        });
      } catch {
        // fall through to reconnect
      }
      setOrderRealtimeConnected(false);
      if (ac.signal.aborted) return;
      attempt += 1;
      const delay = Math.min(30_000, 1500 * 2 ** Math.min(attempt, 4));
      retryTimer = window.setTimeout(() => void connect(), delay);
    }

    const startId = window.setTimeout(() => void connect(), 1500);

    return () => {
      ac.abort();
      window.clearTimeout(startId);
      window.clearTimeout(retryTimer);
      window.clearTimeout(flushTimer);
      setOrderRealtimeConnected(false);
    };
  }, [canView, pauseForLayoutEditor]);

  return null;
}
