'use client';

import * as React from 'react';

import { env } from '@/config/env';
import { orderPresenceApi } from '@/features/orders/api/order-presence-api';
import { applyOrderPresenceSnapshot } from '@/features/orders/data/order-presence-store';
import { getStoredAccessToken } from '@/lib/auth-token';

const HEARTBEAT_MS = 20_000;

/**
 * While the order detail page is mounted, keep a soft "viewing" lock alive
 * so the list can show a lock icon next to the order ID.
 */
export function useOrderPresenceHeartbeat(
  orderId: string | null | undefined,
  options?: { onFirstOpened?: () => void },
) {
  const onFirstOpenedRef = React.useRef(options?.onFirstOpened);
  onFirstOpenedRef.current = options?.onFirstOpened;

  React.useEffect(() => {
    if (!orderId) return;
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') return;

    let cancelled = false;
    let timer = 0;

    async function beat() {
      try {
        const snapshot = await orderPresenceApi.heartbeat(orderId!);
        if (cancelled) return;
        applyOrderPresenceSnapshot(snapshot);
        if (snapshot.firstOpened) onFirstOpenedRef.current?.();
      } catch {
        // Soft lock — never block the detail page.
      }
    }

    void beat();
    timer = window.setInterval(() => void beat(), HEARTBEAT_MS);

    function leave() {
      void orderPresenceApi
        .leave(orderId!)
        .then(applyOrderPresenceSnapshot)
        .catch(() => {
          /* ignore */
        });
    }

    function onPageHide() {
      const token = getStoredAccessToken();
      if (!token) return;
      void fetch(
        `${env.apiUrl}/crm/orders/${encodeURIComponent(orderId!)}/presence`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
          keepalive: true,
          credentials: 'include',
        },
      );
    }

    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
      leave();
    };
  }, [orderId]);
}
