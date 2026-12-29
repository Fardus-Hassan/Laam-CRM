import type { FollowupStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { FollowupsService } from './followups.service';
declare class BulkFollowupsDto {
    followupIds: string[];
    scheduleDate?: string;
    followupStatus?: FollowupStatus;
    assignedAgentName?: string;
    tags?: string[];
    note?: string;
}
export declare class FollowupsController {
    private readonly followups;
    private readonly permissions;
    constructor(followups: FollowupsService, permissions: PermissionResolverService);
    private actor;
    private scope;
    list(user: AuthUserPayload, queue?: string, filter?: string, search?: string, page?: string, pageSize?: string, part?: string): Promise<{
        items: {
            id: string;
            queue: 1 | 2 | 3;
            customerId: string;
            customerNumber: string;
            skipped: boolean;
            name: string;
            phone: string;
            followupStatus: "pending" | "converted" | "no_status" | "done";
            type: "repeat" | "listed" | "vip";
            recentProducts: {
                orderedAt: string;
                productName: string;
                quantity?: number | undefined;
            }[];
            tags: string[];
            smsStatus: "not_sent" | "sent";
            source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
            createdAt: string;
            orderId?: string | undefined;
            orderNumber?: string | undefined;
            scheduleDate?: string | undefined;
            address?: string | undefined;
            area?: string | undefined;
            district?: string | undefined;
            followupNotes?: string | undefined;
            customerNotes?: string | undefined;
            hasFollowupNotes?: boolean | undefined;
            hasCustomerNotes?: boolean | undefined;
            assignedAgentName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            todayCount: number;
            noStatusCount: number;
            queueCount: number;
            queueCounts?: {
                1: number;
                2: number;
                3: number;
            } | undefined;
        };
        filters: {
            id: string;
            label: string;
            count: number;
        }[];
    }>;
    bulk(user: AuthUserPayload, body: BulkFollowupsDto): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    create(user: AuthUserPayload, body: {
        customerId: string;
        scheduleDate?: string;
        note?: string;
        assignedAgentName?: string;
        queue?: 1 | 2 | 3;
    }): Promise<{
        id: string;
        queue: 1 | 2 | 3;
        customerId: string;
        customerNumber: string;
        skipped: boolean;
        name: string;
        phone: string;
        followupStatus: "pending" | "converted" | "no_status" | "done";
        type: "repeat" | "listed" | "vip";
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        smsStatus: "not_sent" | "sent";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        scheduleDate?: string | undefined;
        address?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        followupNotes?: string | undefined;
        customerNotes?: string | undefined;
        hasFollowupNotes?: boolean | undefined;
        hasCustomerNotes?: boolean | undefined;
        assignedAgentName?: string | undefined;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        queue: 1 | 2 | 3;
        customerId: string;
        customerNumber: string;
        skipped: boolean;
        name: string;
        phone: string;
        followupStatus: "pending" | "converted" | "no_status" | "done";
        type: "repeat" | "listed" | "vip";
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        smsStatus: "not_sent" | "sent";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        scheduleDate?: string | undefined;
        address?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        followupNotes?: string | undefined;
        customerNotes?: string | undefined;
        hasFollowupNotes?: boolean | undefined;
        hasCustomerNotes?: boolean | undefined;
        assignedAgentName?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: {
        scheduleDate?: string;
        followupStatus?: FollowupStatus;
        followupNotes?: string;
        customerNotes?: string;
        tags?: string[];
        skipped?: boolean;
        assignedAgentName?: string;
    }): Promise<{
        id: string;
        queue: 1 | 2 | 3;
        customerId: string;
        customerNumber: string;
        skipped: boolean;
        name: string;
        phone: string;
        followupStatus: "pending" | "converted" | "no_status" | "done";
        type: "repeat" | "listed" | "vip";
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        smsStatus: "not_sent" | "sent";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        scheduleDate?: string | undefined;
        address?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        followupNotes?: string | undefined;
        customerNotes?: string | undefined;
        hasFollowupNotes?: boolean | undefined;
        hasCustomerNotes?: boolean | undefined;
        assignedAgentName?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=followups.controller.d.ts.map