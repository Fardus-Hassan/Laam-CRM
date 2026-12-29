"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderPresenceService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const order_realtime_service_1 = require("./order-realtime.service");
/** Drop stale viewers if the tab dies without a leave call. */
const PRESENCE_TTL_MS = 45_000;
const SWEEP_MS = 15_000;
/**
 * Soft "someone is in this order" presence for the order list lock icon.
 * In-memory / same process as SSE (matches OrderRealtimeService).
 */
let OrderPresenceService = class OrderPresenceService {
    constructor(realtime) {
        this.realtime = realtime;
        /** orgId → orderId → userId → viewer */
        this.byOrg = new Map();
        this.sweepTimer = null;
        this.sweepTimer = setInterval(() => this.sweepExpired(), SWEEP_MS);
        this.sweepTimer.unref?.();
    }
    heartbeat(organizationId, orderId, viewer) {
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
    leave(organizationId, orderId, userId) {
        const orders = this.orgMap(organizationId);
        const viewers = orders.get(orderId);
        if (viewers) {
            viewers.delete(userId);
            if (viewers.size === 0)
                orders.delete(orderId);
        }
        const snapshot = this.snapshotFor(orderId, viewers);
        this.publish(organizationId, snapshot);
        return snapshot;
    }
    /** All open orders in the org (for list hydrate on connect). */
    listOpen(organizationId) {
        this.sweepOrg(organizationId);
        const orders = this.byOrg.get(organizationId);
        if (!orders?.size)
            return [];
        const out = [];
        for (const [orderId, viewers] of orders) {
            if (!viewers.size)
                continue;
            out.push(this.snapshotFor(orderId, viewers));
        }
        return out;
    }
    publish(organizationId, snapshot) {
        this.realtime.publishPresence(organizationId, snapshot);
    }
    snapshotFor(orderId, viewers) {
        const list = viewers
            ? [...viewers.values()].map(({ userId, name }) => ({ userId, name }))
            : [];
        return { orderId, viewers: list };
    }
    orgMap(organizationId) {
        let orders = this.byOrg.get(organizationId);
        if (!orders) {
            orders = new Map();
            this.byOrg.set(organizationId, orders);
        }
        return orders;
    }
    sweepExpired() {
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
                }
                else if (changed) {
                    this.publish(orgId, this.snapshotFor(orderId, viewers));
                }
            }
            if (orders.size === 0)
                this.byOrg.delete(orgId);
        }
    }
    sweepOrg(organizationId) {
        const orders = this.byOrg.get(organizationId);
        if (!orders)
            return;
        const now = Date.now();
        for (const [orderId, viewers] of orders) {
            for (const [userId, entry] of viewers) {
                if (now - entry.lastSeenAt > PRESENCE_TTL_MS)
                    viewers.delete(userId);
            }
            if (viewers.size === 0)
                orders.delete(orderId);
        }
    }
};
exports.OrderPresenceService = OrderPresenceService;
exports.OrderPresenceService = OrderPresenceService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [order_realtime_service_1.OrderRealtimeService])
], OrderPresenceService);
