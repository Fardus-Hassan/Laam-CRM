import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { FollowupDetail, FollowupListQuery, FollowupListResponse, FollowupQueue, FollowupStatus, OrderAccessAcl, UpdateFollowupPayload } from '@laam/types';
import type { Prisma } from '@prisma/client';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
export declare class FollowupsService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly notifications;
    private readonly logger;
    private scanTimer;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    /** Notify org roles with overdue_followup permission (deduped per 12h). */
    scanAndNotifyOverdue(): Promise<void>;
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    /** Open follow-ups scheduled for today (sidebar badge). */
    todayDueCount(organizationId: string): Promise<number>;
    createFromOrder(organizationId: string, input: {
        orderId: string;
        orderNumber: string;
        customerName: string;
        phone: string;
        address?: string | null;
        district?: string | null;
        area?: string | null;
        source: string;
        assignedAgentName?: string | null;
        customerNotes?: string | null;
        lineItems?: Array<{
            productName: string;
            quantity: number;
        }>;
        skipFollowup?: boolean;
        /** Override default queue (1–3). */
        queue?: number;
        /** Days from today for scheduleDate (0 = today). */
        delayDays?: number;
        /** Optional note stored on the follow-up. */
        followupNotes?: string | null;
        /** Real Customer.id when available (preferred over phone-* legacy keys). */
        customerId?: string | null;
        customerNumber?: string | null;
    }, actor?: ActorLabel): Promise<FollowupDetail | null>;
    /**
     * Create a standalone follow-up from the Customers workspace.
     */
    createForCustomer(organizationId: string, input: {
        customerId: string;
        scheduleDate?: string;
        note?: string;
        assignedAgentName?: string;
        queue?: FollowupQueue;
    }, actor?: ActorLabel): Promise<FollowupDetail>;
    /**
     * Role "assigned only": follow-ups for the member's own orders, plus
     * customer follow-ups (no order) assigned to them by name.
     */
    accessScope(organizationId: string, acl: OrderAccessAcl, user: {
        userId: string;
        name?: string | null;
    }): Promise<Prisma.FollowupWhereInput | undefined>;
    assertAllInScope(organizationId: string, ids: string[], scope: Prisma.FollowupWhereInput): Promise<void>;
    list(organizationId: string, query: FollowupListQuery & {
        part?: 'rows' | 'summary';
    }, scope?: Prisma.FollowupWhereInput): Promise<FollowupListResponse>;
    getById(organizationId: string, id: string, scope?: Prisma.FollowupWhereInput): Promise<FollowupDetail>;
    /**
     * Close open order-linked follow-ups (idempotent).
     * Industry pattern: when the order leaves the callback queue / is resolved,
     * linked Follow-ups Due items must leave the open queue.
     * - converted = progressed (confirmed / courier / delivered…)
     * - done = ended without conversion (cancelled / returned)
     */
    closeOpenForOrder(organizationId: string, orderId: string, input: {
        outcome: 'done' | 'converted';
        orderStatus: string;
        actor?: ActorLabel;
    }): Promise<number>;
    update(organizationId: string, id: string, patch: UpdateFollowupPayload, actor?: ActorLabel): Promise<FollowupDetail>;
    bulkAction(organizationId: string, payload: {
        followupIds: string[];
        scheduleDate?: string;
        followupStatus?: FollowupStatus;
        assignedAgentName?: string;
        tags?: string[];
        note?: string;
    }, actor?: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    private todayDate;
    private parseRecentProducts;
    private parseActivities;
    private formatScheduleDate;
    private toListItem;
    private toDetail;
}
//# sourceMappingURL=followups.service.d.ts.map