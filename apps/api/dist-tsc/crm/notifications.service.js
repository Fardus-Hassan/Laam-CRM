"use strict";
var NotificationsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const rxjs_1 = require("rxjs");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const TYPE_PERMISSION = {
    failed_login: 'notifications.failed_login',
    system: 'notifications.system',
    low_stock: 'notifications.low_stock',
    overdue_followup: 'notifications.overdue_followup',
    courier_update: 'notifications.courier_update',
    ticket: 'notifications.ticket',
    payment_due: 'notifications.payment_due',
    attendance_alert: 'notifications.attendance',
    leave_request: 'leave.manage',
    leave_update: 'leave.view',
    hr_career_due: 'attendance.manage',
    hr_profile_request: 'attendance.manage',
    purchase_approval: 'inventory.approve',
    purchase_approved: 'inventory.approve',
};
const RETENTION_DAYS = 30;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;
let NotificationsService = NotificationsService_1 = class NotificationsService {
    constructor(prisma, permissions) {
        this.prisma = prisma;
        this.permissions = permissions;
        this.logger = new common_1.Logger(NotificationsService_1.name);
        this.purgeTimer = null;
        this.unreadBus = new rxjs_1.Subject();
    }
    /** Live unread stream for the notification bell (SSE). */
    watchUnread(userId) {
        return new rxjs_1.Observable((subscriber) => {
            let active = true;
            const send = (payload) => {
                if (!active)
                    return;
                subscriber.next({ data: payload });
            };
            void this.unreadCount(userId)
                .then((count) => send({ type: 'unread', count }))
                .catch(() => undefined);
            const sub = (0, rxjs_1.merge)(this.unreadBus.pipe((0, rxjs_1.filter)((event) => event.userId === userId), (0, rxjs_1.map)((event) => ({ type: 'unread', count: event.count }))), (0, rxjs_1.interval)(25_000).pipe((0, rxjs_1.map)(() => ({ type: 'ping' })))).subscribe((payload) => send(payload));
            return () => {
                active = false;
                sub.unsubscribe();
            };
        });
    }
    publishUnread(userId) {
        void this.unreadCount(userId)
            .then((count) => this.unreadBus.next({ userId, count }))
            .catch(() => undefined);
    }
    onModuleInit() {
        void this.purgeOlderThanRetention();
        this.purgeTimer = setInterval(() => {
            void this.purgeOlderThanRetention();
        }, PURGE_INTERVAL_MS);
        if (typeof this.purgeTimer.unref === 'function') {
            this.purgeTimer.unref();
        }
    }
    onModuleDestroy() {
        if (this.purgeTimer) {
            clearInterval(this.purgeTimer);
            this.purgeTimer = null;
        }
    }
    async purgeOlderThanRetention() {
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
        const result = await this.prisma.notification.deleteMany({
            where: { createdAt: { lt: cutoff } },
        });
        if (result.count > 0) {
            this.logger.log(`Purged ${result.count} notifications older than ${RETENTION_DAYS} days`);
        }
    }
    typesForPermissions(permissions) {
        return (0, types_1.notificationTypesForPermissions)(permissions);
    }
    toDto(row) {
        return {
            id: row.id,
            type: row.type,
            title: row.title,
            body: row.body,
            href: row.href ?? undefined,
            createdAt: row.createdAt.toISOString(),
            isRead: row.isRead,
        };
    }
    async listForUser(userId, options) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            throw new common_1.ForbiddenException('Missing permission: notifications.view');
        }
        const types = this.typesForPermissions(permissions);
        if (types.length === 0) {
            return { items: [], nextCursor: null };
        }
        const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);
        const createdAt = this.buildCreatedAtFilter(options);
        let cursorFilter;
        if (options?.cursor) {
            const cursorRow = await this.prisma.notification.findFirst({
                where: { id: options.cursor, userId },
                select: { id: true, createdAt: true },
            });
            if (cursorRow) {
                cursorFilter = {
                    OR: [
                        { createdAt: { lt: cursorRow.createdAt } },
                        { createdAt: cursorRow.createdAt, id: { lt: cursorRow.id } },
                    ],
                };
            }
        }
        const search = options?.search?.trim();
        const rows = await this.prisma.notification.findMany({
            where: {
                userId,
                type: { in: types },
                ...(createdAt ? { createdAt } : {}),
                ...(search
                    ? {
                        OR: [
                            { title: { contains: search, mode: 'insensitive' } },
                            { body: { contains: search, mode: 'insensitive' } },
                            { type: { contains: search, mode: 'insensitive' } },
                        ],
                    }
                    : {}),
                ...(cursorFilter ?? {}),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
        });
        const page = rows.slice(0, limit);
        const nextCursor = rows.length > limit ? page[page.length - 1]?.id ?? null : null;
        return {
            items: page.map((row) => this.toDto(row)),
            nextCursor,
        };
    }
    buildCreatedAtFilter(options) {
        const day = options?.date?.trim();
        if (day) {
            const bounds = this.dayBounds(day);
            return bounds ? { gte: bounds.start, lte: bounds.end } : undefined;
        }
        const from = options?.dateFrom?.trim();
        const to = options?.dateTo?.trim();
        const gte = from ? this.dayBounds(from)?.start : undefined;
        const lte = to ? this.dayBounds(to)?.end : undefined;
        if (!gte && !lte) {
            return undefined;
        }
        return {
            ...(gte ? { gte } : {}),
            ...(lte ? { lte } : {}),
        };
    }
    /** Parse YYYY-MM-DD as local calendar day bounds in UTC wall-clock of that date. */
    dayBounds(ymd) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
            return null;
        }
        const start = new Date(`${ymd}T00:00:00.000Z`);
        const end = new Date(`${ymd}T23:59:59.999Z`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            return null;
        }
        return { start, end };
    }
    async unreadCount(userId) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            return 0;
        }
        const types = this.typesForPermissions(permissions);
        if (types.length === 0) {
            return 0;
        }
        return this.prisma.notification.count({
            where: { userId, isRead: false, type: { in: types } },
        });
    }
    async markRead(userId, id) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            throw new common_1.ForbiddenException('Missing permission: notifications.view');
        }
        const types = this.typesForPermissions(permissions);
        const row = await this.prisma.notification.findFirst({
            where: { id, userId, type: { in: types } },
        });
        if (!row) {
            throw new common_1.NotFoundException('Notification not found');
        }
        if (!row.isRead) {
            await this.prisma.notification.update({
                where: { id: row.id },
                data: { isRead: true },
            });
            this.publishUnread(userId);
        }
    }
    async markAllRead(userId) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            throw new common_1.ForbiddenException('Missing permission: notifications.view');
        }
        const types = this.typesForPermissions(permissions);
        if (types.length === 0) {
            return;
        }
        await this.prisma.notification.updateMany({
            where: { userId, isRead: false, type: { in: types } },
            data: { isRead: true },
        });
        this.publishUnread(userId);
    }
    async deleteOne(userId, id) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            throw new common_1.ForbiddenException('Missing permission: notifications.view');
        }
        const types = this.typesForPermissions(permissions);
        const row = await this.prisma.notification.findFirst({
            where: { id, userId, type: { in: types } },
            select: { id: true },
        });
        if (!row) {
            throw new common_1.NotFoundException('Notification not found');
        }
        await this.prisma.notification.delete({ where: { id: row.id } });
        this.publishUnread(userId);
    }
    async deleteMany(userId, ids) {
        const permissions = await this.permissions.resolveForUserId(userId);
        if (!permissions.includes('notifications.view')) {
            throw new common_1.ForbiddenException('Missing permission: notifications.view');
        }
        const uniqueIds = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
        if (uniqueIds.length === 0) {
            return { deleted: 0 };
        }
        const types = this.typesForPermissions(permissions);
        if (types.length === 0) {
            return { deleted: 0 };
        }
        const result = await this.prisma.notification.deleteMany({
            where: { userId, id: { in: uniqueIds }, type: { in: types } },
        });
        if (result.count > 0) {
            this.publishUnread(userId);
        }
        return { deleted: result.count };
    }
    async create(input) {
        const row = await this.prisma.notification.create({
            data: {
                organizationId: input.organizationId,
                userId: input.userId,
                type: input.type,
                title: input.title,
                body: input.body,
                href: input.href,
            },
        });
        this.publishUnread(input.userId);
        return this.toDto(row);
    }
    /** Fire-and-forget role-scoped notify — never fails the business action. */
    notifySafe(input) {
        void this.notifyUsersWithPermission(input).catch((err) => {
            this.logger.warn(`notifySafe(${input.type}) failed: ${err instanceof Error ? err.message : String(err)}`);
        });
    }
    /**
     * True when this org already got a notification of this type recently
     * (optional href substring match for per-entity dedupe).
     */
    async wasRecentlyNotified(input) {
        const since = new Date(Date.now() - input.withinMs);
        const existing = await this.prisma.notification.findFirst({
            where: {
                organizationId: input.organizationId,
                type: input.type,
                createdAt: { gte: since },
                ...(input.hrefContains
                    ? { href: { contains: input.hrefContains } }
                    : {}),
            },
            select: { id: true },
        });
        return Boolean(existing);
    }
    /**
     * Create one notification per org user that holds the type's permission
     * (and notifications.view).
     */
    async notifyUsersWithPermission(input) {
        const users = await this.prisma.user.findMany({
            where: {
                organizationId: input.organizationId,
                status: { in: ['active', 'invited'] },
                ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
            },
            include: { customRole: true },
        });
        let created = 0;
        for (const user of users) {
            const permissions = await this.permissions.resolveFromUserRow(user);
            const typePerm = TYPE_PERMISSION[input.type];
            const hasTypePerm = permissions.includes(typePerm);
            if (!permissions.includes('notifications.view') || !hasTypePerm) {
                continue;
            }
            await this.create({
                organizationId: input.organizationId,
                userId: user.id,
                type: input.type,
                title: input.title,
                body: input.body,
                href: input.href,
            });
            created += 1;
        }
        return created;
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = NotificationsService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        permission_resolver_service_1.PermissionResolverService])
], NotificationsService);
