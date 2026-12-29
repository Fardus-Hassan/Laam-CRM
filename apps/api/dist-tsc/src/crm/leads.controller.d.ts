import type { CreateLeadPayload, LeadStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { LeadsService } from './leads.service';
declare class BulkLeadsDto {
    leadIds: string[];
    status?: LeadStatus;
    assignedAgentName?: string;
    note?: string;
    followUpDue?: string;
}
export declare class LeadsController {
    private readonly leads;
    private readonly permissions;
    constructor(leads: LeadsService, permissions: PermissionResolverService);
    private actor;
    private assertAny;
    /** Assign needs leads.assign; other field changes need leads.edit. */
    private assertLeadMutationAccess;
    list(user: AuthUserPayload, status?: string, source?: string, agent?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            leadNumber: string;
            name: string;
            phone: string;
            source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
            status: "lost" | "converted" | "contacted" | "qualified" | "new";
            createdAt: string;
            email?: string | undefined;
            assignedAgentName?: string | undefined;
            area?: string | undefined;
            estimatedValue?: number | undefined;
            campaignName?: string | undefined;
            lastActivityAt?: string | undefined;
            productSummary?: string | undefined;
            itemCount?: number | undefined;
            hasNotes?: boolean | undefined;
            followUpDue?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            totalEstimatedValue: number;
            unassignedCount: number;
        };
    }>;
    pipeline(user: AuthUserPayload, source?: string, agent?: string): Promise<{
        stages: {
            id: "all" | "lost" | "converted" | "contacted" | "qualified" | "new" | "unassigned";
            label: string;
            count: number;
            color: string;
            share: number;
        }[];
        totalCount: number;
        totalEstimatedValue: number;
        unassignedCount: number;
        convertedCount: number;
        conversionRate: number;
    }>;
    bulk(user: AuthUserPayload, body: BulkLeadsDto): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    convertPrefill(user: AuthUserPayload, id: string): Promise<{
        leadId: string;
        leadNumber: string;
        customerName: string;
        customerPhone: string;
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        orderSource: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        customerEmail?: string | undefined;
        shippingAddress?: string | undefined;
        shippingArea?: string | undefined;
        lineItems?: {
            productName: string;
            quantity: number;
            unitPrice: number;
            sku?: string | undefined;
            productId?: string | undefined;
            variantId?: string | undefined;
            variationLabel?: string | undefined;
        }[] | undefined;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        leadNumber: string;
        name: string;
        phone: string;
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        status: "lost" | "converted" | "contacted" | "qualified" | "new";
        createdAt: string;
        tags: string[];
        lineItems: {
            id: string;
            productName: string;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
            sku?: string | undefined;
        }[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "assigned" | "converted" | "created" | "status_change";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        email?: string | undefined;
        assignedAgentName?: string | undefined;
        area?: string | undefined;
        estimatedValue?: number | undefined;
        campaignName?: string | undefined;
        lastActivityAt?: string | undefined;
        productSummary?: string | undefined;
        itemCount?: number | undefined;
        hasNotes?: boolean | undefined;
        followUpDue?: string | undefined;
        address?: string | undefined;
        notes?: string | undefined;
        companyName?: string | undefined;
        orderId?: string | undefined;
        convertedAt?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateLeadPayload): Promise<{
        id: string;
        leadNumber: string;
        name: string;
        phone: string;
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        status: "lost" | "converted" | "contacted" | "qualified" | "new";
        createdAt: string;
        tags: string[];
        lineItems: {
            id: string;
            productName: string;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
            sku?: string | undefined;
        }[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "assigned" | "converted" | "created" | "status_change";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        email?: string | undefined;
        assignedAgentName?: string | undefined;
        area?: string | undefined;
        estimatedValue?: number | undefined;
        campaignName?: string | undefined;
        lastActivityAt?: string | undefined;
        productSummary?: string | undefined;
        itemCount?: number | undefined;
        hasNotes?: boolean | undefined;
        followUpDue?: string | undefined;
        address?: string | undefined;
        notes?: string | undefined;
        companyName?: string | undefined;
        orderId?: string | undefined;
        convertedAt?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: {
        status?: LeadStatus;
        assignedAgentName?: string;
        notes?: string;
        tags?: string[];
        followUpDue?: string;
        address?: string;
        lineItems?: CreateLeadPayload['lineItems'];
    }): Promise<{
        id: string;
        leadNumber: string;
        name: string;
        phone: string;
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        status: "lost" | "converted" | "contacted" | "qualified" | "new";
        createdAt: string;
        tags: string[];
        lineItems: {
            id: string;
            productName: string;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
            sku?: string | undefined;
        }[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "assigned" | "converted" | "created" | "status_change";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        email?: string | undefined;
        assignedAgentName?: string | undefined;
        area?: string | undefined;
        estimatedValue?: number | undefined;
        campaignName?: string | undefined;
        lastActivityAt?: string | undefined;
        productSummary?: string | undefined;
        itemCount?: number | undefined;
        hasNotes?: boolean | undefined;
        followUpDue?: string | undefined;
        address?: string | undefined;
        notes?: string | undefined;
        companyName?: string | undefined;
        orderId?: string | undefined;
        convertedAt?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<void>;
}
export {};
//# sourceMappingURL=leads.controller.d.ts.map