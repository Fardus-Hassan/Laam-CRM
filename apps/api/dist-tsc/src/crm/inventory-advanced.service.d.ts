import { Prisma } from '@prisma/client';
import type { CreateWarehousePayload, InventoryLot, InventoryLotListResponse, InventoryReconciliationResponse, PostReconciliationAdjustResponse, StockMovementListQuery, StockMovementListResponse, TransferStockPayload, UpdateInventoryLotPayload, UpdateWarehousePayload, WarehouseListResponse } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { type Actor } from './inventory-shared';
import { InventoryUomService } from './inventory-uom.service';
export declare class InventoryAdvancedService {
    private readonly prisma;
    private readonly uom;
    constructor(prisma: PrismaService, uom: InventoryUomService);
    ensureDefaultWarehouse(organizationId: string, tx?: Prisma.TransactionClient): Promise<{
        code: string;
        id: string;
        createdAt: Date;
        name: string;
        organizationId: string;
        updatedAt: Date;
        address: string | null;
        isActive: boolean;
        isDefault: boolean;
    }>;
    ensureProductionWarehouse(organizationId: string, tx?: Prisma.TransactionClient): Promise<{
        code: string;
        id: string;
        createdAt: Date;
        name: string;
        organizationId: string;
        updatedAt: Date;
        address: string | null;
        isActive: boolean;
        isDefault: boolean;
    }>;
    listWarehouses(organizationId: string): Promise<WarehouseListResponse>;
    createWarehouse(organizationId: string, input: CreateWarehousePayload): Promise<WarehouseListResponse['items'][number]>;
    updateWarehouse(organizationId: string, id: string, input: UpdateWarehousePayload): Promise<WarehouseListResponse['items'][number]>;
    transferStock(organizationId: string, input: TransferStockPayload, actor?: Actor): Promise<void>;
    listOrgStockMovements(organizationId: string, query?: StockMovementListQuery): Promise<StockMovementListResponse>;
    listLots(organizationId: string, opts?: {
        expiringWithinDays?: number;
        status?: string;
        search?: string;
        page?: number;
        pageSize?: number;
        /** When true, sort FEFO (earliest expiry first), then receivedAt. */
        fefo?: boolean;
    }): Promise<InventoryLotListResponse>;
    updateLot(organizationId: string, lotId: string, input: UpdateInventoryLotPayload): Promise<InventoryLot>;
    private toLotDto;
    getReconciliation(organizationId: string): Promise<InventoryReconciliationResponse>;
    postReconciliationAdjust(organizationId: string, actor?: Actor): Promise<PostReconciliationAdjustResponse>;
    postInventoryJournal(tx: Prisma.TransactionClient, organizationId: string, input: {
        eventKey: string;
        sourceType: string;
        sourceId: string;
        description: string;
        reference?: string;
        amount: number;
        /** purchase_receive | purchase_return | writeoff | sale_cogs | sale_cogs_reversal | reconciliation_* */
        kind: 'purchase_receive' | 'purchase_return' | 'writeoff' | 'sale_cogs' | 'sale_cogs_reversal' | 'reconciliation_gain' | 'reconciliation_loss';
        /** For purchase_return: debit cash/bank instead of Accounts Payable when refund is cash. */
        debitAccount?: {
            code: string;
            name: string;
        };
    }): Promise<void>;
    /**
     * Industry-standard outbound: FEFO lot consume → warehouse level → variant aggregate.
     * Falls back to unlotted warehouse qty when lots are insufficient.
     */
    consumeStock(tx: Prisma.TransactionClient, organizationId: string, input: {
        productId: string;
        variantId: string;
        quantity: number;
        warehouseId?: string;
        preferFefo?: boolean;
        reason: string;
        note?: string;
        sourceType?: string;
        sourceId?: string;
        transferGroupId?: string;
        actor?: Actor;
        skipAggregate?: boolean;
        /** When set, posts a GL entry for the consumed cost. */
        journalKind?: 'writeoff' | 'sale_cogs' | 'purchase_return' | 'reconciliation_loss';
        journalEventKey?: string;
        journalDescription?: string;
    }): Promise<{
        totalCost: number;
        slices: Array<{
            lotId?: string;
            quantity: number;
            unitCost?: number;
        }>;
    }>;
    /**
     * Industry-standard inbound: optional lot create → warehouse level → variant aggregate.
     */
    receiveStock(tx: Prisma.TransactionClient, organizationId: string, input: {
        productId: string;
        variantId: string;
        quantity: number;
        warehouseId?: string;
        unitCost?: number;
        lot?: {
            lotNumber?: string;
            expiresAt?: Date | null;
            manufacturedAt?: Date | null;
            barcode?: string | null;
        };
        /** When true (default if lot provided), create an InventoryLot row. */
        createLot?: boolean;
        reason: string;
        note?: string;
        sourceType?: string;
        sourceId?: string;
        transferGroupId?: string;
        actor?: Actor;
        skipAggregate?: boolean;
        journalKind?: 'purchase_receive' | 'reconciliation_gain' | 'sale_cogs_reversal';
        journalEventKey?: string;
        journalDescription?: string;
        journalAmount?: number;
    }): Promise<{
        lotId?: string;
    }>;
    /**
     * Update warehouse stock level + optional aggregate variant.stock + movement row.
     * When skipAggregate=true (transfer in), only warehouse level + movement are written.
     */
    applyWarehouseDelta(tx: Prisma.TransactionClient, organizationId: string, input: {
        warehouseId: string;
        productId: string;
        variantId: string;
        delta: number;
        reason: string;
        note?: string;
        unitCost?: number;
        lotId?: string;
        sourceType?: string;
        sourceId?: string;
        transferGroupId?: string;
        actor?: Actor;
        skipAggregate?: boolean;
    }): Promise<void>;
}
//# sourceMappingURL=inventory-advanced.service.d.ts.map