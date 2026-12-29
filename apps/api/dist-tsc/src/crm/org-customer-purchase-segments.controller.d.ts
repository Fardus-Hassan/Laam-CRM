import { type AuthUserPayload } from '../common/decorators';
import { CustomersService } from './customers.service';
declare class UpsertPurchaseSegmentDto {
    id?: string;
    label: string;
    slug?: string;
    op?: 'eq' | 'gt' | 'gte' | 'lt' | 'lte';
    threshold: number;
    metric?: 'deliveredCount' | 'orderCount';
    displayMode?: 'sidebar' | 'nested_tab' | 'sidebar_and_tab' | 'filter_only';
    sortOrder?: number;
    showInNav?: boolean;
    isActive?: boolean;
}
declare class SetActiveDto {
    isActive: boolean;
}
export declare class OrgCustomerPurchaseSegmentsController {
    private readonly customers;
    constructor(customers: CustomersService);
    list(user: AuthUserPayload): Promise<{
        id: string;
        slug: string;
        label: string;
        op: "gt" | "gte" | "lte" | "lt" | "eq";
        threshold: number;
        metric: "orderCount" | "deliveredCount";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sortOrder: number;
        showInNav: boolean;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }[]>;
    upsert(user: AuthUserPayload, body: UpsertPurchaseSegmentDto): Promise<{
        id: string;
        slug: string;
        label: string;
        op: "gt" | "gte" | "lte" | "lt" | "eq";
        threshold: number;
        metric: "orderCount" | "deliveredCount";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sortOrder: number;
        showInNav: boolean;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    setActive(user: AuthUserPayload, id: string, body: SetActiveDto): Promise<{
        id: string;
        slug: string;
        label: string;
        op: "gt" | "gte" | "lte" | "lt" | "eq";
        threshold: number;
        metric: "orderCount" | "deliveredCount";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sortOrder: number;
        showInNav: boolean;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=org-customer-purchase-segments.controller.d.ts.map