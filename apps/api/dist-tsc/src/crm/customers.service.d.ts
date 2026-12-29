import { type CreateCustomerPayload, type CustomerDetail, type CustomerTimelineResponse, type CustomerAgentSummary, type CustomerListQuery, type CustomerListResponse, type CustomerStatus, type OrgCustomerPurchaseSegment, type OrgCustomerStatus, type UpdateCustomerPayload, type UpsertOrgCustomerPurchaseSegmentPayload, type UpsertOrgCustomerStatusPayload } from '@laam/types';
import type { Customer, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ActorLabel } from '../common/actor.util';
import { CourierPhoneHistoryService } from './courier-phone-history.service';
export type CustomerListScope = {
    assignedOnly?: boolean;
    userId?: string;
    userName?: string;
};
export declare class CustomersService {
    private readonly prisma;
    private readonly courierPhoneHistory;
    constructor(prisma: PrismaService, courierPhoneHistory: CourierPhoneHistoryService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    /**
     * Upsert buyer by phone and refresh order-derived stats.
     * Industry practice for BD COD: phone is the primary identity key.
     */
    ensureFromOrder(organizationId: string, input: {
        name: string;
        phone: string;
        email?: string | null;
        altMobile?: string | null;
        district?: string | null;
        area?: string | null;
        address?: string | null;
        source?: string | null;
        assignedAgentName?: string | null;
        notes?: string | null;
    }, tx?: Prisma.TransactionClient): Promise<Customer>;
    refreshStats(organizationId: string, customerId: string, tx?: Prisma.TransactionClient): Promise<Customer>;
    backfillFromOrders(organizationId: string): Promise<{
        created: number;
        linked: number;
    }>;
    list(organizationId: string, query: CustomerListQuery & {
        part?: 'rows' | 'summary';
    }, scope?: CustomerListScope): Promise<CustomerListResponse>;
    /**
     * Chip and money totals as database counts. Does not load every customer row.
     * Search and date filters apply. The active segment/status chip is left out
     * so the other chips still show their own sizes.
     */
    private countListSummary;
    /**
     * Per-assignee breakdown of the customers the list filters select.
     * Date filters on the query (created / order date) apply the same way as the list.
     */
    agentSummary(organizationId: string, query: CustomerListQuery, scope?: CustomerListScope): Promise<CustomerAgentSummary>;
    exportCsv(organizationId: string, query: CustomerListQuery, scope?: CustomerListScope): Promise<string>;
    listStatuses(organizationId: string): Promise<OrgCustomerStatus[]>;
    upsertStatus(organizationId: string, input: UpsertOrgCustomerStatusPayload): Promise<OrgCustomerStatus>;
    setStatusActive(organizationId: string, id: string, isActive: boolean): Promise<OrgCustomerStatus>;
    deleteStatus(organizationId: string, id: string): Promise<void>;
    listPurchaseSegments(organizationId: string): Promise<OrgCustomerPurchaseSegment[]>;
    upsertPurchaseSegment(organizationId: string, input: UpsertOrgCustomerPurchaseSegmentPayload): Promise<OrgCustomerPurchaseSegment>;
    setPurchaseSegmentActive(organizationId: string, id: string, isActive: boolean): Promise<OrgCustomerPurchaseSegment>;
    deletePurchaseSegment(organizationId: string, id: string): Promise<void>;
    private ensureDefaultStatuses;
    ensureDefaultPurchaseSegments(organizationId: string): Promise<void>;
    private toPurchaseSegment;
    private buildListWhere;
    private toStatus;
    get(organizationId: string, id: string, scope?: CustomerListScope): Promise<CustomerDetail>;
    listTimeline(organizationId: string, id: string, query: {
        cursor?: string;
        limit?: number;
    }, orderAccessFilters?: Record<string, unknown>[], scope?: CustomerListScope, includeTickets?: boolean): Promise<CustomerTimelineResponse>;
    private findVisibleCustomer;
    create(organizationId: string, input: CreateCustomerPayload, actor?: ActorLabel): Promise<CustomerDetail>;
    update(organizationId: string, id: string, patch: UpdateCustomerPayload, actor?: ActorLabel): Promise<CustomerDetail>;
    bulkAction(organizationId: string, payload: {
        customerIds: string[];
        note?: string;
        status?: CustomerStatus;
        assignedAgentName?: string;
        assignedAgentNames?: string[];
        assignedUserIds?: string[];
        followUpDue?: string;
    }, actor?: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    /**
     * Duplicate detection: same phoneNormalized (defensive) plus name+district collisions.
     * With unique phoneNormalized, true phone dups are rare; name collisions still matter.
     */
    findDuplicates(organizationId: string): Promise<{
        groups: Array<{
            phone: string;
            phoneNormalized: string;
            customers: CustomerDetail[];
        }>;
    }>;
    /**
     * Merge duplicate customer profiles into primary.
     * Reassigns orders + follow-ups, merges tags/notes, refreshes stats, deletes dups.
     */
    merge(organizationId: string, primaryId: string, duplicateIds: string[]): Promise<CustomerDetail>;
    private phoneVariantsForCustomer;
    private nextCustomerNumber;
    private courierScore;
    private toListItem;
    private changeActivitiesFor;
    private toDetail;
}
//# sourceMappingURL=customers.service.d.ts.map