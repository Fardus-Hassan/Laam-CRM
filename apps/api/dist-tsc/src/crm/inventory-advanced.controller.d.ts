import type { UomDimension } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { InventoryAdvancedService } from './inventory-advanced.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryUomService } from './inventory-uom.service';
declare class CreateWarehouseDto {
    code: string;
    name: string;
    address?: string;
    isDefault?: boolean;
}
declare class UpdateWarehouseDto {
    code?: string;
    name?: string;
    address?: string;
    isDefault?: boolean;
    isActive?: boolean;
}
declare class TransferStockDto {
    fromWarehouseId: string;
    toWarehouseId: string;
    productId: string;
    variantId: string;
    quantity: number;
    uomId?: string;
    uomCode?: string;
    note?: string;
}
declare class CreateUnitDto {
    code: string;
    name: string;
    dimension?: UomDimension;
    factorToDimensionBase?: number;
}
declare class UpdateUnitDto {
    code?: string;
    name?: string;
    dimension?: UomDimension;
    factorToDimensionBase?: number;
}
declare class UpdateLotDto {
    expiresAt?: string | null;
    status?: 'active' | 'quarantined' | 'expired' | 'depleted';
    barcode?: string | null;
}
export declare class InventoryAdvancedController {
    private readonly advanced;
    private readonly catalog;
    private readonly uom;
    constructor(advanced: InventoryAdvancedService, catalog: InventoryCatalogService, uom: InventoryUomService);
    private actor;
    listUnits(user: AuthUserPayload): Promise<{
        items: {
            id: string;
            code: string;
            name: string;
            dimension: "length" | "count" | "other" | "area" | "mass" | "volume";
            factorToDimensionBase: number;
            isSystem: boolean;
        }[];
        total: number;
    }>;
    createUnit(user: AuthUserPayload, body: CreateUnitDto): Promise<{
        id: string;
        code: string;
        name: string;
        dimension: "length" | "count" | "other" | "area" | "mass" | "volume";
        factorToDimensionBase: number;
        isSystem: boolean;
    }>;
    updateUnit(user: AuthUserPayload, id: string, body: UpdateUnitDto): Promise<{
        id: string;
        code: string;
        name: string;
        dimension: "length" | "count" | "other" | "area" | "mass" | "volume";
        factorToDimensionBase: number;
        isSystem: boolean;
    }>;
    deleteUnit(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    listStockMovements(user: AuthUserPayload, pageRaw?: string, pageSizeRaw?: string, productId?: string, variantId?: string, warehouseId?: string, reason?: string, search?: string, dateFrom?: string, dateTo?: string, direction?: 'in' | 'out'): Promise<{
        items: {
            id: string;
            productId: string;
            variantId: string;
            delta: number;
            previousStock: number;
            newStock: number;
            reason: string;
            createdAt: string;
            organizationId?: string | undefined;
            productName?: string | undefined;
            productSku?: string | undefined;
            variantLabel?: string | undefined;
            variantSku?: string | undefined;
            warehouseId?: string | undefined;
            warehouseName?: string | undefined;
            lotId?: string | undefined;
            lotNumber?: string | undefined;
            unitCost?: number | undefined;
            valueDelta?: number | undefined;
            note?: string | undefined;
            sourceType?: string | undefined;
            sourceId?: string | undefined;
            actorUserId?: string | undefined;
            actorName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    listWarehouses(user: AuthUserPayload): Promise<{
        items: {
            id: string;
            code: string;
            name: string;
            isDefault: boolean;
            isActive: boolean;
            address?: string | undefined;
            skuCount?: number | undefined;
            totalUnits?: number | undefined;
        }[];
        total: number;
    }>;
    createWarehouse(user: AuthUserPayload, body: CreateWarehouseDto): Promise<{
        id: string;
        code: string;
        name: string;
        isDefault: boolean;
        isActive: boolean;
        address?: string | undefined;
        skuCount?: number | undefined;
        totalUnits?: number | undefined;
    }>;
    updateWarehouse(user: AuthUserPayload, id: string, body: UpdateWarehouseDto): Promise<{
        id: string;
        code: string;
        name: string;
        isDefault: boolean;
        isActive: boolean;
        address?: string | undefined;
        skuCount?: number | undefined;
        totalUnits?: number | undefined;
    }>;
    transferStock(user: AuthUserPayload, body: TransferStockDto): Promise<{
        ok: boolean;
    }>;
    listLots(user: AuthUserPayload, expiringWithinDaysRaw?: string, status?: string, search?: string, pageRaw?: string, pageSizeRaw?: string, fefoRaw?: string): Promise<{
        items: {
            id: string;
            variantId: string;
            lotNumber: string;
            receivedAt: string;
            quantity: number;
            status: string;
            productId?: string | undefined;
            productName?: string | undefined;
            variantLabel?: string | undefined;
            variantSku?: string | undefined;
            warehouseId?: string | undefined;
            warehouseName?: string | undefined;
            barcode?: string | undefined;
            manufacturedAt?: string | undefined;
            expiresAt?: string | undefined;
            unitCost?: number | undefined;
            daysToExpiry?: number | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    updateLot(user: AuthUserPayload, id: string, body: UpdateLotDto): Promise<{
        id: string;
        variantId: string;
        lotNumber: string;
        receivedAt: string;
        quantity: number;
        status: string;
        productId?: string | undefined;
        productName?: string | undefined;
        variantLabel?: string | undefined;
        variantSku?: string | undefined;
        warehouseId?: string | undefined;
        warehouseName?: string | undefined;
        barcode?: string | undefined;
        manufacturedAt?: string | undefined;
        expiresAt?: string | undefined;
        unitCost?: number | undefined;
        daysToExpiry?: number | undefined;
    }>;
    getReconciliation(user: AuthUserPayload): Promise<{
        generatedAt: string;
        inventoryValuationAtCost: number;
        inventoryGlBalance: number;
        difference: number;
        isBalanced: boolean;
        accounts: {
            accountCode: string;
            accountName: string;
            debit: number;
            credit: number;
            balance: number;
        }[];
        recentJournals: {
            id: string;
            entryDate: string;
            description: string;
            sourceType: string;
            sourceId: string;
            amount: number;
            reference?: string | undefined;
        }[];
        expiringLots: {
            id: string;
            variantId: string;
            lotNumber: string;
            receivedAt: string;
            quantity: number;
            status: string;
            productId?: string | undefined;
            productName?: string | undefined;
            variantLabel?: string | undefined;
            variantSku?: string | undefined;
            warehouseId?: string | undefined;
            warehouseName?: string | undefined;
            barcode?: string | undefined;
            manufacturedAt?: string | undefined;
            expiresAt?: string | undefined;
            unitCost?: number | undefined;
            daysToExpiry?: number | undefined;
        }[];
    }>;
    postReconciliationAdjust(user: AuthUserPayload): Promise<{
        ok: true;
        differencePosted: number;
        journalId: string;
        eventKey: string;
    }>;
}
export {};
//# sourceMappingURL=inventory-advanced.controller.d.ts.map