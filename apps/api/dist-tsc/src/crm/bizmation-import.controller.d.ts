import { type AuthUserPayload } from '../common/decorators';
import { BizmationImportService } from './bizmation-import.service';
declare class SaveBizmationConfigDto {
    mode?: 'auto' | 'manual';
    fieldMap?: Record<string, string>;
    statusMap?: Record<string, string>;
    productMap?: Record<string, {
        productId: string;
        variantId?: string | null;
    }>;
    accessToken?: string;
    apiToken?: string;
}
declare class DiscoverProductsQueryDto {
    jobId?: string;
}
declare class StartBizmationJobDto {
    fromId: number;
    toId: number;
    mode?: 'auto' | 'manual';
}
declare class MergeBizmationDto {
    ids: string[];
}
declare class StagedQueryDto {
    page?: number;
    pageSize?: number;
    status?: 'all' | 'staged' | 'unmapped' | 'imported' | 'skipped' | 'failed' | 'missing';
    inbox?: 'all' | 'leftovers';
}
export declare class BizmationImportController {
    private readonly imports;
    constructor(imports: BizmationImportService);
    private org;
    getConfig(user: AuthUserPayload): Promise<{
        mode: import("@laam/types", { with: { "resolution-mode": "import" } }).BizmationImportMode;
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
    saveConfig(user: AuthUserPayload, body: SaveBizmationConfigDto): Promise<{
        mode: import("@laam/types", { with: { "resolution-mode": "import" } }).BizmationImportMode;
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
    discoverProducts(user: AuthUserPayload, query: DiscoverProductsQueryDto): Promise<{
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
            mapped: import("@laam/types", { with: { "resolution-mode": "import" } }).BizmationProductMapEntry | null;
            suggested: import("@laam/types", { with: { "resolution-mode": "import" } }).BizmationProductMapEntry | null;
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
    listReview(user: AuthUserPayload, query: StagedQueryDto): Promise<{
        total: number;
        unfilteredTotal: number;
        page: number;
        pageSize: number;
        items: {
            id: string;
            bizOrderId: number;
            status: string;
            preview: import("@prisma/client/runtime/library").JsonValue;
            error: string | null;
            crmOrderId: string | null;
            crmOrderNumber: string | null;
            crmOrderDeleted: boolean;
            skipReason: string | null;
        }[];
    }>;
    clearReview(user: AuthUserPayload): Promise<{
        deleted: number;
    }>;
    listJobs(user: AuthUserPayload): Promise<{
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
    startJob(user: AuthUserPayload, body: StartBizmationJobDto): Promise<{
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
    getJob(user: AuthUserPayload, id: string): Promise<{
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
    stopJob(user: AuthUserPayload, id: string): Promise<{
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
    listStaged(user: AuthUserPayload, id: string, query: StagedQueryDto): Promise<{
        total: number;
        unfilteredTotal: number;
        page: number;
        pageSize: number;
        items: {
            id: string;
            bizOrderId: number;
            status: string;
            preview: import("@prisma/client/runtime/library").JsonValue;
            error: string | null;
            crmOrderId: string | null;
            crmOrderNumber: string | null;
            crmOrderDeleted: boolean;
            skipReason: string | null;
        }[];
    }>;
    merge(user: AuthUserPayload, body: MergeBizmationDto): Promise<{
        imported: number;
        updated: number;
        skipped: number;
        failed: number;
    }>;
}
export {};
//# sourceMappingURL=bizmation-import.controller.d.ts.map