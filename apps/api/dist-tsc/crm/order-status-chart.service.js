"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderStatusChartService = void 0;
exports.courierSubmitFailedWhere = courierSubmitFailedWhere;
exports.isSuccessStatus = isSuccessStatus;
exports.outcomeBucket = outcomeBucket;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
const order_access_acl_1 = require("../common/order-access-acl");
const zoned_date_range_1 = require("../common/zoned-date-range");
const prisma_service_1 = require("../prisma/prisma.service");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_ORDER = [
    'facebook',
    'campaign',
    'website',
    'landing_page',
    'call',
    'ecommerce',
    'walk_in',
];
const PENDING_SLUGS = ['pending', 'pendings'];
const HOLD_SLUGS = ['hold', 'hold_followup', 'courier_hold'];
const HOLD_LABELS = {
    hold: 'On hold',
    hold_followup: 'Hold follow-up',
    courier_hold: 'Courier hold',
};
const HOUR_MS = 60 * 60 * 1000;
const NEXT_CALLS_LIMIT = 5;
const QUEUE_LIST_LIMIT = 5;
const DAY_MS = 24 * HOUR_MS;
const SOURCE_LABELS = {
    facebook: 'Facebook',
    campaign: 'Facebook Campaign',
    website: 'Website',
    landing_page: 'Landing Page',
    call: 'Call',
    ecommerce: 'Online Store',
    walk_in: 'Walk-in',
};
let OrderStatusChartService = class OrderStatusChartService {
    constructor(prisma, orgStatuses) {
        this.prisma = prisma;
        this.orgStatuses = orgStatuses;
    }
    /**
     * Saved daily totals. Org-wide charts read these. An assignee-only view still
     * reads orders, because that filter is not a single stored column.
     */
    async statGroups(column, organizationId, from, to, websiteStoreIds, opts = {}) {
        if (opts.timeFrom && opts.timeTo) {
            return this.liveStatGroups(column, organizationId, from, to, websiteStoreIds, opts);
        }
        const storeIds = websiteStoreIds
            .map((id) => id.trim())
            .filter(Boolean)
            .slice(0, 50);
        const keySql = column === 'day'
            ? client_1.Prisma.sql `to_char("day", 'YYYY-MM-DD')`
            : client_1.Prisma.raw(`"${column}"`);
        const filters = [
            client_1.Prisma.sql `"organizationId" = ${organizationId}`,
            client_1.Prisma.sql `"day" >= ${from}::date`,
            client_1.Prisma.sql `"day" <= ${to}::date`,
            client_1.Prisma.sql `"status" <> ${types_1.INCOMPLETE_ORDER_STATUS}`,
        ];
        if (storeIds.length) {
            filters.push(client_1.Prisma.sql `"websiteStoreId" IN (${client_1.Prisma.join(storeIds)})`);
        }
        if (opts.allowedStatuses) {
            const slugs = opts.allowedStatuses.length ? opts.allowedStatuses : ['__none__'];
            filters.push(client_1.Prisma.sql `"status" IN (${client_1.Prisma.join(slugs)})`);
        }
        const rows = await this.prisma.$queryRaw `
      SELECT ${keySql} AS key,
        SUM("orderCount")::int AS count,
        SUM("amountSum") AS amount,
        SUM("submittedCount")::int AS submitted
      FROM "OrderDailyStat"
      WHERE ${client_1.Prisma.join(filters, ' AND ')}
      GROUP BY 1
    `;
        return rows.map((row) => ({
            key: row.key ?? '',
            count: Number(row.count ?? 0),
            amount: Number(row.amount ?? 0),
            submitted: Number(row.submitted ?? 0),
        }));
    }
    liveOrderWhere(organizationId, websiteStoreIds, opts = {}) {
        const storeIds = websiteStoreIds
            .map((id) => id.trim())
            .filter(Boolean)
            .slice(0, 50);
        const where = {
            organizationId,
            deletedAt: null,
            status: opts.allowedStatuses
                ? {
                    in: opts.allowedStatuses.length
                        ? opts.allowedStatuses.filter((slug) => slug !== types_1.INCOMPLETE_ORDER_STATUS)
                        : ['__none__'],
                }
                : { not: types_1.INCOMPLETE_ORDER_STATUS },
        };
        if (storeIds.length)
            where.websiteStoreId = { in: storeIds };
        if (opts.visibleToUserId) {
            Object.assign(where, (0, order_access_acl_1.assignedToUserWhere)(opts.visibleToUserId));
        }
        return where;
    }
    scopedWhere(organizationId, from, to, websiteStoreIds, opts = {}) {
        if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) {
            throw new common_1.BadRequestException('Choose a valid date range');
        }
        const start = new Date(`${from}T00:00:00+06:00`);
        const end = new Date(`${to}T23:59:59.999+06:00`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            throw new common_1.BadRequestException('Choose a valid date range');
        }
        const live = this.liveOrderWhere(organizationId, websiteStoreIds, opts);
        if (opts.timeFrom && opts.timeTo) {
            let windows;
            try {
                windows = (0, zoned_date_range_1.dailyClockWindows)(from, to, opts.timeFrom, opts.timeTo);
            }
            catch (error) {
                throw new common_1.BadRequestException(error instanceof Error ? error.message : 'Choose a valid hourly range');
            }
            return {
                AND: [live, { OR: windows.map((window) => ({ createdAt: window })) }],
            };
        }
        return {
            ...live,
            createdAt: { gte: start, lte: end },
        };
    }
    async liveStatGroups(column, organizationId, from, to, websiteStoreIds, opts) {
        const orders = await this.prisma.order.findMany({
            where: this.scopedWhere(organizationId, from, to, websiteStoreIds, opts),
            select: {
                status: true,
                source: true,
                courierProvider: true,
                assignedAgentName: true,
                createdAt: true,
                amount: true,
                courierConsignmentId: true,
            },
        });
        const buckets = new Map();
        for (const order of orders) {
            const key = column === 'day'
                ? dhakaIsoDate(order.createdAt)
                : column === 'status'
                    ? order.status
                    : column === 'source'
                        ? order.source
                        : column === 'courierProvider'
                            ? (order.courierProvider ?? '')
                            : (order.assignedAgentName ?? '');
            const hit = buckets.get(key) ?? { count: 0, amount: 0, submitted: 0 };
            hit.count += 1;
            hit.amount += Number(order.amount ?? 0);
            if (order.courierConsignmentId?.trim())
                hit.submitted += 1;
            buckets.set(key, hit);
        }
        return [...buckets.entries()].map(([key, hit]) => ({ key, ...hit }));
    }
    async get(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = opts.visibleToUserId
            ? await this.prisma.order.groupBy({
                by: ['status'],
                where,
                _count: { _all: true },
                _sum: { amount: true },
            })
            : (await this.statGroups('status', organizationId, from, to, websiteStoreIds, opts)).map((row) => ({
                status: row.key,
                _count: { _all: row.count },
                _sum: { amount: row.amount },
            }));
        const counts = new Map(grouped.map((row) => [
            row.status,
            {
                count: row._count._all,
                amount: Number(row._sum.amount ?? 0),
            },
        ]));
        const statuses = await this.orgStatuses.list(organizationId);
        const rows = statuses
            .filter((status) => {
            const hit = counts.get(status.slug);
            if (!hit || hit.count <= 0)
                return false;
            if (status.slug === types_1.INCOMPLETE_ORDER_STATUS)
                return false;
            if (opts.allowedStatuses &&
                !(0, order_access_acl_1.canAccessOrderSlug)({
                    restricted: true,
                    allowedSlugs: opts.allowedStatuses,
                    assignedOnly: false,
                }, status.slug)) {
                return false;
            }
            return true;
        })
            .map((status) => {
            const hit = counts.get(status.slug);
            counts.delete(status.slug);
            return {
                slug: status.slug,
                label: status.label,
                color: status.color,
                count: hit.count,
                amount: Math.round(hit.amount),
            };
        });
        for (const [slug, hit] of counts) {
            if (slug === types_1.INCOMPLETE_ORDER_STATUS || hit.count <= 0)
                continue;
            rows.push({
                slug,
                label: slug.replace(/_/g, ' '),
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        return {
            total: rows.reduce((sum, row) => sum + row.count, 0),
            amount: rows.reduce((sum, row) => sum + row.amount, 0),
            rows,
        };
    }
    async getBySource(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = opts.visibleToUserId
            ? await this.prisma.order.groupBy({
                by: ['source'],
                where,
                _count: { _all: true },
                _sum: { amount: true },
            })
            : (await this.statGroups('source', organizationId, from, to, websiteStoreIds, opts)).map((row) => ({
                source: row.key,
                _count: { _all: row.count },
                _sum: { amount: row.amount },
            }));
        const counts = new Map(grouped.map((row) => [
            row.source || 'unknown',
            {
                count: row._count._all,
                amount: Number(row._sum.amount ?? 0),
            },
        ]));
        const rows = [];
        for (const slug of SOURCE_ORDER) {
            const hit = counts.get(slug);
            if (!hit || hit.count <= 0)
                continue;
            counts.delete(slug);
            rows.push({
                slug,
                label: SOURCE_LABELS[slug] ?? slug,
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        for (const [slug, hit] of counts) {
            if (hit.count <= 0)
                continue;
            rows.push({
                slug,
                label: SOURCE_LABELS[slug] ?? slug.replace(/_/g, ' '),
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        return {
            total: rows.reduce((sum, row) => sum + row.count, 0),
            amount: rows.reduce((sum, row) => sum + row.amount, 0),
            rows,
        };
    }
    async getTrend(organizationId, from, to, websiteStoreIds, opts = {}) {
        if (opts.timeFrom && opts.timeTo) {
            return this.getHourlyTrend(organizationId, from, to, websiteStoreIds, opts);
        }
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const days = listIsoDays(from, to);
        if (days.length > 366) {
            throw new common_1.BadRequestException('Choose a date range of at most 366 days');
        }
        const grain = days.length > 31 ? 'week' : 'day';
        const buckets = new Map();
        if (opts.visibleToUserId) {
            const orders = await this.prisma.order.findMany({
                where,
                select: { createdAt: true, amount: true, courierConsignmentId: true },
            });
            for (const order of orders) {
                const day = dhakaIsoDate(order.createdAt);
                const key = grain === 'week' ? mondayOf(day) : day;
                const hit = buckets.get(key) ?? { orders: 0, amount: 0, submitted: 0 };
                hit.orders += 1;
                hit.amount += Number(order.amount ?? 0);
                if (order.courierConsignmentId?.trim())
                    hit.submitted += 1;
                buckets.set(key, hit);
            }
        }
        else {
            const rows = await this.statGroups('day', organizationId, from, to, websiteStoreIds, opts);
            for (const row of rows) {
                const key = grain === 'week' ? mondayOf(row.key) : row.key;
                const hit = buckets.get(key) ?? { orders: 0, amount: 0, submitted: 0 };
                hit.orders += row.count;
                hit.amount += row.amount;
                hit.submitted += row.submitted;
                buckets.set(key, hit);
            }
        }
        const keys = grain === 'week' ? weekStartsInRange(from, to) : days;
        const points = keys.map((start) => {
            const end = grain === 'week' ? minIso(addIsoDays(start, 6), to) : start;
            const hit = buckets.get(start) ?? { orders: 0, amount: 0, submitted: 0 };
            return {
                from: grain === 'week' && start < from ? from : start,
                to: end,
                label: grain === 'week'
                    ? `${formatDayLabel(start)}–${formatDayLabel(end)}`
                    : formatDayLabel(start),
                orders: hit.orders,
                amount: Math.round(hit.amount),
                submitted: hit.submitted,
            };
        });
        return {
            grain,
            total: points.reduce((sum, row) => sum + row.orders, 0),
            amount: points.reduce((sum, row) => sum + row.amount, 0),
            submitted: points.reduce((sum, row) => sum + row.submitted, 0),
            points,
        };
    }
    async getHourlyTrend(organizationId, from, to, websiteStoreIds, opts) {
        const timeFrom = opts.timeFrom ?? '00:00';
        const timeTo = opts.timeTo ?? '23:00';
        const orders = await this.prisma.order.findMany({
            where: this.scopedWhere(organizationId, from, to, websiteStoreIds, opts),
            select: { createdAt: true, amount: true, courierConsignmentId: true },
        });
        const days = listIsoDays(from, to);
        const hours = hoursInClock(timeFrom, timeTo);
        const buckets = new Map();
        for (const order of orders) {
            const date = dhakaIsoDate(order.createdAt);
            const hour = dhakaHour(order.createdAt);
            const key = `${date}|${hour}`;
            const hit = buckets.get(key) ?? { orders: 0, amount: 0, submitted: 0 };
            hit.orders += 1;
            hit.amount += Number(order.amount ?? 0);
            if (order.courierConsignmentId?.trim())
                hit.submitted += 1;
            buckets.set(key, hit);
        }
        const points = hours.map((hour) => {
            const dayRows = days.map((date) => {
                const hit = buckets.get(`${date}|${hour}`) ?? { orders: 0, amount: 0, submitted: 0 };
                return {
                    date,
                    label: formatDayLabel(date),
                    orders: hit.orders,
                    amount: Math.round(hit.amount),
                    submitted: hit.submitted,
                };
            });
            return {
                from,
                to,
                label: formatHourLabel(hour),
                orders: dayRows.reduce((sum, row) => sum + row.orders, 0),
                amount: dayRows.reduce((sum, row) => sum + row.amount, 0),
                submitted: dayRows.reduce((sum, row) => sum + row.submitted, 0),
                days: dayRows,
            };
        });
        return {
            grain: 'hour',
            total: points.reduce((sum, row) => sum + row.orders, 0),
            amount: points.reduce((sum, row) => sum + row.amount, 0),
            submitted: points.reduce((sum, row) => sum + row.submitted, 0),
            points,
        };
    }
    async getByCourier(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = opts.visibleToUserId
            ? await this.prisma.order.groupBy({
                by: ['courierProvider'],
                where,
                _count: { _all: true },
                _sum: { amount: true },
            })
            : (await this.statGroups('courierProvider', organizationId, from, to, websiteStoreIds, opts)).map((row) => ({
                courierProvider: row.key || null,
                _count: { _all: row.count },
                _sum: { amount: row.amount },
            }));
        const counts = new Map(grouped.map((row) => [
            (row.courierProvider || 'unbooked').toLowerCase(),
            {
                count: row._count._all,
                amount: Number(row._sum.amount ?? 0),
            },
        ]));
        const order = ['pathao', 'carrybee', 'unbooked'];
        const labels = {
            pathao: 'Pathao',
            carrybee: 'Carrybee',
            unbooked: 'Not booked',
        };
        const rows = [];
        for (const slug of order) {
            const hit = counts.get(slug);
            if (!hit || hit.count <= 0)
                continue;
            counts.delete(slug);
            rows.push({
                slug,
                label: labels[slug],
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        for (const [slug, hit] of counts) {
            if (hit.count <= 0)
                continue;
            rows.push({
                slug,
                label: slug.replace(/_/g, ' '),
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        return chartFromRows(rows);
    }
    async getByPayment(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = await this.prisma.order.groupBy({
            by: ['paymentStatus'],
            where,
            _count: { _all: true },
            _sum: { amount: true },
        });
        const labels = {
            cod: 'COD',
            paid: 'Paid',
            partial: 'Partial',
            refunded: 'Refunded',
        };
        const order = ['cod', 'paid', 'partial', 'refunded'];
        const counts = new Map(grouped.map((row) => [
            row.paymentStatus,
            {
                count: row._count._all,
                amount: Number(row._sum.amount ?? 0),
            },
        ]));
        const rows = [];
        for (const slug of order) {
            const hit = counts.get(slug);
            if (!hit || hit.count <= 0)
                continue;
            counts.delete(slug);
            rows.push({
                slug,
                label: labels[slug] ?? slug,
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        for (const [slug, hit] of counts) {
            if (hit.count <= 0)
                continue;
            rows.push({
                slug,
                label: labels[slug] ?? slug.replace(/_/g, ' '),
                color: '#127A3B',
                count: hit.count,
                amount: Math.round(hit.amount),
            });
        }
        return chartFromRows(rows);
    }
    async getByAgent(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = opts.visibleToUserId
            ? await this.prisma.order.groupBy({
                by: ['assignedAgentName'],
                where,
                _count: { _all: true },
                _sum: { amount: true },
            })
            : (await this.statGroups('assignedAgentName', organizationId, from, to, websiteStoreIds, opts)).map((row) => ({
                assignedAgentName: row.key || null,
                _count: { _all: row.count },
                _sum: { amount: row.amount },
            }));
        const rows = grouped
            .map((row) => {
            const name = row.assignedAgentName?.trim() ?? '';
            const slug = name || '__unassigned__';
            return {
                slug,
                label: name || 'Unassigned',
                color: '#127A3B',
                count: row._count._all,
                amount: Math.round(Number(row._sum.amount ?? 0)),
            };
        })
            .filter((row) => row.count > 0)
            .sort((a, b) => b.count - a.count || b.amount - a.amount);
        return chartFromRows(rows);
    }
    async getOutcome(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = opts.visibleToUserId
            ? await this.prisma.order.groupBy({
                by: ['status'],
                where,
                _count: { _all: true },
                _sum: { amount: true },
            })
            : (await this.statGroups('status', organizationId, from, to, websiteStoreIds, opts)).map((row) => ({
                status: row.key,
                _count: { _all: row.count },
                _sum: { amount: row.amount },
            }));
        const buckets = {
            cancelled: { count: 0, amount: 0 },
            returned: { count: 0, amount: 0 },
            other: { count: 0, amount: 0 },
        };
        for (const row of grouped) {
            const key = outcomeBucket(row.status);
            buckets[key].count += row._count._all;
            buckets[key].amount += Number(row._sum.amount ?? 0);
        }
        const labels = {
            cancelled: 'Cancelled',
            returned: 'Returned',
            other: 'Other',
        };
        const rows = ['cancelled', 'returned', 'other']
            .filter((slug) => buckets[slug].count > 0)
            .map((slug) => ({
            slug,
            label: labels[slug],
            color: '#127A3B',
            count: buckets[slug].count,
            amount: Math.round(buckets[slug].amount),
        }));
        return chartFromRows(rows);
    }
    async getAging(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const statuses = await this.orgStatuses.list(organizationId);
        const open = statuses.filter((status) => {
            if (status.isTerminal || status.slug === types_1.INCOMPLETE_ORDER_STATUS) {
                return false;
            }
            if (opts.allowedStatuses &&
                !(0, order_access_acl_1.canAccessOrderSlug)({
                    restricted: true,
                    allowedSlugs: opts.allowedStatuses,
                    assignedOnly: false,
                }, status.slug)) {
                return false;
            }
            return true;
        });
        if (!open.length) {
            return emptyAging();
        }
        const bySlug = new Map(open.map((status) => [status.slug, status]));
        const orders = await this.prisma.order.findMany({
            where: { ...where, status: { in: open.map((status) => status.slug) } },
            select: { status: true, updatedAt: true },
        });
        const now = Date.now();
        const bucketCounts = { fresh: 0, d1: 0, d2: 0, d3: 0 };
        const perStatus = new Map();
        for (const order of orders) {
            const idleHours = Math.max(0, (now - order.updatedAt.getTime()) / HOUR_MS);
            const bucket = agingBucket(idleHours);
            bucketCounts[bucket] += 1;
            const current = perStatus.get(order.status) ?? {
                count: 0,
                stuck: 0,
                idleSum: 0,
            };
            current.count += 1;
            current.idleSum += idleHours;
            if (idleHours >= 48)
                current.stuck += 1;
            perStatus.set(order.status, current);
        }
        const rows = [...perStatus.entries()]
            .map(([slug, hit]) => {
            const status = bySlug.get(slug);
            return {
                slug,
                label: status?.label ?? slug.replace(/_/g, ' '),
                color: status?.color ?? '#127A3B',
                count: hit.count,
                stuckCount: hit.stuck,
                avgIdleHours: hit.count
                    ? Math.round((hit.idleSum / hit.count) * 10) / 10
                    : 0,
            };
        })
            .filter((row) => row.stuckCount > 0)
            .sort((a, b) => b.stuckCount - a.stuckCount || b.count - a.count)
            .slice(0, 8);
        return {
            open: orders.length,
            stuck: bucketCounts.d2 + bucketCounts.d3,
            buckets: [
                {
                    slug: 'fresh',
                    label: 'Under 24h',
                    hoursMin: 0,
                    hoursMax: 24,
                    count: bucketCounts.fresh,
                },
                {
                    slug: 'd1',
                    label: '1–2 days',
                    hoursMin: 24,
                    hoursMax: 48,
                    count: bucketCounts.d1,
                },
                {
                    slug: 'd2',
                    label: '2–3 days',
                    hoursMin: 48,
                    hoursMax: 72,
                    count: bucketCounts.d2,
                },
                {
                    slug: 'd3',
                    label: '3+ days',
                    hoursMin: 72,
                    hoursMax: null,
                    count: bucketCounts.d3,
                },
            ],
            rows,
        };
    }
    async getHold(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const allowed = HOLD_SLUGS.filter((slug) => opts.allowedStatuses
            ? (0, order_access_acl_1.canAccessOrderSlug)({
                restricted: true,
                allowedSlugs: opts.allowedStatuses,
                assignedOnly: false,
            }, slug)
            : true);
        if (!allowed.length) {
            return { total: 0, amount: 0, due: 0, rows: [] };
        }
        const grouped = await this.prisma.order.groupBy({
            by: ['status'],
            where: { ...where, status: { in: [...allowed] } },
            _count: { _all: true },
            _sum: { amount: true },
        });
        const rows = allowed
            .map((slug) => {
            const hit = grouped.find((row) => row.status === slug);
            return {
                slug,
                label: HOLD_LABELS[slug],
                color: '#C4A000',
                count: hit?._count._all ?? 0,
                amount: Math.round(Number(hit?._sum.amount ?? 0)),
            };
        })
            .filter((row) => row.count > 0);
        const total = rows.reduce((sum, row) => sum + row.count, 0);
        const amount = rows.reduce((sum, row) => sum + row.amount, 0);
        if (total === 0) {
            return { total: 0, amount: 0, due: 0, rows: [] };
        }
        const dueOnOrBefore = dhakaTodayUtcMidnight();
        const dueFollowups = await this.prisma.followup.findMany({
            where: {
                organizationId,
                orderId: { not: null },
                scheduleDate: { lte: dueOnOrBefore },
                skipped: false,
                followupStatus: { notIn: ['done', 'converted'] },
            },
            select: { orderId: true },
        });
        const dueIds = [
            ...new Set(dueFollowups
                .map((row) => row.orderId)
                .filter((id) => Boolean(id))),
        ];
        const due = dueIds.length
            ? await this.prisma.order.count({
                where: {
                    ...where,
                    status: { in: [...allowed] },
                    id: { in: dueIds },
                },
            })
            : 0;
        return { total, amount, due, rows };
    }
    async getTopProducts(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const grouped = await this.prisma.orderItem.groupBy({
            by: ['productId', 'productName'],
            where: { organizationId, order: where },
            _sum: { quantity: true, lineTotal: true },
        });
        const rows = grouped
            .map((row) => {
            const quantity = row._sum.quantity ?? 0;
            const name = row.productName.trim() || 'Unknown product';
            const productId = row.productId?.trim() || null;
            return {
                slug: productId || `name:${name}`,
                productId,
                name,
                quantity,
                amount: Math.round(Number(row._sum.lineTotal ?? 0)),
            };
        })
            .filter((row) => row.quantity > 0)
            .sort((a, b) => b.quantity - a.quantity || b.amount - a.amount)
            .slice(0, 8);
        return {
            quantity: rows.reduce((sum, row) => sum + row.quantity, 0),
            amount: rows.reduce((sum, row) => sum + row.amount, 0),
            rows,
        };
    }
    async getUnbookedAging(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const statuses = await this.orgStatuses.list(organizationId);
        const open = statuses.filter((status) => {
            if (status.isTerminal || status.slug === types_1.INCOMPLETE_ORDER_STATUS) {
                return false;
            }
            if (opts.allowedStatuses &&
                !(0, order_access_acl_1.canAccessOrderSlug)({
                    restricted: true,
                    allowedSlugs: opts.allowedStatuses,
                    assignedOnly: false,
                }, status.slug)) {
                return false;
            }
            return true;
        });
        if (!open.length)
            return emptyAging();
        const orders = await this.prisma.order.findMany({
            where: {
                ...where,
                courierProvider: null,
                status: { in: open.map((status) => status.slug) },
            },
            select: { updatedAt: true },
        });
        const now = Date.now();
        const bucketCounts = { fresh: 0, d1: 0, d2: 0, d3: 0 };
        for (const order of orders) {
            bucketCounts[agingBucket((now - order.updatedAt.getTime()) / HOUR_MS)] +=
                1;
        }
        return {
            open: orders.length,
            stuck: bucketCounts.d2 + bucketCounts.d3,
            buckets: [
                {
                    slug: 'fresh',
                    label: 'Under 24h',
                    hoursMin: 0,
                    hoursMax: 24,
                    count: bucketCounts.fresh,
                },
                {
                    slug: 'd1',
                    label: '1–2 days',
                    hoursMin: 24,
                    hoursMax: 48,
                    count: bucketCounts.d1,
                },
                {
                    slug: 'd2',
                    label: '2–3 days',
                    hoursMin: 48,
                    hoursMax: 72,
                    count: bucketCounts.d2,
                },
                {
                    slug: 'd3',
                    label: '3+ days',
                    hoursMin: 72,
                    hoursMax: null,
                    count: bucketCounts.d3,
                },
            ],
            rows: [],
        };
    }
    async getCodOutstanding(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const statuses = await this.orgStatuses.list(organizationId);
        const dead = statuses
            .filter((status) => status.isTerminal &&
            (outcomeBucket(status.slug) === 'cancelled' ||
                outcomeBucket(status.slug) === 'returned'))
            .map((status) => status.slug);
        const extraAnd = Array.isArray(where.AND)
            ? [...where.AND]
            : where.AND
                ? [where.AND]
                : [];
        if (dead.length)
            extraAnd.push({ status: { notIn: dead } });
        const { AND: _and, ...base } = where;
        const codWhere = {
            ...base,
            paymentStatus: 'cod',
            ...(extraAnd.length ? { AND: extraAnd } : {}),
        };
        const [cod, period] = await Promise.all([
            this.prisma.order.aggregate({
                where: codWhere,
                _count: { _all: true },
                _sum: { amount: true },
            }),
            this.prisma.order.aggregate({
                where,
                _sum: { amount: true },
            }),
        ]);
        const amount = Math.round(Number(cod._sum.amount ?? 0));
        const periodAmount = Math.round(Number(period._sum.amount ?? 0));
        return {
            count: cod._count._all,
            amount,
            periodAmount,
            sharePercent: periodAmount
                ? Math.round((amount / periodAmount) * 1000) / 10
                : 0,
        };
    }
    async getRepeatMix(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const period = await this.prisma.order.findMany({
            where,
            select: { customerPhone: true, amount: true },
        });
        const phones = [
            ...new Set(period
                .map((row) => row.customerPhone.trim())
                .filter(Boolean)),
        ].slice(0, 5000);
        const start = new Date(`${from}T00:00:00+06:00`);
        const prior = phones.length
            ? await this.prisma.order.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { not: types_1.INCOMPLETE_ORDER_STATUS },
                    createdAt: { lt: start },
                    customerPhone: { in: phones },
                },
                distinct: ['customerPhone'],
                select: { customerPhone: true },
            })
            : [];
        const priorSet = new Set(prior.map((row) => row.customerPhone.trim()));
        let newCount = 0;
        let newAmount = 0;
        let repeatCount = 0;
        let repeatAmount = 0;
        for (const row of period) {
            const phone = row.customerPhone.trim();
            const amount = Number(row.amount ?? 0);
            if (phone && priorSet.has(phone)) {
                repeatCount += 1;
                repeatAmount += amount;
            }
            else {
                newCount += 1;
                newAmount += amount;
            }
        }
        return {
            newCount,
            newAmount: Math.round(newAmount),
            repeatCount,
            repeatAmount: Math.round(repeatAmount),
        };
    }
    async getCourierOutcome(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const statuses = await this.orgStatuses.list(organizationId);
        const bySlug = new Map(statuses.map((status) => [status.slug, status.isTerminal]));
        const booked = await this.prisma.order.findMany({
            where: {
                ...where,
                courierProvider: { in: ['pathao', 'carrybee'] },
            },
            select: { courierProvider: true, status: true },
        });
        const empty = {
            booked: 0,
            success: 0,
            returned: 0,
            cancelled: 0,
        };
        const byProvider = {
            pathao: { ...empty },
            carrybee: { ...empty },
        };
        for (const row of booked) {
            const slug = (row.courierProvider || '').toLowerCase();
            const bucket = byProvider[slug];
            if (!bucket)
                continue;
            bucket.booked += 1;
            const outcome = outcomeBucket(row.status);
            if (outcome === 'returned')
                bucket.returned += 1;
            else if (outcome === 'cancelled')
                bucket.cancelled += 1;
            else if (isSuccessStatus(row.status, bySlug.get(row.status) === true)) {
                bucket.success += 1;
            }
        }
        const labels = {
            pathao: 'Pathao',
            carrybee: 'Carrybee',
        };
        return {
            rows: ['pathao', 'carrybee']
                .filter((slug) => byProvider[slug].booked > 0)
                .map((slug) => {
                const hit = byProvider[slug];
                return {
                    slug,
                    label: labels[slug],
                    booked: hit.booked,
                    success: hit.success,
                    returned: hit.returned,
                    cancelled: hit.cancelled,
                    successPercent: sharePercent(hit.success, hit.booked),
                    returnPercent: sharePercent(hit.returned, hit.booked),
                    cancelPercent: sharePercent(hit.cancelled, hit.booked),
                };
            }),
        };
    }
    async getUnassigned(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const extraAnd = Array.isArray(where.AND)
            ? [...where.AND]
            : where.AND
                ? [where.AND]
                : [];
        extraAnd.push({
            OR: [{ assignedAgentName: null }, { assignedAgentName: '' }],
        });
        const { AND: _and, ...base } = where;
        const [open, period] = await Promise.all([
            this.prisma.order.aggregate({
                where: { ...base, AND: extraAnd },
                _count: { _all: true },
                _sum: { amount: true },
            }),
            this.prisma.order.aggregate({
                where,
                _count: { _all: true },
            }),
        ]);
        const count = open._count._all;
        const total = period._count._all;
        return {
            count,
            amount: Math.round(Number(open._sum.amount ?? 0)),
            sharePercent: total ? Math.round((count / total) * 1000) / 10 : 0,
        };
    }
    async getBookFail(organizationId, from, to, websiteStoreIds, opts = {}) {
        const where = this.scopedWhere(organizationId, from, to, websiteStoreIds, opts);
        const extraAnd = Array.isArray(where.AND)
            ? [...where.AND]
            : where.AND
                ? [where.AND]
                : [];
        extraAnd.push(courierSubmitFailedWhere());
        const { AND: _and, ...base } = where;
        const failWhere = { ...base, AND: extraAnd };
        const [grouped, latest, totals] = await Promise.all([
            this.prisma.order.groupBy({
                by: ['courierProvider'],
                where: failWhere,
                _count: { _all: true },
            }),
            this.prisma.order.findFirst({
                where: failWhere,
                orderBy: { courierSubmitFailedAt: 'desc' },
                select: { courierSubmitError: true },
            }),
            this.prisma.order.aggregate({
                where: failWhere,
                _count: { _all: true },
                _sum: { amount: true },
            }),
        ]);
        const labels = {
            pathao: 'Pathao',
            carrybee: 'Carrybee',
            unbooked: 'No courier',
        };
        const counts = new Map();
        for (const row of grouped) {
            const slug = (row.courierProvider || '').toLowerCase() || 'unbooked';
            counts.set(slug, (counts.get(slug) ?? 0) + row._count._all);
        }
        const ordered = ['pathao', 'carrybee', ...[...counts.keys()].filter((slug) => slug !== 'pathao' && slug !== 'carrybee')];
        return {
            count: totals._count._all,
            amount: Math.round(Number(totals._sum.amount ?? 0)),
            latestError: latest?.courierSubmitError?.trim() || null,
            rows: ordered
                .filter((slug) => (counts.get(slug) ?? 0) > 0)
                .map((slug) => ({
                slug,
                label: labels[slug] ?? slug,
                count: counts.get(slug) ?? 0,
            })),
        };
    }
    async listDueCallOrders(organizationId, websiteStoreIds, opts = {}) {
        const asOf = opts.asOf ?? dhakaIsoDate(new Date());
        if (!ISO_DATE.test(asOf)) {
            throw new common_1.BadRequestException('Choose a valid date range');
        }
        const where = this.liveOrderWhere(organizationId, websiteStoreIds, opts);
        const dueFollowups = await this.prisma.followup.findMany({
            where: {
                organizationId,
                orderId: { not: null },
                scheduleDate: { lte: utcMidnightForIsoDate(asOf) },
                skipped: false,
                followupStatus: { notIn: ['done', 'converted'] },
            },
            select: {
                orderId: true,
                orderNumber: true,
                name: true,
                phone: true,
                scheduleDate: true,
            },
        });
        const dueIds = [
            ...new Set(dueFollowups
                .map((row) => row.orderId)
                .filter((id) => Boolean(id))),
        ];
        if (!dueIds.length)
            return { asOf, rows: [] };
        const live = await this.prisma.order.findMany({
            where: { ...where, id: { in: dueIds } },
            select: { id: true, orderNumber: true, amount: true },
        });
        const liveById = new Map(live.map((row) => [row.id, row]));
        const earliest = new Map();
        for (const row of dueFollowups) {
            if (!row.orderId || !row.scheduleDate)
                continue;
            const order = liveById.get(row.orderId);
            if (!order)
                continue;
            const prev = earliest.get(row.orderId);
            if (prev && prev.scheduleDate.getTime() <= row.scheduleDate.getTime()) {
                continue;
            }
            earliest.set(row.orderId, {
                orderId: row.orderId,
                orderNumber: order.orderNumber || row.orderNumber || row.orderId,
                name: row.name.trim() || 'Customer',
                phone: row.phone.trim(),
                scheduleDate: row.scheduleDate,
                amount: Math.round(Number(order.amount ?? 0)),
            });
        }
        const rows = [...earliest.values()].sort((a, b) => a.scheduleDate.getTime() - b.scheduleDate.getTime());
        return { asOf, rows };
    }
    /**
     * Open follow-ups due on `asOf` (Dhaka) or earlier.
     * Matches the Follow-ups queue: live orders, website + assignee — not order createdAt.
     */
    async getFollowupsDue(organizationId, websiteStoreIds, opts = {}) {
        const { asOf, rows } = await this.listDueCallOrders(organizationId, websiteStoreIds, opts);
        const asOfMs = utcMidnightForIsoDate(asOf).getTime();
        let overdue = 0;
        let dueToday = 0;
        for (const row of rows) {
            if (row.scheduleDate.getTime() < asOfMs)
                overdue += 1;
            else
                dueToday += 1;
        }
        return { count: rows.length, overdue, dueToday };
    }
    async getNextCalls(organizationId, websiteStoreIds, opts = {}) {
        const { asOf, rows } = await this.listDueCallOrders(organizationId, websiteStoreIds, opts);
        const asOfMs = utcMidnightForIsoDate(asOf).getTime();
        let overdue = 0;
        let dueToday = 0;
        for (const row of rows) {
            if (row.scheduleDate.getTime() < asOfMs)
                overdue += 1;
            else
                dueToday += 1;
        }
        return {
            overdue,
            dueToday,
            rows: rows.slice(0, NEXT_CALLS_LIMIT).map((row) => ({
                orderId: row.orderId,
                orderNumber: row.orderNumber,
                name: row.name,
                phone: row.phone,
                scheduleDate: row.scheduleDate.toISOString().slice(0, 10),
                bucket: row.scheduleDate.getTime() < asOfMs ? 'overdue' : 'today',
                amount: row.amount,
            })),
        };
    }
    async getPendingAging(organizationId, websiteStoreIds, opts = {}) {
        const empty = {
            waiting: 0,
            stale: 0,
            old: 0,
            rows: [],
        };
        const allowed = PENDING_SLUGS.filter((slug) => opts.allowedStatuses
            ? (0, order_access_acl_1.canAccessOrderSlug)({
                restricted: true,
                allowedSlugs: opts.allowedStatuses,
                assignedOnly: false,
            }, slug)
            : true);
        if (!allowed.length)
            return empty;
        const orders = await this.prisma.order.findMany({
            where: {
                ...this.liveOrderWhere(organizationId, websiteStoreIds, opts),
                status: { in: [...allowed] },
            },
            select: {
                id: true,
                orderNumber: true,
                customerName: true,
                amount: true,
                updatedAt: true,
            },
        });
        const now = Date.now();
        let waiting = 0;
        let stale = 0;
        let old = 0;
        const scored = orders.map((order) => {
            const idleHours = Math.max(0, (now - order.updatedAt.getTime()) / HOUR_MS);
            if (idleHours < 2)
                waiting += 1;
            else
                stale += 1;
            if (idleHours >= 8)
                old += 1;
            return {
                orderId: order.id,
                orderNumber: order.orderNumber,
                name: order.customerName.trim() || 'Customer',
                idleHours: Math.round(idleHours * 10) / 10,
                amount: Math.round(Number(order.amount ?? 0)),
            };
        });
        return {
            waiting,
            stale,
            old,
            rows: scored
                .filter((row) => row.idleHours >= 2)
                .sort((a, b) => b.idleHours - a.idleHours)
                .slice(0, QUEUE_LIST_LIMIT),
        };
    }
    async getHoldLeftover(organizationId, websiteStoreIds, opts = {}) {
        const empty = { count: 0, rows: [] };
        const allowed = HOLD_SLUGS.filter((slug) => opts.allowedStatuses
            ? (0, order_access_acl_1.canAccessOrderSlug)({
                restricted: true,
                allowedSlugs: opts.allowedStatuses,
                assignedOnly: false,
            }, slug)
            : true);
        if (!allowed.length)
            return empty;
        const today = dhakaIsoDate(new Date());
        const { rows } = await this.listDueCallOrders(organizationId, websiteStoreIds, { ...opts, asOf: addIsoDays(today, -1) });
        if (!rows.length)
            return empty;
        const live = await this.prisma.order.findMany({
            where: {
                ...this.liveOrderWhere(organizationId, websiteStoreIds, opts),
                status: { in: [...allowed] },
                id: { in: rows.map((row) => row.orderId) },
            },
            select: { id: true },
        });
        const holdIds = new Set(live.map((row) => row.id));
        const leftover = rows.filter((row) => holdIds.has(row.orderId));
        const todayMs = utcMidnightForIsoDate(today).getTime();
        return {
            count: leftover.length,
            rows: leftover.slice(0, QUEUE_LIST_LIMIT).map((row) => ({
                orderId: row.orderId,
                orderNumber: row.orderNumber,
                name: row.name,
                phone: row.phone,
                scheduleDate: row.scheduleDate.toISOString().slice(0, 10),
                daysOverdue: Math.max(1, Math.round((todayMs - row.scheduleDate.getTime()) / DAY_MS)),
                amount: row.amount,
            })),
        };
    }
    async getBookFailRetry(organizationId, websiteStoreIds, opts = {}) {
        const extraAnd = [courierSubmitFailedWhere()];
        const where = {
            ...this.liveOrderWhere(organizationId, websiteStoreIds, opts),
            AND: extraAnd,
        };
        const [count, rows] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.findMany({
                where,
                orderBy: { courierSubmitFailedAt: 'desc' },
                take: QUEUE_LIST_LIMIT,
                select: {
                    id: true,
                    orderNumber: true,
                    customerName: true,
                    courierProvider: true,
                    courierSubmitError: true,
                    amount: true,
                },
            }),
        ]);
        return {
            count,
            rows: rows.map((row) => ({
                orderId: row.id,
                orderNumber: row.orderNumber,
                name: row.customerName.trim() || 'Customer',
                courier: (row.courierProvider || 'unbooked').toLowerCase(),
                error: row.courierSubmitError?.trim() || 'Courier book failed',
                amount: Math.round(Number(row.amount ?? 0)),
            })),
        };
    }
    async getTodayOutcome(organizationId, websiteStoreIds, opts = {}) {
        const today = dhakaIsoDate(new Date());
        const where = this.scopedWhere(organizationId, today, today, websiteStoreIds, opts);
        const grouped = await this.prisma.order.groupBy({
            by: ['status'],
            where,
            _count: { _all: true },
        });
        let confirmed = 0;
        let cancelled = 0;
        let hold = 0;
        for (const row of grouped) {
            const slug = row.status.toLowerCase();
            if (HOLD_SLUGS.includes(slug)) {
                hold += row._count._all;
            }
            else if (outcomeBucket(slug) === 'cancelled') {
                cancelled += row._count._all;
            }
            else if (/confirm/.test(slug)) {
                confirmed += row._count._all;
            }
        }
        return { today, confirmed, cancelled, hold };
    }
    async getAgentMe(organizationId, userId, websiteStoreIds, opts = {}) {
        const today = dhakaIsoDate(new Date());
        const yesterday = addIsoDays(today, -1);
        const [now, prior] = await Promise.all([
            this.agentDayStats(organizationId, userId, today, websiteStoreIds, opts),
            this.agentDayStats(organizationId, userId, yesterday, websiteStoreIds, opts),
        ]);
        return {
            today,
            yesterday,
            metrics: [
                metricVs('orders', 'Orders', now.orders, prior.orders),
                metricVs('amount', 'Amount', now.amount, prior.amount),
                metricVs('hold', 'On hold', now.hold, prior.hold),
                metricVs('followups', 'Calls due', now.followups, prior.followups),
            ],
        };
    }
    async getAgentCompare(organizationId, userId, from, to, websiteStoreIds, opts = {}) {
        const span = listIsoDays(from, to).length;
        const previousTo = addIsoDays(from, -1);
        const previousFrom = addIsoDays(previousTo, -(span - 1));
        const scope = {
            visibleToUserId: userId,
            allowedStatuses: opts.allowedStatuses,
            timeFrom: opts.timeFrom,
            timeTo: opts.timeTo,
        };
        const [current, previous] = await Promise.all([
            this.getTrend(organizationId, from, to, websiteStoreIds, scope),
            this.getTrend(organizationId, previousFrom, previousTo, websiteStoreIds, scope),
        ]);
        const vs = deltaVs(current.total, previous.total);
        return {
            grain: current.grain,
            currentFrom: from,
            currentTo: to,
            previousFrom,
            previousTo,
            currentTotal: current.total,
            previousTotal: previous.total,
            currentAmount: current.amount,
            previousAmount: previous.amount,
            changePercent: vs.changePercent,
            trend: vs.trend,
            points: current.points.map((point, index) => {
                const prior = previous.points[index];
                return {
                    label: point.label,
                    from: point.from,
                    to: point.to,
                    currentOrders: point.orders,
                    previousOrders: prior?.orders ?? 0,
                    currentAmount: point.amount,
                    previousAmount: prior?.amount ?? 0,
                };
            }),
        };
    }
    async getAgentTeamRank(organizationId, userId, from, to, websiteStoreIds) {
        this.scopedWhere(organizationId, from, to, websiteStoreIds);
        const start = new Date(`${from}T00:00:00+06:00`);
        const end = new Date(`${to}T23:59:59.999+06:00`);
        const storeIds = websiteStoreIds
            .map((id) => id.trim())
            .filter(Boolean)
            .slice(0, 50);
        const me = await this.prisma.user.findFirst({
            where: { id: userId, organizationId },
            select: {
                id: true,
                name: true,
                teamId: true,
                team: { select: { id: true, name: true, leaderUserId: true } },
                ledTeams: { select: { id: true, name: true, leaderUserId: true } },
            },
        });
        const team = me?.team ?? me?.ledTeams[0] ?? null;
        if (!team) {
            const mine = await this.prisma.order.aggregate({
                where: {
                    organizationId,
                    deletedAt: null,
                    createdAt: { gte: start, lte: end },
                    status: { not: types_1.INCOMPLETE_ORDER_STATUS },
                    assignedUserId: userId,
                    ...(storeIds.length ? { websiteStoreId: { in: storeIds } } : {}),
                },
                _count: { _all: true },
                _sum: { amount: true },
            });
            const orders = mine._count._all;
            return {
                teamName: null,
                teamSize: 1,
                myRank: 1,
                teamAveragePayable: orders,
                rows: [
                    {
                        id: userId,
                        rank: 1,
                        name: me?.name?.trim() || 'You',
                        actionValue: orders,
                        payableValue: orders,
                        incentiveBdt: 0,
                        matchedSlabLabel: null,
                        isMe: true,
                    },
                ],
            };
        }
        const members = await this.prisma.user.findMany({
            where: {
                organizationId,
                status: { not: 'suspended' },
                OR: [{ teamId: team.id }, { id: team.leaderUserId }],
            },
            select: { id: true, name: true },
        });
        const memberIds = [...new Set(members.map((row) => row.id))];
        const grouped = await this.prisma.order.groupBy({
            by: ['assignedUserId'],
            where: {
                organizationId,
                deletedAt: null,
                createdAt: { gte: start, lte: end },
                status: { not: types_1.INCOMPLETE_ORDER_STATUS },
                assignedUserId: { in: memberIds },
                ...(storeIds.length ? { websiteStoreId: { in: storeIds } } : {}),
            },
            _count: { _all: true },
            _sum: { amount: true },
        });
        const byUser = new Map(grouped.map((row) => [
            row.assignedUserId ?? '',
            {
                orders: row._count._all,
                amount: Math.round(Number(row._sum.amount ?? 0)),
            },
        ]));
        const ranked = members
            .map((member) => {
            const stats = byUser.get(member.id);
            const orders = stats?.orders ?? 0;
            return {
                id: member.id,
                name: member.name.trim() || 'Agent',
                actionValue: orders,
                payableValue: orders,
                incentiveBdt: 0,
                matchedSlabLabel: null,
                isMe: member.id === userId,
                /** Sort helpers only — stripped below. */
                _amount: stats?.amount ?? 0,
            };
        })
            .sort((a, b) => b.payableValue - a.payableValue ||
            b._amount - a._amount ||
            a.name.localeCompare(b.name))
            .map(({ _amount: _ignored, ...row }, index) => ({
            ...row,
            rank: index + 1,
        }));
        const mine = ranked.find((row) => row.isMe);
        const totalPayable = ranked.reduce((sum, row) => sum + row.payableValue, 0);
        return {
            teamName: team.name,
            teamSize: ranked.length,
            myRank: mine?.rank ?? null,
            teamAveragePayable: ranked.length > 0
                ? Math.round((totalPayable / ranked.length) * 10) / 10
                : 0,
            rows: ranked,
        };
    }
    async agentDayStats(organizationId, userId, day, websiteStoreIds, opts) {
        const where = this.scopedWhere(organizationId, day, day, websiteStoreIds, { visibleToUserId: userId, allowedStatuses: opts.allowedStatuses });
        const [totals, hold, followups] = await Promise.all([
            this.prisma.order.aggregate({
                where,
                _count: { _all: true },
                _sum: { amount: true },
            }),
            this.prisma.order.count({
                where: { ...where, status: { in: [...HOLD_SLUGS] } },
            }),
            this.getFollowupsDue(organizationId, websiteStoreIds, {
                visibleToUserId: userId,
                allowedStatuses: opts.allowedStatuses,
                asOf: day,
            }),
        ]);
        return {
            orders: totals._count._all,
            amount: Math.round(Number(totals._sum.amount ?? 0)),
            hold,
            followups: followups.count,
        };
    }
};
exports.OrderStatusChartService = OrderStatusChartService;
exports.OrderStatusChartService = OrderStatusChartService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        org_order_statuses_service_1.OrgOrderStatusesService])
], OrderStatusChartService);
function deltaVs(current, previous) {
    if (previous === 0) {
        if (current === 0)
            return { changePercent: 0, trend: 'neutral' };
        return { changePercent: 100, trend: 'up' };
    }
    const changePercent = Math.round(((current - previous) / previous) * 1000) / 10;
    return {
        changePercent,
        trend: changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'neutral',
    };
}
function metricVs(id, label, value, previous) {
    const vs = deltaVs(value, previous);
    return { id, label, value, previous, ...vs };
}
function courierSubmitFailedWhere() {
    return {
        courierConsignmentId: null,
        OR: [
            { courierSubmitFailedAt: { not: null } },
            {
                AND: [
                    { courierSubmitError: { not: null } },
                    { NOT: { courierSubmitError: '' } },
                ],
            },
        ],
    };
}
function emptyAging() {
    return {
        open: 0,
        stuck: 0,
        buckets: [
            { slug: 'fresh', label: 'Under 24h', hoursMin: 0, hoursMax: 24, count: 0 },
            { slug: 'd1', label: '1–2 days', hoursMin: 24, hoursMax: 48, count: 0 },
            { slug: 'd2', label: '2–3 days', hoursMin: 48, hoursMax: 72, count: 0 },
            { slug: 'd3', label: '3+ days', hoursMin: 72, hoursMax: null, count: 0 },
        ],
        rows: [],
    };
}
function agingBucket(idleHours) {
    if (idleHours < 24)
        return 'fresh';
    if (idleHours < 48)
        return 'd1';
    if (idleHours < 72)
        return 'd2';
    return 'd3';
}
function utcMidnightForIsoDate(iso) {
    const [year, month, day] = iso.split('-').map((part) => Number.parseInt(part, 10));
    return new Date(Date.UTC(year, month - 1, day));
}
function dhakaTodayUtcMidnight() {
    return utcMidnightForIsoDate(dhakaIsoDate(new Date()));
}
function chartFromRows(rows) {
    return {
        total: rows.reduce((sum, row) => sum + row.count, 0),
        amount: rows.reduce((sum, row) => sum + row.amount, 0),
        rows,
    };
}
function isSuccessStatus(status, isTerminal) {
    const key = status.toLowerCase();
    if (outcomeBucket(key) !== 'other')
        return false;
    return isTerminal || /(deliver|complete)/.test(key);
}
function outcomeBucket(status) {
    const key = status.toLowerCase();
    if (key.includes('cancel'))
        return 'cancelled';
    if (/(return|rts|refund)/.test(key))
        return 'returned';
    return 'other';
}
function sharePercent(part, whole) {
    if (!whole)
        return 0;
    return Math.round((part / whole) * 1000) / 10;
}
const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];
function dhakaIsoDate(date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(date);
}
function dhakaHour(date) {
    const hour = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        hourCycle: 'h23',
    })
        .formatToParts(date)
        .find((part) => part.type === 'hour')?.value;
    const value = Number(hour);
    return value === 24 ? 0 : value;
}
function hoursInClock(timeFrom, timeTo) {
    const start = Number(timeFrom.slice(0, 2));
    const end = Number(timeTo.slice(0, 2));
    const hours = [];
    for (let hour = start; hour <= end; hour += 1)
        hours.push(hour);
    return hours.length ? hours : [start];
}
function formatHourLabel(hour) {
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12} ${hour < 12 ? 'AM' : 'PM'}`;
}
function listIsoDays(from, to) {
    const days = [];
    let cursor = from;
    while (cursor <= to) {
        days.push(cursor);
        cursor = addIsoDays(cursor, 1);
    }
    return days;
}
function addIsoDays(iso, days) {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
function mondayOf(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const offset = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - offset);
    return date.toISOString().slice(0, 10);
}
function weekStartsInRange(from, to) {
    const starts = [];
    let cursor = mondayOf(from);
    while (cursor <= to) {
        starts.push(cursor);
        cursor = addIsoDays(cursor, 7);
    }
    return starts;
}
function minIso(a, b) {
    return a < b ? a : b;
}
function formatDayLabel(iso) {
    const [, month, day] = iso.split('-');
    return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}
