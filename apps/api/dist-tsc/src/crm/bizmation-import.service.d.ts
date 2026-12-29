import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { type BizmationFieldMap, type BizmationImportMode, type BizmationProductMap, type BizmationProductMapEntry } from '@laam/types';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';
export declare class BizmationImportService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly orders;
    private readonly logger;
    private timer;
    private pumping;
    private lastBizRequestAt;
    constructor(prisma: PrismaService, orders: OrdersService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    getConfig(organizationId: string): Promise<{
        mode: BizmationImportMode;
        fieldMap: {
            customerName: string;
            customerPhone: string;
            customerEmail: string;
            altMobile: string;
            address: string;
            area: string;
            district: string;
            note: string;
            cancelReturnReason: string;
            trackingLink: string;
            source: string;
            status: string;
            deliveryCharge: string;
            discount: string;
            grandTotal: string;
            paidAmount: string;
            createdAt: string;
        };
        statusMap: Record<string, string>;
        productMap: Record<string, {
            productId: string;
            variantId?: string | null | undefined;
        }>;
        hasCredentials: boolean;
        accessTokenMasked: string | null;
        apiTokenMasked: string | null;
    }>;
    saveConfig(organizationId: string, input: {
        mode?: BizmationImportMode;
        fieldMap?: Partial<BizmationFieldMap>;
        statusMap?: Record<string, string>;
        productMap?: BizmationProductMap;
        accessToken?: string;
        apiToken?: string;
    }): Promise<{
        mode: BizmationImportMode;
        fieldMap: {
            customerName: string;
            customerPhone: string;
            customerEmail: string;
            altMobile: string;
            address: string;
            area: string;
            district: string;
            note: string;
            cancelReturnReason: string;
            trackingLink: string;
            source: string;
            status: string;
            deliveryCharge: string;
            discount: string;
            grandTotal: string;
            paidAmount: string;
            createdAt: string;
        };
        statusMap: Record<string, string>;
        productMap: Record<string, {
            productId: string;
            variantId?: string | null | undefined;
        }>;
        hasCredentials: boolean;
        accessTokenMasked: string | null;
        apiTokenMasked: string | null;
    }>;
    /**
     * Unique Bizmation products/variants seen in staged (or sample-fetched) orders,
     * with current map + auto-suggested Laam catalog matches.
     */
    discoverProducts(organizationId: string, jobId?: string): Promise<{
        total: number;
        mappedCount: number;
        items: {
            key: string;
            nameKey: string;
            bizProductId: number | null;
            bizVariationId: number | null;
            title: string;
            variation: string;
            sku: string;
            seenCount: number;
            mapped: BizmationProductMapEntry | null;
            suggested: BizmationProductMapEntry | null;
        }[];
        catalog: {
            id: string;
            name: string;
            sku: string;
            variants: {
                id: string;
                label: string;
                sku: string;
            }[];
        }[];
    }>;
    startJob(organizationId: string, input: {
        fromId: number;
        toId: number;
        mode?: BizmationImportMode;
    }): Promise<{
        id: string;
        fromId: number;
        toId: number;
        mode: string;
        status: string;
        nextId: number;
        processed: number;
        total: number;
        fetchedCount: number;
        missingCount: number;
        failedCount: number;
        importedCount: number;
        skippedCount: number;
        missingIds: any[];
        missingIdsTruncated: boolean;
        lastError: string | null;
        createdAt: string;
        finishedAt: string | null;
    }>;
    listJobs(organizationId: string): Promise<{
        id: string;
        fromId: number;
        toId: number;
        mode: string;
        status: string;
        nextId: number;
        processed: number;
        total: number;
        fetchedCount: number;
        missingCount: number;
        failedCount: number;
        importedCount: number;
        skippedCount: number;
        missingIds: any[];
        missingIdsTruncated: boolean;
        lastError: string | null;
        createdAt: string;
        finishedAt: string | null;
    }[]>;
    getJob(organizationId: string, jobId: string): Promise<{
        id: string;
        fromId: number;
        toId: number;
        mode: string;
        status: string;
        nextId: number;
        processed: number;
        total: number;
        fetchedCount: number;
        missingCount: number;
        failedCount: number;
        importedCount: number;
        skippedCount: number;
        missingIds: any[];
        missingIdsTruncated: boolean;
        lastError: string | null;
        createdAt: string;
        finishedAt: string | null;
    }>;
    stopJob(organizationId: string, jobId: string): Promise<{
        id: string;
        fromId: number;
        toId: number;
        mode: string;
        status: string;
        nextId: number;
        processed: number;
        total: number;
        fetchedCount: number;
        missingCount: number;
        failedCount: number;
        importedCount: number;
        skippedCount: number;
        missingIds: any[];
        missingIdsTruncated: boolean;
        lastError: string | null;
        createdAt: string;
        finishedAt: string | null;
    }>;
    listStaged(organizationId: string, jobId: string, page?: number, pageSize?: number, status?: string, inbox?: string): Promise<{
        total: number;
        unfilteredTotal: number;
        page: number;
        pageSize: number;
        items: {
            id: string;
            bizOrderId: number;
            status: string;
            preview: Prisma.JsonValue;
            error: string | null;
            crmOrderId: string | null;
            crmOrderNumber: string | null;
            crmOrderDeleted: boolean;
            skipReason: string | null;
        }[];
    }>;
    /**
     * Review is org-wide. A later pull must not hide leftovers from an earlier job.
     * Auto leftovers keep Missing, Skipped, Failed, and orders that still need mapping.
     */
    listReview(organizationId: string, page?: number, pageSize?: number, status?: string, inbox?: string): Promise<{
        total: number;
        unfilteredTotal: number;
        page: number;
        pageSize: number;
        items: {
            id: string;
            bizOrderId: number;
            status: string;
            preview: Prisma.JsonValue;
            error: string | null;
            crmOrderId: string | null;
            crmOrderNumber: string | null;
            crmOrderDeleted: boolean;
            skipReason: string | null;
        }[];
    }>;
    clearReview(organizationId: string): Promise<{
        deleted: number;
    }>;
    private reviewStagedWhere;
    /**
     * Skipped rows already store the matched CRM order. Resolve the live order
     * number so Review can say which Laam order caused the skip, including one
     * that now sits in the recycle bin.
     */
    private withMatchedCrmOrders;
    private listMissingBizOrderIds;
    mergeSelected(organizationId: string, stagedIds: string[]): Promise<{
        imported: number;
        updated: number;
        skipped: number;
        failed: number;
    }>;
    private pumpJobs;
    private runJobSlice;
    private paceBizRequest;
    private fetchOrder;
    private buildPreview;
    private applyOrder;
    private updateExistingOrder;
    private refreshCustomerStats;
    private ensureConfig;
    private readCreds;
    private mergeFieldMap;
    private mergeStatusMap;
    private mergeProductMap;
    private suggestCatalogMatch;
    /** Auto mode holds an order when any line cannot link to a catalog product/variant. */
    private findUnmappedLines;
    private resolveLineCatalog;
    private mapJob;
}
//# sourceMappingURL=bizmation-import.service.d.ts.map