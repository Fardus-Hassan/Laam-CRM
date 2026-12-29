"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierHubService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const courier_book_error_util_1 = require("./courier-book-error.util");
const courier_integrations_service_1 = require("./courier-integrations.service");
const orders_service_1 = require("./orders.service");
const notifications_service_1 = require("./notifications.service");
const READY_STATUSES = new Set([
    'pending',
    'pending_2',
    'pending_3',
    'confirmed',
    'processing',
    'processing_2',
]);
const IN_TRANSIT_STATUSES = new Set([
    'in_courier',
    'processing',
    'processing_2',
]);
const DELIVERED_STATUSES = new Set(['delivered', 'completed']);
const FAILED_STATUSES = new Set([
    'cancelled',
    'returned',
    'rts_carrybee',
    'failed',
]);
function startOfTodayUtc() {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d;
}
function maskSecret(value) {
    const v = (value ?? '').trim();
    if (!v)
        return undefined;
    if (v.length <= 4)
        return '••••';
    return `${v.slice(0, 2)}••••${v.slice(-3)}`;
}
let CourierHubService = class CourierHubService {
    constructor(prisma, integrations, orders, notifications) {
        this.prisma = prisma;
        this.integrations = integrations;
        this.orders = orders;
        this.notifications = notifications;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
    }
    /** Sidebar badge: orders ready to book with a courier. */
    async readyCount(organizationId) {
        return this.prisma.order.count({
            where: this.readyWhere(organizationId),
        });
    }
    async listReadyToSubmit(organizationId, query) {
        const page = Math.max(1, Math.floor(query.page ?? 1));
        const pageSize = Math.min(1000, Math.max(1, Math.floor(query.pageSize ?? 25)));
        const search = query.search?.trim() ?? '';
        const where = {
            ...this.readyWhere(organizationId),
            ...(search
                ? {
                    OR: [
                        {
                            orderNumber: { contains: search, mode: 'insensitive' },
                        },
                        {
                            customerName: {
                                contains: search,
                                mode: 'insensitive',
                            },
                        },
                        {
                            customerPhone: {
                                contains: search,
                                mode: 'insensitive',
                            },
                        },
                        { district: { contains: search, mode: 'insensitive' } },
                        {
                            shippingArea: {
                                contains: search,
                                mode: 'insensitive',
                            },
                        },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                select: {
                    id: true,
                    orderNumber: true,
                    customerName: true,
                    district: true,
                    shippingArea: true,
                    amount: true,
                    status: true,
                },
            }),
        ]);
        return {
            items: rows.map((row) => ({
                orderId: row.id,
                orderNumber: row.orderNumber,
                customerName: row.customerName,
                district: row.district || row.shippingArea || '—',
                amountBdt: row.amount,
                status: 'ready',
            })),
            total,
            page,
            pageSize,
        };
    }
    async getFloorSnapshot(organizationId) {
        const today = startOfTodayUtc();
        const [readyCount, bookedToday, inTransit, deliveredToday, failedToday] = await Promise.all([
            this.readyCount(organizationId),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    courierBookedAt: { gte: today },
                },
            }),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    courierConsignmentId: { not: null },
                    status: { in: [...IN_TRANSIT_STATUSES] },
                },
            }),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { in: [...DELIVERED_STATUSES] },
                    OR: [
                        { courierStatusSyncedAt: { gte: today } },
                        { updatedAt: { gte: today }, courierConsignmentId: { not: null } },
                    ],
                },
            }),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { in: [...FAILED_STATUSES] },
                    courierConsignmentId: { not: null },
                    updatedAt: { gte: today },
                },
            }),
        ]);
        return {
            readyCount,
            submittedToday: bookedToday,
            inTransit,
            deliveredToday,
            failedToday,
        };
    }
    async getOverview(organizationId, userId) {
        const today = startOfTodayUtc();
        const [pathao, carrybee, floor, recentBooked] = await Promise.all([
            this.integrations.getPathaoPublic(organizationId),
            this.integrations.getCarrybeePublic(organizationId),
            this.getFloorSnapshot(organizationId),
            this.prisma.order.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    courierConsignmentId: { not: null },
                },
                orderBy: [
                    { courierStatusSyncedAt: 'desc' },
                    { courierBookedAt: 'desc' },
                ],
                take: 40,
                select: {
                    id: true,
                    orderNumber: true,
                    customerName: true,
                    status: true,
                    courierProvider: true,
                    courierConsignmentId: true,
                    courierStatus: true,
                    courierStatusSlug: true,
                    courierBookedAt: true,
                    courierStatusSyncedAt: true,
                    paymentStatus: true,
                    paymentMethod: true,
                    amount: true,
                    paidAmount: true,
                },
            }),
        ]);
        const pathaoConnected = pathao.enabled && pathao.hasCredentials;
        const carrybeeConnected = carrybee.enabled && carrybee.hasCredentials;
        const defaultProvider = pathaoConnected
            ? 'pathao'
            : carrybeeConnected
                ? 'carrybee'
                : 'pathao';
        const accounts = [];
        if (pathaoConnected || pathao.hasCredentials || pathao.enabled) {
            accounts.push({
                id: 'pathao',
                provider: 'pathao',
                label: pathao.environment === 'live' ? 'Pathao Live' : 'Pathao Sandbox',
                status: !pathaoConnected
                    ? 'inactive'
                    : pathao.lastError
                        ? 'error'
                        : 'active',
                isDefault: defaultProvider === 'pathao',
                apiKeyMasked: maskSecret(pathao.clientIdMasked ??
                    (pathao.storeId != null ? String(pathao.storeId) : null)),
                lastSyncAt: pathao.lastSyncAt ?? undefined,
                consignmentsToday: await this.consignmentsToday(organizationId, 'pathao', today),
                successRate: await this.successRate(organizationId, 'pathao'),
            });
        }
        if (carrybeeConnected || carrybee.hasCredentials || carrybee.enabled) {
            accounts.push({
                id: 'carrybee',
                provider: 'carrybee',
                label: carrybee.environment === 'live'
                    ? 'Carrybee Live'
                    : 'Carrybee Sandbox',
                status: !carrybeeConnected
                    ? 'inactive'
                    : carrybee.lastError
                        ? 'error'
                        : 'active',
                isDefault: defaultProvider === 'carrybee',
                apiKeyMasked: maskSecret(carrybee.clientIdMasked ??
                    (carrybee.storeId != null ? String(carrybee.storeId) : null)),
                lastSyncAt: carrybee.lastSyncAt ?? undefined,
                consignmentsToday: await this.consignmentsToday(organizationId, 'carrybee', today),
                successRate: await this.successRate(organizationId, 'carrybee'),
            });
        }
        const inboxBase = recentBooked.map((row) => this.toInboxEvent(row));
        let readIds = new Set();
        if (userId && inboxBase.length > 0) {
            const reads = await this.prisma.courierInboxRead.findMany({
                where: {
                    organizationId,
                    userId,
                    eventId: { in: inboxBase.map((e) => e.id) },
                },
                select: { eventId: true },
            });
            readIds = new Set(reads.map((r) => r.eventId));
        }
        const inbox = inboxBase.map((ev) => ({
            ...ev,
            isRead: userId ? readIds.has(ev.id) : true,
        }));
        return {
            accounts,
            rules: {
                defaultProvider,
                codEnabled: true,
                codChargePercent: 0,
                autoSubmitOnConfirm: false,
            },
            inbox,
            readyToSubmit: [],
            stats: {
                submittedToday: floor.submittedToday,
                inTransit: floor.inTransit,
                deliveredToday: floor.deliveredToday,
                failedToday: floor.failedToday,
                readyCount: floor.readyCount,
            },
        };
    }
    async submitOrders(organizationId, orderIds, providerInput, actor) {
        const ids = [...new Set(orderIds.map((id) => id.trim()).filter(Boolean))];
        if (!ids.length) {
            throw new common_1.BadRequestException('Select at least one order');
        }
        const overview = await this.getOverview(organizationId);
        const provider = (providerInput || overview.rules.defaultProvider)
            .trim()
            .toLowerCase();
        if (provider !== 'pathao' && provider !== 'carrybee') {
            throw new common_1.BadRequestException('Provider must be pathao or carrybee');
        }
        let submitted = 0;
        let failed = 0;
        const errors = [];
        for (const id of ids) {
            try {
                if (provider === 'pathao') {
                    await this.orders.bookWithPathao(organizationId, id, actor);
                }
                else {
                    await this.orders.bookWithCarrybee(organizationId, id, actor);
                }
                submitted += 1;
            }
            catch (e) {
                failed += 1;
                const msg = (0, courier_book_error_util_1.formatCourierBookError)(e, { maxLength: 280 });
                if (errors.length < 5 && !errors.includes(msg))
                    errors.push(msg);
            }
        }
        const detail = errors.length ? ` · ${errors.join(' · ')}` : '';
        return {
            submitted,
            failed,
            message: `Booked ${submitted}/${ids.length} via ${provider}${detail}`,
        };
    }
    async markInboxRead(organizationId, eventId, userId) {
        const id = eventId.trim();
        if (!id)
            throw new common_1.BadRequestException('eventId required');
        if (!userId?.trim())
            throw new common_1.BadRequestException('userId required');
        await this.prisma.courierInboxRead.upsert({
            where: {
                organizationId_userId_eventId: {
                    organizationId,
                    userId,
                    eventId: id,
                },
            },
            create: { organizationId, userId, eventId: id },
            update: { readAt: new Date() },
        });
        return { ok: true };
    }
    /**
     * Mark COD as paid for a delivered courier order (settlement shortcut).
     */
    async settleCod(organizationId, orderId, actor) {
        const order = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: orderId }, { orderNumber: orderId }],
            },
            select: {
                id: true,
                orderNumber: true,
                status: true,
                amount: true,
                courierConsignmentId: true,
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        if (!order.courierConsignmentId) {
            throw new common_1.BadRequestException('Order has no courier booking');
        }
        if (!DELIVERED_STATUSES.has(order.status)) {
            throw new common_1.BadRequestException('Settle COD only after the order is delivered');
        }
        await this.orders.update(organizationId, order.id, {
            paymentStatus: 'paid',
            paidAmount: order.amount,
        }, actor);
        if (order.status === 'delivered') {
            await this.orders.updateStatus(organizationId, order.id, 'completed', actor);
        }
        this.notifications.notifySafe({
            organizationId,
            type: 'courier_update',
            title: `COD collected — ${order.orderNumber}`,
            body: `৳${order.amount} marked paid`,
            href: '/dashboard/courier',
            excludeUserId: actor.userId,
        });
        return { ok: true };
    }
    readyWhere(organizationId) {
        return {
            organizationId,
            deletedAt: null,
            courierConsignmentId: null,
            status: { in: [...READY_STATUSES] },
            shippingAddress: { not: null },
            AND: [
                { shippingAddress: { not: '' } },
                // Prisma can't express length easily — filter in app for min length if needed.
            ],
        };
    }
    async consignmentsToday(organizationId, provider, today) {
        return this.prisma.order.count({
            where: {
                organizationId,
                deletedAt: null,
                courierProvider: provider,
                courierBookedAt: { gte: today },
            },
        });
    }
    async successRate(organizationId, provider) {
        const [delivered, total] = await Promise.all([
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    courierProvider: provider,
                    courierConsignmentId: { not: null },
                    status: { in: [...DELIVERED_STATUSES] },
                },
            }),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    courierProvider: provider,
                    courierConsignmentId: { not: null },
                },
            }),
        ]);
        if (total === 0)
            return 0;
        return Math.round((delivered / total) * 1000) / 10;
    }
    toInboxEvent(row) {
        const provider = (row.courierProvider ?? 'pathao');
        const consignmentId = row.courierConsignmentId ?? '—';
        const type = this.mapEventType(row.status, row.courierStatusSlug, row.paymentStatus);
        const createdAt = (row.courierStatusSyncedAt ??
            row.courierBookedAt ??
            new Date()).toISOString();
        const message = row.courierStatus?.trim() ||
            (type === 'submitted'
                ? `Booked with ${provider}`
                : type === 'delivered'
                    ? 'Parcel delivered'
                    : type === 'failed'
                        ? 'Courier failed / returned'
                        : `Status: ${row.status}`);
        return {
            id: `${row.id}:${type}`,
            type,
            orderId: row.id,
            orderNumber: row.orderNumber,
            consignmentId,
            provider,
            customerName: row.customerName,
            message,
            createdAt,
            isRead: true,
        };
    }
    mapEventType(status, slug, paymentStatus) {
        const s = (slug ?? '').toLowerCase();
        if (DELIVERED_STATUSES.has(status) || s.includes('deliver')) {
            if (paymentStatus === 'paid')
                return 'cod_collected';
            return 'delivered';
        }
        if (FAILED_STATUSES.has(status) ||
            s.includes('return') ||
            s.includes('fail')) {
            return 'returned';
        }
        if (s.includes('pick'))
            return 'picked';
        if (status === 'in_courier' ||
            s.includes('transit') ||
            s.includes('in_courier')) {
            return 'in_transit';
        }
        return 'submitted';
    }
};
exports.CourierHubService = CourierHubService;
exports.CourierHubService = CourierHubService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(2, (0, common_1.Inject)((0, common_1.forwardRef)(() => orders_service_1.OrdersService))),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        courier_integrations_service_1.CourierIntegrationsService,
        orders_service_1.OrdersService,
        notifications_service_1.NotificationsService])
], CourierHubService);
