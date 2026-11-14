import { Injectable } from '@nestjs/common';

import { OrderRealtimeService } from './order-realtime.service';

export type OrderPresenceViewer = {
  userId: string;
  name: string;
};

export type OrderPresenceSnapshot = {
  orderId: string;
  viewers: OrderPresenceViewer[];
};

/** Drop stale viewers if the tab dies without a leave call. */
const PRESENCE_TTL_MS = 45_000;
const SWEEP_MS = 15_000;

type ViewerEntry = OrderPresenceViewer & { lastSeenAt: number };

/**
 * Soft "someone is in this order" presence for the order list lock icon.
 * In-memory / same process as SSE (matches OrderRealtimeService).
 */
@Injectable()
export class OrderPresenceService {
  /** orgId → orderId → userId → viewer */
  private readonly byOrg = new Map<string, Map<string, Map<string, ViewerEntry>>>();
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly realtime: OrderRealtimeService) {
    this.sweepTimer = setInterval(() => this.sweepExpired(), SWEEP_MS);
    this.sweepTimer.unref?.();
  }

  heartbeat(
    organizationId: string,
    orderId: string,
    viewer: OrderPresenceViewer,
  ): OrderPresenceSnapshot {
    const orders = this.orgMap(organizationId);
    let viewers = orders.get(orderId);
    if (!viewers) {
      viewers = new Map();
      orders.set(orderId, viewers);
    }
    const prev = viewers.get(viewer.userId);
    viewers.set(viewer.userId, {
      userId: viewer.userId,
      name: viewer.name || prev?.name || 'Agent',
      lastSeenAt: Date.now(),
    });
    const snapshot = this.snapshotFor(orderId, viewers);
    this.publish(organizationId, snapshot);
    return snapshot;
  }

  leave(
    organizationId: string,
    orderId: string,
    userId: string,
  ): OrderPresenceSnapshot {
    const orders = this.orgMap(organizationId);
    const viewers = orders.get(orderId);
    if (viewers) {
      viewers.delete(userId);
      if (viewers.size === 0) orders.delete(orderId);
    }
    const snapshot = this.snapshotFor(orderId, viewers);
    this.publish(organizationId, snapshot);
    return snapshot;
  }

  /** All open orders in the org (for list hydrate on connect). */
  listOpen(organizationId: string): OrderPresenceSnapshot[] {
    this.sweepOrg(organizationId);
    const orders = this.byOrg.get(organizationId);
    if (!orders?.size) return [];
    const out: OrderPresenceSnapshot[] = [];
    for (const [orderId, viewers] of orders) {
      if (!viewers.size) continue;
      out.push(this.snapshotFor(orderId, viewers));
    }
    return out;
  }

  private publish(organizationId: string, snapshot: OrderPresenceSnapshot): void {
    this.realtime.publishPresence(organizationId, snapshot);
  }

  private snapshotFor(
    orderId: string,
    viewers: Map<string, ViewerEntry> | undefined,
  ): OrderPresenceSnapshot {
    const list = viewers
      ? [...viewers.values()].map(({ userId, name }) => ({ userId, name }))
      : [];
    return { orderId, viewers: list };
  }

  private orgMap(organizationId: string): Map<string, Map<string, ViewerEntry>> {
    let orders = this.byOrg.get(organizationId);
    if (!orders) {
      orders = new Map();
      this.byOrg.set(organizationId, orders);
    }
    return orders;
  }

  private sweepExpired(): void {
    const now = Date.now();
    for (const [orgId, orders] of this.byOrg) {
      for (const [orderId, viewers] of orders) {
        let changed = false;
        for (const [userId, entry] of viewers) {
          if (now - entry.lastSeenAt > PRESENCE_TTL_MS) {
            viewers.delete(userId);
            changed = true;
          }
        }
        if (viewers.size === 0) {
          orders.delete(orderId);
          if (changed) {
            this.publish(orgId, { orderId, viewers: [] });
          }
        } else if (changed) {
          this.publish(orgId, this.snapshotFor(orderId, viewers));
        }
      }
      if (orders.size === 0) this.byOrg.delete(orgId);
    }
  }

  private sweepOrg(organizationId: string): void {
    const orders = this.byOrg.get(organizationId);
    if (!orders) return;
    const now = Date.now();
    for (const [orderId, viewers] of orders) {
      for (const [userId, entry] of viewers) {
        if (now - entry.lastSeenAt > PRESENCE_TTL_MS) viewers.delete(userId);
      }
      if (viewers.size === 0) orders.delete(orderId);
    }
  }
}
