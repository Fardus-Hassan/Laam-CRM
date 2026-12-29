"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderRealtimeService = void 0;
exports.mergeOrderRealtimeEvents = mergeOrderRealtimeEvents;
const tslib_1 = require("tslib");
const node_async_hooks_1 = require("node:async_hooks");
const common_1 = require("@nestjs/common");
const rxjs_1 = require("rxjs");
/** Long syncs still surface progress, at most once per window. */
const BATCH_FLUSH_MS = 10_000;
function mergeOrderRealtimeEvents(events) {
    if (!events.length)
        return null;
    if (events.length === 1)
        return events[0];
    const orderIds = new Set();
    for (const event of events) {
        if (event.orderId)
            orderIds.add(event.orderId);
        for (const id of event.orderIds ?? [])
            orderIds.add(id);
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
let OrderRealtimeService = class OrderRealtimeService {
    constructor() {
        this.bus = new rxjs_1.Subject();
        this.presenceBus = new rxjs_1.Subject();
        this.batchContext = new node_async_hooks_1.AsyncLocalStorage();
    }
    /** Soft lock / viewing presence — does not trigger list refetch. */
    publishPresence(organizationId, snapshot) {
        if (!organizationId || !snapshot.orderId)
            return;
        this.presenceBus.next({
            type: 'order_presence',
            organizationId,
            orderId: snapshot.orderId,
            viewers: snapshot.viewers,
            at: new Date().toISOString(),
        });
    }
    publish(organizationId, partial) {
        if (!organizationId)
            return;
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
    async batch(organizationId, fn) {
        const pending = { organizationId, events: [], timer: null };
        try {
            return await this.batchContext.run(pending, fn);
        }
        finally {
            this.flushBatch(pending);
        }
    }
    flushBatch(batch) {
        if (batch.timer) {
            clearTimeout(batch.timer);
            batch.timer = null;
        }
        const merged = mergeOrderRealtimeEvents(batch.events.splice(0));
        if (merged)
            this.emit(batch.organizationId, merged);
    }
    emit(organizationId, partial) {
        this.bus.next({
            type: 'orders_changed',
            organizationId,
            at: new Date().toISOString(),
            ...partial,
        });
    }
    watchOrganization(organizationId) {
        return new rxjs_1.Observable((subscriber) => {
            let active = true;
            const send = (payload) => {
                if (!active)
                    return;
                subscriber.next({ data: payload });
            };
            send({ type: 'connected', organizationId });
            const sub = (0, rxjs_1.merge)(this.bus.pipe((0, rxjs_1.filter)((event) => event.organizationId === organizationId), (0, rxjs_1.map)((event) => event)), this.presenceBus.pipe((0, rxjs_1.filter)((event) => event.organizationId === organizationId), (0, rxjs_1.map)((event) => event)), (0, rxjs_1.interval)(25_000).pipe((0, rxjs_1.map)(() => ({ type: 'ping' })))).subscribe((payload) => send(payload));
            return () => {
                active = false;
                sub.unsubscribe();
            };
        });
    }
};
exports.OrderRealtimeService = OrderRealtimeService;
exports.OrderRealtimeService = OrderRealtimeService = tslib_1.__decorate([
    (0, common_1.Injectable)()
], OrderRealtimeService);
