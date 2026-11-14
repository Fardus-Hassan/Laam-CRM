import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter, map, merge, interval } from 'rxjs';

export type OrderRealtimeReason =
  | 'created'
  | 'status'
  | 'updated'
  | 'deleted'
  | 'restored';

export type OrderRealtimeEvent = {
  type: 'orders_changed';
  organizationId: string;
  reason: OrderRealtimeReason;
  orderId?: string;
  /** Set on coalesced events (background sync) instead of `orderId`. */
  orderIds?: string[];
  status?: string;
  at: string;
};

export type OrderPresenceRealtimeEvent = {
  type: 'order_presence';
  organizationId: string;
  orderId: string;
  viewers: Array<{ userId: string; name: string }>;
  at: string;
};

type OrderRealtimePartial = Omit<
  OrderRealtimeEvent,
  'type' | 'organizationId' | 'at'
>;

type PendingBatch = {
  organizationId: string;
  events: OrderRealtimePartial[];
  timer: ReturnType<typeof setTimeout> | null;
};

/** Long syncs still surface progress, at most once per window. */
const BATCH_FLUSH_MS = 10_000;

export function mergeOrderRealtimeEvents(
  events: OrderRealtimePartial[],
): OrderRealtimePartial | null {
  if (!events.length) return null;
  if (events.length === 1) return events[0];
  const orderIds = new Set<string>();
  for (const event of events) {
    if (event.orderId) orderIds.add(event.orderId);
    for (const id of event.orderIds ?? []) orderIds.add(id);
  }
  const first = events[0];
  const sameReason = events.every((e) => e.reason === first.reason);
  const sameStatus = sameReason && events.every((e) => e.status === first.status);
  return {
    reason: sameReason ? first.reason : 'updated',
    ...(sameStatus && first.status ? { status: first.status } : {}),
    ...(orderIds.size ? { orderIds: [...orderIds] } : {}),
  };
}

/**
 * Org-scoped SSE bus for live order list / nav count updates.
 * Same process only (single API instance); scale-out can swap to Redis later.
 */
@Injectable()
export class OrderRealtimeService {
  private readonly bus = new Subject<OrderRealtimeEvent>();
  private readonly presenceBus = new Subject<OrderPresenceRealtimeEvent>();
  private readonly batchContext = new AsyncLocalStorage<PendingBatch>();

  /** Soft lock / viewing presence — does not trigger list refetch. */
  publishPresence(
    organizationId: string,
    snapshot: {
      orderId: string;
      viewers: Array<{ userId: string; name: string }>;
    },
  ): void {
    if (!organizationId || !snapshot.orderId) return;
    this.presenceBus.next({
      type: 'order_presence',
      organizationId,
      orderId: snapshot.orderId,
      viewers: snapshot.viewers,
      at: new Date().toISOString(),
    });
  }

  publish(organizationId: string, partial: OrderRealtimePartial): void {
    if (!organizationId) return;
    const batch = this.batchContext.getStore();
    if (batch && batch.organizationId === organizationId) {
      batch.events.push(partial);
      if (!batch.timer) {
        batch.timer = setTimeout(() => this.flushBatch(batch), BATCH_FLUSH_MS);
        batch.timer.unref?.();
      }
      return;
    }
    this.emit(organizationId, partial);
  }

  /**
   * Coalesce every publish made inside `fn` (and its async children) into
   * one event per flush window. Other requests keep publishing immediately.
   */
  async batch<T>(organizationId: string, fn: () => Promise<T>): Promise<T> {
    const pending: PendingBatch = { organizationId, events: [], timer: null };
    try {
      return await this.batchContext.run(pending, fn);
    } finally {
      this.flushBatch(pending);
    }
  }

  private flushBatch(batch: PendingBatch): void {
    if (batch.timer) {
      clearTimeout(batch.timer);
      batch.timer = null;
    }
    const merged = mergeOrderRealtimeEvents(batch.events.splice(0));
    if (merged) this.emit(batch.organizationId, merged);
  }

  private emit(organizationId: string, partial: OrderRealtimePartial): void {
    this.bus.next({
      type: 'orders_changed',
      organizationId,
      at: new Date().toISOString(),
      ...partial,
    });
  }

  watchOrganization(organizationId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let active = true;
      const send = (payload: Record<string, unknown>) => {
        if (!active) return;
        subscriber.next({ data: payload } as MessageEvent);
      };

      send({ type: 'connected', organizationId });

      const sub = merge(
        this.bus.pipe(
          filter((event) => event.organizationId === organizationId),
          map((event) => event as unknown as Record<string, unknown>),
        ),
        this.presenceBus.pipe(
          filter((event) => event.organizationId === organizationId),
          map((event) => event as unknown as Record<string, unknown>),
        ),
        interval(25_000).pipe(map(() => ({ type: 'ping' as const }))),
      ).subscribe((payload) => send(payload));

      return () => {
        active = false;
        sub.unsubscribe();
      };
    });
  }
}
