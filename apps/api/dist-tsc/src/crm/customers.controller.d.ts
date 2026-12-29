import type { CustomerStatus } from '@laam/types';
import type { Response } from 'express';
import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { type CustomerListQueryRaw } from './customer-list-query.util';
import { CustomersService } from './customers.service';
declare class CreateCustomerDto {
    name: string;
    phone: string;
    email?: string;
    altMobile?: string;
    district?: string;
    area?: string;
    address?: string;
    notes?: string;
    tags?: string[];
    status?: CustomerStatus;
    source?: string;
    assignedAgentName?: string;
}
declare class UpdateCustomerDto {
    name?: string;
    phone?: string;
    email?: string;
    altMobile?: string;
    district?: string;
    area?: string;
    address?: string;
    notes?: string;
    tags?: string[];
    status?: CustomerStatus;
    source?: string;
    assignedAgentName?: string;
    hasFollowUp?: boolean;
    followUpDue?: string | null;
}
declare class BulkCustomersDto {
    customerIds: string[];
    note?: string;
    status?: CustomerStatus;
    assignedAgentName?: string;
    /** Equal-split assign — round-robin across customerIds by list order. */
    assignedAgentNames?: string[];
    /** Equal-split assign — user ids aligned with assignedAgentNames order. */
    assignedUserIds?: string[];
    followUpDue?: string;
}
export declare class CustomersController {
    private readonly customers;
    private readonly permissions;
    constructor(customers: CustomersService, permissions: PermissionResolverService);
    private customerListScope;
    list(user: AuthUserPayload, query: CustomerListQueryRaw): Promise<{
        items: {
            id: string;
            customerNumber: string;
            name: string;
            phone: string;
            createdAt: string;
            orderCount: number;
            deliveredCount: number;
            totalSpent: number;
            courierScore: {
                total: number;
                success: number;
                failed: number;
                rate: number;
            };
            recentProducts: {
                orderedAt: string;
                productName: string;
                quantity?: number | undefined;
            }[];
            tags: string[];
            status: string;
            altMobile?: string | undefined;
            email?: string | undefined;
            area?: string | undefined;
            district?: string | undefined;
            address?: string | undefined;
            source?: string | undefined;
            failedCount?: number | undefined;
            firstOrderAt?: string | undefined;
            courierShop?: {
                to: number;
                co: number;
            } | undefined;
            statusLabel?: string | undefined;
            hasNotes?: boolean | undefined;
            lastNotePreview?: string | undefined;
            hasFollowUp?: boolean | undefined;
            followUpDue?: string | undefined;
            assignedAgentName?: string | undefined;
            assignedUserId?: string | undefined;
            lastOrderAt?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            totalSpent: number;
            avgCourierRate: number;
            withFollowUpCount: number;
        };
        segments: {
            id: string;
            label: string;
            count: number;
        }[];
        statuses: {
            id: string;
            label: string;
            count: number;
        }[];
        purchaseSegments: {
            id: string;
            label: string;
            count: number;
        }[];
        tags: {
            id: string;
            label: string;
            count: number;
        }[];
    }>;
    agentSummary(user: AuthUserPayload, query: CustomerListQueryRaw): Promise<{
        scope: "team" | "self";
        statuses: {
            slug: string;
            label: string;
        }[];
        tags: {
            id: string;
            label: string;
        }[];
        rows: {
            agentName: string | null;
            customers: number;
            byStatus: Record<string, number>;
            byTag: Record<string, number>;
        }[];
        totals: {
            agentName: string | null;
            customers: number;
            byStatus: Record<string, number>;
            byTag: Record<string, number>;
        };
    }>;
    export(user: AuthUserPayload, res: Response, query: CustomerListQueryRaw): Promise<void>;
    backfill(user: AuthUserPayload): Promise<{
        created: number;
        linked: number;
    }>;
    duplicates(user: AuthUserPayload): Promise<{
        groups: Array<{
            phone: string;
            phoneNormalized: string;
            customers: import("@laam/types", { with: { "resolution-mode": "import" } }).CustomerDetail[];
        }>;
    }>;
    merge(user: AuthUserPayload, body: {
        primaryId: string;
        duplicateIds: string[];
    }): Promise<{
        id: string;
        customerNumber: string;
        name: string;
        phone: string;
        createdAt: string;
        orderCount: number;
        deliveredCount: number;
        totalSpent: number;
        courierScore: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        };
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        status: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        altMobile?: string | undefined;
        email?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        source?: string | undefined;
        failedCount?: number | undefined;
        firstOrderAt?: string | undefined;
        courierShop?: {
            to: number;
            co: number;
        } | undefined;
        statusLabel?: string | undefined;
        hasNotes?: boolean | undefined;
        lastNotePreview?: string | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        assignedAgentName?: string | undefined;
        assignedUserId?: string | undefined;
        lastOrderAt?: string | undefined;
        notes?: string | undefined;
    }>;
    bulk(user: AuthUserPayload, body: BulkCustomersDto): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    timeline(user: AuthUserPayload, id: string, cursor?: string, limit?: string): Promise<{
        items: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        nextCursor: string | null;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        customerNumber: string;
        name: string;
        phone: string;
        createdAt: string;
        orderCount: number;
        deliveredCount: number;
        totalSpent: number;
        courierScore: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        };
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        status: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        altMobile?: string | undefined;
        email?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        source?: string | undefined;
        failedCount?: number | undefined;
        firstOrderAt?: string | undefined;
        courierShop?: {
            to: number;
            co: number;
        } | undefined;
        statusLabel?: string | undefined;
        hasNotes?: boolean | undefined;
        lastNotePreview?: string | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        assignedAgentName?: string | undefined;
        assignedUserId?: string | undefined;
        lastOrderAt?: string | undefined;
        notes?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateCustomerDto): Promise<{
        id: string;
        customerNumber: string;
        name: string;
        phone: string;
        createdAt: string;
        orderCount: number;
        deliveredCount: number;
        totalSpent: number;
        courierScore: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        };
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        status: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        altMobile?: string | undefined;
        email?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        source?: string | undefined;
        failedCount?: number | undefined;
        firstOrderAt?: string | undefined;
        courierShop?: {
            to: number;
            co: number;
        } | undefined;
        statusLabel?: string | undefined;
        hasNotes?: boolean | undefined;
        lastNotePreview?: string | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        assignedAgentName?: string | undefined;
        assignedUserId?: string | undefined;
        lastOrderAt?: string | undefined;
        notes?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateCustomerDto): Promise<{
        id: string;
        customerNumber: string;
        name: string;
        phone: string;
        createdAt: string;
        orderCount: number;
        deliveredCount: number;
        totalSpent: number;
        courierScore: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        };
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        status: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        altMobile?: string | undefined;
        email?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        source?: string | undefined;
        failedCount?: number | undefined;
        firstOrderAt?: string | undefined;
        courierShop?: {
            to: number;
            co: number;
        } | undefined;
        statusLabel?: string | undefined;
        hasNotes?: boolean | undefined;
        lastNotePreview?: string | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        assignedAgentName?: string | undefined;
        assignedUserId?: string | undefined;
        lastOrderAt?: string | undefined;
        notes?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=customers.controller.d.ts.map