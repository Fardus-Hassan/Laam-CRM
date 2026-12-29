import { MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
export type OrderRealtimeReason = 'created' | 'status' | 'updated' | 'deleted' | 'restored';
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
    viewers: Array<{
        userId: string;
        name: string;
    }>;
    at: string;
};
type OrderRealtimePartial = Omit<OrderRealtimeEvent, 'type' | 'organizationId' | 'at'>;
export declare function mergeOrderRealtimeEvents(events: OrderRealtimePartial[]): OrderRealtimePartial | null;
/**
 * Org-scoped SSE bus for live order list / nav count updates.
 * Same process only (single API instance); scale-out can swap to Redis later.
 */
export declare class OrderRealtimeService {
    private readonly bus;
    private readonly presenceBus;
    private readonly batchContext;
    /** Soft lock / viewing presence — does not trigger list refetch. */
    publishPresence(organizationId: string, snapshot: {
        orderId: string;
        viewers: Array<{
            userId: string;
            name: string;
        }>;
    }): void;
    publish(organizationId: string, partial: OrderRealtimePartial): void;
    /**
     * Coalesce every publish made inside `fn` (and its async children) into
     * one event per flush window. Other requests keep publishing immediately.
     */
    batch<T>(organizationId: string, fn: () => Promise<T>): Promise<T>;
    private flushBatch;
    private emit;
    watchOrganization(organizationId: string): Observable<MessageEvent>;
}
export {};
//# sourceMappingURL=order-realtime.service.d.ts.map