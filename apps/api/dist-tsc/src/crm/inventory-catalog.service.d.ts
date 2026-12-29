import { Prisma } from '@prisma/client';
import type { CreateProductBrandPayload, CreateProductPayload, InventoryProductDetail, OrgCategory, OrgCategoryKind, ProductBrand, ProductListQuery, ProductListResponse, ProductStatus, RecycleBinItem, RecycleListQuery, StockStatus, UpdateProductBrandPayload, UpdateProductPayload, UpsertOrgCategoryPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import type { InventoryAdvancedService } from './inventory-advanced.service';
import { InventoryUomService } from './inventory-uom.service';
import { NotificationsService } from './notifications.service';
export declare const PRODUCT_CATEGORY_SEEDS: {
    slug: string;
    label: string;
}[];
export declare function slugify(input: string): string;
export declare function stockStatusFor(stock: number, reorderLevel: number): StockStatus;
export { type Actor, isUniqueConstraintError, toNumber, } from './inventory-shared';
import { type Actor } from './inventory-shared';
export type StockAdjustmentInput = {
    variantId?: string;
    delta: number;
    reason: string;
    note?: string;
};
export type StockMovementItem = {
    id: string;
    productId: string;
    variantId: string;
    variantLabel?: string;
    variantSku?: string;
    delta: number;
    previousStock: number;
    newStock: number;
    reason: string;
    note?: string;
    actorName?: string;
    createdAt: string;
};
export type StockMovementListResponse = {
    items: StockMovementItem[];
    total: number;
    page: number;
    pageSize: number;
};
export type BulkProductActionPayload = {
    productIds: string[];
    status?: ProductStatus;
    category?: string;
    stockDelta?: number;
};
export type BulkProductActionResult = {
    successCount: number;
    failedCount: number;
    errors: Array<{
        id: string;
        message: string;
    }>;
    message?: string;
};
type Tx = Prisma.TransactionClient;
export declare class InventoryCatalogService {
    private readonly prisma;
    private readonly uom;
    private readonly advanced;
    private readonly notifications;
    constructor(prisma: PrismaService, uom: InventoryUomService, advanced: InventoryAdvancedService, notifications: NotificationsService);
    /** Sellable products at or below reorder level with stock still > 0 (sidebar badge). */
    lowStockCount(organizationId: string): Promise<number>;
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    /** Org default warehouse id (creates MAIN if missing). Used when UI hides warehouse pickers. */
    ensureDefaultWarehouseId(organizationId: string): Promise<string>;
    listBrands(organizationId: string): Promise<ProductBrand[]>;
    createBrand(organizationId: string, input: CreateProductBrandPayload, actor?: Actor): Promise<ProductBrand>;
    updateBrand(organizationId: string, id: string, input: UpdateProductBrandPayload, actor?: Actor): Promise<ProductBrand>;
    deleteBrand(organizationId: string, id: string, actor?: Actor): Promise<void>;
    restoreBrand(organizationId: string, id: string, actor?: Actor): Promise<ProductBrand>;
    hardDeleteBrand(organizationId: string, id: string, actor?: Actor): Promise<void>;
    /** Idempotent — safe to call concurrently thanks to skipDuplicates. */
    ensureDefaultCategories(organizationId: string): Promise<void>;
    listCategories(organizationId: string, kind?: OrgCategoryKind): Promise<OrgCategory[]>;
    getCategory(organizationId: string, id: string): Promise<OrgCategory>;
    upsertCategory(organizationId: string, input: UpsertOrgCategoryPayload, actor?: Actor): Promise<OrgCategory>;
    setCategoryActive(organizationId: string, id: string, isActive: boolean, actor?: Actor): Promise<OrgCategory>;
    deleteCategory(organizationId: string, id: string, actor?: Actor): Promise<void>;
    restoreCategory(organizationId: string, id: string, actor?: Actor): Promise<OrgCategory>;
    hardDeleteCategory(organizationId: string, id: string, actor?: Actor): Promise<void>;
    listProducts(organizationId: string, query: ProductListQuery): Promise<ProductListResponse>;
    getProduct(organizationId: string, id: string, options?: {
        includeDeleted?: boolean;
    }): Promise<InventoryProductDetail>;
    /**
     * Keep ProductVariant.stock in sync with MAIN warehouse only.
     * Never invent MAIN/FG stock from a higher catalog number.
     */
    repairOrgWarehouseStockGaps(organizationId: string, _actor?: Actor): Promise<{
        repaired: number;
    }>;
    private repairProductWarehouseGaps;
    private repairVariantWarehouseGap;
    /** MAIN warehouse on-hand by variant (FG Store for sellable products). */
    private mainWarehouseQtyByVariant;
    createProduct(organizationId: string, input: CreateProductPayload, actor?: Actor): Promise<InventoryProductDetail>;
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
    updateProduct(organizationId: string, id: string, input: UpdateProductPayload, actor?: Actor): Promise<InventoryProductDetail>;
    adjustStock(organizationId: string, productId: string, input: StockAdjustmentInput, actor?: Actor): Promise<InventoryProductDetail>;
    listStockMovements(organizationId: string, productId: string, query: {
        page?: number;
        pageSize?: number;
    }): Promise<StockMovementListResponse>;
    listProductActivities(organizationId: string, productId: string, query: {
        page?: number;
        pageSize?: number;
    }): Promise<{
        items: Array<{
            id: string;
            label: string;
            description?: string;
            timestamp: string;
            actorName?: string;
        }>;
        total: number;
        page: number;
        pageSize: number;
    }>;
    softDeleteProduct(organizationId: string, id: string, actor?: Actor): Promise<void>;
    /** Kept for existing controllers: delete = soft delete. */
    deleteProduct(organizationId: string, id: string, actor?: Actor): Promise<void>;
    restoreProduct(organizationId: string, id: string, actor?: Actor): Promise<InventoryProductDetail>;
    hardDeleteProduct(organizationId: string, id: string, actor?: Actor): Promise<void>;
    listRecycleBin(organizationId: string, query?: RecycleListQuery): Promise<RecycleBinItem[]>;
    restoreRecycleItem(organizationId: string, recycleId: string, actor?: Actor): Promise<void>;
    purgeRecycleItem(organizationId: string, recycleId: string, actor?: Actor): Promise<void>;
    private parseRecycleId;
    private purgeAt;
    private latestSoftDeleteActors;
    bulkProductAction(organizationId: string, payload: BulkProductActionPayload, actor?: Actor): Promise<BulkProductActionResult>;
    /**
     * Applies a stock delta atomically inside an existing transaction. The
     * negative-stock guard lives in the updateMany WHERE clause so concurrent
     * decrements cannot drive stock below zero (optimistic "FOR UPDATE").
     */
    private applyStockDelta;
    /**
     * Decrements (or restores) stock for order lines — warehouse + FEFO lots + COGS.
     * Positive `sign` restores; negative consumes.
     */
    applyOrderStockDeltas(tx: Tx, organizationId: string, lines: Array<{
        productId: string | null;
        variantId: string | null;
        quantity: number;
        productName: string;
    }>, options: {
        sign: 1 | -1;
        orderNumber: string;
        orderId?: string;
        actor?: Actor;
        /** When set, cut/receive from this warehouse (required for order fulfill). */
        warehouseId?: string;
    }): Promise<void>;
    /** After stock drops — notify role holders once per product / 24h. */
    scheduleLowStockChecks(organizationId: string, productIds: string[]): void;
    private emitLowStockIfNeeded;
    private requireBrand;
    /**
     * Resolves and validates a category assignment. Always enforces org
     * ownership and kind=product. Returns null only when clearing
     * (categoryId === null). Inactive categories are rejected for new
     * assignments but tolerated if the product is already in them.
     */
    private resolveCategoryId;
    private assertUniqueVariantSkus;
    private materialCategoryIds;
    private materialCategoryWhere;
    private catalogSqlFilter;
    private productIdsByStockStatus;
    private buildSummary;
    private logActivity;
    private toBrand;
    private toCategory;
    private toListItem;
    private toDetail;
    private toDetailWithWarehouse;
}
//# sourceMappingURL=inventory-catalog.service.d.ts.map