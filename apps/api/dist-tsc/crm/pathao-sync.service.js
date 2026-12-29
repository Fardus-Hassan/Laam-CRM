"use strict";
var PathaoSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PathaoSyncService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const courier_integrations_service_1 = require("./courier-integrations.service");
const pathao_courier_service_1 = require("./pathao-courier.service");
const notifications_service_1 = require("./notifications.service");
const order_realtime_service_1 = require("./order-realtime.service");
const BATCH_SIZE = 20;
/** Pause between Pathao info calls so a full batch stays under their rate limit. */
const REQUEST_GAP_MS = 400;
const TERMINAL_CRM = new Set([
    'delivered',
    'completed',
    'cancelled',
    'returned',
]);
/** Keep each org's pass short so one large org cannot starve the others. */
const SYNC_BUDGET_MS = 40_000;
/** Keep checking Delivered parcels until Pathao attaches a payment invoice. */
const SETTLE_WINDOW_DAYS = 45;
let PathaoSyncService = PathaoSyncService_1 = class PathaoSyncService {
    constructor(prisma, integrations, pathao, orders, notifications, orderRealtime) {
        this.prisma = prisma;
        this.integrations = integrations;
        this.pathao = pathao;
        this.orders = orders;
        this.notifications = notifications;
        this.orderRealtime = orderRealtime;
        this.logger = new common_1.Logger(PathaoSyncService_1.name);
    }
    /** Sync one order (manual refresh / after book / webhook). */
    async syncOrder(organizationId, orderIdOrNumber, opts) {
        const order = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
            },
        });
        if (!order?.courierConsignmentId || order.courierProvider !== 'pathao') {
            return { updated: false, ok: false, error: 'Order has no Pathao consignment' };
        }
        return this.syncOne(organizationId, order, opts);
    }
    /** Status changes in one pass reach open browsers as one realtime event. */
    syncOrganization(organizationId, staleMs = 90_000) {
        return this.orderRealtime.batch(organizationId, () => this.syncOrganizationPass(organizationId, staleMs));
    }
    async syncOrganizationPass(organizationId, staleMs = 90_000) {
        const startedAt = Date.now();
        const staleBefore = new Date(startedAt - staleMs);
        const settleWindowStart = new Date(startedAt - SETTLE_WINDOW_DAYS * 86_400_000);
        let synced = 0;
        // Synced rows get a fresh courierStatusSyncedAt, so each batch moves on.
        while (Date.now() - startedAt < SYNC_BUDGET_MS) {
            const rows = await this.prisma.order.findMany({
                where: {
                    organizationId,
                    courierProvider: 'pathao',
                    courierConsignmentId: { not: null },
                    AND: [
                        {
                            OR: [
                                { status: { notIn: [...TERMINAL_CRM] } },
                                // Delivered stays open until Pathao sends a payment invoice id.
                                {
                                    status: 'delivered',
                                    courierBookedAt: { gte: settleWindowStart },
                                    courierInvoiceId: null,
                                },
                            ],
                        },
                        {
                            OR: [
                                { courierStatusSyncedAt: null },
                                { courierStatusSyncedAt: { lt: staleBefore } },
                            ],
                        },
                    ],
                },
                orderBy: { courierStatusSyncedAt: 'asc' },
                take: BATCH_SIZE,
                select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    amount: true,
                    paymentStatus: true,
                    courierConsignmentId: true,
                    courierStatusSlug: true,
                    courierStatus: true,
                    courierInvoiceId: true,
                },
            });
            if (!rows.length)
                break;
            for (let i = 0; i < rows.length; i += 1) {
                const row = rows[i];
                try {
                    const result = await this.syncOne(organizationId, row);
                    if (result.updated)
                        synced += 1;
                }
                catch (err) {
                    if (!this.isRateLimit(err))
                        throw err;
                    this.logger.warn('Pathao rate limit hit — stopping this status pass');
                    return { synced };
                }
                if (i < rows.length - 1) {
                    await this.pause(REQUEST_GAP_MS);
                }
            }
            if (rows.length < BATCH_SIZE)
                break;
        }
        return { synced };
    }
    async syncOne(organizationId, order, opts) {
        if (!order.courierConsignmentId) {
            return { updated: false, ok: false, error: 'Order has no Pathao consignment' };
        }
        let info;
        try {
            info = await this.pathao.getOrderInfo(organizationId, order.courierConsignmentId);
        }
        catch (err) {
            if (this.isRateLimit(err))
                throw err;
            const message = err instanceof Error ? err.message : String(err);
            this.logger.warn(`Pathao sync skipped for ${order.orderNumber}: ${message}`);
            // Polling skips a bad consignment until the next stale window.
            // A webhook must leave the row stale so backup sync retries soon.
            if (!opts?.fromWebhook) {
                await this.prisma.order.update({
                    where: { id: order.id },
                    data: { courierStatusSyncedAt: new Date() },
                });
            }
            return { updated: false, ok: false, error: message };
        }
        const raw = info.orderStatusSlug || info.orderStatus;
        const mapped = await this.integrations.resolveStatusMapping(organizationId, 'pathao', raw);
        const statusChanged = order.courierStatusSlug !== mapped.slug ||
            order.courierStatus !== mapped.label;
        const invoiceId = info.invoiceId;
        const settles = order.status === 'delivered' &&
            Boolean(invoiceId) &&
            !order.courierInvoiceId &&
            mapped.slug !== 'paid_return';
        await this.prisma.order.update({
            where: { id: order.id },
            data: {
                courierStatus: mapped.label,
                courierStatusSlug: mapped.slug,
                courierStatusSyncedAt: new Date(),
            },
        });
        if (mapped.crmStatus &&
            mapped.crmStatus !== order.status &&
            !TERMINAL_CRM.has(order.status)) {
            try {
                await this.orders.updateStatus(organizationId, order.id, mapped.crmStatus, { name: 'Pathao sync' });
            }
            catch (err) {
                this.logger.warn(`CRM status map skipped for ${order.orderNumber}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (settles && invoiceId) {
            try {
                await this.orders.updateStatus(organizationId, order.id, 'completed', { name: 'Pathao sync' });
                if (order.paymentStatus !== 'paid' && order.amount != null) {
                    await this.orders.update(organizationId, order.id, { paymentStatus: 'paid', paidAmount: order.amount }, { name: 'Pathao sync' });
                }
                await this.prisma.order.update({
                    where: { id: order.id },
                    data: { courierInvoiceId: invoiceId },
                });
            }
            catch (err) {
                this.logger.warn(`Pathao invoice settle skipped for ${order.orderNumber}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (statusChanged || settles) {
            this.orderRealtime.publish(organizationId, {
                reason: settles || mapped.crmStatus !== order.status ? 'status' : 'updated',
                orderId: order.id,
                status: mapped.crmStatus ?? order.status,
            });
            this.notifications.notifySafe({
                organizationId,
                type: 'courier_update',
                title: settles
                    ? `${order.orderNumber}: Pathao invoice ${invoiceId}`
                    : `${order.orderNumber}: ${mapped.label}`,
                body: settles
                    ? `Pathao payment invoice ${invoiceId} → Completed`
                    : `Pathao status → ${mapped.label}`,
                href: `/dashboard/orders/${order.orderNumber}`,
            });
        }
        return { updated: statusChanged || settles, ok: true };
    }
    isRateLimit(err) {
        const message = err instanceof Error ? err.message : String(err);
        return /too many requests|\b429\b/i.test(message);
    }
    pause(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
};
exports.PathaoSyncService = PathaoSyncService;
exports.PathaoSyncService = PathaoSyncService = PathaoSyncService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(3, (0, common_1.Inject)((0, common_1.forwardRef)(() => require('./orders.service').OrdersService))),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        courier_integrations_service_1.CourierIntegrationsService,
        pathao_courier_service_1.PathaoCourierService, Function, notifications_service_1.NotificationsService,
        order_realtime_service_1.OrderRealtimeService])
], PathaoSyncService);
