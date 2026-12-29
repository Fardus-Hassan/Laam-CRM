"use strict";
var FailedOrdersService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.FailedOrdersService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const orders_service_1 = require("./orders.service");
const LEGACY_REASON = {
    duplicate: 'repeat_order',
    blocked: 'blocked',
    other: 'other',
};
/**
 * Legacy "Failed orders" queue → Incomplete orders.
 * Pending rows are moved once per org into real `incomplete` orders so the
 * team manages everything from one place. Rows are claimed atomically, so
 * concurrent calls never create the same order twice.
 */
let FailedOrdersService = FailedOrdersService_1 = class FailedOrdersService {
    constructor(prisma, orders) {
        this.prisma = prisma;
        this.orders = orders;
        this.logger = new common_1.Logger(FailedOrdersService_1.name);
        this.migratedOrgs = new Set();
    }
    async migratePendingToIncomplete(organizationId) {
        if (this.migratedOrgs.has(organizationId))
            return 0;
        const rows = await this.prisma.failedOrder.findMany({
            where: { organizationId, queueStatus: 'pending' },
            orderBy: { createdAt: 'asc' },
            take: 500,
        });
        let moved = 0;
        for (const row of rows) {
            const claimed = await this.prisma.failedOrder.updateMany({
                where: { id: row.id, queueStatus: 'pending' },
                data: { queueStatus: 'migrating' },
            });
            if (claimed.count !== 1)
                continue;
            const payload = (row.payload ?? {});
            try {
                if (!payload.lineItems?.length)
                    throw new Error('Stored payload has no products');
                const created = await this.orders.create(organizationId, {
                    ...payload,
                    lineItems: payload.lineItems,
                    customerName: payload.customerName || row.customerName,
                    customerPhone: payload.customerPhone || row.customerPhone,
                    shippingAddress: payload.shippingAddress || row.address,
                    shippingArea: payload.shippingArea || payload.district || 'Unknown',
                    source: payload.source || 'website',
                    paymentMethod: payload.paymentMethod || 'cod',
                    deliveryCharge: payload.deliveryCharge ?? 0,
                    discount: payload.discount ?? 0,
                    status: 'incomplete',
                    incompleteReason: LEGACY_REASON[row.failedType] ?? 'other',
                    notes: [payload.notes, row.lastUpdateNote, 'Moved from the old Failed orders queue.']
                        .filter((part) => part?.trim())
                        .join('\n'),
                }, { name: row.website ? `Website · ${row.website}` : 'Failed orders (legacy)' }, { allowBlockedAsIncomplete: true });
                await this.prisma.failedOrder.update({
                    where: { id: row.id },
                    data: {
                        queueStatus: 'recovered',
                        recoveredOrderId: created.id,
                        recoveredAt: new Date(),
                        lastUpdateNote: `Moved to Incomplete as ${created.orderNumber}`,
                    },
                });
                moved += 1;
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                this.logger.warn(`Legacy failed order ${row.id} not moved: ${message}`);
                await this.prisma.failedOrder.update({
                    where: { id: row.id },
                    data: {
                        queueStatus: 'dismissed',
                        dismissedAt: new Date(),
                        lastUpdateNote: `Could not move to Incomplete: ${message}`.slice(0, 500),
                    },
                });
            }
        }
        if (rows.length < 500)
            this.migratedOrgs.add(organizationId);
        return moved;
    }
};
exports.FailedOrdersService = FailedOrdersService;
exports.FailedOrdersService = FailedOrdersService = FailedOrdersService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        orders_service_1.OrdersService])
], FailedOrdersService);
