import type { AdjustmentReason, PurchasePaymentStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryOperationsService } from './inventory-operations.service';
import { ObjectStorageService } from './object-storage.service';
declare class PurchaseLineDto {
    productId: string;
    variantId: string;
    quantity: number;
    unitCost: number;
    uomId?: string;
    uomCode?: string;
}
declare class PurchaseAttachmentDto {
    name: string;
    url: string;
    key?: string;
}
declare class CreatePurchaseDto {
    supplierId: string;
    purchaseNumber: string;
    paymentStatus?: PurchasePaymentStatus;
    purchaseDate: string;
    dueDate?: string;
    notes?: string;
    attachments?: PurchaseAttachmentDto[];
    lines: PurchaseLineDto[];
}
declare class ApprovePurchaseLineDto {
    lineId: string;
    unitCost?: number;
    lineTotal?: number;
}
declare class ApprovePurchaseDto {
    paymentMode: 'full' | 'per_unit';
    paymentStatus?: PurchasePaymentStatus;
    /** Optional invoice sum (full mode usually sends per-line lineTotal). */
    billTotal?: number;
    /** full → lineTotal per material; per_unit → unitCost per material. */
    lines?: ApprovePurchaseLineDto[];
    attachments?: PurchaseAttachmentDto[];
    notes?: string;
}
declare class CreateSupplierDto {
    name: string;
    contactPerson?: string;
    phone: string;
    email?: string;
    address?: string;
    status?: 'active' | 'inactive';
    tags?: string[];
    suppliedProductIds?: string[];
}
declare class UpdateSupplierDto {
    name?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    status?: 'active' | 'inactive';
    tags?: string[];
    suppliedProductIds?: string[];
}
declare class UpdatePurchasePaymentDto {
    paymentStatus: PurchasePaymentStatus;
}
declare class UpdatePurchaseDto {
    supplierId?: string;
    purchaseNumber?: string;
    paymentStatus?: PurchasePaymentStatus;
    purchaseDate?: string;
    dueDate?: string | null;
    notes?: string | null;
    lines?: PurchaseLineDto[];
}
declare class ReceivePurchaseLineDto {
    lineId: string;
    quantity: number;
    expiresAt?: string;
}
declare class ReceivePurchaseDto {
    warehouseId?: string;
    lines?: ReceivePurchaseLineDto[];
}
declare class MixerRecipeInputDto {
    productId: string;
    productName?: string;
    sku?: string;
    quantity: number;
    unit: string;
    uomId?: string;
}
declare class CreateMixerRecipeDto {
    name: string;
    outputProductId: string;
    outputQty: number;
    status?: 'active' | 'draft';
    inputs: MixerRecipeInputDto[];
    outputs?: ProductionOutputLineDto[];
}
declare class UpdateMixerRecipeDto {
    name?: string;
    outputProductId?: string;
    outputQty?: number;
    status?: 'active' | 'draft';
    inputs?: MixerRecipeInputDto[];
    outputs?: ProductionOutputLineDto[];
}
declare class IssueStoreMaterialLineDto {
    productId: string;
    variantId?: string;
    quantity: number;
    uomId?: string;
    uomCode?: string;
}
declare class IssueStoreMaterialsDto {
    lines: IssueStoreMaterialLineDto[];
    note?: string;
}
declare class CreateAdjustmentDto {
    productId: string;
    delta: number;
    reason: AdjustmentReason;
    variantId?: string;
    uomId?: string;
    uomCode?: string;
    note?: string;
}
declare class PurchaseReturnLineDto {
    productId: string;
    variantId: string;
    quantity: number;
    unitCost?: number;
    uomId?: string;
    uomCode?: string;
}
declare class ApprovePurchaseReturnDto {
    refundAmount: number;
    settlement?: 'payable' | 'cash' | 'bank' | 'bkash' | 'nagad';
}
declare class CreatePurchaseReturnDto {
    returnNumber: string;
    purchaseId?: string;
    purchaseNumber: string;
    supplierName: string;
    returnDate: string;
    reason?: string;
    lines: PurchaseReturnLineDto[];
}
declare class ProductionRawMaterialDto {
    productId: string;
    variantId?: string;
    name: string;
    quantity: number;
    unit: string;
    uomId?: string;
    totalCost: number;
    costPerKg: number;
}
declare class ProductionOutputLineDto {
    variantId: string;
    variantLabel: string;
    gramsPerUnit: number;
    units: number;
}
declare class RunProductionDto {
    outputProductId: string;
    recipeId?: string;
    warehouseId?: string;
    rawMaterials: ProductionRawMaterialDto[];
    outputs: ProductionOutputLineDto[];
    note?: string;
}
export declare class InventoryOperationsController {
    private readonly operations;
    private readonly catalog;
    private readonly storage;
    constructor(operations: InventoryOperationsService, catalog: InventoryCatalogService, storage: ObjectStorageService);
    private actor;
    listSuppliers(user: AuthUserPayload, search?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            name: string;
            phone: string;
            balance: number;
            productCount: number;
            hasPurchases: boolean;
            status: "active" | "inactive";
            tags: string[];
            suppliedProductIds: string[];
            contactPerson?: string | undefined;
            email?: string | undefined;
            address?: string | undefined;
            lastPurchaseAt?: string | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    createSupplier(user: AuthUserPayload, body: CreateSupplierDto): Promise<{
        id: string;
        name: string;
        phone: string;
        balance: number;
        productCount: number;
        hasPurchases: boolean;
        status: "active" | "inactive";
        tags: string[];
        suppliedProductIds: string[];
        contactPerson?: string | undefined;
        email?: string | undefined;
        address?: string | undefined;
        lastPurchaseAt?: string | undefined;
    }>;
    updateSupplier(user: AuthUserPayload, id: string, body: UpdateSupplierDto): Promise<{
        id: string;
        name: string;
        phone: string;
        balance: number;
        productCount: number;
        hasPurchases: boolean;
        status: "active" | "inactive";
        tags: string[];
        suppliedProductIds: string[];
        contactPerson?: string | undefined;
        email?: string | undefined;
        address?: string | undefined;
        lastPurchaseAt?: string | undefined;
    }>;
    deleteSupplier(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    listPurchases(user: AuthUserPayload, search?: string, pageRaw?: string, pageSizeRaw?: string, stockStatus?: string): Promise<{
        items: {
            id: string;
            purchaseNumber: string;
            supplierName: string;
            supplierId: string;
            itemCount: number;
            totalAmount: number;
            paymentStatus: "partial" | "paid" | "unpaid";
            stockStatus: "pending" | "partial" | "cancelled" | "received";
            purchaseDate: string;
            attachments: {
                id: string;
                name: string;
                url: string;
                key?: string | undefined;
                uploadedAt?: string | undefined;
            }[];
            dueDate?: string | undefined;
            notes?: string | undefined;
        }[];
        total: number;
        summary: {
            unpaidTotal: number;
            pendingReceipt: number;
        };
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    getPurchase(user: AuthUserPayload, id: string): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        lines: {
            id: string;
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            variantSku: string;
            quantity: number;
            receivedQuantity: number;
            remainingQuantity: number;
            unitCost: number;
            lineTotal: number;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
        receivedAt?: string | undefined;
        receivedByName?: string | undefined;
    }>;
    createPurchase(user: AuthUserPayload, body: CreatePurchaseDto): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
    }>;
    uploadPurchaseAttachmentFile(user: AuthUserPayload, file: Express.Multer.File): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    appendPurchaseAttachment(user: AuthUserPayload, id: string, file: Express.Multer.File): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        lines: {
            id: string;
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            variantSku: string;
            quantity: number;
            receivedQuantity: number;
            remainingQuantity: number;
            unitCost: number;
            lineTotal: number;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
        receivedAt?: string | undefined;
        receivedByName?: string | undefined;
    }>;
    updatePurchase(user: AuthUserPayload, id: string, body: UpdatePurchaseDto): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        lines: {
            id: string;
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            variantSku: string;
            quantity: number;
            receivedQuantity: number;
            remainingQuantity: number;
            unitCost: number;
            lineTotal: number;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
        receivedAt?: string | undefined;
        receivedByName?: string | undefined;
    }>;
    updatePurchasePayment(user: AuthUserPayload, id: string, body: UpdatePurchasePaymentDto): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
    }>;
    cancelPurchase(user: AuthUserPayload, id: string): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
    }>;
    receivePurchase(user: AuthUserPayload, id: string, body: ReceivePurchaseDto): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
    }>;
    /**
     * Approve purchase: set costs (full bill or per-unit), payment status,
     * optional attachments, then post remaining qty into RM/PM Store.
     */
    approvePurchase(user: AuthUserPayload, id: string, body: ApprovePurchaseDto): Promise<{
        id: string;
        purchaseNumber: string;
        supplierName: string;
        supplierId: string;
        itemCount: number;
        totalAmount: number;
        paymentStatus: "partial" | "paid" | "unpaid";
        stockStatus: "pending" | "partial" | "cancelled" | "received";
        purchaseDate: string;
        attachments: {
            id: string;
            name: string;
            url: string;
            key?: string | undefined;
            uploadedAt?: string | undefined;
        }[];
        dueDate?: string | undefined;
        notes?: string | undefined;
    }>;
    listAdjustments(user: AuthUserPayload, search?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            productId: string;
            productName: string;
            sku: string;
            previousStock: number;
            delta: number;
            newStock: number;
            reason: "other" | "damage" | "expiry" | "theft_loss" | "gift_sample" | "count_correction" | "return_in";
            adjustedBy: string;
            adjustedAt: string;
            variantLabel?: string | undefined;
            note?: string | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    createAdjustment(user: AuthUserPayload, body: CreateAdjustmentDto): Promise<{
        id: string;
        requestNumber: string;
        status: "pending" | "approved" | "rejected";
        productId: string;
        productName: string;
        productSku: string;
        variantId: string;
        variantLabel: string;
        catalogKind: "other" | "pm" | "fg" | "rm";
        currentStock: number;
        delta: number;
        reason: "other" | "damage" | "expiry" | "theft_loss" | "gift_sample" | "count_correction" | "return_in";
        createdAt: string;
        note?: string | undefined;
        createdByName?: string | undefined;
        approvedAt?: string | undefined;
        approvedByName?: string | undefined;
        rejectedAt?: string | undefined;
        rejectedByName?: string | undefined;
    }>;
    listAdjustmentRequests(user: AuthUserPayload, status?: 'pending' | 'approved' | 'rejected' | 'all', search?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            requestNumber: string;
            status: "pending" | "approved" | "rejected";
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            catalogKind: "other" | "pm" | "fg" | "rm";
            currentStock: number;
            delta: number;
            reason: "other" | "damage" | "expiry" | "theft_loss" | "gift_sample" | "count_correction" | "return_in";
            createdAt: string;
            note?: string | undefined;
            createdByName?: string | undefined;
            approvedAt?: string | undefined;
            approvedByName?: string | undefined;
            rejectedAt?: string | undefined;
            rejectedByName?: string | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    approveAdjustmentRequest(user: AuthUserPayload, id: string): Promise<{
        id: string;
        requestNumber: string;
        status: "pending" | "approved" | "rejected";
        productId: string;
        productName: string;
        productSku: string;
        variantId: string;
        variantLabel: string;
        catalogKind: "other" | "pm" | "fg" | "rm";
        currentStock: number;
        delta: number;
        reason: "other" | "damage" | "expiry" | "theft_loss" | "gift_sample" | "count_correction" | "return_in";
        createdAt: string;
        note?: string | undefined;
        createdByName?: string | undefined;
        approvedAt?: string | undefined;
        approvedByName?: string | undefined;
        rejectedAt?: string | undefined;
        rejectedByName?: string | undefined;
    }>;
    rejectAdjustmentRequest(user: AuthUserPayload, id: string): Promise<{
        id: string;
        requestNumber: string;
        status: "pending" | "approved" | "rejected";
        productId: string;
        productName: string;
        productSku: string;
        variantId: string;
        variantLabel: string;
        catalogKind: "other" | "pm" | "fg" | "rm";
        currentStock: number;
        delta: number;
        reason: "other" | "damage" | "expiry" | "theft_loss" | "gift_sample" | "count_correction" | "return_in";
        createdAt: string;
        note?: string | undefined;
        createdByName?: string | undefined;
        approvedAt?: string | undefined;
        approvedByName?: string | undefined;
        rejectedAt?: string | undefined;
        rejectedByName?: string | undefined;
    }>;
    /** Issue RM/PM from Store to production (counts as daily issue out). */
    issueStoreMaterials(user: AuthUserPayload, body: IssueStoreMaterialsDto): Promise<{
        issueNumber: string;
        lineCount: number;
        totalQty: number;
    }>;
    listPurchaseReturns(user: AuthUserPayload, search?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            returnNumber: string;
            purchaseNumber: string;
            supplierName: string;
            itemCount: number;
            totalAmount: number;
            status: "pending" | "approved" | "rejected" | "completed";
            returnDate: string;
            refundAmount?: number | undefined;
            refundSettlement?: "cash" | "bkash" | "nagad" | "bank" | "payable" | undefined;
            reason?: string | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    getPurchaseReturn(user: AuthUserPayload, id: string): Promise<{
        id: string;
        returnNumber: string;
        purchaseNumber: string;
        supplierName: string;
        itemCount: number;
        totalAmount: number;
        status: "pending" | "approved" | "rejected" | "completed";
        returnDate: string;
        createdAt: string;
        lines: {
            id: string;
            productId: string;
            productName: string;
            productSku: string;
            variantId: string;
            variantLabel: string;
            variantSku: string;
            quantity: number;
            unitCost: number;
            lineTotal: number;
        }[];
        refundAmount?: number | undefined;
        refundSettlement?: "cash" | "bkash" | "nagad" | "bank" | "payable" | undefined;
        reason?: string | undefined;
        purchaseId?: string | undefined;
        completedAt?: string | undefined;
    }>;
    createPurchaseReturn(user: AuthUserPayload, body: CreatePurchaseReturnDto): Promise<{
        id: string;
        returnNumber: string;
        purchaseNumber: string;
        supplierName: string;
        itemCount: number;
        totalAmount: number;
        status: "pending" | "approved" | "rejected" | "completed";
        returnDate: string;
        refundAmount?: number | undefined;
        refundSettlement?: "cash" | "bkash" | "nagad" | "bank" | "payable" | undefined;
        reason?: string | undefined;
    }>;
    approvePurchaseReturn(user: AuthUserPayload, id: string, body: ApprovePurchaseReturnDto): Promise<{
        id: string;
        returnNumber: string;
        purchaseNumber: string;
        supplierName: string;
        itemCount: number;
        totalAmount: number;
        status: "pending" | "approved" | "rejected" | "completed";
        returnDate: string;
        refundAmount?: number | undefined;
        refundSettlement?: "cash" | "bkash" | "nagad" | "bank" | "payable" | undefined;
        reason?: string | undefined;
    }>;
    rejectPurchaseReturn(user: AuthUserPayload, id: string): Promise<{
        id: string;
        returnNumber: string;
        purchaseNumber: string;
        supplierName: string;
        itemCount: number;
        totalAmount: number;
        status: "pending" | "approved" | "rejected" | "completed";
        returnDate: string;
        refundAmount?: number | undefined;
        refundSettlement?: "cash" | "bkash" | "nagad" | "bank" | "payable" | undefined;
        reason?: string | undefined;
    }>;
    completePurchaseReturn(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    listMixerRecipes(user: AuthUserPayload, search?: string, pageRaw?: string, pageSizeRaw?: string): Promise<{
        items: {
            id: string;
            name: string;
            outputProductId: string;
            outputProductName: string;
            outputSku: string;
            outputQty: number;
            inputCount: number;
            inputs: {
                productName: string;
                sku: string;
                quantity: number;
                unit: string;
                productId?: string | undefined;
            }[];
            status: "active" | "draft";
            lastMixedAt?: string | undefined;
            outputs?: {
                variantId: string;
                variantLabel: string;
                gramsPerUnit: number;
                units: number;
            }[] | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    createMixerRecipe(user: AuthUserPayload, body: CreateMixerRecipeDto): Promise<{
        id: string;
        name: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        outputQty: number;
        inputCount: number;
        inputs: {
            productName: string;
            sku: string;
            quantity: number;
            unit: string;
            productId?: string | undefined;
        }[];
        status: "active" | "draft";
        lastMixedAt?: string | undefined;
        outputs?: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
        }[] | undefined;
    }>;
    updateMixerRecipe(user: AuthUserPayload, id: string, body: UpdateMixerRecipeDto): Promise<{
        id: string;
        name: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        outputQty: number;
        inputCount: number;
        inputs: {
            productName: string;
            sku: string;
            quantity: number;
            unit: string;
            productId?: string | undefined;
        }[];
        status: "active" | "draft";
        lastMixedAt?: string | undefined;
        outputs?: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
        }[] | undefined;
    }>;
    deleteMixerRecipe(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    listProductionRuns(user: AuthUserPayload, pageRaw?: string, pageSizeRaw?: string, status?: string): Promise<{
        items: {
            id: string;
            batchNumber: string;
            outputProductId: string;
            outputProductName: string;
            outputSku: string;
            unitsProduced: number;
            materialCost: number;
            costPerUnit: number;
            inputs: {
                name: string;
                quantity: number;
                unit: string;
                totalCost: number;
                costPerKg: number;
                productId?: string | undefined;
                variantId?: string | undefined;
                sku?: string | undefined;
                uomId?: string | undefined;
                usedUnits?: number | undefined;
            }[];
            outputs: {
                variantId: string;
                variantLabel: string;
                gramsPerUnit: number;
                units: number;
                cost: number;
                costPerUnit: number;
                rawUsage: {
                    name: string;
                    unit: string;
                    quantityPerUnit: number;
                    costPerUnit: number;
                }[];
            }[];
            perUnitRawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
            createdAt: string;
            recipeId?: string | undefined;
            warehouseId?: string | undefined;
            note?: string | undefined;
            voidedAt?: string | undefined;
            voidedByName?: string | undefined;
            status?: "pending" | "approved" | "rejected" | "voided" | undefined;
        }[];
        total: number;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>;
    getProductionFloor(user: AuthUserPayload): Promise<{
        warehouseId: string;
        warehouseName: string;
        items: {
            productId: string;
            productName: string;
            sku: string;
            variantId: string;
            variantLabel: string;
            quantity: number;
            categorySlug?: string | undefined;
            unit?: string | undefined;
            costPrice?: number | undefined;
        }[];
    }>;
    submitProductionRun(user: AuthUserPayload, body: RunProductionDto): Promise<{
        id: string;
        batchNumber: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
        createdAt: string;
        recipeId?: string | undefined;
        warehouseId?: string | undefined;
        note?: string | undefined;
        voidedAt?: string | undefined;
        voidedByName?: string | undefined;
        status?: "pending" | "approved" | "rejected" | "voided" | undefined;
    }>;
    approveProductionRun(user: AuthUserPayload, id: string): Promise<{
        id: string;
        batchNumber: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
        createdAt: string;
        recipeId?: string | undefined;
        warehouseId?: string | undefined;
        note?: string | undefined;
        voidedAt?: string | undefined;
        voidedByName?: string | undefined;
        status?: "pending" | "approved" | "rejected" | "voided" | undefined;
    }>;
    rejectProductionRun(user: AuthUserPayload, id: string): Promise<{
        id: string;
        batchNumber: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
        createdAt: string;
        recipeId?: string | undefined;
        warehouseId?: string | undefined;
        note?: string | undefined;
        voidedAt?: string | undefined;
        voidedByName?: string | undefined;
        status?: "pending" | "approved" | "rejected" | "voided" | undefined;
    }>;
    previewProduction(user: AuthUserPayload, body: RunProductionDto): Promise<{
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        limitedBy: string;
        ok: boolean;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
    }>;
    runProduction(user: AuthUserPayload, body: RunProductionDto): Promise<{
        id: string;
        batchNumber: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
        createdAt: string;
        recipeId?: string | undefined;
        warehouseId?: string | undefined;
        note?: string | undefined;
        voidedAt?: string | undefined;
        voidedByName?: string | undefined;
        status?: "pending" | "approved" | "rejected" | "voided" | undefined;
    }>;
    voidProduction(user: AuthUserPayload, id: string): Promise<{
        id: string;
        batchNumber: string;
        outputProductId: string;
        outputProductName: string;
        outputSku: string;
        unitsProduced: number;
        materialCost: number;
        costPerUnit: number;
        inputs: {
            name: string;
            quantity: number;
            unit: string;
            totalCost: number;
            costPerKg: number;
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            uomId?: string | undefined;
            usedUnits?: number | undefined;
        }[];
        outputs: {
            variantId: string;
            variantLabel: string;
            gramsPerUnit: number;
            units: number;
            cost: number;
            costPerUnit: number;
            rawUsage: {
                name: string;
                unit: string;
                quantityPerUnit: number;
                costPerUnit: number;
            }[];
        }[];
        perUnitRawUsage: {
            name: string;
            unit: string;
            quantityPerUnit: number;
            costPerUnit: number;
        }[];
        createdAt: string;
        recipeId?: string | undefined;
        warehouseId?: string | undefined;
        note?: string | undefined;
        voidedAt?: string | undefined;
        voidedByName?: string | undefined;
        status?: "pending" | "approved" | "rejected" | "voided" | undefined;
    }>;
}
export {};
//# sourceMappingURL=inventory-operations.controller.d.ts.map