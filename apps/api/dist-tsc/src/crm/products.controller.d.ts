import type { ProductFilter, ProductStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { InventoryCatalogService } from './inventory-catalog.service';
import { ObjectStorageService } from './object-storage.service';
declare class VariantDto {
    id?: string;
    label: string;
    sku: string;
    barcode?: string;
    salePrice: number;
    costPrice?: number;
    stock?: number;
    reorderLevel?: number;
    weightKg?: number;
    baseUomId?: string;
    baseUomCode?: string;
}
declare class StockAdjustmentDto {
    delta: number;
    reason: string;
    variantId: string;
    note?: string;
}
declare class CreateProductDto {
    name: string;
    sku: string;
    category?: string;
    categoryId?: string;
    brandId?: string;
    description?: string;
    imageUrl?: string;
    status?: ProductStatus;
    reorderLevel?: number;
    variants: VariantDto[];
    supplierName?: string;
    notes?: string;
    tags?: string[];
}
declare class UpdateProductDto {
    name?: string;
    sku?: string;
    category?: string;
    categoryId?: string | null;
    brandId?: string | null;
    description?: string;
    imageUrl?: string;
    status?: ProductStatus;
    reorderLevel?: number;
    variants?: VariantDto[];
    supplierName?: string;
    notes?: string;
    tags?: string[];
    /** @deprecated Prefer POST :id/stock-adjust */
    stockAdjustment?: StockAdjustmentDto;
}
declare class BulkProductDto {
    productIds: string[];
    status?: ProductStatus;
    category?: string;
    stockDelta?: number;
}
export declare class ProductsController {
    private readonly catalog;
    private readonly storage;
    constructor(catalog: InventoryCatalogService, storage: ObjectStorageService);
    private actor;
    private mapVariants;
    list(user: AuthUserPayload, filter?: ProductFilter, category?: string, brandId?: string, search?: string, catalogRaw?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            name: string;
            sku: string;
            category: string;
            status: "active" | "inactive" | "discontinued";
            stock: number;
            reorderLevel: number;
            stockStatus: "low_stock" | "in_stock" | "out_of_stock";
            variantCount: number;
            variantStocks: {
                id: string;
                label: string;
                sku: string;
                stock: number;
            }[];
            salePriceMin: number;
            salePriceMax: number;
            tags: string[];
            updatedAt: string;
            createdAt: string;
            imageUrl?: string | undefined;
            imageKey?: string | undefined;
            categoryId?: string | undefined;
            categoryLabel?: string | undefined;
            brandId?: string | undefined;
            brandName?: string | undefined;
            primaryVariantId?: string | undefined;
            primaryBaseUomCode?: string | undefined;
            costPrice?: number | undefined;
            supplierName?: string | undefined;
            lastSoldAt?: string | undefined;
            deletedAt?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            lowStockCount: number;
            outOfStockCount: number;
            activeCount: number;
            totalStockValue: number;
        };
        filters: {
            id: string;
            label: string;
            count: number;
        }[];
    }>;
    bulk(user: AuthUserPayload, body: BulkProductDto): Promise<import("./inventory-catalog.service").BulkProductActionResult>;
    repairWarehouseStock(user: AuthUserPayload): Promise<{
        repaired: number;
    }>;
    listMovements(user: AuthUserPayload, id: string, pageRaw?: string, pageSizeRaw?: string): Promise<import("./inventory-catalog.service").StockMovementListResponse>;
    listActivities(user: AuthUserPayload, id: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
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
    adjustStock(user: AuthUserPayload, id: string, body: StockAdjustmentDto): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    uploadImage(user: AuthUserPayload, id: string, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    restore(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    getOne(user: AuthUserPayload, id: string, includeDeleted?: string): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateProductDto): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateProductDto): Promise<{
        id: string;
        name: string;
        sku: string;
        category: string;
        status: "active" | "inactive" | "discontinued";
        stock: number;
        reorderLevel: number;
        stockStatus: "low_stock" | "in_stock" | "out_of_stock";
        variantCount: number;
        variantStocks: {
            id: string;
            label: string;
            sku: string;
            stock: number;
        }[];
        salePriceMin: number;
        salePriceMax: number;
        tags: string[];
        updatedAt: string;
        createdAt: string;
        variants: {
            id: string;
            label: string;
            sku: string;
            salePrice: number;
            stock: number;
            reorderLevel: number;
            barcode?: string | undefined;
            baseUomId?: string | undefined;
            baseUomCode?: string | undefined;
            baseUomName?: string | undefined;
            costPrice?: number | undefined;
            warehouseStock?: number | undefined;
            stockByWarehouse?: {
                warehouseId: string;
                warehouseName: string;
                quantity: number;
            }[] | undefined;
            weightKg?: number | undefined;
        }[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        imageUrl?: string | undefined;
        imageKey?: string | undefined;
        categoryId?: string | undefined;
        categoryLabel?: string | undefined;
        brandId?: string | undefined;
        brandName?: string | undefined;
        primaryVariantId?: string | undefined;
        primaryBaseUomCode?: string | undefined;
        costPrice?: number | undefined;
        supplierName?: string | undefined;
        lastSoldAt?: string | undefined;
        deletedAt?: string | undefined;
        description?: string | undefined;
        notes?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string, hard?: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=products.controller.d.ts.map