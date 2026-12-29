"use strict";
var WebsiteIngestLogService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebsiteIngestLogService = exports.WEBSITE_INGEST_LOG_RETENTION_DAYS = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
exports.WEBSITE_INGEST_LOG_RETENTION_DAYS = 90;
const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;
const MAX_SUMMARY_DAYS = 366;
function clip(value, max) {
    const text = value?.trim();
    return text ? text.slice(0, max) : null;
}
function parseDate(raw, label) {
    if (!raw?.trim())
        return undefined;
    const date = new Date(raw.trim());
    if (Number.isNaN(date.getTime()))
        throw new common_1.BadRequestException(`Invalid ${label} date`);
    return date;
}
function assertTimeZone(raw) {
    const tz = raw?.trim() || 'UTC';
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
    }
    catch {
        throw new common_1.BadRequestException(`Unknown time zone "${tz}"`);
    }
    return tz;
}
function dayKey(date, timeZone) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}
let WebsiteIngestLogService = WebsiteIngestLogService_1 = class WebsiteIngestLogService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(WebsiteIngestLogService_1.name);
        this.timer = null;
    }
    onModuleInit() {
        if (process.env['JEST_WORKER_ID'])
            return;
        this.timer = setInterval(() => void this.purgeExpired(), PURGE_EVERY_MS);
        if (typeof this.timer.unref === 'function')
            this.timer.unref();
        setTimeout(() => void this.purgeExpired(), 120_000).unref?.();
    }
    onModuleDestroy() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    /** Best effort — a log write must never fail or slow down order intake. */
    async record(entry) {
        try {
            const order = entry.orderId
                ? await this.prisma.order.findUnique({
                    where: { id: entry.orderId },
                    select: { orderNumber: true, status: true, amount: true },
                })
                : null;
            await this.prisma.websiteIngestLog.create({
                data: {
                    organizationId: entry.organizationId,
                    websiteStoreId: entry.websiteStoreId,
                    channel: entry.channel,
                    result: entry.result,
                    externalOrderId: clip(entry.externalOrderId, 120),
                    externalStatus: clip(entry.externalStatus, 64),
                    orderId: entry.orderId ?? null,
                    orderNumber: order?.orderNumber ?? null,
                    crmStatus: order?.status ?? null,
                    amount: order?.amount ?? null,
                    customerName: clip(entry.customerName, 120),
                    customerPhone: clip(entry.customerPhone, 32),
                    message: clip(entry.message, 500),
                },
            });
        }
        catch (error) {
            this.logger.warn(`Ingest log write failed (store ${entry.websiteStoreId}): ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async list(organizationId, storeId, query) {
        await this.assertStore(organizationId, storeId);
        const page = Math.max(1, Math.floor(query.page ?? 1));
        const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize ?? 25)));
        const from = parseDate(query.from, 'from');
        const to = parseDate(query.to, 'to');
        const where = {
            organizationId,
            websiteStoreId: storeId,
        };
        if (from || to)
            where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
        const result = types_1.websiteIngestLogResultSchema.safeParse(query.result);
        if (result.success)
            where.result = result.data;
        const channel = types_1.websiteIngestChannelSchema.safeParse(query.channel);
        if (channel.success)
            where.channel = channel.data;
        const search = query.search?.trim();
        if (search) {
            where.OR = [
                { externalOrderId: { contains: search } },
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { customerPhone: { contains: search } },
                { customerName: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [total, rows] = await Promise.all([
            this.prisma.websiteIngestLog.count({ where }),
            this.prisma.websiteIngestLog.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => ({
                id: row.id,
                channel: row.channel,
                result: row.result,
                externalOrderId: row.externalOrderId,
                externalStatus: row.externalStatus,
                orderId: row.orderId,
                orderNumber: row.orderNumber,
                crmStatus: row.crmStatus,
                customerName: row.customerName,
                customerPhone: row.customerPhone,
                amount: row.amount,
                message: row.message,
                createdAt: row.createdAt.toISOString(),
            })),
            total,
            page,
            pageSize,
            retentionDays: exports.WEBSITE_INGEST_LOG_RETENTION_DAYS,
        };
    }
    /**
     * Orders per day for one store (by order time, same as the order list date
     * filter) plus rejected deliveries from the log.
     */
    async summary(organizationId, storeId, query) {
        await this.assertStore(organizationId, storeId);
        const timeZone = assertTimeZone(query.timeZone);
        const to = parseDate(query.to, 'to') ?? new Date();
        const from = parseDate(query.from, 'from') ?? new Date(to.getTime() - 6 * 86_400_000);
        if (from > to)
            throw new common_1.BadRequestException('"from" must be before "to"');
        if (to.getTime() - from.getTime() > MAX_SUMMARY_DAYS * 86_400_000) {
            throw new common_1.BadRequestException(`Pick a range of at most ${MAX_SUMMARY_DAYS} days`);
        }
        const [orderRows, rejectedRows] = await Promise.all([
            this.prisma.$queryRaw `
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
               COUNT(*) FILTER (WHERE "status" <> ${types_1.INCOMPLETE_ORDER_STATUS})::int AS orders,
               COUNT(*) FILTER (WHERE "status" = 'cancelled')::int AS cancelled,
               COUNT(*) FILTER (WHERE "status" = ${types_1.INCOMPLETE_ORDER_STATUS})::int AS incomplete
        FROM "Order"
        WHERE "organizationId" = ${organizationId}
          AND "websiteStoreId" = ${storeId}
          AND "deletedAt" IS NULL
          AND "createdAt" >= ${from}
          AND "createdAt" <= ${to}
        GROUP BY 1
      `,
            this.prisma.$queryRaw `
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
               COUNT(*)::int AS rejected
        FROM "WebsiteIngestLog"
        WHERE "organizationId" = ${organizationId}
          AND "websiteStoreId" = ${storeId}
          AND "result" = 'rejected'
          AND "createdAt" >= ${from}
          AND "createdAt" <= ${to}
        GROUP BY 1
      `,
        ]);
        const byDay = new Map();
        const ensure = (date) => {
            let row = byDay.get(date);
            if (!row) {
                row = { date, orders: 0, cancelled: 0, incomplete: 0, rejected: 0 };
                byDay.set(date, row);
            }
            return row;
        };
        for (let t = from.getTime(); t <= to.getTime(); t += 86_400_000)
            ensure(dayKey(new Date(t), timeZone));
        ensure(dayKey(to, timeZone));
        for (const r of orderRows)
            Object.assign(ensure(r.day), {
                orders: r.orders,
                cancelled: r.cancelled,
                incomplete: r.incomplete,
            });
        for (const r of rejectedRows)
            ensure(r.day).rejected = r.rejected;
        const days = [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
        const totals = days.reduce((acc, d) => ({
            orders: acc.orders + d.orders,
            cancelled: acc.cancelled + d.cancelled,
            incomplete: acc.incomplete + d.incomplete,
            rejected: acc.rejected + d.rejected,
        }), { orders: 0, cancelled: 0, incomplete: 0, rejected: 0 });
        return {
            storeId,
            from: from.toISOString(),
            to: to.toISOString(),
            timeZone,
            days,
            totals,
        };
    }
    async purgeExpired() {
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return 0;
        try {
            const cutoff = new Date(Date.now() - exports.WEBSITE_INGEST_LOG_RETENTION_DAYS * 86_400_000);
            const { count } = await this.prisma.websiteIngestLog.deleteMany({
                where: { createdAt: { lt: cutoff } },
            });
            if (count)
                this.logger.log(`Purged ${count} website ingest log rows`);
            return count;
        }
        catch (error) {
            this.logger.warn(`Ingest log purge failed: ${error instanceof Error ? error.message : String(error)}`);
            return 0;
        }
    }
    async assertStore(organizationId, storeId) {
        const store = await this.prisma.websiteStore.findFirst({
            where: { id: storeId, organizationId },
            select: { id: true },
        });
        if (!store)
            throw new common_1.NotFoundException('Website store not found');
    }
};
exports.WebsiteIngestLogService = WebsiteIngestLogService;
exports.WebsiteIngestLogService = WebsiteIngestLogService = WebsiteIngestLogService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], WebsiteIngestLogService);
