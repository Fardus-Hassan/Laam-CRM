import type { CreateOrderPayload, DuplicateCheckResult, IncompleteResolvedVia, OrgRoutingConfig, OrgRoutingMode, OrderCourierTracking, OrderAgentSummary, OrderAgentSummaryGroupBy, OrderDetail, OrderListQuery, OrderListResponse, OrderStatusTransitionShortcutsResponse, PaymentStatus } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeCourierService } from './carrybee-courier.service';
import type { CarrybeeSyncService } from './carrybee-sync.service';
import { CouponsService } from './coupons.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { CourierPhoneHistoryService } from './courier-phone-history.service';
import { CustomersService } from './customers.service';
import { FollowupsService } from './followups.service';
import { OrderRealtimeService } from './order-realtime.service';
import { OrderActivityService, type OrderClientActivityAction } from './order-activity.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { LeadsService } from './leads.service';
import { OrderPaymentsService } from './order-payments.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { PathaoCourierService } from './pathao-courier.service';
import { SecurityBlocksService } from './security-blocks.service';
import { SmsService } from './sms.service';
import { AutomationsService } from './automations.service';
import { MetaCapiService } from './meta-capi.service';
import type { PathaoSyncService } from './pathao-sync.service';
export type OrderFormOptionDto = {
    value: string;
    label: string;
};
export declare function normalizeIncompleteReason(raw: string | null | undefined, fallback: string): string;
export type OrderFormOptionsResponse = {
    statuses: OrderFormOptionDto[];
    paymentMethods: OrderFormOptionDto[];
    sources: OrderFormOptionDto[];
    districts: OrderFormOptionDto[];
    orderTags: OrderFormOptionDto[];
    customerTags: OrderFormOptionDto[];
    cancelReasons: OrderFormOptionDto[];
    holdReasons: OrderFormOptionDto[];
    pathaoCities: OrderFormOptionDto[];
    pathaoZones: OrderFormOptionDto[];
    defaultCourierNote: string;
    defaultShipping: number;
    customerCreateSource: string;
};
type AssignmentMode = OrgRoutingMode;
type RoutingOverrideInput = {
    mode?: AssignmentMode;
    teamIds?: string[];
    assigneeUserId?: string;
    disabledUserIds?: string[];
};
/** Drop members turned off on Assignment routing. Empty disabled list = all eligible. */
export declare function excludeDisabledMembers<T extends {
    id: string;
}>(pool: T[], disabledUserIds: string[] | undefined): T[];
export type OrderListFilterQuery = Partial<OrderListQuery> & {
    dateFrom?: string;
    dateTo?: string;
    /** When set, narrow results to these status slugs (role ACL). */
    allowedStatusSlugs?: string[];
    /** Role "assigned only": rows where this user is the sales or logistic assignee. */
    visibleToUserId?: string;
};
export type CreateOrderInput = CreateOrderPayload & {
    altMobile?: string;
    customerNote?: string;
    customerTag?: string;
    orderTag?: string;
    paymentMethod?: string;
    courierNote?: string;
    packingNote?: string;
    referenceNo?: string;
    orderDate?: string;
    /** Intake moment when known from the source (e.g. Woo submit time); DB default otherwise. */
    createdAt?: Date;
    courierChargedToMe?: number;
    websiteStoreId?: string;
    externalOrderId?: string;
    /** Shopper IP at intake (website webhook / public APIs). */
    clientIp?: string;
    /** Only used when status is `incomplete`. */
    incompleteReason?: string;
    /** Required for CRM creates when status is hold or cancelled. */
    statusReason?: string;
    /** Raw status slug in the source shop (Woo). */
    externalStatus?: string;
    pathaoCity?: string;
    pathaoZone?: string;
    pathaoArea?: string;
    pathaoCityId?: number;
    pathaoZoneId?: number;
    pathaoAreaId?: number;
    carrybeeCity?: string;
    carrybeeZone?: string;
    carrybeeArea?: string;
    carrybeeCityId?: number;
    carrybeeZoneId?: number;
    carrybeeAreaId?: number;
    utmSource?: string;
    utmId?: string;
    utmContent?: string;
    utmCampaign?: string;
    utmMedium?: string;
    landingUrl?: string;
    referrerUrl?: string;
    courierWeightKg?: number;
    courierDeliveryType?: 'normal' | 'express';
    attachmentNames?: string[];
    attachmentUrls?: string[];
    lineItems: Array<CreateOrderPayload['lineItems'][number] & {
        productId?: string;
        variantId?: string;
        variationLabel?: string;
        discount?: number;
    }>;
};
export type UpdateOrderInput = {
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    altMobile?: string;
    shippingAddress?: string;
    shippingArea?: string;
    district?: string;
    source?: string;
    status?: string;
    followUpDate?: string;
    statusReason?: string;
    paymentStatus?: PaymentStatus;
    paymentMethod?: string;
    deliveryCharge?: number;
    discount?: number;
    paidAmount?: number;
    notes?: string;
    customerNote?: string;
    courierNote?: string;
    packingNote?: string;
    referenceNo?: string;
    skipFollowup?: boolean;
    couponCode?: string;
    customerTag?: string;
    orderTag?: string;
    assignedAgentName?: string;
    assignedUserId?: string;
    pathaoCity?: string;
    pathaoZone?: string;
    pathaoArea?: string;
    pathaoCityId?: number | null;
    pathaoZoneId?: number | null;
    pathaoAreaId?: number | null;
    carrybeeCity?: string;
    carrybeeZone?: string;
    carrybeeArea?: string;
    carrybeeCityId?: number | null;
    carrybeeZoneId?: number | null;
    carrybeeAreaId?: number | null;
    lineItems?: CreateOrderInput['lineItems'];
    attachmentNames?: string[];
    attachmentUrls?: string[];
    utmSource?: string;
    utmId?: string;
    utmContent?: string;
    utmCampaign?: string;
    courierWeightKg?: number | null;
    courierDeliveryType?: 'normal' | 'express' | null;
    /** Warehouse stock is cut from on courier send / book. */
    fulfillmentWarehouseId?: string | null;
    /**
     * UI auto-picked the only active warehouse on first open.
     * Persist quietly — no "Edited by" Activity / no double-tick.
     */
    quietFulfillmentDefault?: boolean;
};
/**
 * Restock when cancelling, completing a return, or moving out of a stock-held
 * status back to draft-like statuses (e.g. confirmed → pending). Never on
 * delivered/completed — inventory stays sold.
 */
export declare function shouldRestockOnStatusChange(input: {
    prev: string;
    next: string;
    stockDeducted: boolean;
    courierBooked: boolean;
}): boolean;
/**
 * Date used for lists and the Today filter when an Incomplete lead becomes a real order.
 * A shop time at or before the lead is the checkout start, not the submit — use when the
 * submit reached the CRM. A later shop time is kept, and never set in the future.
 */
export declare function incompleteSubmitOrderTime(incompleteAt: Date, resolvedAt: Date | undefined, now: Date): Date;
type NavStatusCounts = {
    byStatus: Record<string, number>;
    byCourier: Record<string, number>;
    byIncompleteReason: Record<string, number>;
    followupsDue: number;
};
export declare class OrdersService {
    private readonly prisma;
    private readonly coupons;
    private readonly inventory;
    private readonly leads;
    private readonly customers;
    private readonly followups;
    private readonly pathao;
    private readonly carrybee;
    private readonly courierIntegrations;
    private readonly courierPhoneHistory;
    private readonly orderPayments;
    private readonly orgOrderStatuses;
    private readonly sms;
    private readonly automations;
    private readonly securityBlocks;
    private readonly pathaoSync;
    private readonly carrybeeSync;
    private readonly orderRealtime;
    private readonly orderActivity;
    private readonly metaCapi?;
    private readonly logger;
    constructor(prisma: PrismaService, coupons: CouponsService, inventory: InventoryCatalogService, leads: LeadsService, customers: CustomersService, followups: FollowupsService, pathao: PathaoCourierService, carrybee: CarrybeeCourierService, courierIntegrations: CourierIntegrationsService, courierPhoneHistory: CourierPhoneHistoryService, orderPayments: OrderPaymentsService, orgOrderStatuses: OrgOrderStatusesService, sms: SmsService, automations: AutomationsService, securityBlocks: SecurityBlocksService, pathaoSync: PathaoSyncService, carrybeeSync: CarrybeeSyncService, orderRealtime: OrderRealtimeService, orderActivity: OrderActivityService, metaCapi?: MetaCapiService | undefined);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private normalizeRoutingMode;
    private getOrCreateRoutingConfig;
    private normalizeTeamIds;
    private resolveTeamMemberPool;
    private resolveLeastLoadUser;
    private parseStatusRules;
    getRoutingConfig(organizationId: string): Promise<OrgRoutingConfig>;
    updateRoutingConfig(organizationId: string, input: Partial<OrgRoutingConfig>): Promise<OrgRoutingConfig>;
    private resolveRoutingAssignee;
    /** Agent from the org's per-status rule, or null when no rule / no active member. */
    private statusRoutingPick;
    /** First confirm/fulfillment status freezes sales KPI credit. Hold/pending/cancel never credit. */
    private shouldSnapshotOrderCredit;
    private logisticFieldsForBook;
    private deriveInboundIncentiveFlags;
    private readIncentiveEventCredits;
    private appendIncentiveEventCredits;
    private resolveUserTeamMap;
    private resolveTeamNameById;
    private withTouchTeam;
    private buildEmployeeTouches;
    /** Active survey_count assignment = Relationship structure member. */
    private userHasSurveyStructure;
    private ensureSurveyCompletedOrderTag;
    private assertCanSetSurveyCompletedTag;
    private buildSurveyEventCredit;
    private resolveEmployeeTouchesForRow;
    ensureFormOptions(organizationId: string): Promise<void>;
    /** Seed TeleSales + migrate unset customer→create default to TeleSales. */
    private ensureTeleSalesSourceDefaults;
    getFormOptions(organizationId: string, viewerUserId?: string | null): Promise<OrderFormOptionsResponse>;
    setCustomerCreateSource(organizationId: string, sourceValue: string): Promise<{
        customerCreateSource: string;
    }>;
    private clearCustomerCreateSourceIfMatches;
    listFormOptionRows(organizationId: string, kind?: string): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        label: string;
        updatedAt: Date;
        isActive: boolean;
        kind: string;
        sortOrder: number;
        value: string;
    }[]>;
    createFormOption(organizationId: string, input: {
        kind: string;
        value?: string;
        label: string;
        sortOrder?: number;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        label: string;
        updatedAt: Date;
        isActive: boolean;
        kind: string;
        sortOrder: number;
        value: string;
    }>;
    /** Upsert a status into org status config + form options whitelist. */
    ensureStatusFormOption(organizationId: string, input: {
        value: string;
        label?: string;
    }): Promise<{
        value: string;
        label: string;
        created: boolean;
    }>;
    updateFormOption(organizationId: string, id: string, input: {
        label?: string;
        value?: string;
        sortOrder?: number;
        isActive?: boolean;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        label: string;
        updatedAt: Date;
        isActive: boolean;
        kind: string;
        sortOrder: number;
        value: string;
    }>;
    deleteFormOption(organizationId: string, id: string): Promise<{
        ok: boolean;
    }>;
    /**
     * Order IDs for the Follow-ups Due queue — same rules as list(`followUpDue`).
     * Open follow-ups scheduled today or earlier, linked to a non-deleted order.
     */
    /** Hold / follow-up due date: UTC date-only compared to Dhaka calendar day. */
    private followUpDueOnOrBefore;
    private resolveFollowUpDueOrderIds;
    /** Sidebar follow-ups-due badge — single COUNT, no ID materialization. */
    private countFollowUpsDue;
    /**
     * Sidebar badge counts — always from live `Order` rows (same source as list pages).
     * Do not use `OrderDailyStat` here: bulk cancel/delete can leave that table stale and
     * the sidebar would disagree with "Orders in view".
     */
    getNavStatusCounts(organizationId: string, opts?: {
        visibleToUserId?: string;
        allowedStatuses?: string[];
    }): Promise<NavStatusCounts>;
    /** Minimal row for per-order ACL checks (status + assignees). */
    /**
     * Statuses this user recently moved *to* from `fromStatus` (Activity history only).
     * No default chips — empty until the user has made at least one such change.
     */
    getStatusTransitionShortcuts(organizationId: string, actorUserId: string, fromStatus: string, opts?: {
        limit?: number;
        days?: number;
    }): Promise<OrderStatusTransitionShortcutsResponse>;
    findOrderAccessFacts(organizationId: string, idOrNumber: string): Promise<{
        id: string;
        status: string;
        assignedUserId: string | null;
        logisticAssignedUserId: string | null;
    } | null>;
    findOrdersAccessFacts(organizationId: string, ids: string[]): Promise<{
        status: string;
        id: string;
        assignedUserId: string | null;
        logisticAssignedUserId: string | null;
    }[]>;
    /**
     * Schedule a callback: order → On Hold with follow-up date.
     * Hold workflow promotes to Hold Followup on the due date, and reverts to
     * Hold at Dhaka EOD if still unresolved. Due today/past → Hold Followup now.
     */
    bulkSetFollowUp(organizationId: string, orderIds: string[], followUpDate: string, actor: ActorLabel, statusReason?: string): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    private assertHoldRequiresFollowUpDate;
    private resolveStatusReason;
    private parseFollowUpDateOrThrow;
    private upsertOrderFollowUpSchedule;
    bulkAction(organizationId: string, payload: {
        action: string;
        orderIds: string[];
        status?: string;
        followUpDate?: string;
        statusReason?: string;
        employeeName?: string;
        employeeUserId?: string;
        /** Multi-member pool for equal / least-load transfer. */
        employeeUserIds?: string[];
        courier?: string;
        fulfillmentWarehouseId?: string;
        confirmRemoteCancelled?: boolean;
        assignmentMode?: AssignmentMode;
        routingTeamIds?: string[];
        routingUserId?: string;
    }, actor: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    list(organizationId: string, query: OrderListFilterQuery & {
        page?: number;
        pageSize?: number;
        part?: 'rows' | 'summary';
    }): Promise<OrderListResponse>;
    /** Incomplete itself, plus statuses the org parked under Incomplete. */
    private statusesHiddenFromAllOrders;
    /** Shared by the list and its summaries so the numbers always match the rows. */
    private buildListWhere;
    private listPage;
    /**
     * Estimated COGS for filtered orders: line qty × variant.costPrice.
     * Uses current catalog cost (last purchase/production approve), not historical lot cost.
     */
    private sumPurchaseAmountForOrders;
    /**
     * Per-assignee breakdown of exactly the orders the list filters select.
     * `self` narrows to the caller's own orders (members without team view).
     */
    agentSummary(organizationId: string, query: OrderListFilterQuery & {
        groupBy?: OrderAgentSummaryGroupBy;
        self?: {
            userId: string;
            name: string;
        };
    }): Promise<OrderAgentSummary>;
    getByOrderNumber(organizationId: string, orderNumber: string): Promise<OrderDetail>;
    getById(organizationId: string, id: string): Promise<OrderDetail>;
    /** Accepts cuid id, ORD-… numbers, or plain numeric numbers like 000001. */
    getByIdOrNumber(organizationId: string, idOrNumber: string): Promise<OrderDetail>;
    /**
     * Staff-visible Activity page (newest first). Skips website/system noise.
     * `before` = createdAt of the last item already shown (ISO).
     */
    listTimeline(organizationId: string, idOrNumber: string, opts?: {
        before?: string;
        limit?: number;
        orderId?: string;
    }): Promise<{
        items: OrderDetail['timeline'];
        hasMore: boolean;
        nextBefore?: string;
    }>;
    /**
     * Status-derived courier progress until live courier booking is wired.
     * Honest UX: no fake tracking IDs.
     */
    getCourierTracking(organizationId: string, idOrNumber: string): Promise<OrderCourierTracking>;
    /**
     * Parcel scan. Order number wins. A digits-only code falls back to the
     * customer mobile so stickers printed before order-number barcodes still scan.
     * Includes recycle-bin rows so the desk can say why a parcel will not move.
     */
    lookupScanCode(organizationId: string, raw: string): Promise<{
        orders: Array<{
            id: string;
            orderNumber: string;
            customerName: string;
            customerPhone: string;
            status: string;
            deleted: boolean;
        }>;
    }>;
    listByPhone(organizationId: string, phone: string, excludeIdOrNumber?: string, accessFilters?: Record<string, unknown>[]): Promise<OrderDetail[]>;
    checkDuplicate(organizationId: string, phone: string, options?: {
        windowHours?: number;
        productIds?: string[];
    }): Promise<DuplicateCheckResult>;
    lookupCustomer(organizationId: string, phone: string): Promise<{
        mobile: string;
        name: string;
        email: string;
        address: string;
        district: string;
        orderSource: string;
        customerTag: string;
        stats: {
            totalOrders: number;
            completedDelivered: number;
            failedCount: number;
            totalSpent: number;
        };
    } | null>;
    create(organizationId: string, input: CreateOrderInput, actor: ActorLabel, opts?: {
        /**
         * Internal intake only: a blocked shopper is parked in Incomplete
         * (status must be `incomplete`) instead of being rejected.
         */
        allowBlockedAsIncomplete?: boolean;
    }): Promise<OrderDetail>;
    updateStatus(organizationId: string, idOrNumber: string, nextStatus: string | undefined, actor: ActorLabel, options?: {
        fulfillmentWarehouseId?: string;
        followUpDate?: string;
        statusReason?: string;
        /** Staff status changes must pick a Cancelled / On Hold reason. */
        requireStatusReason?: boolean;
        /** When moving into Incomplete (defaults to the previous reason, else `manual`). */
        incompleteReason?: string;
        /** Leaving Incomplete: `customer` when the shopper submitted on the website. */
        incompleteResolvedVia?: IncompleteResolvedVia;
        /** Leaving Incomplete: when the shopper actually submitted (defaults to now). */
        resolvedAt?: Date;
    }): Promise<OrderDetail>;
    /**
     * Incomplete funnel bookkeeping. `incompleteAt` marks when a lead entered
     * Incomplete; `incompleteResolvedAt` marks conversion to a real order
     * (any status except incomplete / cancelled), `incompleteResolvedVia` who did it.
     * On conversion `createdAt` / `orderDate` move to the submit time so the order
     * lists, date-filters and reports as a new order that day; the lead time stays
     * in `incompleteAt`. A shop time that is missing or still the checkout-start
     * time is ignored — the order is dated when this submit reached the CRM.
     */
    private incompleteTrackingPatch;
    /** Partial or full line returns — restocks returned qty and sets pending_return / returned. */
    returnLines(organizationId: string, idOrNumber: string, payload: {
        lines: Array<{
            lineItemId: string;
            quantity: number;
        }>;
    }, actor: ActorLabel): Promise<OrderDetail>;
    /** Soft-delete → recycle bin; restock if stock was previously cut. */
    softDelete(organizationId: string, idOrNumber: string, actor: ActorLabel): Promise<{
        ok: true;
    }>;
    /** Incomplete page bulk delete → recycle bin. Only Incomplete orders are touched. */
    bulkDeleteIncomplete(organizationId: string, ids: string[], actor: ActorLabel): Promise<{
        deleted: number;
        skipped: Array<{
            id: string;
            reason: string;
        }>;
    }>;
    restoreDeleted(organizationId: string, orderId: string, actor: ActorLabel): Promise<{
        ok: boolean;
    }>;
    purgeDeleted(organizationId: string, orderId: string): Promise<{
        ok: boolean;
    }>;
    private recycleRetentionCutoff;
    /** Hard-delete soft-deleted orders older than the 30-day recycle window. */
    purgeExpiredRecycleOrders(organizationId?: string): Promise<number>;
    listDeletedForRecycleBin(organizationId: string, opts?: {
        search?: string;
        page?: number;
        pageSize?: number;
    }): Promise<{
        rows: Array<{
            id: string;
            orderNumber: string;
            customerName: string;
            customerPhone: string;
            status: string;
            createdByName: string | null;
            deletedAt: Date | null;
        }>;
        total: number;
        page: number;
        pageSize: number;
    }>;
    bulkRestoreDeleted(organizationId: string, ids: string[], actor: ActorLabel): Promise<{
        restored: number;
        failed: number;
    }>;
    bulkPurgeDeleted(organizationId: string, ids: string[]): Promise<{
        purged: number;
        failed: number;
    }>;
    /**
     * First staff open of order detail → list single ✓ + Activity "Viewed by".
     * Returns true when this call was the first open.
     */
    markMemberOpened(organizationId: string, orderId: string, actor?: ActorLabel): Promise<boolean>;
    /** Staff saved a real change → list shows double ✓✓. */
    markMemberEdited(organizationId: string, orderId: string): Promise<void>;
    /** Record a detail-page client action (WhatsApp / print / phone copy) in Activity. */
    recordClientActivity(organizationId: string, idOrNumber: string, action: OrderClientActivityAction, actor: ActorLabel, description?: string): Promise<OrderDetail>;
    update(organizationId: string, idOrNumber: string, input: UpdateOrderInput, actor: ActorLabel, opts?: {
        /** Internal intake only: refresh a parked Incomplete lead even if the shopper is blocked. */
        allowBlockedIncomplete?: boolean;
    }): Promise<OrderDetail>;
    /**
     * Hold inventory before calling a courier API (industry-standard: reserve → book).
     * Returns true when this call newly held stock (caller must release on abort).
     */
    private holdStockForCourierBook;
    /** Undo a pre-book stock hold when the courier API / CRM persist step fails. */
    private releaseStockForCourierBook;
    /**
     * If CRM never saved the consignment, best-effort cancel the remote parcel and
     * release any stock we held in this attempt.
     */
    private compensateFailedCourierBook;
    /** Persist last courier submit failure so list rows can highlight failed attempts. */
    private recordCourierSubmitFailure;
    /**
     * Book order on Pathao sandbox/live.
     * amount_to_collect = due; success → status in_courier.
     * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
     */
    private assertCourierBookable;
    bookWithPathao(organizationId: string, idOrNumber: string, actor: ActorLabel, routingOverride?: RoutingOverrideInput, loadMemo?: Map<string, number>): Promise<OrderDetail>;
    syncPathaoStatus(organizationId: string, idOrNumber: string): Promise<OrderDetail>;
    /**
     * Book order on Carrybee sandbox/live.
     * collectable_amount = due; success → status in_courier.
     * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
     */
    bookWithCarrybee(organizationId: string, idOrNumber: string, actor: ActorLabel, routingOverride?: RoutingOverrideInput, loadMemo?: Map<string, number>): Promise<OrderDetail>;
    /**
     * Cancel remote Pathao/Carrybee consignment and clear local courier link.
     * Does not cancel the CRM order — use Cancel order for that.
     * If status is in_courier, moves back to confirmed so the order can be rebooked.
     */
    cancelCourierShipment(organizationId: string, idOrNumber: string, actor: ActorLabel, reason?: string): Promise<OrderDetail>;
    /**
     * Clear local courier fields. Tries remote cancel first; force-clear only when
     * confirmRemoteCancelled is true (parcel already cancelled in courier panel).
     */
    unlinkCourierShipment(organizationId: string, idOrNumber: string, actor: ActorLabel, opts?: {
        confirmRemoteCancelled?: boolean;
    }): Promise<OrderDetail>;
    private courierClearFields;
    /** Pathao: 48 = Normal, 12 = On Demand / Express. */
    private resolvePathaoDeliveryType;
    /** Carrybee: 1 = Normal, 2 = Express (when supported). */
    private resolveCarrybeeDeliveryType;
    /**
     * Package weight in kg: order override → sum(variant.weightKg × qty) → 0.5 minimum.
     */
    private resolveCourierWeightKg;
    private isRemoteCourierAlreadyGone;
    private isRemoteCourierCancelledStatus;
    private sleep;
    /**
     * Pathao status can lag a second or two after cancel — poll briefly before failing.
     */
    private waitForPathaoCancelled;
    private cancelRemoteCourierOrThrow;
    syncCarrybeeStatus(organizationId: string, idOrNumber: string): Promise<OrderDetail>;
    private resolvePaymentStatus;
    /**
     * Next plain numeric order number (000001…).
     * Must run inside a transaction that already holds the org advisory lock.
     * Counts soft-deleted rows too — unique(organizationId, orderNumber) still
     * applies in the recycle bin, so reusing those numbers breaks Woo ingest.
     */
    nextOrderNumber(organizationId: string, db?: Prisma.TransactionClient | PrismaService): Promise<string>;
    /** BD phone formats that may appear on Order.customerPhone for one identity. */
    private bdPhoneVariants;
    /**
     * Per-phone hints for Incomplete agents: last real order + any “not
     * conversion” (exclude) status order. Matched by normalized mobile.
     */
    private loadCustomerOrderHintsByPhones;
    private loadShopCourierByPhones;
    private assertActiveWarehouse;
    /**
     * Resolves warehouse for stock cut. Optional override is persisted when stock
     * has not been deducted yet. After deduction, warehouse is locked.
     * When no warehouse is set, org default warehouse is used (warehouse UI hidden).
     */
    private resolveFulfillmentWarehouseId;
    private toListItem;
    private toDetail;
    private toDetailEnriched;
    private mapTimelineType;
}
export {};
//# sourceMappingURL=orders.service.d.ts.map