'use client';

import * as React from 'react';

import {
  ORDERS_PRESENCE_CHANGED,
  getOrderPresence,
  type OrderPresenceViewer,
} from '@/features/orders/data/order-presence-store';

/** Re-render when org presence map changes; read viewers for one order. */
export function useOrderViewers(orderId: string): OrderPresenceViewer[] {
  const [viewers, setViewers] = React.useState(() => getOrderPresence(orderId));

  React.useEffect(() => {
    setViewers(getOrderPresence(orderId));
    function onChange() {
      setViewers(getOrderPresence(orderId));
    }
    window.addEventListener(ORDERS_PRESENCE_CHANGED, onChange);
    return () => window.removeEventListener(ORDERS_PRESENCE_CHANGED, onChange);
  }, [orderId]);

  return viewers;
}

/** Version bump for list cells that need any presence change. */
export function useOrderPresenceVersion(): number {
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => {
    function onChange() {
      setVersion((v) => v + 1);
    }
    window.addEventListener(ORDERS_PRESENCE_CHANGED, onChange);
    return () => window.removeEventListener(ORDERS_PRESENCE_CHANGED, onChange);
  }, []);
  return version;
}
