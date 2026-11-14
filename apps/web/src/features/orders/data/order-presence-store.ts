export type OrderPresenceViewer = {
  userId: string;
  name: string;
};

export type OrderPresenceSnapshot = {
  orderId: string;
  viewers: OrderPresenceViewer[];
};

/** Fired when SSE / hydrate updates who is viewing which orders. */
export const ORDERS_PRESENCE_CHANGED = 'laam:orders-presence-changed';

/** orderId → viewers currently on the detail page */
const presenceByOrderId = new Map<string, OrderPresenceViewer[]>();

export function getOrderPresence(orderId: string): OrderPresenceViewer[] {
  return presenceByOrderId.get(orderId) ?? [];
}

export function isOrderBeingViewed(orderId: string): boolean {
  return (presenceByOrderId.get(orderId)?.length ?? 0) > 0;
}

export function applyOrderPresenceSnapshot(snapshot: OrderPresenceSnapshot): void {
  if (!snapshot.orderId) return;
  if (!snapshot.viewers.length) {
    presenceByOrderId.delete(snapshot.orderId);
  } else {
    presenceByOrderId.set(snapshot.orderId, snapshot.viewers);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ORDERS_PRESENCE_CHANGED, { detail: snapshot }),
    );
  }
}

export function hydrateOrderPresence(items: OrderPresenceSnapshot[]): void {
  presenceByOrderId.clear();
  for (const item of items) {
    if (item.viewers.length) {
      presenceByOrderId.set(item.orderId, item.viewers);
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ORDERS_PRESENCE_CHANGED, { detail: { hydrated: true } }),
    );
  }
}
