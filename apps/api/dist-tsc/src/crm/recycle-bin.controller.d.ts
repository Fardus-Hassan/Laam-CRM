import type { RecycleEntityType } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { InventoryCatalogService } from './inventory-catalog.service';
import { OrdersService } from './orders.service';
declare class RecycleListQueryDto {
    entityType?: RecycleEntityType;
    search?: string;
    page?: number;
    pageSize?: number;
}
declare class RecycleBulkDto {
    ids: string[];
}
export declare class RecycleBinController {
    private readonly catalog;
    private readonly orders;
    constructor(catalog: InventoryCatalogService, orders: OrdersService);
    private actor;
    private purgeAt;
    private retentionCutoff;
    list(user: AuthUserPayload, query: RecycleListQueryDto): Promise<{
        items: {
            id: string;
            entityType: "category" | "order" | "customer" | "product" | "lead" | "contact" | "brand";
            entityId: string;
            title: string;
            deletedBy: string;
            deletedAt: string;
            purgeAt: string;
            subtitle?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    bulkRestore(user: AuthUserPayload, body: RecycleBulkDto): Promise<{
        restored: number;
        failed: number;
    }>;
    bulkPurge(user: AuthUserPayload, body: RecycleBulkDto): Promise<{
        purged: number;
        failed: number;
    }>;
    restore(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    purge(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=recycle-bin.controller.d.ts.map