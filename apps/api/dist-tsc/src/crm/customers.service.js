"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomersService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const customer_list_query_util_1 = require("./customer-list-query.util");
const customer_activity_util_1 = require("./customer-activity.util");
const courier_phone_history_service_1 = require("./courier-phone-history.service");
const address_location_1 = require("./address-location");
const phone_util_1 = require("./phone.util");
const customer_access_acl_1 = require("../common/customer-access-acl");
const zoned_date_range_1 = require("../common/zoned-date-range");
function normalizeCustomerTags(tags) {
    const out = [];
    for (const raw of tags ?? []) {
        const tag = raw.trim().replace(/\s+/g, ' ');
        if (!tag)
            continue;
        out.push(tag.slice(0, 40));
        if (out.length >= 20)
            break;
    }
    return out;
}
function tagCounts(tags) {
    const counts = new Map();
    for (const tag of tags) {
        const key = tag.toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}
function tagsChanged(prev, next) {
    const prevCounts = tagCounts(prev);
    const nextCounts = tagCounts(next);
    if (prevCounts.size !== nextCounts.size)
        return true;
    for (const [key, count] of nextCounts) {
        if (prevCounts.get(key) !== count)
            return true;
    }
    return false;
}
const DELIVERED_STATUSES = new Set([
    'delivered',
    'completed',
    'partial_delivered',
]);
const FAILED_STATUSES = new Set([
    'failed',
    'returned',
    'pending_return',
    'cancelled',
]);
const DEFAULT_CUSTOMER_STATUSES = [
    { slug: 'none', label: 'No status', isSystem: true, sortOrder: 0 },
];
/** COO PDF default purchase buckets — exact Nx + Loyal (gt max exact). */
const DEFAULT_PURCHASE_SEGMENTS = [
    { slug: '1x', label: '1x Buyers', op: 'eq', threshold: 1, sortOrder: 10 },
    { slug: '2x', label: '2x Buyers', op: 'eq', threshold: 2, sortOrder: 20 },
    { slug: '3x', label: '3x Buyers', op: 'eq', threshold: 3, sortOrder: 30 },
    { slug: '4x', label: '4x Buyers', op: 'eq', threshold: 4, sortOrder: 40 },
    { slug: 'loyal', label: 'Loyal Customers', op: 'gt', threshold: 4, sortOrder: 50 },
];
function compareInt(op, value) {
    if (value === undefined || Number.isNaN(value))
        return undefined;
    const operator = op ?? 'gte';
    if (operator === 'eq')
        return value;
    if (operator === 'gt')
        return { gt: value };
    if (operator === 'lt')
        return { lt: value };
    if (operator === 'lte')
        return { lte: value };
    return { gte: value };
}
function parseDayStart(value) {
    if (!value?.trim())
        return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        return undefined;
    d.setHours(0, 0, 0, 0);
    return d;
}
function parseDayEnd(value) {
    if (!value?.trim())
        return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        return undefined;
    d.setHours(23, 59, 59, 999);
    return d;
}
let CustomersService = class CustomersService {
    constructor(prisma, courierPhoneHistory) {
        this.prisma = prisma;
        this.courierPhoneHistory = courierPhoneHistory;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    /**
     * Upsert buyer by phone and refresh order-derived stats.
     * Industry practice for BD COD: phone is the primary identity key.
     */
    async ensureFromOrder(organizationId, input, tx) {
        const db = tx ?? this.prisma;
        // Order history scan is slow. Keep it out of the caller's interactive
        // transaction so a repeat buyer does not hit Prisma's 5s timeout.
        const refreshNow = !tx;
        const phoneNormalized = (0, phone_util_1.normalizeBdPhone)(input.phone);
        if (!phoneNormalized || phoneNormalized.length < 10) {
            throw new common_1.BadRequestException('A valid customer phone is required');
        }
        const name = input.name.trim();
        if (!name)
            throw new common_1.BadRequestException('Customer name is required');
        const existing = await db.customer.findUnique({
            where: {
                organizationId_phoneNormalized: { organizationId, phoneNormalized },
            },
        });
        if (!existing) {
            const customerNumber = await this.nextCustomerNumber(organizationId, db);
            const created = await db.customer.create({
                data: {
                    organizationId,
                    customerNumber,
                    phoneNormalized,
                    phone: input.phone.trim(),
                    name,
                    email: input.email?.trim() || null,
                    altMobile: input.altMobile?.trim() || null,
                    district: input.district?.trim() || null,
                    area: input.area?.trim() || null,
                    address: input.address?.trim() || null,
                    source: input.source?.trim() || null,
                    assignedAgentName: input.assignedAgentName?.trim() || null,
                    notes: input.notes?.trim() || null,
                    status: 'none',
                },
            });
            if (!refreshNow)
                return created;
            return this.refreshStats(organizationId, created.id, db);
        }
        await db.customer.update({
            where: { id: existing.id },
            data: {
                name,
                phone: input.phone.trim(),
                ...(input.email !== undefined
                    ? { email: input.email?.trim() || null }
                    : {}),
                ...(input.altMobile !== undefined
                    ? { altMobile: input.altMobile?.trim() || null }
                    : {}),
                ...(input.district !== undefined
                    ? { district: input.district?.trim() || null }
                    : {}),
                ...(input.area !== undefined ? { area: input.area?.trim() || null } : {}),
                ...(input.address !== undefined
                    ? { address: input.address?.trim() || null }
                    : {}),
                ...(input.assignedAgentName
                    ? { assignedAgentName: input.assignedAgentName.trim() }
                    : {}),
                ...(input.notes?.trim() && !existing.notes
                    ? { notes: input.notes.trim() }
                    : {}),
            },
        });
        if (!refreshNow)
            return existing;
        return this.refreshStats(organizationId, existing.id, db);
    }
    async refreshStats(organizationId, customerId, tx) {
        const db = tx ?? this.prisma;
        const orders = await db.order.findMany({
            where: {
                organizationId,
                deletedAt: null,
                OR: [
                    { customerId },
                    {
                        customer: { is: null },
                        customerPhone: {
                            in: await this.phoneVariantsForCustomer(organizationId, customerId, db),
                        },
                    },
                ],
            },
            select: {
                id: true,
                status: true,
                amount: true,
                orderDate: true,
                createdAt: true,
                customerId: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        // Link any unlinked orders that matched by phone
        const unlinkIds = orders.filter((o) => !o.customerId).map((o) => o.id);
        if (unlinkIds.length) {
            await db.order.updateMany({
                where: { id: { in: unlinkIds }, organizationId },
                data: { customerId },
            });
        }
        const linked = await db.order.findMany({
            where: { organizationId, customerId, deletedAt: null, status: { not: 'incomplete' } },
            select: {
                status: true,
                amount: true,
                orderDate: true,
                createdAt: true,
                lineItems: {
                    select: { productName: true, quantity: true },
                    take: 3,
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const orderCount = linked.length;
        const deliveredCount = linked.filter((o) => DELIVERED_STATUSES.has(o.status)).length;
        const failedCount = linked.filter((o) => FAILED_STATUSES.has(o.status)).length;
        const totalSpent = linked
            .filter((o) => DELIVERED_STATUSES.has(o.status) || o.status === 'partial_delivered')
            .reduce((sum, o) => sum + (o.amount || 0), 0);
        const dates = linked.map((o) => o.orderDate ?? o.createdAt).sort((a, b) => a.getTime() - b.getTime());
        return db.customer.update({
            where: { id: customerId },
            data: {
                orderCount,
                deliveredCount,
                failedCount,
                totalSpent,
                firstOrderAt: dates[0] ?? null,
                lastOrderAt: dates[dates.length - 1] ?? null,
                // status is admin-managed — do not auto-overwrite
            },
        });
    }
    async backfillFromOrders(organizationId) {
        const phones = await this.prisma.order.findMany({
            where: { organizationId, deletedAt: null },
            select: {
                customerPhone: true,
                customerName: true,
                customerEmail: true,
                altMobile: true,
                district: true,
                shippingArea: true,
                shippingAddress: true,
                source: true,
                assignedAgentName: true,
                customerId: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 5000,
        });
        const byPhone = new Map();
        for (const row of phones) {
            const key = (0, phone_util_1.normalizeBdPhone)(row.customerPhone);
            if (!key || byPhone.has(key))
                continue;
            byPhone.set(key, row);
        }
        let created = 0;
        let linked = 0;
        for (const row of byPhone.values()) {
            const customer = await this.ensureFromOrder(organizationId, {
                name: row.customerName,
                phone: row.customerPhone,
                email: row.customerEmail,
                altMobile: row.altMobile,
                district: row.district,
                area: row.shippingArea,
                address: row.shippingAddress,
                source: row.source,
                assignedAgentName: row.assignedAgentName,
            });
            if (!row.customerId)
                created += 1;
            const result = await this.prisma.order.updateMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    customerId: null,
                    customerPhone: row.customerPhone,
                },
                data: { customerId: customer.id },
            });
            linked += result.count;
        }
        return { created, linked };
    }
    async list(organizationId, query, scope) {
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 20));
        const existingCount = await this.prisma.customer.count({ where: { organizationId } });
        if (existingCount === 0) {
            const orderCount = await this.prisma.order.count({
                where: { organizationId, deletedAt: null },
            });
            if (orderCount > 0) {
                await this.backfillFromOrders(organizationId);
            }
        }
        await this.ensureDefaultStatuses(organizationId);
        await this.ensureDefaultPurchaseSegments(organizationId);
        const where = await this.buildListWhere(organizationId, query, scope);
        const part = query.part;
        const statusRows = await this.prisma.orgCustomerStatus.findMany({
            where: { organizationId, deletedAt: null, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        const purchaseRows = await this.prisma.orgCustomerPurchaseSegment.findMany({
            where: { organizationId, deletedAt: null, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        const tagRows = await this.prisma.orderFormOption.findMany({
            where: { organizationId, kind: 'customer_tag', isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        const statusLabelBySlug = new Map(statusRows.map((s) => [s.slug, s.label]));
        const chipWhere = await this.buildListWhere(organizationId, { ...query, segment: undefined, status: undefined }, scope);
        const tagChipWhere = await this.buildListWhere(organizationId, { ...query, segment: undefined, status: undefined, customerTag: undefined }, scope);
        const [total, rows, summaryCounts] = await Promise.all([
            this.prisma.customer.count({ where }),
            part === 'summary'
                ? Promise.resolve([])
                : this.prisma.customer.findMany({
                    where,
                    orderBy: [{ lastOrderAt: 'desc' }, { createdAt: 'desc' }],
                    skip: (page - 1) * pageSize,
                    take: pageSize,
                }),
            part === 'rows'
                ? Promise.resolve(null)
                : this.countListSummary(organizationId, where, chipWhere, purchaseRows, tagChipWhere, tagRows),
        ]);
        const phones = rows.map((r) => r.phone);
        const networkByPhone = await this.courierPhoneHistory.loadCachedStatsByPhones(organizationId, phones);
        // Cache-only on list — no background BD Courier warm (protects API quota).
        const items = await Promise.all(rows.map((row) => this.toListItem(row, statusLabelBySlug, networkByPhone.get(row.phone))));
        const counts = summaryCounts ?? emptyCustomerListCounts();
        return {
            items,
            total,
            page,
            pageSize,
            summary: {
                count: total,
                totalSpent: counts.totalSpent,
                avgCourierRate: counts.avgCourierRate,
                withFollowUpCount: counts.withFollowUpCount,
            },
            segments: [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'new', label: 'New', count: counts.newCount },
                { id: 'repeat', label: 'Repeat', count: counts.repeatCount },
                { id: 'follow_up', label: 'Follow-up', count: counts.followUpCount },
                { id: 'high_risk', label: 'At risk', count: counts.highRiskCount },
            ],
            statuses: statusRows.map((s) => ({
                id: s.slug,
                label: s.label,
                count: counts.statusCounts.get(s.slug) ?? 0,
            })),
            purchaseSegments: [
                {
                    id: 'never_delivered',
                    label: 'Never delivered',
                    count: counts.neverDelivered,
                },
                ...purchaseRows
                    .filter((segment) => segment.displayMode === 'nested_tab' ||
                    segment.displayMode === 'sidebar_and_tab')
                    .map((segment) => ({
                    id: segment.slug,
                    label: segment.label,
                    count: counts.purchaseCounts.get(segment.slug) ?? 0,
                })),
            ],
            tags: counts.tagCounts,
        };
    }
    /**
     * Chip and money totals as database counts. Does not load every customer row.
     * Search and date filters apply. The active segment/status chip is left out
     * so the other chips still show their own sizes.
     */
    async countListSummary(organizationId, viewWhere, chipWhere, purchaseRows, tagChipWhere, tagRows) {
        const visiblePurchases = purchaseRows.filter((segment) => segment.displayMode === 'nested_tab' ||
            segment.displayMode === 'sidebar_and_tab');
        const purchaseFilters = visiblePurchases.map((segment) => {
            const field = segment.metric === 'orderCount' ? 'orderCount' : 'deliveredCount';
            const filter = compareInt(segment.op, segment.threshold);
            return filter === undefined ? null : { [field]: filter };
        });
        const [money, statusGroups, all, newCount, repeatCount, followUpCount, highRiskCount, neverDelivered, ...purchaseTotals] = await Promise.all([
            this.prisma.customer.aggregate({
                where: viewWhere,
                _sum: { totalSpent: true, deliveredCount: true, failedCount: true },
            }),
            this.prisma.customer.groupBy({
                by: ['status'],
                where: chipWhere,
                _count: { _all: true },
            }),
            this.prisma.customer.count({ where: chipWhere }),
            this.prisma.customer.count({
                where: { AND: [chipWhere, { orderCount: { lt: 2 } }] },
            }),
            this.prisma.customer.count({
                where: { AND: [chipWhere, { orderCount: { gte: 2 } }] },
            }),
            this.prisma.customer.count({
                where: { AND: [chipWhere, { hasFollowUp: true }] },
            }),
            this.prisma.customer.count({
                where: {
                    AND: [chipWhere, { failedCount: { gte: 2 }, orderCount: { gte: 2 } }],
                },
            }),
            this.prisma.customer.count({
                where: {
                    AND: [chipWhere, { orderCount: { gte: 1 }, deliveredCount: 0 }],
                },
            }),
            ...purchaseFilters.map((filter) => filter
                ? this.prisma.customer.count({ where: { AND: [chipWhere, filter] } })
                : Promise.resolve(0)),
        ]);
        const delivered = money._sum.deliveredCount ?? 0;
        const failed = money._sum.failedCount ?? 0;
        const attempts = delivered + failed;
        const statusCounts = new Map();
        for (const row of statusGroups) {
            statusCounts.set(row.status, row._count._all);
        }
        const purchaseCounts = new Map();
        visiblePurchases.forEach((segment, index) => {
            purchaseCounts.set(segment.slug, purchaseTotals[index] ?? 0);
        });
        const tagLabels = [];
        const seenTags = new Set();
        const addTagLabel = (raw) => {
            const label = raw.trim();
            if (!label)
                return;
            const key = label.toLowerCase();
            if (seenTags.has(key))
                return;
            seenTags.add(key);
            tagLabels.push(label);
        };
        for (const row of tagRows)
            addTagLabel(row.label);
        const usedTags = await this.prisma.$queryRaw `
      SELECT DISTINCT unnest(tags) AS tag
      FROM "Customer"
      WHERE "organizationId" = ${organizationId}
        AND cardinality(tags) > 0
      ORDER BY tag
      LIMIT 100
    `;
        for (const row of usedTags)
            addTagLabel(row.tag);
        const tagTotals = await Promise.all(tagLabels.map((label) => this.prisma.customer.count({
            where: { AND: [tagChipWhere, { tags: { has: label } }] },
        })));
        const tagCounts = tagLabels.map((label, index) => ({
            id: label,
            label,
            count: tagTotals[index] ?? 0,
        }));
        return {
            totalSpent: money._sum.totalSpent ?? 0,
            avgCourierRate: attempts > 0 ? Math.round((delivered / attempts) * 1000) / 10 : 0,
            withFollowUpCount: followUpCount,
            all,
            newCount,
            repeatCount,
            followUpCount,
            highRiskCount,
            neverDelivered,
            statusCounts,
            purchaseCounts,
            tagCounts,
        };
    }
    /**
     * Per-assignee breakdown of the customers the list filters select.
     * Date filters on the query (created / order date) apply the same way as the list.
     */
    async agentSummary(organizationId, query, scope) {
        await this.ensureDefaultStatuses(organizationId);
        const where = await this.buildListWhere(organizationId, query, scope);
        const [customers, statusRows, tagRows] = await Promise.all([
            this.prisma.customer.findMany({
                where,
                select: { assignedAgentName: true, status: true, tags: true },
            }),
            this.prisma.orgCustomerStatus.findMany({
                where: { organizationId, deletedAt: null, isActive: true },
                orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
            }),
            this.prisma.orderFormOption.findMany({
                where: { organizationId, kind: 'customer_tag', isActive: true },
                orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
            }),
        ]);
        const rows = new Map();
        const rowFor = (key) => {
            let row = rows.get(key);
            if (!row) {
                row = emptyCustomerAgentSummaryRow(key || null);
                rows.set(key, row);
            }
            return row;
        };
        const canonicalTag = new Map();
        for (const option of tagRows) {
            const label = option.label.trim();
            if (label)
                canonicalTag.set(label.toLowerCase(), label);
        }
        for (const customer of customers) {
            const row = rowFor(customer.assignedAgentName?.trim() || '');
            row.customers += 1;
            const status = customer.status?.trim() || 'none';
            row.byStatus[status] = (row.byStatus[status] ?? 0) + 1;
            const seen = new Set();
            for (const raw of customer.tags ?? []) {
                const trimmed = raw.trim();
                if (!trimmed)
                    continue;
                const key = trimmed.toLowerCase();
                if (seen.has(key))
                    continue;
                seen.add(key);
                const tag = canonicalTag.get(key) ?? trimmed;
                row.byTag[tag] = (row.byTag[tag] ?? 0) + 1;
            }
        }
        const sortedRows = [...rows.values()].sort((a, b) => {
            if (!a.agentName !== !b.agentName)
                return a.agentName ? -1 : 1;
            return (b.customers - a.customers ||
                (a.agentName ?? '').localeCompare(b.agentName ?? ''));
        });
        const totals = emptyCustomerAgentSummaryRow(null);
        for (const row of sortedRows)
            mergeCustomerAgentSummaryRow(totals, row);
        const knownStatuses = new Set(statusRows.map((s) => s.slug));
        const statuses = [
            ...statusRows
                .filter((s) => totals.byStatus[s.slug])
                .map((s) => ({ slug: s.slug, label: s.label })),
            ...Object.keys(totals.byStatus)
                .filter((slug) => !knownStatuses.has(slug))
                .map((slug) => ({ slug, label: slug })),
        ];
        const tagLabels = [];
        const seenTags = new Set();
        const addTag = (raw) => {
            const label = raw.trim();
            if (!label)
                return;
            const key = label.toLowerCase();
            if (seenTags.has(key))
                return;
            seenTags.add(key);
            tagLabels.push(label);
        };
        for (const row of tagRows)
            addTag(row.label);
        for (const tag of Object.keys(totals.byTag))
            addTag(tag);
        const tags = tagLabels
            .filter((label) => Object.keys(totals.byTag).some((tag) => tag.toLowerCase() === label.toLowerCase()))
            .map((label) => ({ id: label, label }));
        return {
            scope: scope?.assignedOnly ? 'self' : 'team',
            statuses,
            tags,
            rows: sortedRows,
            totals,
        };
    }
    async exportCsv(organizationId, query, scope) {
        await this.ensureDefaultStatuses(organizationId);
        const where = await this.buildListWhere(organizationId, {
            ...query,
            page: 1,
            pageSize: 5000,
        }, scope);
        const statusRows = await this.prisma.orgCustomerStatus.findMany({
            where: { organizationId, deletedAt: null },
        });
        const statusLabelBySlug = new Map(statusRows.map((s) => [s.slug, s.label]));
        const rows = await this.prisma.customer.findMany({
            where,
            orderBy: [{ lastOrderAt: 'desc' }, { createdAt: 'desc' }],
            take: 5000,
        });
        const header = [
            'Customer ID',
            'Name',
            'Phone',
            'Orders',
            'Delivered',
            'Courier %',
            'Status',
            'District',
            'Employee',
            'Follow-up',
            'Last order',
        ].join(',');
        const lines = rows.map((row) => {
            const score = this.courierScore(row);
            return [
                row.customerNumber,
                `"${row.name.replace(/"/g, '""')}"`,
                row.phone,
                row.orderCount,
                row.deliveredCount,
                score.rate,
                `"${(statusLabelBySlug.get(row.status) ?? row.status).replace(/"/g, '""')}"`,
                `"${(row.district ?? '').replace(/"/g, '""')}"`,
                `"${(row.assignedAgentName ?? '').replace(/"/g, '""')}"`,
                row.hasFollowUp ? 'yes' : 'no',
                row.lastOrderAt?.toISOString() ?? '',
            ].join(',');
        });
        return [header, ...lines].join('\n');
    }
    async listStatuses(organizationId) {
        await this.ensureDefaultStatuses(organizationId);
        const rows = await this.prisma.orgCustomerStatus.findMany({
            where: { organizationId, deletedAt: null },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        return rows.map((row) => this.toStatus(row));
    }
    async upsertStatus(organizationId, input) {
        await this.ensureDefaultStatuses(organizationId);
        const label = input.label.trim();
        if (!label)
            throw new common_1.BadRequestException('Label is required');
        const slug = (input.slug?.trim() || label)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '');
        if (!slug)
            throw new common_1.BadRequestException('Slug is required');
        if (input.id) {
            const existing = await this.prisma.orgCustomerStatus.findFirst({
                where: { id: input.id, organizationId, deletedAt: null },
            });
            if (!existing)
                throw new common_1.NotFoundException('Status not found');
            if (existing.isSystem && slug !== existing.slug) {
                throw new common_1.BadRequestException('System status slugs cannot be changed');
            }
            const updated = await this.prisma.orgCustomerStatus.update({
                where: { id: existing.id },
                data: {
                    label,
                    slug,
                    color: input.color?.trim() || null,
                    sortOrder: input.sortOrder ?? existing.sortOrder,
                    isActive: input.isActive ?? existing.isActive,
                },
            });
            return this.toStatus(updated);
        }
        const created = await this.prisma.orgCustomerStatus.create({
            data: {
                organizationId,
                slug,
                label,
                color: input.color?.trim() || null,
                sortOrder: input.sortOrder ?? 0,
                isActive: input.isActive ?? true,
                isSystem: false,
            },
        });
        return this.toStatus(created);
    }
    async setStatusActive(organizationId, id, isActive) {
        const existing = await this.prisma.orgCustomerStatus.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Status not found');
        const updated = await this.prisma.orgCustomerStatus.update({
            where: { id },
            data: { isActive },
        });
        return this.toStatus(updated);
    }
    async deleteStatus(organizationId, id) {
        const existing = await this.prisma.orgCustomerStatus.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Status not found');
        if (existing.isSystem) {
            throw new common_1.BadRequestException('System statuses cannot be deleted');
        }
        await this.prisma.orgCustomerStatus.update({
            where: { id },
            data: { deletedAt: new Date(), isActive: false },
        });
    }
    async listPurchaseSegments(organizationId) {
        await this.ensureDefaultPurchaseSegments(organizationId);
        const rows = await this.prisma.orgCustomerPurchaseSegment.findMany({
            where: { organizationId, deletedAt: null },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        return rows.map((row) => this.toPurchaseSegment(row));
    }
    async upsertPurchaseSegment(organizationId, input) {
        await this.ensureDefaultPurchaseSegments(organizationId);
        const label = input.label.trim();
        if (!label)
            throw new common_1.BadRequestException('Label is required');
        const threshold = input.threshold;
        if (threshold == null || threshold < 0 || !Number.isFinite(threshold)) {
            throw new common_1.BadRequestException('Threshold must be a non-negative number');
        }
        const op = input.op ?? 'eq';
        const metric = input.metric ?? 'deliveredCount';
        const displayMode = input.displayMode ?? 'sidebar_and_tab';
        const showInNav = input.showInNav ??
            (displayMode === 'sidebar' || displayMode === 'sidebar_and_tab');
        const slug = (input.slug?.trim() || label)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '');
        if (!slug)
            throw new common_1.BadRequestException('Slug is required');
        if (['all', 'new', 'repeat', 'follow_up', 'high_risk', 'premium'].includes(slug)) {
            throw new common_1.BadRequestException('Reserved segment slug');
        }
        if (input.id) {
            const existing = await this.prisma.orgCustomerPurchaseSegment.findFirst({
                where: { id: input.id, organizationId, deletedAt: null },
            });
            if (!existing)
                throw new common_1.NotFoundException('Purchase segment not found');
            if (existing.isSystem && slug !== existing.slug) {
                throw new common_1.BadRequestException('System segment slugs cannot be changed');
            }
            const nextMode = input.displayMode ?? existing.displayMode ?? displayMode;
            const nextShowInNav = input.showInNav ??
                (nextMode === 'sidebar' || nextMode === 'sidebar_and_tab');
            const updated = await this.prisma.orgCustomerPurchaseSegment.update({
                where: { id: existing.id },
                data: {
                    label,
                    slug,
                    op,
                    threshold,
                    metric,
                    displayMode: nextMode,
                    sortOrder: input.sortOrder ?? existing.sortOrder,
                    showInNav: nextShowInNav,
                    isActive: input.isActive ?? existing.isActive,
                },
            });
            return this.toPurchaseSegment(updated);
        }
        const created = await this.prisma.orgCustomerPurchaseSegment.create({
            data: {
                organizationId,
                slug,
                label,
                op,
                threshold,
                metric,
                displayMode,
                sortOrder: input.sortOrder ?? 100,
                showInNav,
                isActive: input.isActive ?? true,
                isSystem: false,
            },
        });
        return this.toPurchaseSegment(created);
    }
    async setPurchaseSegmentActive(organizationId, id, isActive) {
        const existing = await this.prisma.orgCustomerPurchaseSegment.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Purchase segment not found');
        const updated = await this.prisma.orgCustomerPurchaseSegment.update({
            where: { id },
            data: { isActive },
        });
        return this.toPurchaseSegment(updated);
    }
    async deletePurchaseSegment(organizationId, id) {
        const existing = await this.prisma.orgCustomerPurchaseSegment.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Purchase segment not found');
        if (existing.isSystem) {
            throw new common_1.BadRequestException('System purchase segments cannot be deleted');
        }
        await this.prisma.orgCustomerPurchaseSegment.update({
            where: { id },
            data: { deletedAt: new Date(), isActive: false },
        });
    }
    async ensureDefaultStatuses(organizationId) {
        const count = await this.prisma.orgCustomerStatus.count({
            where: { organizationId, deletedAt: null },
        });
        if (count > 0)
            return;
        await this.prisma.orgCustomerStatus.createMany({
            data: DEFAULT_CUSTOMER_STATUSES.map((s) => ({
                organizationId,
                slug: s.slug,
                label: s.label,
                sortOrder: s.sortOrder,
                isSystem: s.isSystem ?? false,
                isActive: true,
            })),
            skipDuplicates: true,
        });
    }
    async ensureDefaultPurchaseSegments(organizationId) {
        const count = await this.prisma.orgCustomerPurchaseSegment.count({
            where: { organizationId, deletedAt: null },
        });
        if (count > 0) {
            // Backfill any missing system defaults without touching custom rows.
            const existing = await this.prisma.orgCustomerPurchaseSegment.findMany({
                where: { organizationId },
                select: { slug: true },
            });
            const known = new Set(existing.map((row) => row.slug));
            const missing = DEFAULT_PURCHASE_SEGMENTS.filter((s) => !known.has(s.slug));
            if (missing.length) {
                await this.prisma.orgCustomerPurchaseSegment.createMany({
                    data: missing.map((s) => ({
                        organizationId,
                        slug: s.slug,
                        label: s.label,
                        op: s.op,
                        threshold: s.threshold,
                        metric: 'deliveredCount',
                        displayMode: 'sidebar_and_tab',
                        sortOrder: s.sortOrder,
                        showInNav: true,
                        isSystem: true,
                        isActive: true,
                    })),
                    skipDuplicates: true,
                });
            }
            return;
        }
        await this.prisma.orgCustomerPurchaseSegment.createMany({
            data: DEFAULT_PURCHASE_SEGMENTS.map((s) => ({
                organizationId,
                slug: s.slug,
                label: s.label,
                op: s.op,
                threshold: s.threshold,
                metric: 'deliveredCount',
                displayMode: 'sidebar_and_tab',
                sortOrder: s.sortOrder,
                showInNav: true,
                isSystem: true,
                isActive: true,
            })),
            skipDuplicates: true,
        });
    }
    toPurchaseSegment(row) {
        const displayMode = row.displayMode === 'sidebar' ||
            row.displayMode === 'nested_tab' ||
            row.displayMode === 'filter_only' ||
            row.displayMode === 'sidebar_and_tab'
            ? row.displayMode
            : 'sidebar_and_tab';
        return {
            id: row.id,
            organizationId: row.organizationId,
            slug: row.slug,
            label: row.label,
            op: row.op,
            threshold: row.threshold,
            metric: row.metric === 'orderCount' ? 'orderCount' : 'deliveredCount',
            displayMode,
            sortOrder: row.sortOrder,
            showInNav: displayMode === 'sidebar' || displayMode === 'sidebar_and_tab'
                ? true
                : row.showInNav,
            isActive: row.isActive,
            isSystem: row.isSystem,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async buildListWhere(organizationId, query, scope) {
        const search = query.search?.trim();
        const createdFrom = parseDayStart(query.createdFrom);
        const createdTo = parseDayEnd(query.createdTo);
        const orderDateRange = (0, zoned_date_range_1.resolveZonedDateFilter)({
            dateFrom: query.orderDateFrom,
            dateTo: query.orderDateTo,
        });
        const lastOrderFrom = parseDayStart(query.lastOrderFrom);
        const lastOrderTo = parseDayEnd(query.lastOrderTo);
        const noOrderFrom = parseDayStart(query.noOrderFrom);
        const noOrderTo = parseDayEnd(query.noOrderTo);
        const followupFrom = parseDayStart(query.followupFrom);
        const followupTo = parseDayEnd(query.followupTo);
        const deliveredFrom = parseDayStart(query.deliveredFrom);
        const deliveredTo = parseDayEnd(query.deliveredTo);
        const orderCountFilter = compareInt(query.orderCountOp, query.orderCount);
        const deliveredFilter = compareInt(query.deliveredCountOp, query.deliveredCount);
        const product = query.product?.trim();
        const employee = query.employee?.trim();
        const customerTag = query.customerTag?.trim();
        const courierScoreMin = query.courierScoreMin;
        const orderStatuses = (0, customer_list_query_util_1.splitCsv)(query.orderStatuses);
        const orderSources = (0, customer_list_query_util_1.splitCsv)(query.orderSources);
        const and = [];
        if (scope?.assignedOnly && scope.userId) {
            and.push((0, customer_access_acl_1.assignedCustomersWhere)(scope.userId, scope.userName));
        }
        if (query.segment === 'new')
            and.push({ orderCount: { lt: 2 } });
        if (query.segment === 'follow_up')
            and.push({ hasFollowUp: true });
        if (query.segment === 'repeat')
            and.push({ orderCount: { gte: 2 } });
        if (query.segment === 'high_risk') {
            and.push({ failedCount: { gte: 2 }, orderCount: { gte: 2 } });
        }
        // Ordered at least once, but never delivered.
        if (query.segment === 'never_delivered') {
            and.push({ orderCount: { gte: 1 }, deliveredCount: 0 });
        }
        // Legacy alias
        if (query.segment === 'premium')
            and.push({ status: 'premium' });
        // Dynamic purchase-count segments (1x / loyal / custom 10x…)
        if (query.segment &&
            ![
                'all',
                'new',
                'repeat',
                'follow_up',
                'high_risk',
                'premium',
                'never_delivered',
            ].includes(query.segment)) {
            await this.ensureDefaultPurchaseSegments(organizationId);
            const purchase = await this.prisma.orgCustomerPurchaseSegment.findFirst({
                where: {
                    organizationId,
                    slug: query.segment,
                    deletedAt: null,
                    isActive: true,
                },
            });
            if (purchase) {
                const field = purchase.metric === 'orderCount' ? 'orderCount' : 'deliveredCount';
                const filter = compareInt(purchase.op, purchase.threshold);
                if (filter !== undefined) {
                    and.push({ [field]: filter });
                }
            }
        }
        if (query.status)
            and.push({ status: query.status });
        if (query.district?.trim()) {
            and.push({
                OR: (0, address_location_1.addressFieldMatches)(['district', 'area', 'address'], (0, address_location_1.needlesForDistrict)(query.district.trim())),
            });
        }
        if (employee === types_1.UNASSIGNED_CUSTOMER_EMPLOYEE_FILTER) {
            and.push({
                OR: [{ assignedAgentName: null }, { assignedAgentName: '' }],
            });
        }
        else if (employee) {
            and.push({
                assignedAgentName: { equals: employee, mode: 'insensitive' },
            });
        }
        if (customerTag) {
            and.push({ tags: { has: customerTag } });
        }
        if (search) {
            and.push({
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search } },
                    { customerNumber: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                ],
            });
        }
        if (createdFrom || createdTo) {
            and.push({
                createdAt: {
                    ...(createdFrom ? { gte: createdFrom } : {}),
                    ...(createdTo ? { lte: createdTo } : {}),
                },
            });
        }
        if (orderDateRange) {
            // Imported orders keep the source Created date, while orderDate used to
            // stay at the import moment. Match either so a July Created filter finds them.
            and.push({
                orders: {
                    some: {
                        deletedAt: null,
                        status: { not: 'incomplete' },
                        OR: [{ orderDate: orderDateRange }, { createdAt: orderDateRange }],
                    },
                },
            });
        }
        if (lastOrderFrom || lastOrderTo) {
            and.push({
                lastOrderAt: {
                    ...(lastOrderFrom ? { gte: lastOrderFrom } : {}),
                    ...(lastOrderTo ? { lte: lastOrderTo } : {}),
                },
            });
        }
        if (noOrderFrom || noOrderTo) {
            and.push({
                NOT: {
                    orders: {
                        some: {
                            deletedAt: null,
                            createdAt: {
                                ...(noOrderFrom ? { gte: noOrderFrom } : {}),
                                ...(noOrderTo ? { lte: noOrderTo } : {}),
                            },
                        },
                    },
                },
            });
        }
        if (query.followupStatus === 'pending')
            and.push({ hasFollowUp: true });
        if (query.followupStatus === 'none')
            and.push({ hasFollowUp: false });
        if (query.followupStatus === 'overdue') {
            and.push({ hasFollowUp: true, followUpDue: { lt: new Date() } });
        }
        if (followupFrom || followupTo) {
            and.push({
                followUpDue: {
                    ...(followupFrom ? { gte: followupFrom } : {}),
                    ...(followupTo ? { lte: followupTo } : {}),
                },
            });
        }
        if (deliveredFrom || deliveredTo) {
            and.push({
                orders: {
                    some: {
                        deletedAt: null,
                        status: { in: ['delivered', 'completed'] },
                        updatedAt: {
                            ...(deliveredFrom ? { gte: deliveredFrom } : {}),
                            ...(deliveredTo ? { lte: deliveredTo } : {}),
                        },
                    },
                },
            });
        }
        if (orderCountFilter !== undefined)
            and.push({ orderCount: orderCountFilter });
        if (deliveredFilter !== undefined)
            and.push({ deliveredCount: deliveredFilter });
        if (query.amountMin !== undefined || query.amountMax !== undefined) {
            and.push({
                totalSpent: {
                    ...(query.amountMin !== undefined ? { gte: query.amountMin } : {}),
                    ...(query.amountMax !== undefined ? { lte: query.amountMax } : {}),
                },
            });
        }
        if (product) {
            const productClause = {
                orders: {
                    some: {
                        deletedAt: null,
                        lineItems: {
                            some: { productName: { contains: product, mode: 'insensitive' } },
                        },
                    },
                },
            };
            and.push(query.productExclude ? { NOT: productClause } : productClause);
        }
        if (orderStatuses.length) {
            const statusClause = {
                orders: {
                    some: { deletedAt: null, status: { in: orderStatuses } },
                },
            };
            and.push(query.orderStatusesExclude ? { NOT: statusClause } : statusClause);
        }
        if (orderSources.length) {
            const sourceClause = {
                orders: {
                    some: { deletedAt: null, source: { in: orderSources } },
                },
            };
            and.push(query.orderSourcesExclude ? { NOT: sourceClause } : sourceClause);
        }
        if (courierScoreMin !== undefined && courierScoreMin > 0) {
            and.push({
                OR: [
                    {
                        AND: [{ deliveredCount: { gt: 0 } }, { failedCount: 0 }],
                    },
                    ...(courierScoreMin < 100
                        ? [
                            {
                                AND: [{ deliveredCount: { gte: 1 } }],
                            },
                        ]
                        : []),
                ],
            });
        }
        const where = {
            organizationId,
            ...(and.length ? { AND: and } : {}),
        };
        // Accurate courier score filter (post-candidate). For pagination safety when
        // courierScoreMin set, narrow with failed/delivered then filter IDs.
        if (courierScoreMin !== undefined && courierScoreMin > 0) {
            const candidates = await this.prisma.customer.findMany({
                where,
                select: { id: true, deliveredCount: true, failedCount: true },
            });
            const ids = candidates
                .filter((c) => {
                const attempts = c.deliveredCount + c.failedCount;
                if (attempts === 0)
                    return false;
                const rate = (c.deliveredCount / attempts) * 100;
                return rate >= courierScoreMin;
            })
                .map((c) => c.id);
            return { organizationId, id: { in: ids.length ? ids : ['__none__'] } };
        }
        return where;
    }
    toStatus(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            slug: row.slug,
            label: row.label,
            color: row.color ?? undefined,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            isSystem: row.isSystem,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async get(organizationId, id, scope) {
        const row = await this.findVisibleCustomer(organizationId, id, scope);
        await this.refreshStats(organizationId, row.id);
        const fresh = await this.prisma.customer.findFirstOrThrow({
            where: { id: row.id },
        });
        return this.toDetail(fresh);
    }
    async listTimeline(organizationId, id, query, orderAccessFilters = [], scope, includeTickets = false) {
        const row = await this.findVisibleCustomer(organizationId, id, scope);
        const limit = Math.min(20, Math.max(1, query.limit ?? 5));
        const cursor = parseTimelineCursor(query.cursor);
        const before = cursor?.t;
        // Cursor pages may include the last shown row and same-timestamp siblings.
        const take = cursor ? limit + 25 : limit;
        const createdBefore = before ? { createdAt: { lte: before } } : {};
        const [orders, followups, tickets] = await Promise.all([
            this.prisma.order.findMany({
                where: {
                    organizationId,
                    customerId: row.id,
                    deletedAt: null,
                    ...createdBefore,
                    ...(orderAccessFilters.length ? { AND: orderAccessFilters } : {}),
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take,
                select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    amount: true,
                    createdAt: true,
                },
            }),
            this.prisma.followup.findMany({
                where: {
                    organizationId,
                    OR: [{ customerId: row.id }, { phone: row.phone }],
                    ...createdBefore,
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take,
                select: {
                    id: true,
                    followupStatus: true,
                    followupNotes: true,
                    scheduleDate: true,
                    createdAt: true,
                },
            }),
            includeTickets
                ? this.prisma.supportTicket.findMany({
                    where: {
                        organizationId,
                        ...ticketPhoneWhere(row.phone),
                        ...createdBefore,
                    },
                    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                    take: Math.max(take * 4, 20),
                    select: {
                        id: true,
                        subject: true,
                        status: true,
                        customerMobile: true,
                        createdAt: true,
                    },
                })
                : Promise.resolve([]),
        ]);
        const phoneDigits = row.phone.replace(/\D/g, '');
        const matchedTickets = tickets
            .filter((ticket) => ticket.customerMobile.replace(/\D/g, '') === phoneDigits)
            .slice(0, take);
        const storedActivities = this.changeActivitiesFor(row);
        const changeItems = storedActivities
            .filter((item) => isOlderThanCursor(item, cursor))
            .sort(compareTimelineItems);
        const candidates = [
            ...orders.map((order) => ({
                id: `ord-${order.id}`,
                label: `Order ${order.orderNumber}`,
                description: `${order.status} · ${order.amount}`,
                timestamp: order.createdAt.toISOString(),
            })),
            ...followups.map((followup) => ({
                id: `fu-${followup.id}`,
                label: 'Follow-up',
                description: followup.followupNotes?.trim() ||
                    `${followup.followupStatus}${followup.scheduleDate
                        ? ` · due ${followup.scheduleDate.toISOString().slice(0, 10)}`
                        : ''}`,
                timestamp: followup.createdAt.toISOString(),
            })),
            ...matchedTickets.map((ticket) => ({
                id: `tk-${ticket.id}`,
                label: ticket.subject,
                description: ticket.status,
                timestamp: ticket.createdAt.toISOString(),
            })),
            ...changeItems.slice(0, take),
        ]
            .filter((item) => isOlderThanCursor(item, cursor))
            .sort(compareTimelineItems);
        const items = candidates.slice(0, limit);
        const last = items[items.length - 1];
        const sourceHasMore = orders.length === take ||
            followups.length === take ||
            matchedTickets.length === take ||
            changeItems.length > take;
        const hasMore = Boolean(last) && (candidates.length > limit || sourceHasMore);
        return {
            items,
            nextCursor: hasMore && last ? `${last.timestamp}|${last.id}` : null,
        };
    }
    async findVisibleCustomer(organizationId, id, scope) {
        const row = await this.prisma.customer.findFirst({
            where: {
                organizationId,
                OR: [{ id }, { customerNumber: id }],
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Customer not found');
        if (scope?.assignedOnly && scope.userId) {
            const allowed = (0, customer_access_acl_1.assignedCustomersWhere)(scope.userId, scope.userName);
            const visible = await this.prisma.customer.findFirst({
                where: { id: row.id, organizationId, ...allowed },
                select: { id: true },
            });
            if (!visible)
                throw new common_1.NotFoundException('Customer not found');
        }
        return row;
    }
    async create(organizationId, input, actor) {
        const phoneNormalized = (0, phone_util_1.normalizeBdPhone)(input.phone);
        if (!phoneNormalized || phoneNormalized.length < 10) {
            throw new common_1.BadRequestException('A valid phone number is required');
        }
        const existing = await this.prisma.customer.findUnique({
            where: {
                organizationId_phoneNormalized: { organizationId, phoneNormalized },
            },
        });
        if (existing) {
            throw new common_1.ConflictException('A customer with this phone already exists');
        }
        const customerNumber = await this.nextCustomerNumber(organizationId);
        const note = input.notes?.trim() || null;
        let activities = (0, customer_activity_util_1.appendCustomerActivity)([], {
            label: customer_activity_util_1.CUSTOMER_CREATED_LABEL,
            description: input.source?.trim() || 'manual',
            actorName: actor?.name,
        });
        if (note)
            activities = (0, customer_activity_util_1.appendNoteActivity)(activities, note, actor);
        if (input.tags?.length) {
            activities = (0, customer_activity_util_1.appendTagActivity)(activities, [], normalizeCustomerTags(input.tags), actor);
        }
        if (input.assignedAgentName?.trim()) {
            activities = (0, customer_activity_util_1.appendCustomerActivity)(activities, {
                label: customer_activity_util_1.ASSIGNED_LABEL,
                description: `Assigned to ${input.assignedAgentName.trim()}`,
                actorName: actor?.name,
            });
        }
        const created = await this.prisma.customer.create({
            data: {
                organizationId,
                customerNumber,
                phoneNormalized,
                phone: input.phone.trim(),
                name: input.name.trim(),
                email: input.email?.trim() || null,
                altMobile: input.altMobile?.trim() || null,
                district: input.district?.trim() || null,
                area: input.area?.trim() || null,
                address: input.address?.trim() || null,
                notes: note,
                activities: activities,
                tags: normalizeCustomerTags(input.tags),
                status: input.status ?? 'none',
                source: input.source?.trim() || 'manual',
                assignedAgentName: input.assignedAgentName?.trim() || null,
            },
        });
        return this.toDetail(created);
    }
    async update(organizationId, id, patch, actor) {
        const existing = await this.prisma.customer.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Customer not found');
        let phoneNormalized = existing.phoneNormalized;
        let phone = existing.phone;
        if (patch.phone !== undefined) {
            phoneNormalized = (0, phone_util_1.normalizeBdPhone)(patch.phone);
            if (!phoneNormalized || phoneNormalized.length < 10) {
                throw new common_1.BadRequestException('A valid phone number is required');
            }
            phone = patch.phone.trim();
            if (phoneNormalized !== existing.phoneNormalized) {
                const clash = await this.prisma.customer.findUnique({
                    where: {
                        organizationId_phoneNormalized: { organizationId, phoneNormalized },
                    },
                });
                if (clash && clash.id !== id) {
                    throw new common_1.ConflictException('Another customer already uses this phone');
                }
            }
        }
        const existingActivities = (0, customer_activity_util_1.parseCustomerActivities)(existing.activities);
        let nextActivities;
        if (patch.notes !== undefined && patch.notes !== (existing.notes ?? '')) {
            nextActivities = (0, customer_activity_util_1.appendNoteActivity)(existingActivities, patch.notes?.trim() || null, actor);
        }
        const nextTags = patch.tags !== undefined ? normalizeCustomerTags(patch.tags) : undefined;
        if (nextTags !== undefined && tagsChanged(existing.tags ?? [], nextTags)) {
            nextActivities = (0, customer_activity_util_1.appendTagActivity)(nextActivities ?? existingActivities, existing.tags ?? [], nextTags, actor);
        }
        const pushActivity = (label, description) => {
            nextActivities = (0, customer_activity_util_1.appendCustomerActivity)(nextActivities ?? existingActivities, {
                label,
                description,
                actorName: actor?.name,
            });
        };
        if (patch.status !== undefined && patch.status !== existing.status) {
            pushActivity(customer_activity_util_1.STATUS_CHANGED_LABEL, `${existing.status || 'none'} → ${patch.status}`);
        }
        if (patch.assignedAgentName !== undefined) {
            const nextAgent = patch.assignedAgentName?.trim() || null;
            const prevAgent = existing.assignedAgentName?.trim() || null;
            if (nextAgent !== prevAgent) {
                if (!nextAgent) {
                    pushActivity(customer_activity_util_1.UNASSIGNED_LABEL, prevAgent ? `Unassigned from ${prevAgent}` : 'Unassigned');
                }
                else if (prevAgent) {
                    pushActivity(customer_activity_util_1.ASSIGNED_LABEL, `Reassigned from ${prevAgent} to ${nextAgent}`);
                }
                else {
                    pushActivity(customer_activity_util_1.ASSIGNED_LABEL, `Assigned to ${nextAgent}`);
                }
            }
        }
        if (patch.hasFollowUp !== undefined ||
            patch.followUpDue !== undefined) {
            const nextHas = patch.hasFollowUp !== undefined ? patch.hasFollowUp : existing.hasFollowUp;
            const nextDue = patch.followUpDue !== undefined
                ? patch.followUpDue
                    ? new Date(patch.followUpDue)
                    : null
                : existing.followUpDue;
            const prevDue = existing.followUpDue?.toISOString() ?? null;
            const nextDueIso = nextDue?.toISOString() ?? null;
            if (nextHas !== existing.hasFollowUp || nextDueIso !== prevDue) {
                pushActivity(customer_activity_util_1.FOLLOWUP_UPDATED_LABEL, nextHas && nextDue
                    ? `Follow-up due ${nextDue.toISOString().slice(0, 10)}`
                    : 'Follow-up cleared');
            }
        }
        const fieldChanges = [];
        const trackField = (label, prev, next) => {
            const a = prev?.trim() || '';
            const b = next?.trim() || '';
            if (a !== b)
                fieldChanges.push(label);
        };
        if (patch.name !== undefined)
            trackField('name', existing.name, patch.name);
        if (patch.phone !== undefined)
            trackField('phone', existing.phone, phone);
        if (patch.email !== undefined)
            trackField('email', existing.email, patch.email);
        if (patch.altMobile !== undefined)
            trackField('alt mobile', existing.altMobile, patch.altMobile);
        if (patch.district !== undefined)
            trackField('district', existing.district, patch.district);
        if (patch.area !== undefined)
            trackField('area', existing.area, patch.area);
        if (patch.address !== undefined)
            trackField('address', existing.address, patch.address);
        if (patch.source !== undefined)
            trackField('source', existing.source, patch.source);
        if (fieldChanges.length) {
            pushActivity(customer_activity_util_1.CUSTOMER_UPDATED_LABEL, `Updated ${fieldChanges.join(', ')}`);
        }
        const updated = await this.prisma.customer.update({
            where: { id },
            data: {
                phone,
                phoneNormalized,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.email !== undefined ? { email: patch.email?.trim() || null } : {}),
                ...(patch.altMobile !== undefined
                    ? { altMobile: patch.altMobile?.trim() || null }
                    : {}),
                ...(patch.district !== undefined
                    ? { district: patch.district?.trim() || null }
                    : {}),
                ...(patch.area !== undefined ? { area: patch.area?.trim() || null } : {}),
                ...(patch.address !== undefined
                    ? { address: patch.address?.trim() || null }
                    : {}),
                ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
                ...(nextActivities
                    ? { activities: nextActivities }
                    : {}),
                ...(nextTags !== undefined ? { tags: nextTags } : {}),
                ...(patch.status !== undefined ? { status: patch.status } : {}),
                ...(patch.source !== undefined ? { source: patch.source?.trim() || null } : {}),
                ...(patch.assignedAgentName !== undefined
                    ? { assignedAgentName: patch.assignedAgentName?.trim() || null }
                    : {}),
                ...(patch.assignedUserId !== undefined
                    ? { assignedUserId: patch.assignedUserId?.trim() || null }
                    : {}),
                ...(patch.hasFollowUp !== undefined ? { hasFollowUp: patch.hasFollowUp } : {}),
                ...(patch.followUpDue !== undefined
                    ? {
                        followUpDue: patch.followUpDue
                            ? new Date(patch.followUpDue)
                            : null,
                    }
                    : {}),
            },
        });
        return this.toDetail(updated);
    }
    async bulkAction(organizationId, payload, actor) {
        const ids = [...new Set(payload.customerIds)].slice(0, 200);
        if (!ids.length) {
            throw new common_1.BadRequestException('No customers selected');
        }
        const agentNames = [
            ...new Set((payload.assignedAgentNames ?? [])
                .map((name) => name.trim())
                .filter(Boolean)),
        ];
        if (payload.assignedAgentName?.trim() && agentNames.length === 0) {
            agentNames.push(payload.assignedAgentName.trim());
        }
        const agentUserIds = [
            ...new Set((payload.assignedUserIds ?? [])
                .map((id) => id.trim())
                .filter(Boolean)),
        ];
        let successCount = 0;
        let failedCount = 0;
        let assignIndex = 0;
        for (const id of ids) {
            try {
                const existing = await this.prisma.customer.findFirst({
                    where: { id, organizationId },
                });
                if (!existing) {
                    failedCount += 1;
                    continue;
                }
                const notePatch = payload.note?.trim()
                    ? existing.notes?.trim()
                        ? `${existing.notes.trim()}\n${payload.note.trim()}`
                        : payload.note.trim()
                    : undefined;
                const assignedAgentName = agentNames.length > 0
                    ? agentNames[assignIndex % agentNames.length]
                    : payload.assignedAgentName;
                const assignedUserId = agentUserIds.length > 0
                    ? agentUserIds[assignIndex % agentUserIds.length]
                    : undefined;
                if (agentNames.length > 0 || agentUserIds.length > 0)
                    assignIndex += 1;
                await this.update(organizationId, id, {
                    ...(payload.status ? { status: payload.status } : {}),
                    ...(assignedAgentName !== undefined
                        ? { assignedAgentName }
                        : {}),
                    ...(assignedUserId !== undefined ? { assignedUserId } : {}),
                    ...(payload.followUpDue !== undefined
                        ? { hasFollowUp: true, followUpDue: payload.followUpDue }
                        : {}),
                    ...(notePatch !== undefined ? { notes: notePatch } : {}),
                }, actor);
                successCount += 1;
            }
            catch {
                failedCount += 1;
            }
        }
        return {
            successCount,
            failedCount,
            message: `Updated ${successCount} customer(s)`,
        };
    }
    /**
     * Duplicate detection: same phoneNormalized (defensive) plus name+district collisions.
     * With unique phoneNormalized, true phone dups are rare; name collisions still matter.
     */
    async findDuplicates(organizationId) {
        const rows = await this.prisma.customer.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'asc' },
        });
        const byPhone = new Map();
        for (const row of rows) {
            const key = row.phoneNormalized || (0, phone_util_1.normalizeBdPhone)(row.phone);
            if (!key)
                continue;
            const list = byPhone.get(key) ?? [];
            list.push(row);
            byPhone.set(key, list);
        }
        const groups = [];
        for (const [phoneNormalized, list] of byPhone) {
            if (list.length < 2)
                continue;
            groups.push({
                phone: list[0].phone,
                phoneNormalized,
                customers: await Promise.all(list.map((c) => this.toDetail(c))),
            });
        }
        // Name + district near-duplicates (different phones, likely same person)
        const byNameDistrict = new Map();
        for (const row of rows) {
            const nameKey = row.name.trim().toLowerCase().replace(/\s+/g, ' ');
            const districtKey = (row.district ?? '').trim().toLowerCase();
            if (!nameKey || nameKey.length < 3 || !districtKey)
                continue;
            const key = `${nameKey}|${districtKey}`;
            const list = byNameDistrict.get(key) ?? [];
            list.push(row);
            byNameDistrict.set(key, list);
        }
        for (const [, list] of byNameDistrict) {
            if (list.length < 2)
                continue;
            const phones = new Set(list.map((c) => c.phoneNormalized));
            if (phones.size < 2)
                continue; // already covered by phone group
            const already = groups.some((g) => list.every((c) => g.customers.some((x) => x.id === c.id)));
            if (already)
                continue;
            groups.push({
                phone: list.map((c) => c.phone).join(' / '),
                phoneNormalized: `name:${list[0].name}`,
                customers: await Promise.all(list.map((c) => this.toDetail(c))),
            });
        }
        return { groups };
    }
    /**
     * Merge duplicate customer profiles into primary.
     * Reassigns orders + follow-ups, merges tags/notes, refreshes stats, deletes dups.
     */
    async merge(organizationId, primaryId, duplicateIds) {
        const uniqueDups = [...new Set(duplicateIds)].filter((id) => id !== primaryId);
        if (!uniqueDups.length) {
            throw new common_1.BadRequestException('Select at least one duplicate to merge');
        }
        const primary = await this.prisma.customer.findFirst({
            where: { id: primaryId, organizationId },
        });
        if (!primary)
            throw new common_1.NotFoundException('Primary customer not found');
        const duplicates = await this.prisma.customer.findMany({
            where: { organizationId, id: { in: uniqueDups } },
        });
        if (duplicates.length !== uniqueDups.length) {
            throw new common_1.NotFoundException('One or more duplicate customers were not found');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.order.updateMany({
                where: { organizationId, customerId: { in: uniqueDups } },
                data: { customerId: primaryId },
            });
            // Follow-up rows may store Customer.id or legacy phone-* keys
            await tx.followup.updateMany({
                where: { organizationId, customerId: { in: uniqueDups } },
                data: {
                    customerId: primaryId,
                    customerNumber: primary.customerNumber,
                },
            });
            const mergedTags = [...primary.tags, ...duplicates.flatMap((d) => d.tags)]
                .map((t) => t.trim())
                .filter(Boolean)
                .slice(0, 40);
            const noteParts = [primary.notes, ...duplicates.map((d) => d.notes)]
                .map((n) => n?.trim())
                .filter(Boolean);
            const mergedNotes = noteParts.length
                ? [...new Set(noteParts)].join('\n---\n').slice(0, 4000)
                : null;
            // Prefer non-empty profile fields from primary, fill gaps from dups
            let email = primary.email;
            let altMobile = primary.altMobile;
            let district = primary.district;
            let area = primary.area;
            let address = primary.address;
            let assignedAgentName = primary.assignedAgentName;
            for (const d of duplicates) {
                email = email || d.email;
                altMobile = altMobile || d.altMobile;
                district = district || d.district;
                area = area || d.area;
                address = address || d.address;
                assignedAgentName = assignedAgentName || d.assignedAgentName;
            }
            await tx.customer.update({
                where: { id: primaryId },
                data: {
                    email,
                    altMobile,
                    district,
                    area,
                    address,
                    assignedAgentName,
                    tags: mergedTags,
                    notes: mergedNotes,
                    hasFollowUp: primary.hasFollowUp || duplicates.some((d) => d.hasFollowUp),
                    followUpDue: [primary.followUpDue, ...duplicates.map((d) => d.followUpDue)]
                        .filter(Boolean)
                        .sort((a, b) => (a.getTime() - b.getTime()))[0] ?? null,
                },
            });
            await tx.customer.deleteMany({
                where: { organizationId, id: { in: uniqueDups } },
            });
        });
        await this.refreshStats(organizationId, primaryId);
        const fresh = await this.prisma.customer.findFirstOrThrow({
            where: { id: primaryId, organizationId },
        });
        return this.toDetail(fresh);
    }
    async phoneVariantsForCustomer(organizationId, customerId, db) {
        const customer = await db.customer.findFirst({
            where: { id: customerId, organizationId },
            select: { phone: true, phoneNormalized: true },
        });
        if (!customer)
            return [];
        const variants = new Set([customer.phone, customer.phoneNormalized]);
        const n = customer.phoneNormalized;
        if (n.startsWith('0') && n.length === 11) {
            variants.add(`880${n.slice(1)}`);
            variants.add(`+880${n.slice(1)}`);
        }
        return [...variants];
    }
    async nextCustomerNumber(organizationId, db = this.prisma) {
        const count = await db.customer.count({ where: { organizationId } });
        return `CUS-${String(count + 1).padStart(5, '0')}`;
    }
    courierScore(row) {
        const attempts = row.deliveredCount + row.failedCount;
        const rate = attempts > 0 ? Math.round((row.deliveredCount / attempts) * 1000) / 10 : 0;
        return {
            total: attempts,
            success: row.deliveredCount,
            failed: row.failedCount,
            rate,
        };
    }
    async toListItem(row, statusLabelBySlug, networkStats) {
        const recentOrders = await this.prisma.order.findMany({
            where: { organizationId: row.organizationId, customerId: row.id, deletedAt: null },
            include: {
                lineItems: { select: { productName: true, quantity: true }, take: 2 },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
        });
        const recentProducts = recentOrders.flatMap((o) => o.lineItems.map((li) => ({
            orderedAt: (o.orderDate ?? o.createdAt).toISOString(),
            productName: li.productName,
            quantity: li.quantity,
        })));
        const courierScore = networkStats
            ? {
                total: networkStats.to,
                success: networkStats.su,
                failed: networkStats.fa,
                rate: networkStats.percent,
            }
            : this.courierScore(row);
        const courierShop = {
            to: row.orderCount,
            co: row.deliveredCount,
        };
        return {
            id: row.id,
            customerNumber: row.customerNumber,
            name: row.name,
            phone: row.phone,
            altMobile: row.altMobile?.trim() || undefined,
            email: row.email ?? undefined,
            area: row.area ?? undefined,
            district: row.district ?? undefined,
            address: row.address ?? undefined,
            source: row.source?.trim() || undefined,
            createdAt: row.createdAt.toISOString(),
            orderCount: row.orderCount,
            deliveredCount: row.deliveredCount,
            failedCount: row.failedCount,
            totalSpent: row.totalSpent,
            firstOrderAt: row.firstOrderAt?.toISOString(),
            courierShop,
            courierScore,
            recentProducts: recentProducts.slice(0, 8),
            tags: row.tags,
            status: row.status,
            statusLabel: statusLabelBySlug?.get(row.status) ?? row.status,
            hasNotes: Boolean(row.notes?.trim()),
            lastNotePreview: row.notes?.trim() || undefined,
            hasFollowUp: row.hasFollowUp,
            followUpDue: row.followUpDue?.toISOString(),
            assignedAgentName: row.assignedAgentName ?? undefined,
            assignedUserId: row.assignedUserId ?? undefined,
            lastOrderAt: row.lastOrderAt?.toISOString(),
        };
    }
    changeActivitiesFor(row) {
        const storedActivities = (0, customer_activity_util_1.parseCustomerActivities)(row.activities);
        const hasNoteActivity = storedActivities.some((a) => a.label === customer_activity_util_1.NOTE_UPDATED_LABEL);
        // Legacy rows: note exists but never logged — show current note once.
        return !hasNoteActivity && row.notes?.trim()
            ? [
                ...storedActivities,
                {
                    id: `${row.id}-note-current`,
                    label: customer_activity_util_1.NOTE_UPDATED_LABEL,
                    description: row.notes.trim(),
                    timestamp: row.updatedAt.toISOString(),
                },
            ]
            : storedActivities;
    }
    async toDetail(row) {
        // Detail must return without waiting on a live courier lookup.
        // Cached network stats are enough here; the page loads fresh history separately.
        let networkStats;
        try {
            const cached = await this.courierPhoneHistory.loadCachedStatsByPhones(row.organizationId, [row.phone]);
            networkStats = cached.get(row.phone);
        }
        catch {
            networkStats = undefined;
        }
        const base = await this.toListItem(row, undefined, networkStats);
        const changeActivities = this.changeActivitiesFor(row);
        return {
            ...base,
            notes: row.notes ?? undefined,
            activities: [...changeActivities].sort(compareTimelineItems),
        };
    }
};
exports.CustomersService = CustomersService;
exports.CustomersService = CustomersService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        courier_phone_history_service_1.CourierPhoneHistoryService])
], CustomersService);
function parseTimelineCursor(cursor) {
    if (!cursor)
        return null;
    const sep = cursor.indexOf('|');
    if (sep <= 0)
        return null;
    const t = new Date(cursor.slice(0, sep));
    const id = cursor.slice(sep + 1);
    if (Number.isNaN(t.getTime()) || !id)
        return null;
    return { t, id };
}
function compareTimelineItems(a, b) {
    const delta = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    if (delta !== 0)
        return delta;
    return b.id.localeCompare(a.id);
}
function isOlderThanCursor(item, cursor) {
    if (!cursor)
        return true;
    const itemTime = new Date(item.timestamp).getTime();
    const cursorTime = cursor.t.getTime();
    if (itemTime < cursorTime)
        return true;
    if (itemTime > cursorTime)
        return false;
    return item.id.localeCompare(cursor.id) < 0;
}
function emptyCustomerAgentSummaryRow(agentName) {
    return {
        agentName,
        customers: 0,
        byStatus: {},
        byTag: {},
    };
}
function mergeCustomerAgentSummaryRow(into, from) {
    into.customers += from.customers;
    for (const [slug, count] of Object.entries(from.byStatus)) {
        into.byStatus[slug] = (into.byStatus[slug] ?? 0) + count;
    }
    for (const [tag, count] of Object.entries(from.byTag)) {
        into.byTag[tag] = (into.byTag[tag] ?? 0) + count;
    }
}
function emptyCustomerListCounts() {
    return {
        totalSpent: 0,
        avgCourierRate: 0,
        withFollowUpCount: 0,
        all: 0,
        newCount: 0,
        repeatCount: 0,
        followUpCount: 0,
        highRiskCount: 0,
        neverDelivered: 0,
        statusCounts: new Map(),
        purchaseCounts: new Map(),
        tagCounts: [],
    };
}
function ticketPhoneWhere(phone) {
    const digits = phone.replace(/\D/g, '');
    const tail = digits.slice(-10);
    return {
        OR: [
            { customerMobile: phone },
            ...(tail.length >= 10 ? [{ customerMobile: { contains: tail } }] : []),
        ],
    };
}
