import { OrderRealtimeService } from './order-realtime.service';
export type OrderPresenceViewer = {
    userId: string;
    name: string;
};
export type OrderPresenceSnapshot = {
    orderId: string;
    viewers: OrderPresenceViewer[];
};
/**
 * Soft "someone is in this order" presence for the order list lock icon.
 * In-memory / same process as SSE (matches OrderRealtimeService).
 */
export declare class OrderPresenceService {
    private readonly realtime;
    /** orgId → orderId → userId → viewer */
    private readonly byOrg;
    private sweepTimer;
    constructor(realtime: OrderRealtimeService);
    heartbeat(organizationId: string, orderId: string, viewer: OrderPresenceViewer): OrderPresenceSnapshot;
    leave(organizationId: string, orderId: string, userId: string): OrderPresenceSnapshot;
    /** All open orders in the org (for list hydrate on connect). */
    listOpen(organizationId: string): OrderPresenceSnapshot[];
    private publish;
    private snapshotFor;
    private orgMap;
    private sweepExpired;
    private sweepOrg;
}
//# sourceMappingURL=order-presence.service.d.ts.map