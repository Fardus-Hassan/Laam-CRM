import { type AuthUserPayload } from '../common/decorators';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryReportsService } from './inventory-reports.service';
export declare class InventoryReportsController {
    private readonly reports;
    private readonly catalog;
    constructor(reports: InventoryReportsService, catalog: InventoryCatalogService);
    getReports(user: AuthUserPayload, dateFrom?: string, dateTo?: string): Promise<{
        generatedAt: string;
        summary: {
            skuCount: number;
            totalStockUnits: number;
            inventoryValuationAtCost: number;
            uncostedSkuCount: number;
            lowStockCount: number;
            pendingPurchases: number;
            pendingReturns: number;
        };
        lowStock: {
            productId: string;
            productName: string;
            variantId: string;
            sku: string;
            variantLabel: string;
            stock: number;
            reorderLevel: number;
            status: "low_stock" | "out_of_stock";
            stockValueAtCost: number;
            unitCost?: number | undefined;
        }[];
        recent: {
            purchases: {
                id: string;
                purchaseNumber: string;
                supplierName: string;
                stockStatus: string;
                paymentStatus: string;
                itemCount: number;
                totalAmount: number;
                occurredAt: string;
            }[];
            returns: {
                id: string;
                returnNumber: string;
                supplierName: string;
                status: string;
                itemCount: number;
                totalAmount: number;
                occurredAt: string;
            }[];
            production: {
                id: string;
                batchNumber: string;
                productId: string;
                productName: string;
                unitsProduced: number;
                materialCost: number;
                occurredAt: string;
            }[];
            movements: {
                id: string;
                productId: string;
                productName: string;
                productSku: string;
                variantId: string;
                variantLabel: string;
                variantSku: string;
                delta: number;
                previousStock: number;
                newStock: number;
                reason: string;
                occurredAt: string;
                note?: string | undefined;
                actorName?: string | undefined;
            }[];
        };
        valuationBreakdown: {
            categories: {
                label: string;
                units: number;
                valueAtCost: number;
                id?: string | undefined;
            }[];
            brands: {
                label: string;
                units: number;
                valueAtCost: number;
                id?: string | undefined;
            }[];
        };
        period?: {
            dateFrom?: string | undefined;
            dateTo?: string | undefined;
        } | undefined;
        expiringLots?: {
            id: string;
            lotNumber: string;
            quantity: number;
            productName?: string | undefined;
            variantSku?: string | undefined;
            expiresAt?: string | undefined;
            daysToExpiry?: number | undefined;
            warehouseName?: string | undefined;
        }[] | undefined;
    }>;
    getOpsSummary(user: AuthUserPayload): Promise<{
        date: string;
        courierOutToday: number;
        returnInToday: number;
        pendingReturnedOrders: number;
        pendingApprovals: number;
        lowStockCount: number;
        fgOnHandQty: number;
        fgOnHandValue: number;
        rmPmCriticalCount: number;
        expiringLotsCount: number;
        productionInToday: number;
        pendingPurchases: number;
        pendingPurchaseReturns: number;
        pendingAdjustments: number;
        purchaseSpendThisMonth: number;
        reconciliationBalanced: boolean;
        reconciliationDifference: number;
        overdueApprovals: number;
        flowTrend: {
            date: string;
            courierOut: number;
            returnIn: number;
            productionIn: number;
        }[];
    }>;
    getStoreLedger(user: AuthUserPayload, date?: string, kind?: string): Promise<{
        date: string;
        kind: "fg" | "rm_pm";
        generatedAt: string;
        summary: {
            skuCount: number;
            openingTotal: number;
            purchaseInTotal: number;
            productionInTotal: number;
            issueOutTotal: number;
            courierOutTotal: number;
            returnInTotal: number;
            closingTotal: number;
        };
        items: {
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            variantSku: string;
            opening: number;
            purchaseIn: number;
            productionIn: number;
            issueOut: number;
            courierOut: number;
            returnIn: number;
            otherIn: number;
            otherOut: number;
            closing: number;
            imageUrl?: string | undefined;
            categorySlug?: string | undefined;
            categoryLabel?: string | undefined;
            purchaseUnitCost?: number | undefined;
            lastUnitCost?: number | undefined;
            lastPurchaseAt?: string | undefined;
        }[];
    }>;
}
//# sourceMappingURL=inventory-reports.controller.d.ts.map