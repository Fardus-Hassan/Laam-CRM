import type { OrderPresenceSnapshot } from '@/features/orders/data/order-presence-store';

export type OrderPresenceHeartbeatResult = OrderPresenceSnapshot & {
  /** True when this heartbeat recorded the first staff open + Viewed-by Activity. */
  firstOpened?: boolean;
};

async function client() {
  const { apiRequest } = await import('@/lib/api/client');
  const { crmEndpoints } = await import('@/lib/api/endpoints');
  return { apiRequest, crmEndpoints };
}

export const orderPresenceApi = {
  async list(): Promise<OrderPresenceSnapshot[]> {
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') return [];
    const { apiRequest, crmEndpoints } = await client();
    const res = await apiRequest<{ items: OrderPresenceSnapshot[] }>(
      `${crmEndpoints.orders}/meta/presence`,
    );
    return res.items ?? [];
  },

  async heartbeat(orderId: string): Promise<OrderPresenceHeartbeatResult> {
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') {
      return { orderId, viewers: [] };
    }
    const { apiRequest, crmEndpoints } = await client();
    return apiRequest<OrderPresenceHeartbeatResult>(
      `${crmEndpoints.orders}/${encodeURIComponent(orderId)}/presence`,
      { method: 'POST' },
    );
  },

  async leave(orderId: string): Promise<OrderPresenceSnapshot> {
    if (process.env.NEXT_PUBLIC_USE_API !== 'true') {
      return { orderId, viewers: [] };
    }
    const { apiRequest, crmEndpoints } = await client();
    return apiRequest<OrderPresenceSnapshot>(
      `${crmEndpoints.orders}/${encodeURIComponent(orderId)}/presence`,
      { method: 'DELETE' },
    );
  },
};
