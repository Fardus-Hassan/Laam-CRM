"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryCatalogService = exports.toNumber = exports.isUniqueConstraintError = exports.PRODUCT_CATEGORY_SEEDS = void 0;
exports.slugify = slugify;
exports.stockStatusFor = stockStatusFor;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const inventory_uom_service_1 = require("./inventory-uom.service");
const notifications_service_1 = require("./notifications.service");
// ─── Constants ──────────────────────────────────────────────────────────────
exports.PRODUCT_CATEGORY_SEEDS = [
    { slug: 'raw_material', label: 'Raw material' },
    { slug: 'packaging', label: 'Packaging' },
    { slug: 'other', label: 'Other' },
];
const MAX_BULK_IDS = 100;
const RECYCLE_RETENTION_DAYS = 30;
// ─── Helpers ────────────────────────────────────────────────────────────────
function slugify(input) {
    return (input
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64) || 'item');
}
function stockStatusFor(stock, reorderLevel) {
    if (stock <= 0)
        return 'out_of_stock';
    if (stock <= reorderLevel)
        return 'low_stock';
    return 'in_stock';
}
var inventory_shared_1 = require("./inventory-shared");
Object.defineProperty(exports, "isUniqueConstraintError", { enumerable: true, get: function () { return inventory_shared_1.isUniqueConstraintError; } });
Object.defineProperty(exports, "toNumber", { enumerable: true, get: function () { return inventory_shared_1.toNumber; } });
const inventory_shared_2 = require("./inventory-shared");
function toNullableNumber(value) {
    if (value == null)
        return null;
    return (0, inventory_shared_2.toNumber)(value);
}
function isPersistedVariantId(id) {
    return Boolean(id) && !id.startsWith('tmp-') && !id.startsWith('new-');
}
const productListInclude = {
    brand: { select: { id: true, name: true } },
    category: { select: { id: true, slug: true, label: true } },
    variants: {
        orderBy: { createdAt: 'asc' },
        include: {
            baseUom: { select: { id: true, code: true, name: true } },
        },
    },
};
const productInclude = {
    ...productListInclude,
    variants: {
        orderBy: { createdAt: 'asc' },
        include: {
            baseUom: { select: { id: true, code: true, name: true } },
        },
    },
};
// ─── Service ────────────────────────────────────────────────────────────────
let InventoryCatalogService = class InventoryCatalogService {
    constructor(prisma, uom, advanced, notifications) {
        this.prisma = prisma;
        this.uom = uom;
        this.advanced = advanced;
        this.notifications = notifications;
    }
    /** Sellable products at or below reorder level with stock still > 0 (sidebar badge). */
    async lowStockCount(organizationId) {
        const { summary } = await this.buildSummary(organizationId, 'sellable');
        return summary.lowStockCount;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.ForbiddenException('Organization context required');
        }
    }
    /** Org default warehouse id (creates MAIN if missing). Used when UI hides warehouse pickers. */
    async ensureDefaultWarehouseId(organizationId) {
        const warehouse = await this.advanced.ensureDefaultWarehouse(organizationId);
        return warehouse.id;
    }
    // ─── Brands ───────────────────────────────────────────────────────────────
    async listBrands(organizationId) {
        const rows = await this.prisma.productBrand.findMany({
            where: { organizationId, deletedAt: null },
            orderBy: [{ name: 'asc' }],
        });
        return rows.map((row) => this.toBrand(row));
    }
    async createBrand(organizationId, input, actor) {
        const name = input.name.trim();
        if (!name)
            throw new common_1.BadRequestException('Brand name is required');
        const slug = input.slug?.trim() ? slugify(input.slug) : slugify(name);
        try {
            const row = await this.prisma.$transaction(async (tx) => {
                const created = await tx.productBrand.create({
                    data: {
                        organizationId,
                        name,
                        slug,
                        description: input.description?.trim() || null,
                        isActive: input.isActive ?? true,
                    },
                });
                await this.logActivity(tx, organizationId, {
                    entityType: 'brand',
                    entityId: created.id,
                    action: 'created',
                    label: `Brand "${created.name}" created`,
                    actor,
                });
                return created;
            });
            return this.toBrand(row);
        }
        catch (error) {
            if ((0, inventory_shared_2.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A brand with this slug already exists');
            }
            throw error;
        }
    }
    async updateBrand(organizationId, id, input, actor) {
        const existing = await this.prisma.productBrand.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Brand not found');
        try {
            const row = await this.prisma.$transaction(async (tx) => {
                const updated = await tx.productBrand.update({
                    where: { id },
                    data: {
                        name: input.name?.trim(),
                        slug: input.slug !== undefined ? slugify(input.slug) : undefined,
                        description: input.description === undefined ? undefined : input.description.trim() || null,
                        isActive: input.isActive,
                    },
                });
                await this.logActivity(tx, organizationId, {
                    entityType: 'brand',
                    entityId: updated.id,
                    action: 'updated',
                    label: `Brand "${updated.name}" updated`,
                    actor,
                });
                return updated;
            });
            return this.toBrand(row);
        }
        catch (error) {
            if ((0, inventory_shared_2.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A brand with this slug already exists');
            }
            throw error;
        }
    }
    async deleteBrand(organizationId, id, actor) {
        const existing = await this.prisma.productBrand.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Brand not found');
        const inUse = await this.prisma.product.count({
            where: { brandId: id, deletedAt: null },
        });
        if (inUse > 0) {
            throw new common_1.BadRequestException('Cannot delete brand while active products reference it. Deactivate it instead.');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.productBrand.update({
                where: { id },
                data: { deletedAt: new Date(), isActive: false },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'brand',
                entityId: id,
                action: 'soft_deleted',
                label: `Brand "${existing.name}" archived`,
                actor,
            });
        });
    }
    async restoreBrand(organizationId, id, actor) {
        const existing = await this.prisma.productBrand.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Brand not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Brand is not archived');
        }
        const row = await this.prisma.$transaction(async (tx) => {
            const updated = await tx.productBrand.update({
                where: { id },
                data: { deletedAt: null, isActive: true },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'brand',
                entityId: id,
                action: 'restored',
                label: `Brand "${existing.name}" restored`,
                actor,
            });
            return updated;
        });
        return this.toBrand(row);
    }
    async hardDeleteBrand(organizationId, id, actor) {
        const existing = await this.prisma.productBrand.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Brand not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Archive the brand before permanently deleting it');
        }
        const activeRefs = await this.prisma.product.count({
            where: { brandId: id, deletedAt: null },
        });
        if (activeRefs > 0) {
            throw new common_1.BadRequestException('Cannot permanently delete brand while active products reference it');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.product.updateMany({ where: { brandId: id }, data: { brandId: null } });
            await tx.productBrand.delete({ where: { id } });
            await this.logActivity(tx, organizationId, {
                entityType: 'brand',
                entityId: id,
                action: 'hard_deleted',
                label: `Brand "${existing.name}" permanently deleted`,
                actor,
            });
        });
    }
    // ─── Categories ───────────────────────────────────────────────────────────
    /** Idempotent — safe to call concurrently thanks to skipDuplicates. */
    async ensureDefaultCategories(organizationId) {
        await this.prisma.orgCategory.createMany({
            data: exports.PRODUCT_CATEGORY_SEEDS.map((seed, index) => ({
                organizationId,
                kind: 'product',
                slug: seed.slug,
                label: seed.label,
                sortOrder: index,
                isActive: true,
                isSystem: seed.slug === 'other',
            })),
            skipDuplicates: true,
        });
        // Soft-deleted seeds still block unique slug — restore so RM/PM add can resolve them.
        await this.prisma.orgCategory.updateMany({
            where: {
                organizationId,
                kind: 'product',
                slug: { in: exports.PRODUCT_CATEGORY_SEEDS.map((seed) => seed.slug) },
                deletedAt: { not: null },
            },
            data: { deletedAt: null, isActive: true },
        });
    }
    async listCategories(organizationId, kind) {
        if (!kind || kind === 'product') {
            await this.ensureDefaultCategories(organizationId);
        }
        const rows = await this.prisma.orgCategory.findMany({
            where: { organizationId, deletedAt: null, ...(kind ? { kind } : {}) },
            orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
        });
        return rows.map((row) => this.toCategory(row));
    }
    async getCategory(organizationId, id) {
        const row = await this.prisma.orgCategory.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!row)
            throw new common_1.NotFoundException('Category not found');
        return this.toCategory(row);
    }
    async upsertCategory(organizationId, input, actor) {
        const label = input.label.trim();
        if (!label)
            throw new common_1.BadRequestException('Label is required');
        const slug = slugify(input.slug || label);
        // Soft-deleted seed categories (raw_material / packaging) block @@unique —
        // restore before create/update so RM/PM add never hits a dead slug row.
        if (input.kind === 'product') {
            await this.ensureDefaultCategories(organizationId);
        }
        if (input.id) {
            const existing = await this.prisma.orgCategory.findFirst({
                where: { id: input.id, organizationId, deletedAt: null },
            });
            if (!existing)
                throw new common_1.NotFoundException('Category not found');
            if (existing.isSystem && input.isSystem === false) {
                throw new common_1.BadRequestException('System categories cannot lose their system flag');
            }
            if (existing.isSystem && slug !== existing.slug) {
                throw new common_1.BadRequestException('System category slugs cannot be changed');
            }
            try {
                const row = await this.prisma.$transaction(async (tx) => {
                    const updated = await tx.orgCategory.update({
                        where: { id: existing.id },
                        data: {
                            label,
                            slug,
                            description: input.description === undefined
                                ? undefined
                                : input.description?.trim() || null,
                            sortOrder: input.sortOrder ?? existing.sortOrder,
                            isActive: input.isActive ?? existing.isActive,
                            // isSystem is server-controlled and never toggled by clients.
                        },
                    });
                    await this.logActivity(tx, organizationId, {
                        entityType: 'category',
                        entityId: updated.id,
                        action: 'updated',
                        label: `Category "${updated.label}" updated`,
                        actor,
                    });
                    return updated;
                });
                return this.toCategory(row);
            }
            catch (error) {
                if ((0, inventory_shared_2.isUniqueConstraintError)(error)) {
                    throw new common_1.ConflictException('A category with this slug already exists');
                }
                throw error;
            }
        }
        // Reuse active or soft-deleted row with the same slug (unique still holds after archive).
        const prior = await this.prisma.orgCategory.findFirst({
            where: { organizationId, kind: input.kind, slug },
        });
        if (prior) {
            const row = await this.prisma.$transaction(async (tx) => {
                const updated = await tx.orgCategory.update({
                    where: { id: prior.id },
                    data: {
                        label,
                        description: input.description === undefined
                            ? undefined
                            : input.description?.trim() || null,
                        sortOrder: input.sortOrder ?? prior.sortOrder,
                        isActive: input.isActive ?? true,
                        deletedAt: null,
                    },
                });
                await this.logActivity(tx, organizationId, {
                    entityType: 'category',
                    entityId: updated.id,
                    action: prior.deletedAt ? 'restored' : 'updated',
                    label: prior.deletedAt
                        ? `Category "${updated.label}" restored`
                        : `Category "${updated.label}" updated`,
                    actor,
                });
                return updated;
            });
            return this.toCategory(row);
        }
        try {
            const row = await this.prisma.$transaction(async (tx) => {
                const created = await tx.orgCategory.create({
                    data: {
                        organizationId,
                        kind: input.kind,
                        slug,
                        label,
                        description: input.description?.trim() || null,
                        sortOrder: input.sortOrder ?? 0,
                        isActive: input.isActive ?? true,
                        // Clients can never create system categories; only seeds do.
                        isSystem: false,
                    },
                });
                await this.logActivity(tx, organizationId, {
                    entityType: 'category',
                    entityId: created.id,
                    action: 'created',
                    label: `Category "${created.label}" created`,
                    actor,
                });
                return created;
            });
            return this.toCategory(row);
        }
        catch (error) {
            if (!(0, inventory_shared_2.isUniqueConstraintError)(error))
                throw error;
            // Race / soft-deleted row: reclaim instead of failing RM/PM add.
            const raced = await this.prisma.orgCategory.findFirst({
                where: { organizationId, kind: input.kind, slug },
            });
            if (!raced) {
                throw new common_1.ConflictException('A category with this slug already exists');
            }
            const row = await this.prisma.orgCategory.update({
                where: { id: raced.id },
                data: {
                    label,
                    description: input.description === undefined
                        ? undefined
                        : input.description?.trim() || null,
                    sortOrder: input.sortOrder ?? raced.sortOrder,
                    isActive: input.isActive ?? true,
                    deletedAt: null,
                },
            });
            return this.toCategory(row);
        }
    }
    async setCategoryActive(organizationId, id, isActive, actor) {
        const existing = await this.prisma.orgCategory.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Category not found');
        const row = await this.prisma.$transaction(async (tx) => {
            const updated = await tx.orgCategory.update({
                where: { id },
                data: { isActive },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'category',
                entityId: id,
                action: isActive ? 'activated' : 'deactivated',
                label: `Category "${existing.label}" ${isActive ? 'activated' : 'deactivated'}`,
                actor,
            });
            return updated;
        });
        return this.toCategory(row);
    }
    async deleteCategory(organizationId, id, actor) {
        const existing = await this.prisma.orgCategory.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!existing)
            throw new common_1.NotFoundException('Category not found');
        if (existing.isSystem) {
            throw new common_1.BadRequestException('System categories cannot be deleted');
        }
        const inUse = await this.prisma.product.count({
            where: { categoryId: id, deletedAt: null },
        });
        if (inUse > 0) {
            throw new common_1.BadRequestException('Cannot delete category while active products reference it. Deactivate it instead.');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.orgCategory.update({
                where: { id },
                data: { deletedAt: new Date(), isActive: false },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'category',
                entityId: id,
                action: 'soft_deleted',
                label: `Category "${existing.label}" archived`,
                actor,
            });
        });
    }
    async restoreCategory(organizationId, id, actor) {
        const existing = await this.prisma.orgCategory.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Category not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Category is not archived');
        }
        const row = await this.prisma.$transaction(async (tx) => {
            const updated = await tx.orgCategory.update({
                where: { id },
                data: { deletedAt: null, isActive: true },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'category',
                entityId: id,
                action: 'restored',
                label: `Category "${existing.label}" restored`,
                actor,
            });
            return updated;
        });
        return this.toCategory(row);
    }
    async hardDeleteCategory(organizationId, id, actor) {
        const existing = await this.prisma.orgCategory.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Category not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Archive the category before permanently deleting it');
        }
        if (existing.isSystem) {
            throw new common_1.BadRequestException('System categories cannot be permanently deleted');
        }
        const activeRefs = await this.prisma.product.count({
            where: { categoryId: id, deletedAt: null },
        });
        if (activeRefs > 0) {
            throw new common_1.BadRequestException('Cannot permanently delete category while active products reference it');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.product.updateMany({ where: { categoryId: id }, data: { categoryId: null } });
            await tx.orgCategory.delete({ where: { id } });
            await this.logActivity(tx, organizationId, {
                entityType: 'category',
                entityId: id,
                action: 'hard_deleted',
                label: `Category "${existing.label}" permanently deleted`,
                actor,
            });
        });
    }
    // ─── Products: list / get ─────────────────────────────────────────────────
    async listProducts(organizationId, query) {
        await this.ensureDefaultCategories(organizationId);
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(Math.max(1, query.pageSize ?? 20), 1000);
        const search = query.search?.trim();
        const catalog = query.catalog ?? 'all';
        const materialCategoryFilter = await this.materialCategoryWhere(organizationId, catalog);
        const where = {
            organizationId,
            deletedAt: null,
            ...(query.brandId ? { brandId: query.brandId } : {}),
            ...(query.category
                ? { category: { slug: query.category, organizationId, kind: 'product' } }
                : materialCategoryFilter),
            ...(search
                ? {
                    OR: [
                        { name: { contains: search, mode: 'insensitive' } },
                        { sku: { contains: search, mode: 'insensitive' } },
                        { variants: { some: { sku: { contains: search, mode: 'insensitive' } } } },
                        { tags: { has: search } },
                    ],
                }
                : {}),
        };
        if (query.filter === 'active') {
            where.status = 'active';
        }
        else if (query.filter === 'inactive') {
            where.status = { in: ['inactive', 'discontinued'] };
        }
        else if (query.filter === 'low_stock' || query.filter === 'out_of_stock') {
            const ids = await this.productIdsByStockStatus(organizationId, query.filter, catalog);
            if (ids.length === 0) {
                const summary = await this.buildSummary(organizationId, catalog);
                return {
                    items: [],
                    total: 0,
                    page,
                    pageSize,
                    summary: summary.summary,
                    filters: summary.filters,
                };
            }
            where.id = { in: ids };
        }
        const [total, rows, summaryData] = await Promise.all([
            this.prisma.product.count({ where }),
            this.prisma.product.findMany({
                where,
                include: productListInclude,
                orderBy: [{ updatedAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.buildSummary(organizationId, catalog),
        ]);
        const variantIds = rows.flatMap((row) => row.variants.map((v) => v.id));
        const mainQty = await this.mainWarehouseQtyByVariant(organizationId, variantIds);
        return {
            items: rows.map((row) => this.toListItem(row, {
                stockByVariant: Object.fromEntries(row.variants.map((v) => [v.id, mainQty.get(v.id) ?? 0])),
            })),
            total,
            page,
            pageSize,
            summary: summaryData.summary,
            filters: summaryData.filters,
        };
    }
    async getProduct(organizationId, id, options) {
        // Heal catalog↔warehouse gaps so UI and courier use the same on-hand qty.
        await this.repairProductWarehouseGaps(organizationId, id);
        const row = await this.prisma.product.findFirst({
            where: {
                id,
                organizationId,
                ...(options?.includeDeleted ? {} : { deletedAt: null }),
            },
            include: productInclude,
        });
        if (!row)
            throw new common_1.NotFoundException('Product not found');
        return this.toDetailWithWarehouse(organizationId, { ...row, activities: [] });
    }
    /**
     * Keep ProductVariant.stock in sync with MAIN warehouse only.
     * Never invent MAIN/FG stock from a higher catalog number.
     */
    async repairOrgWarehouseStockGaps(organizationId, _actor) {
        const variants = await this.prisma.productVariant.findMany({
            where: { organizationId, product: { deletedAt: null } },
            select: { id: true, productId: true, stock: true },
        });
        let repaired = 0;
        for (const variant of variants) {
            const changed = await this.prisma.$transaction(async (tx) => this.repairVariantWarehouseGap(tx, organizationId, {
                productId: variant.productId,
                variantId: variant.id,
                catalogStock: variant.stock,
            }));
            if (changed)
                repaired += 1;
        }
        return { repaired };
    }
    async repairProductWarehouseGaps(organizationId, productId, _actor) {
        const variants = await this.prisma.productVariant.findMany({
            where: { organizationId, productId },
            select: { id: true, productId: true, stock: true },
        });
        if (!variants.length)
            return;
        await this.prisma.$transaction(async (tx) => {
            for (const variant of variants) {
                await this.repairVariantWarehouseGap(tx, organizationId, {
                    productId: variant.productId,
                    variantId: variant.id,
                    catalogStock: variant.stock,
                });
            }
        });
    }
    async repairVariantWarehouseGap(tx, organizationId, input) {
        const warehouse = await this.advanced.ensureDefaultWarehouse(organizationId, tx);
        const level = await tx.inventoryStockLevel.findUnique({
            where: {
                warehouseId_variantId: {
                    warehouseId: warehouse.id,
                    variantId: input.variantId,
                },
            },
            select: { quantity: true },
        });
        const warehouseQty = Math.max(0, level?.quantity ?? 0);
        const catalog = Math.max(0, Math.trunc(input.catalogStock));
        // Source of truth = MAIN (FG Store / RM Store). Catalog follows warehouse.
        if (warehouseQty !== catalog) {
            await tx.productVariant.update({
                where: { id: input.variantId },
                data: { stock: warehouseQty },
            });
            return true;
        }
        return false;
    }
    /** MAIN warehouse on-hand by variant (FG Store for sellable products). */
    async mainWarehouseQtyByVariant(organizationId, variantIds) {
        const map = new Map();
        if (!variantIds.length)
            return map;
        const warehouse = await this.advanced.ensureDefaultWarehouse(organizationId);
        const levels = await this.prisma.inventoryStockLevel.findMany({
            where: {
                organizationId,
                warehouseId: warehouse.id,
                variantId: { in: variantIds },
            },
            select: { variantId: true, quantity: true },
        });
        for (const level of levels) {
            map.set(level.variantId, Math.max(0, level.quantity));
        }
        return map;
    }
    // ─── Products: create / update ────────────────────────────────────────────
    async createProduct(organizationId, input, actor) {
        await this.ensureDefaultCategories(organizationId);
        const name = input.name.trim();
        if (!name)
            throw new common_1.BadRequestException('Product name is required');
        const sku = input.sku.trim().toUpperCase();
        if (!sku)
            throw new common_1.BadRequestException('Product SKU is required');
        if (!input.variants?.length) {
            throw new common_1.BadRequestException('At least one variant is required');
        }
        this.assertUniqueVariantSkus(input.variants.map((v) => v.sku));
        const categoryId = await this.resolveCategoryId(organizationId, {
            categoryId: input.categoryId,
            slug: input.category,
            fallbackToOther: true,
        });
        if (input.brandId) {
            await this.requireBrand(organizationId, input.brandId);
        }
        try {
            const productId = await this.prisma.$transaction(async (tx) => {
                const product = await tx.product.create({
                    data: {
                        organizationId,
                        name,
                        sku,
                        brandId: input.brandId || null,
                        categoryId,
                        description: input.description?.trim() || null,
                        imageUrl: input.imageUrl?.trim() || null,
                        imageKey: input.imageKey?.trim() || null,
                        status: input.status ?? 'active',
                        reorderLevel: input.reorderLevel ?? 5,
                        supplierName: input.supplierName?.trim() || null,
                        notes: input.notes?.trim() || null,
                        tags: input.tags ?? [],
                    },
                });
                // Sellable FG stock only enters via Production → FG Store (or explicit adjust).
                // Materials may still open with purchase/receive; never invent sellable from form.
                const categoryMeta = categoryId
                    ? await tx.orgCategory.findFirst({
                        where: { id: categoryId, organizationId },
                        select: { slug: true, label: true },
                    })
                    : null;
                const isMaterial = (0, types_1.isMaterialCategorySlug)(categoryMeta?.slug, categoryMeta?.label);
                for (const v of input.variants) {
                    const barcode = v.barcode?.trim() || null;
                    const baseUomId = await this.uom.resolveVariantBaseUomId(organizationId, {
                        baseUomId: v.baseUomId,
                        baseUomCode: v.baseUomCode,
                    }, tx);
                    const openingStock = isMaterial
                        ? Math.max(0, Math.trunc(v.stock ?? 0))
                        : 0;
                    const variant = await tx.productVariant.create({
                        data: {
                            organizationId,
                            productId: product.id,
                            label: v.label.trim() || 'Standard',
                            sku: v.sku.trim().toUpperCase(),
                            barcode,
                            baseUomId,
                            salePrice: new client_1.Prisma.Decimal(v.salePrice),
                            costPrice: v.costPrice != null ? new client_1.Prisma.Decimal(v.costPrice) : null,
                            weightKg: Number(v.weightKg ?? 0.5) > 0 ? Number(v.weightKg ?? 0.5) : 0.5,
                            stock: openingStock,
                            reorderLevel: v.reorderLevel ?? input.reorderLevel ?? 5,
                        },
                    });
                    if (openingStock > 0) {
                        let warehouse = await tx.warehouse.findFirst({
                            where: { organizationId, isDefault: true },
                        });
                        if (!warehouse) {
                            warehouse = await tx.warehouse.create({
                                data: {
                                    organizationId,
                                    code: 'MAIN',
                                    name: 'Main warehouse',
                                    isDefault: true,
                                    isActive: true,
                                },
                            });
                        }
                        await tx.inventoryStockLevel.create({
                            data: {
                                organizationId,
                                warehouseId: warehouse.id,
                                variantId: variant.id,
                                quantity: openingStock,
                            },
                        });
                        await tx.inventoryStockMovement.create({
                            data: {
                                organizationId,
                                productId: product.id,
                                variantId: variant.id,
                                warehouseId: warehouse.id,
                                delta: openingStock,
                                previousStock: 0,
                                newStock: openingStock,
                                unitCost: variant.costPrice,
                                valueDelta: variant.costPrice == null
                                    ? null
                                    : new client_1.Prisma.Decimal(openingStock).mul(variant.costPrice),
                                reason: 'initial_stock',
                                note: 'Opening stock on material creation',
                                actorUserId: actor?.userId ?? null,
                                actorName: actor?.name ?? null,
                            },
                        });
                    }
                }
                await this.logActivity(tx, organizationId, {
                    entityType: 'product',
                    entityId: product.id,
                    productId: product.id,
                    action: 'created',
                    label: `Product "${product.name}" created`,
                    description: `SKU ${product.sku}, ${input.variants.length} variant(s)`,
                    actor,
                });
                return product.id;
            });
            return this.getProduct(organizationId, productId);
        }
        catch (error) {
            if ((0, inventory_shared_2.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A product or variant with this SKU already exists');
            }
            throw error;
        }
    }
    /**
     * Catalog edit. Variant handling:
     * - existing variants (persisted ids) are updated in place: label / sku /
     *   prices / reorderLevel. An absolute `stock` value in the payload is
     *   treated as an admin stock correction — it is applied and a
     *   `catalog_edit` InventoryStockMovement is written for the difference.
     * - variants missing from the payload are deleted (their movements cascade).
     * - variants with tmp-/new-/no ids are created (with an `initial_stock`
     *   movement when stock > 0).
     * - `stockAdjustment` (legacy) is still honored: it delegates to the same
     *   ledger-backed adjustment logic inside this transaction, before variant
     *   upserts. Prefer calling adjustStock() directly.
     */
    async updateProduct(organizationId, id, input, actor) {
        const existing = await this.prisma.product.findFirst({
            where: { id, organizationId, deletedAt: null },
            include: { variants: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Product not found');
        if (input.brandId) {
            await this.requireBrand(organizationId, input.brandId, {
                currentBrandId: existing.brandId,
            });
        }
        let categoryId;
        if (input.categoryId !== undefined) {
            categoryId = await this.resolveCategoryId(organizationId, {
                categoryId: input.categoryId,
                currentCategoryId: existing.categoryId,
            });
        }
        else if (input.category) {
            categoryId = await this.resolveCategoryId(organizationId, {
                slug: input.category,
                currentCategoryId: existing.categoryId,
            });
        }
        if (input.variants) {
            if (input.variants.length === 0) {
                throw new common_1.BadRequestException('At least one variant is required');
            }
            this.assertUniqueVariantSkus(input.variants.map((v) => v.sku));
        }
        try {
            await this.prisma.$transaction(async (tx) => {
                // Legacy stock adjustment support — same ledger path as adjustStock().
                if (input.stockAdjustment && input.stockAdjustment.delta !== 0) {
                    await this.applyStockDelta(tx, organizationId, existing.id, {
                        variantId: input.stockAdjustment.variantId,
                        delta: input.stockAdjustment.delta,
                        reason: input.stockAdjustment.reason || 'manual_adjustment',
                    }, actor);
                }
                if (input.variants) {
                    const incomingIds = new Set(input.variants.map((v) => v.id).filter(isPersistedVariantId));
                    const toDelete = existing.variants.filter((v) => !incomingIds.has(v.id));
                    if (toDelete.length) {
                        await tx.productVariant.deleteMany({
                            where: { id: { in: toDelete.map((v) => v.id) }, organizationId },
                        });
                    }
                    for (const v of input.variants) {
                        const persistedId = isPersistedVariantId(v.id) && existing.variants.some((ev) => ev.id === v.id)
                            ? v.id
                            : null;
                        if (persistedId) {
                            const baseUomId = await this.uom.resolveVariantBaseUomId(organizationId, {
                                baseUomId: v.baseUomId,
                                baseUomCode: v.baseUomCode,
                            }, tx);
                            await tx.productVariant.update({
                                where: { id: persistedId },
                                data: {
                                    label: v.label.trim() || 'Standard',
                                    sku: v.sku.trim().toUpperCase(),
                                    barcode: v.barcode?.trim() || null,
                                    baseUomId,
                                    salePrice: new client_1.Prisma.Decimal(v.salePrice),
                                    costPrice: v.costPrice != null ? new client_1.Prisma.Decimal(v.costPrice) : null,
                                    weightKg: v.weightKg != null && Number(v.weightKg) > 0
                                        ? Number(v.weightKg)
                                        : undefined,
                                    reorderLevel: v.reorderLevel ?? existing.reorderLevel,
                                },
                            });
                            // On-hand lives in MAIN warehouse (FG / Store). Catalog edit never invents stock.
                        }
                        else {
                            const baseUomId = await this.uom.resolveVariantBaseUomId(organizationId, {
                                baseUomId: v.baseUomId,
                                baseUomCode: v.baseUomCode,
                            }, tx);
                            await tx.productVariant.create({
                                data: {
                                    organizationId,
                                    productId: existing.id,
                                    label: v.label.trim() || 'Standard',
                                    sku: v.sku.trim().toUpperCase(),
                                    barcode: v.barcode?.trim() || null,
                                    baseUomId,
                                    salePrice: new client_1.Prisma.Decimal(v.salePrice),
                                    costPrice: v.costPrice != null ? new client_1.Prisma.Decimal(v.costPrice) : null,
                                    weightKg: Number(v.weightKg ?? 0.5) > 0 ? Number(v.weightKg ?? 0.5) : 0.5,
                                    stock: 0,
                                    reorderLevel: v.reorderLevel ?? existing.reorderLevel,
                                },
                            });
                        }
                    }
                }
                await tx.product.update({
                    where: { id },
                    data: {
                        name: input.name?.trim(),
                        sku: input.sku?.trim().toUpperCase(),
                        brandId: input.brandId === undefined ? undefined : input.brandId,
                        categoryId: categoryId === undefined ? undefined : categoryId,
                        description: input.description === undefined ? undefined : input.description.trim() || null,
                        imageUrl: input.imageUrl === undefined ? undefined : input.imageUrl.trim() || null,
                        imageKey: input.imageKey === undefined
                            ? undefined
                            : input.imageKey?.trim() || null,
                        status: input.status,
                        reorderLevel: input.reorderLevel,
                        supplierName: input.supplierName === undefined
                            ? undefined
                            : input.supplierName.trim() || null,
                        notes: input.notes === undefined ? undefined : input.notes.trim() || null,
                        tags: input.tags,
                    },
                });
                await this.logActivity(tx, organizationId, {
                    entityType: 'product',
                    entityId: id,
                    productId: id,
                    action: 'updated',
                    label: `Product "${input.name?.trim() || existing.name}" updated`,
                    actor,
                });
            });
        }
        catch (error) {
            if ((0, inventory_shared_2.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A product or variant with this SKU already exists');
            }
            throw error;
        }
        return this.getProduct(organizationId, id);
    }
    // ─── Products: stock ──────────────────────────────────────────────────────
    async adjustStock(organizationId, productId, input, actor) {
        if (!Number.isInteger(input.delta) || input.delta === 0) {
            throw new common_1.BadRequestException('Delta must be a non-zero integer');
        }
        await this.prisma.$transaction(async (tx) => {
            const product = await tx.product.findFirst({
                where: { id: productId, organizationId, deletedAt: null },
                select: { id: true },
            });
            if (!product)
                throw new common_1.NotFoundException('Product not found');
            let variantId = input.variantId;
            if (!variantId) {
                const first = await tx.productVariant.findFirst({
                    where: { productId, organizationId },
                    orderBy: { createdAt: 'asc' },
                    select: { id: true },
                });
                if (!first)
                    throw new common_1.BadRequestException('Product has no variants to adjust');
                variantId = first.id;
            }
            const qty = Math.abs(input.delta);
            if (input.delta < 0) {
                const writeoffReasons = ['damage', 'expiry', 'theft_loss', 'gift_sample'];
                await this.advanced.consumeStock(tx, organizationId, {
                    productId,
                    variantId,
                    quantity: qty,
                    preferFefo: true,
                    reason: input.reason,
                    note: input.note,
                    sourceType: 'stock_adjustment',
                    sourceId: productId,
                    actor,
                    journalKind: writeoffReasons.includes(input.reason) ? 'writeoff' : undefined,
                    journalEventKey: `writeoff:${productId}:${variantId}:${Date.now()}`,
                    journalDescription: `Stock write-off (${input.reason})`,
                });
            }
            else {
                await this.advanced.receiveStock(tx, organizationId, {
                    productId,
                    variantId,
                    quantity: qty,
                    createLot: true,
                    lot: { lotNumber: `ADJ-${Date.now().toString(36)}` },
                    reason: input.reason,
                    note: input.note,
                    sourceType: 'stock_adjustment',
                    sourceId: productId,
                    actor,
                });
            }
            await this.logActivity(tx, organizationId, {
                entityType: 'product',
                entityId: productId,
                productId,
                action: 'stock_adjusted',
                label: `Stock ${input.delta > 0 ? '+' : ''}${input.delta} (${input.reason})`,
                actor,
            });
        });
        const detail = await this.getProduct(organizationId, productId);
        if (detail.stockStatus === 'low_stock' ||
            detail.stockStatus === 'out_of_stock') {
            this.scheduleLowStockChecks(organizationId, [productId]);
        }
        return detail;
    }
    async listStockMovements(organizationId, productId, query) {
        const product = await this.prisma.product.findFirst({
            where: { id: productId, organizationId },
            select: { id: true },
        });
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(Math.max(1, query.pageSize ?? 20), 1000);
        const where = { organizationId, productId };
        const [total, rows] = await Promise.all([
            this.prisma.inventoryStockMovement.count({ where }),
            this.prisma.inventoryStockMovement.findMany({
                where,
                include: { variant: { select: { label: true, sku: true } } },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => ({
                id: row.id,
                productId: row.productId,
                variantId: row.variantId,
                variantLabel: row.variant?.label,
                variantSku: row.variant?.sku,
                delta: row.delta,
                previousStock: row.previousStock,
                newStock: row.newStock,
                reason: row.reason,
                note: row.note ?? undefined,
                actorName: row.actorName ?? undefined,
                createdAt: row.createdAt.toISOString(),
            })),
            total,
            page,
            pageSize,
        };
    }
    async listProductActivities(organizationId, productId, query) {
        const product = await this.prisma.product.findFirst({
            where: { id: productId, organizationId },
            select: { id: true },
        });
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(Math.max(1, query.pageSize ?? 10), 1000);
        const where = {
            organizationId,
            OR: [{ productId }, { entityType: 'product', entityId: productId }],
        };
        const [total, rows] = await Promise.all([
            this.prisma.catalogActivity.count({ where }),
            this.prisma.catalogActivity.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((activity) => ({
                id: activity.id,
                label: activity.label,
                description: activity.description ?? undefined,
                timestamp: activity.createdAt.toISOString(),
                actorName: activity.actorName ?? undefined,
            })),
            total,
            page,
            pageSize,
        };
    }
    // ─── Products: delete / restore ───────────────────────────────────────────
    async softDeleteProduct(organizationId, id, actor) {
        const existing = await this.prisma.product.findFirst({
            where: { id, organizationId, deletedAt: null },
            include: { category: { select: { slug: true, label: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Product not found');
        const isMaterial = (0, types_1.isMaterialCategorySlug)(existing.category?.slug, existing.category?.label);
        // Used RM/PM must stay for ledger/history — deactivate instead of delete.
        if (isMaterial) {
            const [movementCount, purchaseLineCount] = await Promise.all([
                this.prisma.inventoryStockMovement.count({
                    where: { organizationId, productId: id },
                }),
                this.prisma.inventoryPurchaseLine.count({
                    where: { productId: id, purchase: { organizationId } },
                }),
            ]);
            let linkedUses = false;
            if (movementCount === 0 && purchaseLineCount === 0) {
                const productIdInJsonArray = (value) => {
                    if (!Array.isArray(value))
                        return false;
                    return value.some((row) => row &&
                        typeof row === 'object' &&
                        'productId' in row &&
                        row.productId === id);
                };
                const [recipes, batches] = await Promise.all([
                    this.prisma.mixerRecipe.findMany({
                        where: { organizationId },
                        select: { inputs: true },
                    }),
                    this.prisma.productionBatch.findMany({
                        where: {
                            organizationId,
                            status: { in: ['pending', 'approved'] },
                        },
                        select: { result: true, payload: true },
                        take: 500,
                        orderBy: { createdAt: 'desc' },
                    }),
                ]);
                linkedUses =
                    recipes.some((recipe) => productIdInJsonArray(recipe.inputs)) ||
                        batches.some((batch) => {
                            const result = batch.result;
                            const payload = batch.payload;
                            return (productIdInJsonArray(result?.inputs) ||
                                productIdInJsonArray(payload?.rawMaterials));
                        });
            }
            if (movementCount > 0 || purchaseLineCount > 0 || linkedUses) {
                throw new common_1.ConflictException('This RM/PM has been used (purchase, stock, or production) and cannot be deleted. Deactivate it instead.');
            }
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id },
                data: { deletedAt: new Date(), status: 'discontinued' },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'product',
                entityId: id,
                productId: id,
                action: 'soft_deleted',
                label: `Product "${existing.name}" archived`,
                actor,
            });
        });
    }
    /** Kept for existing controllers: delete = soft delete. */
    async deleteProduct(organizationId, id, actor) {
        return this.softDeleteProduct(organizationId, id, actor);
    }
    async restoreProduct(organizationId, id, actor) {
        const existing = await this.prisma.product.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Product not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Product is not archived');
        }
        // The (organizationId, sku) unique constraint also covers soft-deleted
        // rows, so a conflicting active product cannot exist — but check anyway
        // in case the constraint semantics ever change.
        const conflict = await this.prisma.product.findFirst({
            where: { organizationId, sku: existing.sku, deletedAt: null, NOT: { id } },
            select: { id: true },
        });
        if (conflict) {
            throw new common_1.ConflictException('Another product with this SKU already exists');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id },
                data: { deletedAt: null, status: 'inactive' },
            });
            await this.logActivity(tx, organizationId, {
                entityType: 'product',
                entityId: id,
                productId: id,
                action: 'restored',
                label: `Product "${existing.name}" restored`,
                actor,
            });
        });
        return this.getProduct(organizationId, id);
    }
    async hardDeleteProduct(organizationId, id, actor) {
        const existing = await this.prisma.product.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Product not found');
        if (!existing.deletedAt) {
            throw new common_1.BadRequestException('Archive the product before permanently deleting it');
        }
        await this.prisma.$transaction(async (tx) => {
            // Variants / movements / product-linked activities cascade via FK.
            await tx.product.delete({ where: { id } });
            await this.logActivity(tx, organizationId, {
                entityType: 'product',
                entityId: id,
                action: 'hard_deleted',
                label: `Product "${existing.name}" permanently deleted`,
                actor,
            });
        });
    }
    // ─── Recycle bin ──────────────────────────────────────────────────────────
    async listRecycleBin(organizationId, query) {
        const search = query?.search?.trim().toLowerCase();
        const typeFilter = query?.entityType;
        const items = [];
        const includeProducts = !typeFilter || typeFilter === 'product';
        const includeBrands = !typeFilter || typeFilter === 'brand';
        const includeCategories = !typeFilter || typeFilter === 'category';
        if (includeProducts) {
            const products = await this.prisma.product.findMany({
                where: { organizationId, deletedAt: { not: null } },
                orderBy: { deletedAt: 'desc' },
                include: {
                    brand: { select: { name: true } },
                    category: { select: { label: true } },
                },
            });
            const activities = await this.latestSoftDeleteActors(organizationId, 'product', products.map((p) => p.id));
            for (const product of products) {
                const deletedAt = product.deletedAt;
                items.push({
                    id: `product:${product.id}`,
                    entityType: 'product',
                    entityId: product.id,
                    title: product.name,
                    subtitle: [product.sku, product.brand?.name, product.category?.label]
                        .filter(Boolean)
                        .join(' · '),
                    deletedBy: activities.get(product.id) ?? 'Unknown',
                    deletedAt: deletedAt.toISOString(),
                    purgeAt: this.purgeAt(deletedAt).toISOString(),
                });
            }
        }
        if (includeBrands) {
            const brands = await this.prisma.productBrand.findMany({
                where: { organizationId, deletedAt: { not: null } },
                orderBy: { deletedAt: 'desc' },
            });
            const activities = await this.latestSoftDeleteActors(organizationId, 'brand', brands.map((b) => b.id));
            for (const brand of brands) {
                const deletedAt = brand.deletedAt;
                items.push({
                    id: `brand:${brand.id}`,
                    entityType: 'brand',
                    entityId: brand.id,
                    title: brand.name,
                    subtitle: brand.slug,
                    deletedBy: activities.get(brand.id) ?? 'Unknown',
                    deletedAt: deletedAt.toISOString(),
                    purgeAt: this.purgeAt(deletedAt).toISOString(),
                });
            }
        }
        if (includeCategories) {
            const categories = await this.prisma.orgCategory.findMany({
                where: { organizationId, deletedAt: { not: null } },
                orderBy: { deletedAt: 'desc' },
            });
            const activities = await this.latestSoftDeleteActors(organizationId, 'category', categories.map((c) => c.id));
            for (const category of categories) {
                const deletedAt = category.deletedAt;
                items.push({
                    id: `category:${category.id}`,
                    entityType: 'category',
                    entityId: category.id,
                    title: category.label,
                    subtitle: `${category.kind} · ${category.slug}`,
                    deletedBy: activities.get(category.id) ?? 'Unknown',
                    deletedAt: deletedAt.toISOString(),
                    purgeAt: this.purgeAt(deletedAt).toISOString(),
                });
            }
        }
        const filtered = search
            ? items.filter((item) => item.title.toLowerCase().includes(search) ||
                item.subtitle?.toLowerCase().includes(search) ||
                item.deletedBy.toLowerCase().includes(search))
            : items;
        return filtered.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
    }
    async restoreRecycleItem(organizationId, recycleId, actor) {
        const { entityType, entityId } = this.parseRecycleId(recycleId);
        if (entityType === 'product') {
            await this.restoreProduct(organizationId, entityId, actor);
            return;
        }
        if (entityType === 'brand') {
            await this.restoreBrand(organizationId, entityId, actor);
            return;
        }
        if (entityType === 'category') {
            await this.restoreCategory(organizationId, entityId, actor);
            return;
        }
        throw new common_1.BadRequestException(`Restore is not supported for ${entityType} yet`);
    }
    async purgeRecycleItem(organizationId, recycleId, actor) {
        const { entityType, entityId } = this.parseRecycleId(recycleId);
        if (entityType === 'product') {
            await this.hardDeleteProduct(organizationId, entityId, actor);
            return;
        }
        if (entityType === 'brand') {
            await this.hardDeleteBrand(organizationId, entityId, actor);
            return;
        }
        if (entityType === 'category') {
            await this.hardDeleteCategory(organizationId, entityId, actor);
            return;
        }
        throw new common_1.BadRequestException(`Purge is not supported for ${entityType} yet`);
    }
    parseRecycleId(recycleId) {
        const separator = recycleId.indexOf(':');
        if (separator <= 0) {
            // Backward-compatible: bare UUID treated as product.
            return { entityType: 'product', entityId: recycleId };
        }
        const entityType = recycleId.slice(0, separator);
        const entityId = recycleId.slice(separator + 1);
        if (!entityId || !['product', 'brand', 'category', 'order', 'customer', 'lead', 'contact'].includes(entityType)) {
            throw new common_1.BadRequestException('Invalid recycle bin item id');
        }
        return { entityType, entityId };
    }
    purgeAt(deletedAt) {
        const at = new Date(deletedAt);
        at.setDate(at.getDate() + RECYCLE_RETENTION_DAYS);
        return at;
    }
    async latestSoftDeleteActors(organizationId, entityType, entityIds) {
        const map = new Map();
        if (!entityIds.length)
            return map;
        const rows = await this.prisma.catalogActivity.findMany({
            where: {
                organizationId,
                entityType,
                entityId: { in: entityIds },
                action: 'soft_deleted',
            },
            orderBy: { createdAt: 'desc' },
            select: { entityId: true, actorName: true },
        });
        for (const row of rows) {
            if (!map.has(row.entityId)) {
                map.set(row.entityId, row.actorName?.trim() || 'Unknown');
            }
        }
        return map;
    }
    // ─── Products: bulk ───────────────────────────────────────────────────────
    async bulkProductAction(organizationId, payload, actor) {
        const ids = [...new Set(payload.productIds.filter(Boolean))];
        if (ids.length === 0) {
            throw new common_1.BadRequestException('No product ids provided');
        }
        if (ids.length > MAX_BULK_IDS) {
            throw new common_1.BadRequestException(`At most ${MAX_BULK_IDS} products per bulk action`);
        }
        const categoryId = payload.category
            ? await this.resolveCategoryId(organizationId, { slug: payload.category })
            : undefined;
        let successCount = 0;
        const errors = [];
        for (const id of ids) {
            try {
                await this.prisma.$transaction(async (tx) => {
                    const product = await tx.product.findFirst({
                        where: { id, organizationId, deletedAt: null },
                        include: { variants: { orderBy: { createdAt: 'asc' } } },
                    });
                    if (!product)
                        throw new common_1.NotFoundException('Product not found');
                    const data = {};
                    if (payload.status)
                        data.status = payload.status;
                    if (categoryId)
                        data.category = { connect: { id: categoryId } };
                    if (Object.keys(data).length > 0) {
                        await tx.product.update({ where: { id }, data });
                    }
                    if (typeof payload.stockDelta === 'number' && payload.stockDelta !== 0) {
                        await this.applyStockDelta(tx, organizationId, id, { delta: payload.stockDelta, reason: 'bulk_adjustment' }, actor);
                    }
                    await this.logActivity(tx, organizationId, {
                        entityType: 'product',
                        entityId: id,
                        productId: id,
                        action: 'bulk_updated',
                        label: `Product "${product.name}" bulk-updated`,
                        actor,
                    });
                });
                successCount += 1;
            }
            catch (error) {
                errors.push({
                    id,
                    message: error instanceof Error ? error.message : 'Update failed',
                });
            }
        }
        return {
            successCount,
            failedCount: errors.length,
            errors,
            message: `Updated ${successCount} product(s)`,
        };
    }
    // ─── Internal: stock ledger ───────────────────────────────────────────────
    /**
     * Applies a stock delta atomically inside an existing transaction. The
     * negative-stock guard lives in the updateMany WHERE clause so concurrent
     * decrements cannot drive stock below zero (optimistic "FOR UPDATE").
     */
    async applyStockDelta(tx, organizationId, productId, input, actor) {
        let variantId = input.variantId;
        if (!variantId) {
            const first = await tx.productVariant.findFirst({
                where: { productId, organizationId },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
            });
            if (!first)
                throw new common_1.BadRequestException('Product has no variants to adjust');
            variantId = first.id;
        }
        const result = await tx.productVariant.updateMany({
            where: {
                id: variantId,
                productId,
                organizationId,
                ...(input.delta < 0 ? { stock: { gte: -input.delta } } : {}),
            },
            data: { stock: { increment: input.delta } },
        });
        if (result.count !== 1) {
            const exists = await tx.productVariant.findFirst({
                where: { id: variantId, productId, organizationId },
                select: { id: true },
            });
            if (!exists)
                throw new common_1.NotFoundException('Variant not found');
            throw new common_1.BadRequestException('Insufficient stock for this adjustment');
        }
        const updated = await tx.productVariant.findUniqueOrThrow({
            where: { id: variantId },
            select: { stock: true, label: true },
        });
        const newStock = updated.stock;
        const previousStock = newStock - input.delta;
        await tx.inventoryStockMovement.create({
            data: {
                organizationId,
                productId,
                variantId,
                delta: input.delta,
                previousStock,
                newStock,
                reason: input.reason || 'manual_adjustment',
                note: input.note?.trim() || null,
                actorUserId: actor?.userId ?? null,
                actorName: actor?.name ?? null,
            },
        });
        await this.logActivity(tx, organizationId, {
            entityType: 'variant',
            entityId: variantId,
            productId,
            action: 'stock_adjusted',
            label: `Stock ${input.delta > 0 ? '+' : ''}${input.delta} on "${updated.label}"`,
            description: `${previousStock} → ${newStock} (${input.reason})`,
            actor,
        });
    }
    /**
     * Decrements (or restores) stock for order lines — warehouse + FEFO lots + COGS.
     * Positive `sign` restores; negative consumes.
     */
    async applyOrderStockDeltas(tx, organizationId, lines, options) {
        for (const line of lines) {
            if (!line.productId || line.quantity <= 0)
                continue;
            let variantId = line.variantId ?? undefined;
            if (!variantId) {
                const first = await tx.productVariant.findFirst({
                    where: { productId: line.productId, organizationId },
                    orderBy: { createdAt: 'asc' },
                    select: { id: true },
                });
                if (!first) {
                    throw new common_1.BadRequestException(`Product "${line.productName}" has no variants for stock movement`);
                }
                variantId = first.id;
            }
            const note = `Order ${options.orderNumber} · ${line.productName}`;
            const sourceId = options.orderId ?? options.orderNumber;
            if (options.sign < 0) {
                await this.advanced.consumeStock(tx, organizationId, {
                    productId: line.productId,
                    variantId,
                    quantity: line.quantity,
                    warehouseId: options.warehouseId,
                    preferFefo: true,
                    reason: 'order_sale',
                    note,
                    sourceType: 'order',
                    sourceId,
                    actor: options.actor,
                    journalKind: 'sale_cogs',
                    journalEventKey: `sale-cogs:${sourceId}:${variantId}`,
                    journalDescription: `COGS ${options.orderNumber} · ${line.productName}`,
                });
            }
            else {
                // Reverse COGS for restock — scale original sale_cogs by restocked qty.
                const saleKey = `sale-cogs:${sourceId}:${variantId}`;
                const saleJournal = await tx.accountingJournalEntry.findFirst({
                    where: { organizationId, eventKey: saleKey },
                    include: { lines: { select: { debit: true } } },
                });
                let unitCost;
                let journalAmount;
                if (saleJournal) {
                    const originalAmount = saleJournal.lines.reduce((max, l) => Math.max(max, Number(l.debit || 0)), 0);
                    const soldLine = options.orderId
                        ? await tx.orderItem.findFirst({
                            where: {
                                orderId: options.orderId,
                                OR: [{ variantId }, { productId: line.productId }],
                            },
                            select: { quantity: true, returnedQuantity: true },
                        })
                        : null;
                    const soldQty = Math.max(1, soldLine?.quantity ?? line.quantity);
                    unitCost = originalAmount / soldQty;
                    journalAmount = unitCost * line.quantity;
                    const alreadyReturned = soldLine?.returnedQuantity ?? 0;
                    // Lot numbers must be unique per variant — reuse after cancel/rebook/status
                    // bounce used to fail with Prisma unique constraint on InventoryLot.
                    const lotSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
                    await this.advanced.receiveStock(tx, organizationId, {
                        productId: line.productId,
                        variantId,
                        quantity: line.quantity,
                        unitCost,
                        warehouseId: options.warehouseId,
                        createLot: true,
                        lot: {
                            lotNumber: `RST-${options.orderNumber}-${variantId.slice(0, 6)}-${alreadyReturned}+${line.quantity}-${lotSuffix}`.slice(0, 64),
                        },
                        reason: 'order_restock',
                        note,
                        sourceType: 'order',
                        sourceId,
                        actor: options.actor,
                        journalKind: 'sale_cogs_reversal',
                        journalEventKey: `sale-cogs-rev:${sourceId}:${variantId}:from${alreadyReturned}:q${line.quantity}:${lotSuffix}`,
                        journalDescription: `COGS reverse ${options.orderNumber} · ${line.productName}`,
                        journalAmount,
                    });
                }
                else {
                    const lotSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
                    await this.advanced.receiveStock(tx, organizationId, {
                        productId: line.productId,
                        variantId,
                        quantity: line.quantity,
                        warehouseId: options.warehouseId,
                        createLot: true,
                        lot: {
                            lotNumber: `RST-${options.orderNumber}-${variantId.slice(0, 6)}-${line.quantity}-${lotSuffix}`.slice(0, 64),
                        },
                        reason: 'order_restock',
                        note,
                        sourceType: 'order',
                        sourceId,
                        actor: options.actor,
                        journalKind: 'sale_cogs_reversal',
                        journalEventKey: `sale-cogs-rev:${sourceId}:${variantId}:q${line.quantity}`,
                        journalDescription: `COGS reverse ${options.orderNumber} · ${line.productName}`,
                    });
                }
            }
        }
        if (options.sign < 0) {
            const productIds = lines
                .map((line) => line.productId)
                .filter((id) => Boolean(id));
            this.scheduleLowStockChecks(organizationId, productIds);
        }
    }
    /** After stock drops — notify role holders once per product / 24h. */
    scheduleLowStockChecks(organizationId, productIds) {
        const unique = [...new Set(productIds.filter(Boolean))];
        if (unique.length === 0)
            return;
        setTimeout(() => {
            for (const productId of unique) {
                void this.emitLowStockIfNeeded(organizationId, productId);
            }
        }, 0);
    }
    async emitLowStockIfNeeded(organizationId, productId) {
        try {
            const detail = await this.getProduct(organizationId, productId);
            if (detail.stockStatus !== 'low_stock' &&
                detail.stockStatus !== 'out_of_stock') {
                return;
            }
            const href = `/dashboard/inventory/products/${productId}`;
            const recent = await this.notifications.wasRecentlyNotified({
                organizationId,
                type: 'low_stock',
                withinMs: 24 * 60 * 60 * 1000,
                hrefContains: productId,
            });
            if (recent)
                return;
            const label = detail.stockStatus === 'out_of_stock' ? 'Out of stock' : 'Low stock';
            this.notifications.notifySafe({
                organizationId,
                type: 'low_stock',
                title: `${label}: ${detail.name}`,
                body: `Only ${detail.stock} left (reorder at ${detail.reorderLevel}).`,
                href,
            });
        }
        catch {
            // never block stock ops on notify failure
        }
    }
    // ─── Internal: lookups / validation ───────────────────────────────────────
    async requireBrand(organizationId, id, options) {
        const row = await this.prisma.productBrand.findFirst({
            where: { id, organizationId, deletedAt: null },
        });
        if (!row)
            throw new common_1.NotFoundException('Brand not found');
        if (!row.isActive && options?.currentBrandId !== id) {
            throw new common_1.BadRequestException('Cannot assign an inactive brand');
        }
        return row;
    }
    /**
     * Resolves and validates a category assignment. Always enforces org
     * ownership and kind=product. Returns null only when clearing
     * (categoryId === null). Inactive categories are rejected for new
     * assignments but tolerated if the product is already in them.
     */
    async resolveCategoryId(organizationId, options) {
        if (options.categoryId === null)
            return null;
        if (options.categoryId) {
            const row = await this.prisma.orgCategory.findFirst({
                where: {
                    id: options.categoryId,
                    organizationId,
                    kind: 'product',
                    deletedAt: null,
                },
            });
            if (!row)
                throw new common_1.BadRequestException('Invalid category');
            if (!row.isActive && options.currentCategoryId !== row.id) {
                throw new common_1.BadRequestException('Cannot assign an inactive category');
            }
            return row.id;
        }
        if (options.slug) {
            await this.ensureDefaultCategories(organizationId);
            const row = await this.prisma.orgCategory.findFirst({
                where: {
                    organizationId,
                    kind: 'product',
                    slug: slugify(options.slug),
                    deletedAt: null,
                },
            });
            if (!row)
                throw new common_1.BadRequestException('Invalid category');
            if (!row.isActive && options.currentCategoryId !== row.id) {
                throw new common_1.BadRequestException('Cannot assign an inactive category');
            }
            return row.id;
        }
        if (options.fallbackToOther) {
            await this.ensureDefaultCategories(organizationId);
            const fallback = await this.prisma.orgCategory.findFirst({
                where: { organizationId, kind: 'product', slug: 'other', deletedAt: null },
            });
            return fallback?.id ?? null;
        }
        return null;
    }
    assertUniqueVariantSkus(skus) {
        const normalized = skus.map((s) => s.trim().toUpperCase()).filter(Boolean);
        if (normalized.length !== skus.length) {
            throw new common_1.BadRequestException('Every variant needs a SKU');
        }
        if (new Set(normalized).size !== normalized.length) {
            throw new common_1.BadRequestException('Variant SKUs must be unique');
        }
    }
    // ─── Internal: catalog split (sellable vs RM/PM) ──────────────────────────
    async materialCategoryIds(organizationId) {
        const cats = await this.prisma.orgCategory.findMany({
            where: { organizationId, kind: 'product', deletedAt: null },
            select: { id: true, slug: true, label: true },
        });
        return cats
            .filter((c) => (0, types_1.isMaterialCategorySlug)(c.slug, c.label))
            .map((c) => c.id);
    }
    async materialCategoryWhere(organizationId, catalog) {
        if (catalog === 'all')
            return {};
        const materialIds = await this.materialCategoryIds(organizationId);
        if (catalog === 'materials') {
            return materialIds.length
                ? { categoryId: { in: materialIds } }
                : { id: { in: [] } };
        }
        // sellable — everything that is not RM/PM
        if (!materialIds.length)
            return {};
        return {
            OR: [{ categoryId: null }, { categoryId: { notIn: materialIds } }],
        };
    }
    catalogSqlFilter(catalog, materialIds) {
        if (catalog === 'all' || (catalog === 'sellable' && materialIds.length === 0)) {
            return client_1.Prisma.empty;
        }
        if (catalog === 'materials') {
            if (!materialIds.length)
                return client_1.Prisma.sql `AND FALSE`;
            return client_1.Prisma.sql `AND p."categoryId" IN (${client_1.Prisma.join(materialIds)})`;
        }
        // sellable
        return client_1.Prisma.sql `AND (p."categoryId" IS NULL OR p."categoryId" NOT IN (${client_1.Prisma.join(materialIds)}))`;
    }
    // ─── Internal: stock-status raw queries ───────────────────────────────────
    async productIdsByStockStatus(organizationId, status, catalog = 'all') {
        const materialIds = await this.materialCategoryIds(organizationId);
        const catalogFilter = this.catalogSqlFilter(catalog, materialIds);
        // Stock status from MAIN warehouse (FG Store for sellable).
        const sql = status === 'out_of_stock'
            ? client_1.Prisma.sql `
            SELECT p."id"
            FROM "Product" p
            LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
            LEFT JOIN "Warehouse" w
              ON w."organizationId" = p."organizationId" AND w."isDefault" = true
            LEFT JOIN "InventoryStockLevel" sl
              ON sl."variantId" = v."id" AND sl."warehouseId" = w."id"
            WHERE p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL
            ${catalogFilter}
            GROUP BY p."id"
            HAVING COALESCE(SUM(sl."quantity"), 0) <= 0
          `
            : client_1.Prisma.sql `
            SELECT p."id"
            FROM "Product" p
            LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
            LEFT JOIN "Warehouse" w
              ON w."organizationId" = p."organizationId" AND w."isDefault" = true
            LEFT JOIN "InventoryStockLevel" sl
              ON sl."variantId" = v."id" AND sl."warehouseId" = w."id"
            WHERE p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL
            ${catalogFilter}
            GROUP BY p."id", p."reorderLevel"
            HAVING COALESCE(SUM(sl."quantity"), 0) > 0
               AND COALESCE(SUM(sl."quantity"), 0) <= p."reorderLevel"
          `;
        const rows = await this.prisma.$queryRaw(sql);
        return rows.map((row) => row.id);
    }
    async buildSummary(organizationId, catalog = 'all') {
        await this.advanced.ensureDefaultWarehouse(organizationId);
        const materialIds = await this.materialCategoryIds(organizationId);
        const catalogFilter = this.catalogSqlFilter(catalog, materialIds);
        const rows = await this.prisma.$queryRaw(client_1.Prisma.sql `
      SELECT
        COUNT(*)::int AS "count",
        COALESCE(SUM(CASE WHEN s."stock" > 0 AND s."stock" <= s."reorderLevel" THEN 1 ELSE 0 END), 0)::int AS "lowStockCount",
        COALESCE(SUM(CASE WHEN s."stock" <= 0 THEN 1 ELSE 0 END), 0)::int AS "outOfStockCount",
        COALESCE(SUM(CASE WHEN s."status" = 'active' THEN 1 ELSE 0 END), 0)::int AS "activeCount",
        COALESCE(SUM(s."stockValue"), 0)::float AS "totalStockValue"
      FROM (
        SELECT
          p."id",
          p."status",
          p."reorderLevel",
          COALESCE(SUM(sl."quantity"), 0)::int AS "stock",
          COALESCE(SUM(COALESCE(sl."quantity", 0) * COALESCE(v."costPrice", v."salePrice")), 0)::float AS "stockValue"
        FROM "Product" p
        LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
        LEFT JOIN "Warehouse" w
          ON w."organizationId" = p."organizationId" AND w."isDefault" = true
        LEFT JOIN "InventoryStockLevel" sl
          ON sl."variantId" = v."id" AND sl."warehouseId" = w."id"
        WHERE p."organizationId" = ${organizationId} AND p."deletedAt" IS NULL
        ${catalogFilter}
        GROUP BY p."id"
      ) s
    `);
        const stats = rows[0] ?? {
            count: 0,
            lowStockCount: 0,
            outOfStockCount: 0,
            activeCount: 0,
            totalStockValue: 0,
        };
        return {
            summary: {
                count: stats.count,
                lowStockCount: stats.lowStockCount,
                outOfStockCount: stats.outOfStockCount,
                activeCount: stats.activeCount,
                totalStockValue: stats.totalStockValue,
            },
            filters: [
                { id: 'all', label: 'All', count: stats.count },
                { id: 'low_stock', label: 'Low stock', count: stats.lowStockCount },
                { id: 'out_of_stock', label: 'Out of stock', count: stats.outOfStockCount },
                { id: 'active', label: 'Active', count: stats.activeCount },
                { id: 'inactive', label: 'Inactive', count: stats.count - stats.activeCount },
            ],
        };
    }
    // ─── Internal: activity log ───────────────────────────────────────────────
    async logActivity(tx, organizationId, entry) {
        await tx.catalogActivity.create({
            data: {
                organizationId,
                entityType: entry.entityType,
                entityId: entry.entityId,
                productId: entry.productId ?? null,
                action: entry.action,
                label: entry.label,
                description: entry.description ?? null,
                actorUserId: entry.actor?.userId ?? null,
                actorName: entry.actor?.name ?? null,
            },
        });
    }
    // ─── Internal: mappers ────────────────────────────────────────────────────
    toBrand(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            name: row.name,
            slug: row.slug,
            description: row.description ?? undefined,
            isActive: row.isActive,
            deletedAt: row.deletedAt?.toISOString(),
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    toCategory(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            kind: row.kind,
            slug: row.slug,
            label: row.label,
            description: row.description ?? undefined,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            isSystem: row.isSystem,
            deletedAt: row.deletedAt?.toISOString(),
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    toListItem(row, opts) {
        const stock = row.variants.reduce((sum, v) => {
            const qty = opts?.stockByVariant && v.id in opts.stockByVariant
                ? opts.stockByVariant[v.id]
                : v.stock;
            return sum + qty;
        }, 0);
        const prices = row.variants.map((v) => (0, inventory_shared_2.toNumber)(v.salePrice));
        const costs = row.variants
            .map((v) => toNullableNumber(v.costPrice))
            .filter((v) => v != null);
        const salePriceMin = prices.length ? Math.min(...prices) : 0;
        const salePriceMax = prices.length ? Math.max(...prices) : 0;
        return {
            id: row.id,
            name: row.name,
            sku: row.sku,
            imageUrl: row.imageUrl ?? undefined,
            imageKey: row.imageKey ?? undefined,
            category: row.category?.slug ?? 'other',
            categoryId: row.categoryId ?? undefined,
            categoryLabel: row.category?.label,
            brandId: row.brandId ?? undefined,
            brandName: row.brand?.name,
            status: row.status,
            stock,
            reorderLevel: row.reorderLevel,
            stockStatus: stockStatusFor(stock, row.reorderLevel),
            variantCount: row.variants.length,
            variantStocks: row.variants.map((v) => ({
                id: v.id,
                label: v.label,
                sku: v.sku,
                stock: opts?.stockByVariant && v.id in opts.stockByVariant
                    ? opts.stockByVariant[v.id]
                    : v.stock,
            })),
            primaryVariantId: row.variants[0]?.id,
            primaryBaseUomCode: row.variants[0]?.baseUom?.code ?? undefined,
            salePriceMin,
            salePriceMax,
            costPrice: costs.length ? Math.min(...costs) : undefined,
            tags: row.tags,
            supplierName: row.supplierName ?? undefined,
            updatedAt: row.updatedAt.toISOString(),
            createdAt: row.createdAt.toISOString(),
            deletedAt: row.deletedAt?.toISOString(),
        };
    }
    toDetail(row) {
        const list = this.toListItem(row);
        const variants = row.variants.map((v) => ({
            id: v.id,
            label: v.label,
            sku: v.sku,
            barcode: v.barcode ?? undefined,
            baseUomId: v.baseUomId ?? v.baseUom?.id ?? undefined,
            baseUomCode: v.baseUom?.code ?? undefined,
            baseUomName: v.baseUom?.name ?? undefined,
            salePrice: (0, inventory_shared_2.toNumber)(v.salePrice),
            costPrice: toNullableNumber(v.costPrice) ?? undefined,
            stock: v.stock,
            reorderLevel: v.reorderLevel,
            weightKg: Number(v.weightKg ?? 0.5) > 0 ? Number(v.weightKg ?? 0.5) : 0.5,
        }));
        return {
            ...list,
            description: row.description ?? undefined,
            notes: row.notes ?? undefined,
            variants,
            activities: (row.activities ?? []).map((activity) => ({
                id: activity.id,
                label: activity.label,
                description: activity.description ?? undefined,
                timestamp: activity.createdAt.toISOString(),
                actorName: activity.actorName ?? undefined,
            })),
        };
    }
    async toDetailWithWarehouse(organizationId, row) {
        const detail = this.toDetail(row);
        const variantIds = detail.variants.map((v) => v.id);
        if (!variantIds.length)
            return detail;
        const levels = await this.prisma.inventoryStockLevel.findMany({
            where: { organizationId, variantId: { in: variantIds } },
            include: { warehouse: { select: { id: true, name: true, isDefault: true } } },
        });
        const byVariant = new Map();
        for (const level of levels) {
            const list = byVariant.get(level.variantId) ?? [];
            list.push({
                warehouseId: level.warehouse.id,
                warehouseName: level.warehouse.name,
                quantity: level.quantity,
                isDefault: level.warehouse.isDefault,
            });
            byVariant.set(level.variantId, list);
        }
        return {
            ...detail,
            variants: detail.variants.map((v) => {
                const rows = byVariant.get(v.id) ?? [];
                const defaultRow = rows.find((r) => r.isDefault);
                const warehouseStock = defaultRow?.quantity ?? 0;
                return {
                    ...v,
                    // Prefer warehouse on-hand for UI / sellable qty after repair.
                    stock: warehouseStock,
                    warehouseStock,
                    stockByWarehouse: rows.map(({ warehouseId, warehouseName, quantity }) => ({
                        warehouseId,
                        warehouseName,
                        quantity,
                    })),
                };
            }),
            stock: detail.variants.reduce((sum, v) => {
                const rows = byVariant.get(v.id) ?? [];
                const defaultRow = rows.find((r) => r.isDefault);
                return sum + (defaultRow?.quantity ?? 0);
            }, 0),
        };
    }
};
exports.InventoryCatalogService = InventoryCatalogService;
exports.InventoryCatalogService = InventoryCatalogService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(2, (0, common_1.Inject)((0, common_1.forwardRef)(() => require('./inventory-advanced.service').InventoryAdvancedService))),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_uom_service_1.InventoryUomService, Function, notifications_service_1.NotificationsService])
], InventoryCatalogService);
