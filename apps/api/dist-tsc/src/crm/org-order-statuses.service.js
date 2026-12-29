"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgOrderStatusesService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
function sanitizeBulkActions(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const id of raw) {
        const parsed = types_1.bulkActionIdSchema.safeParse(id);
        if (parsed.success && !out.includes(parsed.data)) {
            out.push(parsed.data);
        }
    }
    return out;
}
function bulkActionsChanged(before, after) {
    if (before.length !== after.length)
        return true;
    return before.some((id, index) => id !== after[index]);
}
const DEFAULT_BULK = [
    'status_change',
    'print_selected',
    'print_barcode',
    'print_info',
    'export',
    'send_sms',
    'set_followup',
    'transfer',
    'submit_pathao',
    'submit_carrybee',
    'courier_cancel',
    'courier_unlink',
    'delete',
];
const PENDING_BULK = [
    ...DEFAULT_BULK,
    'update_courier_status',
];
const CONFIRMED_BULK = [
    ...PENDING_BULK,
];
/**
 * Default statuses for a new org (COO PDF sidebar + core workflow).
 * Sidebar placement is controlled by Brand `sidebarNavLayout` — not every
 * `displayMode: sidebar` status is in the PDF default folders.
 */
const DEFAULT_ORG_ORDER_STATUSES = [
    // —— Core workflow (Available pool unless org places them) ——
    {
        slug: 'pending',
        label: 'Pending',
        color: 'hsl(174 58% 42%)',
        group: 'intake',
        parentSlug: 'pendings',
        displayMode: 'sidebar_and_tab',
        isDefault: true,
        isTerminal: false,
        allowedTransitions: ['confirmed', 'hold', 'cancelled', 'variation_1'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
        sidebarOrder: 10,
    },
    {
        slug: 'confirmed',
        label: 'Confirmed',
        color: 'hsl(200 60% 45%)',
        group: 'confirm',
        displayMode: 'sidebar',
        sidebarOrder: 20,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['processing', 'in_courier', 'hold', 'cancelled'],
        bulkActions: CONFIRMED_BULK,
        showInGroupByStatus: true,
    },
    // —— Pending Orders (PDF) ——
    {
        slug: 'processing',
        label: 'Processing',
        color: 'hsl(260 45% 55%)',
        group: 'fulfillment',
        displayMode: 'sidebar',
        sidebarOrder: 40,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['in_courier', 'hold', 'variation_1'],
        bulkActions: DEFAULT_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'incomplete',
        label: 'Incomplete Orders',
        color: 'hsl(25 70% 48%)',
        group: 'intake',
        displayMode: 'sidebar',
        sidebarOrder: 41,
        isDefault: false,
        isTerminal: false,
        /** Confirm from Incomplete → Confirmed (Bizmation-style). */
        allowedTransitions: ['confirmed', 'pending', 'processing', 'hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'good_but_no_response',
        label: 'Good But No Response',
        color: 'hsl(190 45% 45%)',
        group: 'intake',
        displayMode: 'sidebar',
        sidebarOrder: 42,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'confirmed', 'hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'no_response',
        label: 'No Response',
        color: 'hsl(210 25% 50%)',
        group: 'intake',
        displayMode: 'sidebar',
        sidebarOrder: 43,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'advanced_payment',
        label: 'Advanced Payment',
        color: 'hsl(160 50% 40%)',
        group: 'intake',
        displayMode: 'sidebar',
        sidebarOrder: 44,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['confirmed', 'processing', 'hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'hold',
        label: 'On Hold',
        color: 'hsl(38 90% 50%)',
        group: 'confirm',
        displayMode: 'sidebar',
        sidebarOrder: 45,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'confirmed', 'hold_followup', 'courier_hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'courier_hold',
        label: 'Courier Hold',
        color: 'hsl(24 85% 48%)',
        group: 'confirm',
        displayMode: 'sidebar_and_tab',
        sidebarOrder: 46,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'confirmed', 'hold', 'in_courier', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'hold_followup',
        label: 'Hold Followup',
        color: 'hsl(38 85% 42%)',
        group: 'confirm',
        displayMode: 'sidebar',
        sidebarOrder: 46,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'confirmed', 'hold', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'pre_order',
        label: 'Pre Order',
        color: 'hsl(280 40% 50%)',
        group: 'intake',
        displayMode: 'sidebar',
        sidebarOrder: 47,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['pending', 'confirmed', 'processing', 'cancelled'],
        bulkActions: PENDING_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'cancelled',
        label: 'Cancelled',
        color: 'hsl(0 60% 50%)',
        group: 'terminal',
        displayMode: 'sidebar',
        sidebarOrder: 48,
        isDefault: false,
        isTerminal: true,
        allowedTransitions: [],
        bulkActions: ['export'],
        showInGroupByStatus: true,
    },
    // —— Confirmed Orders (PDF): Variation queues (ordinary — not confirm stock-cut) ——
    {
        slug: 'variation_1',
        label: 'Variation 1',
        color: 'hsl(200 55% 48%)',
        group: 'special',
        displayMode: 'sidebar',
        sidebarOrder: 50,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['processing', 'in_courier', 'hold', 'cancelled', 'variation_2'],
        bulkActions: CONFIRMED_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'variation_2',
        label: 'Variation 2',
        color: 'hsl(200 50% 42%)',
        group: 'special',
        displayMode: 'sidebar',
        sidebarOrder: 51,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['processing', 'in_courier', 'hold', 'cancelled', 'variation_3'],
        bulkActions: CONFIRMED_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'variation_3',
        label: 'Variation 3',
        color: 'hsl(200 45% 38%)',
        group: 'special',
        displayMode: 'sidebar',
        sidebarOrder: 52,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['processing', 'in_courier', 'hold', 'cancelled'],
        bulkActions: CONFIRMED_BULK,
        showInGroupByStatus: true,
    },
    // —— Courier & Delivery (PDF) ——
    {
        slug: 'rts_pathao',
        label: 'RTS to Pathao',
        color: 'hsl(330 55% 48%)',
        group: 'returns',
        displayMode: 'sidebar',
        sidebarOrder: 60,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['in_courier', 'returned', 'pending_return'],
        bulkActions: [...DEFAULT_BULK, 'update_courier_status'],
        showInGroupByStatus: true,
    },
    {
        slug: 'rts_carrybee',
        label: 'RTS to CarryBee',
        color: 'hsl(330 50% 44%)',
        group: 'returns',
        displayMode: 'sidebar',
        sidebarOrder: 61,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['in_courier', 'returned', 'pending_return'],
        bulkActions: [...DEFAULT_BULK, 'update_courier_status'],
        showInGroupByStatus: true,
    },
    {
        slug: 'in_courier',
        label: 'In Courier',
        color: 'hsl(220 55% 50%)',
        group: 'fulfillment',
        displayMode: 'sidebar',
        sidebarOrder: 62,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['delivered', 'partial_delivered', 'pending_return', 'cancelled'],
        bulkActions: [...DEFAULT_BULK, 'update_courier_status'],
        showInGroupByStatus: true,
    },
    {
        slug: 'delivered',
        label: 'Delivered',
        color: 'hsl(142 50% 40%)',
        group: 'delivery',
        displayMode: 'sidebar',
        sidebarOrder: 63,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['completed', 'pending_return'],
        bulkActions: ['export', 'print_info'],
        showInGroupByStatus: true,
    },
    {
        slug: 'partial_delivered',
        label: 'Partial Delivered',
        color: 'hsl(142 40% 45%)',
        group: 'delivery',
        displayMode: 'sidebar',
        sidebarOrder: 64,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['delivered', 'pending_return', 'completed'],
        bulkActions: ['export', 'print_info'],
        showInGroupByStatus: true,
    },
    {
        slug: 'pending_return',
        label: 'Pending Returned',
        color: 'hsl(15 70% 50%)',
        group: 'returns',
        displayMode: 'sidebar',
        sidebarOrder: 65,
        isDefault: false,
        isTerminal: false,
        allowedTransitions: ['returned', 'completed'],
        bulkActions: DEFAULT_BULK,
        showInGroupByStatus: true,
    },
    {
        slug: 'returned',
        label: 'Returned',
        color: 'hsl(15 60% 45%)',
        group: 'returns',
        displayMode: 'sidebar',
        sidebarOrder: 66,
        isDefault: false,
        isTerminal: true,
        allowedTransitions: [],
        bulkActions: ['export'],
        showInGroupByStatus: true,
    },
    {
        slug: 'completed',
        label: 'Completed',
        color: 'hsl(142 60% 35%)',
        group: 'terminal',
        displayMode: 'sidebar',
        sidebarOrder: 70,
        isDefault: false,
        isTerminal: true,
        allowedTransitions: [],
        bulkActions: ['export', 'print_info'],
        showInGroupByStatus: true,
    },
];
let OrgOrderStatusesService = class OrgOrderStatusesService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
    }
    async list(organizationId) {
        await this.ensureSeeded(organizationId);
        const rows = await this.prisma.orgOrderStatus.findMany({
            where: { organizationId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        return this.withOrderCounts(organizationId, await this.toDtoListWithBulkCleanup(rows));
    }
    async listAll(organizationId) {
        await this.ensureSeeded(organizationId);
        const rows = await this.prisma.orgOrderStatus.findMany({
            where: { organizationId },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        return this.withOrderCounts(organizationId, await this.toDtoListWithBulkCleanup(rows));
    }
    async isValidStatus(organizationId, slug) {
        await this.ensureSeeded(organizationId);
        const row = await this.prisma.orgOrderStatus.findFirst({
            where: { organizationId, slug, isActive: true },
            select: { id: true },
        });
        return Boolean(row);
    }
    async getStatusMeta(organizationId, slug) {
        await this.ensureSeeded(organizationId);
        return this.prisma.orgOrderStatus.findFirst({
            where: { organizationId, slug: slug.trim().toLowerCase() },
            select: { slug: true, group: true },
        });
    }
    async upsert(organizationId, input) {
        const slug = input.slug.trim().toLowerCase();
        if (!/^[a-z][a-z0-9_]*$/.test(slug)) {
            throw new common_1.BadRequestException('Invalid status slug');
        }
        const existing = input.id
            ? await this.prisma.orgOrderStatus.findFirst({
                where: { id: input.id, organizationId },
            })
            : await this.prisma.orgOrderStatus.findUnique({
                where: { organizationId_slug: { organizationId, slug } },
            });
        if (existing && existing.slug !== slug) {
            const clash = await this.prisma.orgOrderStatus.findFirst({
                where: {
                    organizationId,
                    slug,
                    id: { not: existing.id },
                },
                select: { id: true },
            });
            if (clash) {
                throw new common_1.BadRequestException(`Slug "${slug}" is already used`);
            }
            await this.renameStatusReferences(organizationId, existing.slug, slug);
        }
        const data = {
            slug,
            label: input.label.trim(),
            labelBn: input.labelBn?.trim() || null,
            color: input.color,
            group: input.group,
            parentSlug: input.parentSlug?.trim() || null,
            displayMode: input.displayMode,
            showInSidebar: input.showInSidebar ?? null,
            showInNestedTabs: input.showInNestedTabs ?? null,
            sidebarOrder: input.sidebarOrder ?? null,
            isTerminal: input.isTerminal ?? false,
            isDefault: input.isDefault ?? false,
            allowedTransitions: input.allowedTransitions ?? [],
            bulkActions: sanitizeBulkActions(input.bulkActions && input.bulkActions.length > 0
                ? input.bulkActions
                : existing?.bulkActions?.length
                    ? existing.bulkActions
                    : DEFAULT_BULK),
            showInGroupByStatus: input.showInGroupByStatus ?? true,
            isActive: true,
        };
        const row = existing
            ? await this.prisma.orgOrderStatus.update({
                where: { id: existing.id },
                data: {
                    ...data,
                    sortOrder: input.sidebarOrder ?? existing.sortOrder ?? 100,
                },
            })
            : await this.prisma.orgOrderStatus.create({
                data: {
                    organizationId,
                    ...data,
                    isSystem: false,
                    sortOrder: input.sidebarOrder ?? 100,
                },
            });
        await this.syncFormOption(organizationId, row.slug, row.label);
        const [withCount] = await this.withOrderCounts(organizationId, [
            this.toDto(row),
        ]);
        return withCount;
    }
    /** Delete a status only when no live orders (and no child statuses) use it. */
    async remove(organizationId, id) {
        const row = await this.prisma.orgOrderStatus.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Status not found');
        if (row.isDefault) {
            throw new common_1.BadRequestException('Cannot delete the default status');
        }
        if (row.isSystem) {
            throw new common_1.BadRequestException('Cannot delete a system status');
        }
        const orderCount = await this.prisma.order.count({
            where: {
                organizationId,
                status: row.slug,
                deletedAt: null,
            },
        });
        if (orderCount > 0) {
            throw new common_1.BadRequestException(`Cannot delete — ${orderCount} order(s) still use this status`);
        }
        const childCount = await this.prisma.orgOrderStatus.count({
            where: { organizationId, parentSlug: row.slug, isActive: true },
        });
        if (childCount > 0) {
            throw new common_1.BadRequestException('Cannot delete — other statuses still use this as parent');
        }
        await this.prisma.orgOrderStatus.delete({ where: { id: row.id } });
        await this.prisma.orderFormOption.deleteMany({
            where: { organizationId, kind: 'status', value: row.slug },
        });
        return { ok: true };
    }
    /** Bulk upsert used when migrating browser localStorage overrides. */
    async replaceMany(organizationId, statuses) {
        await this.ensureSeeded(organizationId);
        const results = [];
        for (const status of statuses) {
            results.push(await this.upsert(organizationId, status));
        }
        return this.list(organizationId);
    }
    async ensureSeeded(organizationId) {
        const count = await this.prisma.orgOrderStatus.count({ where: { organizationId } });
        if (count > 0) {
            await this.ensureHoldFollowupStatus(organizationId);
            await this.ensureMissingDefaultStatuses(organizationId);
            await this.ensureCourierHoldPlacement(organizationId);
            await this.ensureDeleteBulkAction(organizationId);
            await this.syncSystemStatusLabels(organizationId);
            await this.importMissingFormOptionStatuses(organizationId);
            return;
        }
        await this.prisma.orgOrderStatus.createMany({
            data: DEFAULT_ORG_ORDER_STATUSES.map((status, index) => ({
                organizationId,
                slug: status.slug,
                label: status.label,
                labelBn: status.labelBn ?? null,
                color: status.color,
                group: status.group,
                parentSlug: status.parentSlug ?? null,
                displayMode: status.displayMode,
                showInSidebar: status.showInSidebar ?? null,
                showInNestedTabs: status.showInNestedTabs ?? null,
                sidebarOrder: status.sidebarOrder ?? null,
                isTerminal: status.isTerminal,
                isDefault: status.isDefault,
                isSystem: true,
                isActive: true,
                allowedTransitions: status.allowedTransitions,
                bulkActions: status.bulkActions,
                showInGroupByStatus: status.showInGroupByStatus,
                sortOrder: status.sidebarOrder ?? index,
            })),
        });
        for (const status of DEFAULT_ORG_ORDER_STATUSES) {
            await this.syncFormOption(organizationId, status.slug, status.label);
        }
        await this.importMissingFormOptionStatuses(organizationId);
        await this.ensureCourierHoldPlacement(organizationId);
    }
    /** Keep COO PDF labels in sync for system-seeded statuses (label only — don't reset displayMode). */
    async syncSystemStatusLabels(organizationId) {
        for (const status of DEFAULT_ORG_ORDER_STATUSES) {
            const updated = await this.prisma.orgOrderStatus.updateMany({
                where: { organizationId, slug: status.slug, isSystem: true },
                data: {
                    label: status.label,
                },
            });
            if (updated.count > 0) {
                await this.syncFormOption(organizationId, status.slug, status.label);
            }
        }
    }
    /** Add any DEFAULT seed slugs missing on older orgs (does not overwrite existing). */
    async ensureMissingDefaultStatuses(organizationId) {
        const existing = await this.prisma.orgOrderStatus.findMany({
            where: { organizationId },
            select: { slug: true },
        });
        const known = new Set(existing.map((row) => row.slug));
        const missing = DEFAULT_ORG_ORDER_STATUSES.filter((status) => !known.has(status.slug));
        if (!missing.length)
            return;
        await this.prisma.orgOrderStatus.createMany({
            data: missing.map((status, index) => ({
                organizationId,
                slug: status.slug,
                label: status.label,
                labelBn: status.labelBn ?? null,
                color: status.color,
                group: status.group,
                parentSlug: status.parentSlug ?? null,
                displayMode: status.displayMode,
                showInSidebar: status.showInSidebar ?? null,
                showInNestedTabs: status.showInNestedTabs ?? null,
                sidebarOrder: status.sidebarOrder ?? null,
                isTerminal: status.isTerminal,
                isDefault: status.isDefault,
                isSystem: true,
                isActive: true,
                allowedTransitions: status.allowedTransitions,
                bulkActions: status.bulkActions,
                showInGroupByStatus: status.showInGroupByStatus,
                sortOrder: status.sidebarOrder ?? 100 + index,
            })),
            skipDuplicates: true,
        });
        for (const status of missing) {
            await this.syncFormOption(organizationId, status.slug, status.label);
        }
    }
    /**
     * One-time: enable Delete on every status bulk bar for orgs seeded before
     * this action existed. Skip once any status already has `delete` so Settings
     * hide/show stays sticky after admins customize.
     */
    async ensureDeleteBulkAction(organizationId) {
        const rows = await this.prisma.orgOrderStatus.findMany({
            where: { organizationId },
            select: { id: true, bulkActions: true },
        });
        if (rows.some((row) => Array.isArray(row.bulkActions) && row.bulkActions.includes('delete'))) {
            return;
        }
        for (const row of rows) {
            const cleaned = sanitizeBulkActions(row.bulkActions);
            await this.prisma.orgOrderStatus.update({
                where: { id: row.id },
                data: { bulkActions: [...cleaned, 'delete'] },
            });
        }
    }
    /** Ensure hold_followup exists on orgs seeded before workflow automation. */
    async ensureHoldFollowupStatus(organizationId) {
        const existing = await this.prisma.orgOrderStatus.findFirst({
            where: { organizationId, slug: 'hold_followup' },
        });
        if (!existing) {
            const seed = DEFAULT_ORG_ORDER_STATUSES.find((s) => s.slug === 'hold_followup');
            if (seed) {
                await this.prisma.orgOrderStatus.create({
                    data: {
                        organizationId,
                        slug: seed.slug,
                        label: seed.label,
                        color: seed.color,
                        group: seed.group,
                        displayMode: seed.displayMode,
                        sidebarOrder: seed.sidebarOrder ?? null,
                        isTerminal: seed.isTerminal,
                        isDefault: seed.isDefault,
                        isSystem: true,
                        isActive: true,
                        allowedTransitions: seed.allowedTransitions,
                        bulkActions: seed.bulkActions,
                        showInGroupByStatus: seed.showInGroupByStatus,
                        sortOrder: seed.sidebarOrder ?? 35,
                    },
                });
                await this.syncFormOption(organizationId, seed.slug, seed.label);
            }
        }
        const hold = await this.prisma.orgOrderStatus.findFirst({
            where: { organizationId, slug: 'hold' },
        });
        if (hold && !hold.allowedTransitions.includes('hold_followup')) {
            await this.prisma.orgOrderStatus.update({
                where: { id: hold.id },
                data: {
                    allowedTransitions: [...hold.allowedTransitions, 'hold_followup'],
                },
            });
        }
        const incomplete = await this.prisma.orgOrderStatus.findFirst({
            where: { organizationId, slug: 'incomplete' },
        });
        if (incomplete && !incomplete.allowedTransitions.includes('confirmed')) {
            await this.prisma.orgOrderStatus.update({
                where: { id: incomplete.id },
                data: {
                    allowedTransitions: ['confirmed', ...incomplete.allowedTransitions],
                },
            });
        }
    }
    /**
     * Place Courier Hold beside On Hold. Only fills a still-empty parent and the
     * seed sidebar slot so a later settings change is left alone.
     */
    async ensureCourierHoldPlacement(organizationId) {
        const [hold, row] = await Promise.all([
            this.prisma.orgOrderStatus.findFirst({
                where: { organizationId, slug: 'hold' },
            }),
            this.prisma.orgOrderStatus.findFirst({
                where: { organizationId, slug: 'courier_hold' },
            }),
        ]);
        if (hold && !hold.allowedTransitions.includes('courier_hold')) {
            await this.prisma.orgOrderStatus.update({
                where: { id: hold.id },
                data: {
                    allowedTransitions: [...hold.allowedTransitions, 'courier_hold'],
                },
            });
        }
        if (!row || !hold)
            return;
        const untouched = row.parentSlug == null &&
            row.sidebarOrder === 46 &&
            row.displayMode === 'sidebar_and_tab';
        if (!untouched)
            return;
        await this.prisma.orgOrderStatus.update({
            where: { id: row.id },
            data: {
                parentSlug: hold.parentSlug,
                sidebarOrder: (hold.sidebarOrder ?? 45) + 1,
            },
        });
    }
    /** Pull any whitelist-only form-option statuses into OrgOrderStatus as filter_only. */
    async importMissingFormOptionStatuses(organizationId) {
        const [existing, formStatuses] = await Promise.all([
            this.prisma.orgOrderStatus.findMany({
                where: { organizationId },
                select: { slug: true },
            }),
            this.prisma.orderFormOption.findMany({
                where: { organizationId, kind: 'status', isActive: true },
            }),
        ]);
        const known = new Set(existing.map((row) => row.slug));
        const missing = formStatuses.filter((row) => !known.has(row.value));
        if (missing.length === 0)
            return;
        await this.prisma.orgOrderStatus.createMany({
            data: missing.map((row, index) => ({
                organizationId,
                slug: row.value,
                label: row.label,
                color: 'hsl(174 58% 42%)',
                group: 'intake',
                displayMode: 'filter_only',
                isSystem: false,
                isActive: true,
                sortOrder: 200 + index,
                allowedTransitions: [],
                bulkActions: [],
            })),
            skipDuplicates: true,
        });
    }
    async syncFormOption(organizationId, value, label) {
        await this.prisma.orderFormOption.upsert({
            where: {
                organizationId_kind_value: { organizationId, kind: 'status', value },
            },
            create: {
                organizationId,
                kind: 'status',
                value,
                label,
                sortOrder: 0,
                isActive: true,
            },
            update: { label, isActive: true },
        });
    }
    async withOrderCounts(organizationId, statuses) {
        if (statuses.length === 0)
            return statuses;
        const counts = await this.prisma.order.groupBy({
            by: ['status'],
            where: { organizationId, deletedAt: null },
            _count: { _all: true },
        });
        const map = new Map(counts.map((row) => [row.status, row._count._all]));
        return statuses.map((status) => ({
            ...status,
            orderCount: map.get(status.slug) ?? 0,
        }));
    }
    /**
     * When a status slug changes, move all org-scoped references so lists,
     * transitions, and form options stay consistent.
     */
    async renameStatusReferences(organizationId, oldSlug, newSlug) {
        if (oldSlug === newSlug)
            return;
        await this.prisma.order.updateMany({
            where: { organizationId, status: oldSlug },
            data: { status: newSlug },
        });
        // Merge daily-stat rows that would collide, then rename the rest.
        await this.prisma.$executeRaw `
      UPDATE "OrderDailyStat" AS dst
      SET
        "orderCount" = dst."orderCount" + src."orderCount",
        "amountSum" = dst."amountSum" + src."amountSum",
        "submittedCount" = dst."submittedCount" + src."submittedCount"
      FROM "OrderDailyStat" AS src
      WHERE src."organizationId" = ${organizationId}
        AND src.status = ${oldSlug}
        AND dst."organizationId" = src."organizationId"
        AND dst.day = src.day
        AND dst."websiteStoreId" = src."websiteStoreId"
        AND dst.status = ${newSlug}
        AND dst.source = src.source
        AND dst."courierProvider" = src."courierProvider"
        AND dst."courierStatusSlug" = src."courierStatusSlug"
        AND dst."paymentStatus" = src."paymentStatus"
        AND dst.district = src.district
        AND dst."assignedUserId" = src."assignedUserId"
        AND dst."assignedAgentName" = src."assignedAgentName"
    `;
        await this.prisma.$executeRaw `
      DELETE FROM "OrderDailyStat" AS src
      WHERE src."organizationId" = ${organizationId}
        AND src.status = ${oldSlug}
        AND EXISTS (
          SELECT 1 FROM "OrderDailyStat" AS dst
          WHERE dst."organizationId" = src."organizationId"
            AND dst.day = src.day
            AND dst."websiteStoreId" = src."websiteStoreId"
            AND dst.status = ${newSlug}
            AND dst.source = src.source
            AND dst."courierProvider" = src."courierProvider"
            AND dst."courierStatusSlug" = src."courierStatusSlug"
            AND dst."paymentStatus" = src."paymentStatus"
            AND dst.district = src.district
            AND dst."assignedUserId" = src."assignedUserId"
            AND dst."assignedAgentName" = src."assignedAgentName"
        )
    `;
        await this.prisma.orderDailyStat.updateMany({
            where: { organizationId, status: oldSlug },
            data: { status: newSlug },
        });
        await this.prisma.orgOrderStatus.updateMany({
            where: { organizationId, parentSlug: oldSlug },
            data: { parentSlug: newSlug },
        });
        const withTransition = await this.prisma.orgOrderStatus.findMany({
            where: {
                organizationId,
                allowedTransitions: { has: oldSlug },
            },
            select: { id: true, allowedTransitions: true },
        });
        for (const row of withTransition) {
            const next = [
                ...new Set(row.allowedTransitions.map((item) => item === oldSlug ? newSlug : item)),
            ];
            await this.prisma.orgOrderStatus.update({
                where: { id: row.id },
                data: { allowedTransitions: next },
            });
        }
        const roles = await this.prisma.customRole.findMany({
            where: {
                organizationId,
                allowedOrderAccessSlugs: { has: oldSlug },
            },
            select: { id: true, allowedOrderAccessSlugs: true },
        });
        for (const role of roles) {
            const next = [
                ...new Set(role.allowedOrderAccessSlugs.map((item) => item === oldSlug ? newSlug : item)),
            ];
            await this.prisma.customRole.update({
                where: { id: role.id },
                data: { allowedOrderAccessSlugs: next },
            });
        }
        const oldOption = await this.prisma.orderFormOption.findFirst({
            where: { organizationId, kind: 'status', value: oldSlug },
        });
        if (oldOption) {
            const newExists = await this.prisma.orderFormOption.findFirst({
                where: { organizationId, kind: 'status', value: newSlug },
                select: { id: true },
            });
            if (newExists) {
                await this.prisma.orderFormOption.delete({ where: { id: oldOption.id } });
            }
            else {
                await this.prisma.orderFormOption.update({
                    where: { id: oldOption.id },
                    data: { value: newSlug },
                });
            }
        }
        const smsRows = await this.prisma.smsIntegration.findMany({
            where: { organizationId },
            select: { id: true, statusSmsMap: true },
        });
        for (const sms of smsRows) {
            const map = sms.statusSmsMap;
            if (!map || typeof map !== 'object' || Array.isArray(map))
                continue;
            const record = map;
            if (!(oldSlug in record))
                continue;
            const next = { ...record };
            next[newSlug] = next[oldSlug];
            delete next[oldSlug];
            await this.prisma.smsIntegration.update({
                where: { id: sms.id },
                data: { statusSmsMap: next },
            });
        }
    }
    async toDtoListWithBulkCleanup(rows) {
        const result = [];
        for (const row of rows) {
            const cleaned = sanitizeBulkActions(row.bulkActions);
            if (bulkActionsChanged(row.bulkActions, cleaned)) {
                await this.prisma.orgOrderStatus.update({
                    where: { id: row.id },
                    data: { bulkActions: cleaned },
                });
                row.bulkActions = cleaned;
            }
            result.push(this.toDto(row));
        }
        return result;
    }
    toDto(row) {
        return {
            id: row.id,
            slug: row.slug,
            label: row.label,
            labelBn: row.labelBn ?? undefined,
            color: row.color,
            group: row.group,
            parentSlug: row.parentSlug ?? undefined,
            displayMode: row.displayMode,
            showInSidebar: row.showInSidebar ?? undefined,
            showInNestedTabs: row.showInNestedTabs ?? undefined,
            sidebarOrder: row.sidebarOrder ?? undefined,
            isTerminal: row.isTerminal,
            isDefault: row.isDefault,
            isSystem: row.isSystem ?? false,
            allowedTransitions: row.allowedTransitions,
            bulkActions: sanitizeBulkActions(row.bulkActions),
            showInGroupByStatus: row.showInGroupByStatus,
        };
    }
};
exports.OrgOrderStatusesService = OrgOrderStatusesService;
exports.OrgOrderStatusesService = OrgOrderStatusesService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], OrgOrderStatusesService);
