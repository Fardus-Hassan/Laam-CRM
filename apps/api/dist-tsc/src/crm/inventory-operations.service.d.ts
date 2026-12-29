import { type ApprovePurchasePayload, type ApprovePurchaseReturnPayload, type CreateAdjustmentPayload, type CreateMixerRecipePayload, type CreatePurchasePayload, type CreatePurchaseReturnPayload, type CreateSupplierPayload, type IssueStoreMaterialsPayload, type IssueStoreMaterialsResult, type MixerRecipeListItem, type MixerRecipeListResponse, type ProductionBatchListResponse, type ProductionBatchResult, type ProductionFloorResponse, type ProductionPreviewResult, PurchaseDetail, PurchaseListItem, PurchaseListResponse, PurchasePaymentStatus, PurchaseReturnDetail, PurchaseReturnListItem, PurchaseReturnListResponse, ReceivePurchasePayload, type RunProductionBatchPayload, type StockAdjustmentListResponse, type StockAdjustmentRequest, type StockAdjustmentRequestListResponse, type SubmitProductionRunPayload, type SupplierListItem, type SupplierListResponse, type UpdateMixerRecipePayload, type UpdatePurchasePayload, type UpdateSupplierPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { AccountingService } from './accounting.service';
import { InventoryAdvancedService } from './inventory-advanced.service';
import { type Actor } from './inventory-shared';
import { InventoryUomService } from './inventory-uom.service';
import { NotificationsService } from './notifications.service';
export declare class InventoryOperationsService {
    private readonly prisma;
    private readonly advanced;
    private readonly uom;
    private readonly accounting;
    private readonly notifications;
    constructor(prisma: PrismaService, advanced: InventoryAdvancedService, uom: InventoryUomService, accounting: AccountingService, notifications: NotificationsService);
    pendingPurchaseApprovalsCount(organizationId: string): Promise<number>;
    listSuppliers(organizationId: string, opts?: {
        search?: string;
        page?: number;
        pageSize?: number;
    }): Promise<SupplierListResponse>;
    createSupplier(organizationId: string, input: CreateSupplierPayload): Promise<SupplierListItem>;
    updateSupplier(organizationId: string, supplierId: string, input: UpdateSupplierPayload): Promise<SupplierListItem>;
    deleteSupplier(organizationId: string, supplierId: string): Promise<void>;
    listPurchases(organizationId: string, opts?: {
        search?: string;
        page?: number;
        pageSize?: number;
        stockStatus?: string;
    }): Promise<PurchaseListResponse>;
    getPurchase(organizationId: string, purchaseId: string): Promise<PurchaseDetail>;
    updatePurchasePayment(organizationId: string, purchaseId: string, paymentStatus: PurchasePaymentStatus): Promise<PurchaseListItem>;
    cancelPurchase(organizationId: string, purchaseId: string): Promise<PurchaseListItem>;
    createPurchase(organizationId: string, input: CreatePurchasePayload, actor?: Actor): Promise<PurchaseListItem>;
    /**
     * Set line costs (full bill or per-unit), payment status, optional attachments,
     * then post remaining qty into Store.
     */
    approvePurchase(organizationId: string, purchaseId: string, input: ApprovePurchasePayload, actor?: Actor): Promise<PurchaseListItem>;
    appendPurchaseAttachment(organizationId: string, purchaseId: string, file: {
        name: string;
        url: string;
        key?: string;
    }): Promise<PurchaseDetail>;
    updatePurchase(organizationId: string, purchaseId: string, input: UpdatePurchasePayload): Promise<PurchaseDetail>;
    receivePurchase(organizationId: string, purchaseId: string, input?: ReceivePurchasePayload, actor?: Actor): Promise<PurchaseListItem>;
    listAdjustments(organizationId: string, opts?: {
        page?: number;
        pageSize?: number;
        search?: string;
    }): Promise<StockAdjustmentListResponse>;
    /**
     * Submit stock +/- for approval (FG / RM / PM). Stock applies only after approve.
     */
    createAdjustment(organizationId: string, input: CreateAdjustmentPayload, actor?: Actor): Promise<StockAdjustmentRequest>;
    listAdjustmentRequests(organizationId: string, opts?: {
        status?: 'pending' | 'approved' | 'rejected' | 'all';
        page?: number;
        pageSize?: number;
        search?: string;
    }): Promise<StockAdjustmentRequestListResponse>;
    approveAdjustmentRequest(organizationId: string, requestId: string, actor?: Actor): Promise<StockAdjustmentRequest>;
    rejectAdjustmentRequest(organizationId: string, requestId: string, actor?: Actor): Promise<StockAdjustmentRequest>;
    private allocateAdjustmentRequestNumber;
    private catalogKindForCategory;
    private mapAdjustmentRequest;
    /**
     * Issue RM/PM from Store to production floor.
     * Posts `production_consume` movements so daily Store ledger counts them as issue out.
     */
    issueStoreMaterials(organizationId: string, input: IssueStoreMaterialsPayload, actor?: Actor): Promise<IssueStoreMaterialsResult>;
    getProductionFloor(organizationId: string): Promise<ProductionFloorResponse>;
    listPurchaseReturns(organizationId: string, opts?: {
        page?: number;
        pageSize?: number;
        search?: string;
    }): Promise<PurchaseReturnListResponse>;
    getPurchaseReturn(organizationId: string, returnId: string): Promise<PurchaseReturnDetail>;
    createPurchaseReturn(organizationId: string, input: CreatePurchaseReturnPayload, actor?: Actor): Promise<PurchaseReturnListItem>;
    rejectPurchaseReturn(organizationId: string, returnId: string): Promise<PurchaseReturnListItem>;
    /**
     * Approve pending/legacy-approved return — records refund settlement, deducts stock.
     */
    approvePurchaseReturn(organizationId: string, returnId: string, input: ApprovePurchaseReturnPayload, actor?: Actor): Promise<PurchaseReturnListItem>;
    completePurchaseReturn(organizationId: string, returnId: string, actor?: Actor, opts?: {
        fromApproval?: boolean;
        requirePending?: boolean;
        refundAmount?: number;
        settlement?: 'payable' | 'cash' | 'bank' | 'bkash' | 'nagad';
    }): Promise<void>;
    listMixerRecipes(organizationId: string, opts?: {
        page?: number;
        pageSize?: number;
        search?: string;
    }): Promise<MixerRecipeListResponse>;
    createMixerRecipe(organizationId: string, input: CreateMixerRecipePayload): Promise<MixerRecipeListItem>;
    updateMixerRecipe(organizationId: string, recipeId: string, input: UpdateMixerRecipePayload): Promise<MixerRecipeListItem>;
    deleteMixerRecipe(organizationId: string, recipeId: string): Promise<void>;
    listProductionRuns(organizationId: string, opts?: {
        page?: number;
        pageSize?: number;
        status?: string;
    }): Promise<ProductionBatchListResponse>;
    previewProduction(organizationId: string, payload: RunProductionBatchPayload): Promise<ProductionPreviewResult>;
    runProduction(organizationId: string, payload: RunProductionBatchPayload, actor?: Actor): Promise<ProductionBatchResult>;
    submitProductionRun(organizationId: string, payload: SubmitProductionRunPayload, actor?: Actor): Promise<ProductionBatchResult>;
    approveProductionRun(organizationId: string, batchId: string, actor?: Actor): Promise<ProductionBatchResult>;
    rejectProductionRun(organizationId: string, batchId: string, _actor?: Actor): Promise<ProductionBatchResult>;
    voidProduction(organizationId: string, batchId: string, actor?: Actor): Promise<ProductionBatchResult>;
    private resolveProductionWarehouseId;
    private pickRawVariantForProduction;
    private buildProductionPreview;
    private requireActiveProduct;
    private resolveRecipeInputs;
    private toMixerRecipe;
    private mapProductionBatchRow;
    private allocateProductionBatchNumber;
    private applyProductionStockMoves;
    private touchMixerRecipeLastMixed;
    private toPurchaseReturnListItem;
    private toPurchaseReturnDetail;
    private applyVariantDelta;
    private parseDate;
    private toSupplierListItem;
    private toPurchaseDetail;
    private toPurchaseListItem;
}
//# sourceMappingURL=inventory-operations.service.d.ts.map