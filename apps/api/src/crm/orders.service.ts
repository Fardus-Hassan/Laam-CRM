import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  CreateOrderPayload,
  CourierShopStats,
  DuplicateCheckResult,
  IncompleteResolvedVia,
  OrgRoutingConfig,
  OrgRoutingMode,
  OrgStatusRoutingRule,
  OrderCourierStats,
  OrderCourierTracking,
  OrderAgentSummary,
  OrderAgentSummaryGroupBy,
  OrderAgentSummaryRow,
  OrderDetail,
  OrderListItem,
  OrderListQuery,
  OrderListResponse,
  OrderSource,
  OrderStatusTransitionShortcut,
  OrderStatusTransitionShortcutsResponse,
  OrderStatusType,
  PaymentStatus,
} from '@laam/types';
import {
  DEFAULT_ORDER_SOURCE,
  deriveInboundIncentiveFlags as deriveInboundIncentiveFlagsShared,
  hasUsableDistrict,
  INCOMPLETE_ORDER_STATUS,
  incompleteReasonSchema,
  isInboundEcommerceOrder,
  isSurveyCompletedOrderTag,
  orgStatusRoutingRuleSchema,
  SURVEY_COMPLETED_ORDER_TAG,
  UNASSIGNED_EMPLOYEE_FILTER,
  type IncentiveEventCredit,
  type OrderEmployeeTouch,
  type OrderIncentiveFlags,
} from '@laam/types';

import {
  addressFieldMatches,
  districtForForm,
  isUnknownPlace,
  listDistrictOptions,
  listPathaoCityOptions,
  listPathaoZoneOptions,
  matchAddressLocation,
  needlesForCity,
  needlesForDistrict,
  needlesForZone,
} from './address-location';
import type { ActorLabel } from '../common/actor.util';
import { assignedToUserWhere } from '../common/order-access-acl';
import { clampPageSize } from '../common/pagination';
import {
  applyClockToRange,
  dailyClockWindows,
  resolveZonedDateFilter,
} from '../common/zoned-date-range';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { readIncompleteSettings } from './incomplete-settings';
import { CarrybeeCourierService } from './carrybee-courier.service';
import type { CarrybeeSyncService } from './carrybee-sync.service';
import {
  formatCourierBookError,
  isAlreadyBookedCourierError,
} from './courier-book-error.util';
import { CouponsService } from './coupons.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { CourierPhoneHistoryService } from './courier-phone-history.service';
import { CustomersService } from './customers.service';
import { FollowupsService } from './followups.service';
import { dhakaYmd } from './order-hold-workflow.util';
import {
  courierSubmitFailedWhere,
  isSuccessStatus,
  outcomeBucket,
} from './order-status-chart.service';
import { OrderRealtimeService } from './order-realtime.service';
import {
  describeFieldChanges,
  memberActivityDisplayName,
  ORDER_CLIENT_ACTIVITY_LABELS,
  OrderActivityService,
  type OrderClientActivityAction,
} from './order-activity.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { LeadsService } from './leads.service';
import { normalizeBdPhone } from './phone.util';
import { OrderPaymentsService } from './order-payments.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { PathaoCourierService } from './pathao-courier.service';
import { isPathaoCancelledStatus } from './pathao-status.defaults';
import { SecurityBlocksService } from './security-blocks.service';
import { SmsService } from './sms.service';
import { AutomationsService } from './automations.service';
import { MetaCapiService } from './meta-capi.service';
import type { PathaoSyncService } from './pathao-sync.service';

export type OrderFormOptionDto = {
  value: string;
  label: string;
};

export function normalizeIncompleteReason(
  raw: string | null | undefined,
  fallback: string,
): string {
  const trimmed = raw?.trim() ?? '';
  const parsed = incompleteReasonSchema.safeParse(trimmed);
  if (parsed.success) return parsed.data;
  if (/^plugin_[a-z0-9_]{1,32}$/.test(trimmed)) return trimmed;
  return fallback;
}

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

type RoutingScope = 'order' | 'courier';

type AssignmentMode = OrgRoutingMode;

type RoutingOverrideInput = {
  mode?: AssignmentMode;
  teamIds?: string[];
  assigneeUserId?: string;
  disabledUserIds?: string[];
};

/** Drop members turned off on Assignment routing. Empty disabled list = all eligible. */
export function excludeDisabledMembers<T extends { id: string }>(
  pool: T[],
  disabledUserIds: string[] | undefined,
): T[] {
  if (!disabledUserIds?.length) return pool;
  const disabled = new Set(disabledUserIds);
  return pool.filter((member) => !disabled.has(member.id));
}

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
  lineItems: Array<
    CreateOrderPayload['lineItems'][number] & {
      productId?: string;
      variantId?: string;
      variationLabel?: string;
      discount?: number;
    }
  >;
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

/** Fields that change what Pathao or Carrybee already booked. */
const COURIER_LOCKED_EDIT_FIELDS = [
  'customerName',
  'customerPhone',
  'customerEmail',
  'altMobile',
  'shippingAddress',
  'shippingArea',
  'district',
  'source',
  'deliveryCharge',
  'discount',
  'couponCode',
  'customerTag',
  'orderTag',
  'referenceNo',
  'pathaoCity',
  'pathaoZone',
  'pathaoArea',
  'pathaoCityId',
  'pathaoZoneId',
  'pathaoAreaId',
  'carrybeeCity',
  'carrybeeZone',
  'carrybeeArea',
  'carrybeeCityId',
  'carrybeeZoneId',
  'carrybeeAreaId',
  'lineItems',
  'attachmentNames',
  'attachmentUrls',
  'utmSource',
  'utmId',
  'utmContent',
  'utmCampaign',
  'courierWeightKg',
  'courierDeliveryType',
] as const satisfies readonly (keyof UpdateOrderInput)[];

/** Same rule as the Incomplete report's "recovered": team-converted, not shopper self-completes. */
const RECOVERED_FROM_INCOMPLETE_WHERE: Prisma.OrderWhereInput = {
  incompleteResolvedAt: { not: null },
  OR: [
    { incompleteResolvedVia: null },
    { incompleteResolvedVia: { not: 'customer' } },
  ],
};

function isRecoveredFromIncomplete(row: {
  incompleteResolvedAt?: Date | null;
  incompleteResolvedVia?: string | null;
}): boolean | undefined {
  return row.incompleteResolvedAt && row.incompleteResolvedVia !== 'customer'
    ? true
    : undefined;
}

/**
 * Entering these statuses cuts FG stock.
 * Confirmed / processing do NOT cut — stock leaves FG only when sent to courier.
 */
const STOCK_CUT_ON_ENTER_STATUSES = new Set(['in_courier']);

/**
 * Statuses where stock may already be held (incl. legacy confirm-time cuts).
 * Leaving these can restock when backing out of the fulfillment pipeline.
 */
const STOCK_HELD_PIPELINE_STATUSES = new Set([
  'confirmed',
  'processing',
  'processing_2',
  'in_courier',
]);

const FULFILLMENT_WAREHOUSE_REQUIRED_MSG =
  'Select a fulfillment warehouse before booking courier (stock is cut from that warehouse)';

/** After stock is cut, these statuses keep inventory deducted (no restock). */
const STOCK_KEEP_DEDUCTED_STATUSES = new Set(['delivered', 'completed']);

/** Customer return completed — restock inventory (manual approve = move to this status). */
const STOCK_RETURN_RESTOCK_STATUSES = new Set(['returned']);

/**
 * A booked parcel is physically with the courier: hold / failed / lost /
 * return-in-transit keep stock deducted. Only these (plus cancel / returned)
 * put it back.
 */
const BOOKED_RESTOCK_ON_LEAVE_STATUSES = new Set([
  'pending',
  'pending_2',
  'pending_3',
]);

/**
 * Restock when cancelling, completing a return, or moving out of a stock-held
 * status back to draft-like statuses (e.g. confirmed → pending). Never on
 * delivered/completed — inventory stays sold.
 */
export function shouldRestockOnStatusChange(input: {
  prev: string;
  next: string;
  stockDeducted: boolean;
  courierBooked: boolean;
}): boolean {
  const { prev, next, stockDeducted, courierBooked } = input;
  if (!stockDeducted) return false;
  if (next === 'cancelled') return true;
  if (
    STOCK_RETURN_RESTOCK_STATUSES.has(next) &&
    !STOCK_RETURN_RESTOCK_STATUSES.has(prev)
  ) {
    return true;
  }
  return (
    STOCK_HELD_PIPELINE_STATUSES.has(prev) &&
    !STOCK_HELD_PIPELINE_STATUSES.has(next) &&
    !STOCK_KEEP_DEDUCTED_STATUSES.has(next) &&
    next !== 'pending_return' &&
    next !== 'returned' &&
    (!courierBooked || BOOKED_RESTOCK_ON_LEAVE_STATUSES.has(next))
  );
}

const ROUTING_MODES: AssignmentMode[] = ['auto_split', 'specific_member'];
const OPEN_ORDER_WORKLOAD_STATUSES = new Set([
  'pending',
  'pending_2',
  'pending_3',
  'confirmed',
  'processing',
  'processing_2',
  'hold',
  'hold_followup',
  'courier_hold',
  'in_courier',
  'out_for_delivery',
]);

/** Order still awaiting a scheduled callback — keep linked Followup open. */
const HOLD_CALLBACK_STATUSES = new Set(['hold', 'hold_followup']);

/**
 * Statuses that obsolete any open order-linked follow-up
 * (even if the order was never on Hold — e.g. pending create follow-up).
 */
const ORDER_FOLLOWUP_CLOSE_STATUSES = new Set([
  'confirmed',
  'processing',
  'processing_2',
  'in_courier',
  'out_for_delivery',
  'delivered',
  'completed',
  'cancelled',
  'pending_return',
  'returned',
]);

const ACTIVE_COURIER_WORKLOAD_SLUGS = new Set([
  'order_placed',
  'pending_pickup',
  'picked_up',
  'in_transit',
  'on_hold',
  'partial_delivered',
  'rescheduled',
  'approved_by_shop',
]);

const DEFAULT_STATUSES: OrderFormOptionDto[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'hold', label: 'On Hold' },
  { value: 'hold_followup', label: 'Hold Followup' },
  { value: 'processing', label: 'Processing' },
  { value: 'in_courier', label: 'In Courier' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'pending_return', label: 'Pending Return' },
  { value: 'returned', label: 'Returned' },
];

const DEFAULT_PAYMENT_METHODS: OrderFormOptionDto[] = [
  { value: 'cod', label: 'Cash on Delivery' },
  { value: 'bkash', label: 'bKash' },
  { value: 'nagad', label: 'Nagad' },
  { value: 'card', label: 'Card' },
  { value: 'paid', label: 'Already Paid' },
];

const DEFAULT_CANCEL_REASONS: OrderFormOptionDto[] = [
  { value: 'customer_cancelled', label: 'Customer cancelled' },
  { value: 'wrong_order', label: 'Wrong order' },
  { value: 'duplicate_order', label: 'Duplicate order' },
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'fake_order', label: 'Fake or suspicious order' },
  { value: 'price_issue', label: 'Price issue' },
  { value: 'delivery_delay', label: 'Delivery delay' },
  { value: 'other', label: 'Other' },
];

const DEFAULT_HOLD_REASONS: OrderFormOptionDto[] = [
  { value: 'customer_unreachable', label: 'Customer not reachable' },
  { value: 'customer_requested', label: 'Customer asked to wait' },
  { value: 'address_confirmation', label: 'Address confirmation needed' },
  { value: 'payment_pending', label: 'Payment pending' },
  { value: 'stock_check', label: 'Stock check' },
  { value: 'other', label: 'Other' },
];

function statusReasonKind(
  status: string,
): 'hold_reason' | 'cancel_reason' | null {
  const slug = status.trim().toLowerCase();
  if (slug === 'hold') return 'hold_reason';
  if (slug === 'cancelled' || slug === 'canceled') return 'cancel_reason';
  return null;
}

const DEFAULT_SOURCES: OrderFormOptionDto[] = [
  { value: 'telesales', label: 'TeleSales' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'website', label: 'Website' },
  { value: 'ecommerce', label: 'Online Store' },
  { value: 'call', label: 'Call' },
  { value: 'walk_in', label: 'Walk-in' },
];

const DEFAULT_DISTRICTS = [
  'Dhaka',
  'Chittagong',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Gazipur',
  'Narayanganj',
];

const DEFAULT_ORDER_TAGS: string[] = [];
const DEFAULT_CUSTOMER_TAGS: string[] = [];

/** Shop clock can sit slightly after the lead. Longer than this is a real submit. */
const INCOMPLETE_SUBMIT_MATCHES_LEAD_MS = 2 * 60 * 1000;

/**
 * Date used for lists and the Today filter when an Incomplete lead becomes a real order.
 * A shop time at or before the lead is the checkout start, not the submit — use when the
 * submit reached the CRM. A later shop time is kept, and never set in the future.
 */
export function incompleteSubmitOrderTime(
  incompleteAt: Date,
  resolvedAt: Date | undefined,
  now: Date,
): Date {
  const lead = incompleteAt.getTime();
  const received = Math.max(now.getTime(), lead);
  const submit = resolvedAt?.getTime();
  if (submit == null || Number.isNaN(submit) || submit <= lead + INCOMPLETE_SUBMIT_MATCHES_LEAD_MS) {
    return new Date(received);
  }
  if (submit > received) return new Date(received);
  return new Date(submit);
}

type NavStatusCounts = {
  byStatus: Record<string, number>;
  byCourier: Record<string, number>;
  byIncompleteReason: Record<string, number>;
  followupsDue: number;
};

const navStatusCountCache = new Map<string, { at: number; value: NavStatusCounts }>();
/** Short TTL only; mutations also clear the cache so badges stay in sync with the list. */
const NAV_STATUS_COUNT_TTL_MS = 5_000;

function clearNavStatusCountCache(organizationId?: string) {
  if (!organizationId) {
    navStatusCountCache.clear();
    return;
  }
  const needle = `"${organizationId}"`;
  for (const key of navStatusCountCache.keys()) {
    if (key.includes(needle)) navStatusCountCache.delete(key);
  }
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly coupons: CouponsService,
    private readonly inventory: InventoryCatalogService,
    private readonly leads: LeadsService,
    private readonly customers: CustomersService,
    private readonly followups: FollowupsService,
    private readonly pathao: PathaoCourierService,
    private readonly carrybee: CarrybeeCourierService,
    private readonly courierIntegrations: CourierIntegrationsService,
    private readonly courierPhoneHistory: CourierPhoneHistoryService,
    private readonly orderPayments: OrderPaymentsService,
    private readonly orgOrderStatuses: OrgOrderStatusesService,
    private readonly sms: SmsService,
    private readonly automations: AutomationsService,
    private readonly securityBlocks: SecurityBlocksService,
    @Inject(
      forwardRef(() => require('./pathao-sync.service').PathaoSyncService),
    )
    private readonly pathaoSync: PathaoSyncService,
    @Inject(
      forwardRef(() => require('./carrybee-sync.service').CarrybeeSyncService),
    )
    private readonly carrybeeSync: CarrybeeSyncService,
    private readonly orderRealtime: OrderRealtimeService,
    private readonly orderActivity: OrderActivityService,
    @Optional() private readonly metaCapi?: MetaCapiService,
  ) {}

  requireOrg(
    organizationId: string | null | undefined,
  ): asserts organizationId is string {
    if (!organizationId) {
      throw new BadRequestException('Organization required');
    }
  }

  private normalizeRoutingMode(
    value: string | null | undefined,
  ): AssignmentMode {
    if (value === 'specific_member') return 'specific_member';
    return 'auto_split';
  }

  private async getOrCreateRoutingConfig(organizationId: string) {
    const existing = await this.prisma.orgRoutingConfig.findUnique({
      where: { organizationId },
    });
    if (existing) return existing;
    return this.prisma.orgRoutingConfig.create({
      data: {
        organizationId,
        orderMode: 'auto_split',
        orderTeamIds: [],
        courierMode: 'auto_split',
        courierTeamIds: [],
      },
    });
  }

  private normalizeTeamIds(values: string[] | undefined): string[] {
    return [...new Set((values ?? []).map((v) => v.trim()).filter(Boolean))];
  }

  private async resolveTeamMemberPool(
    organizationId: string,
    teamIds: string[],
  ): Promise<Array<{ id: string; name: string; teamId: string | null }>> {
    const normalized = this.normalizeTeamIds(teamIds);
    if (!normalized.length) return [];
    const teams = await this.prisma.team.findMany({
      where: { organizationId, id: { in: normalized } },
      select: { id: true, leaderUserId: true },
    });
    const leaderIds = teams.map((team) => team.leaderUserId);
    const members = await this.prisma.user.findMany({
      where: {
        organizationId,
        status: 'active',
        OR: [
          { teamId: { in: normalized } },
          ...(leaderIds.length ? [{ id: { in: leaderIds } }] : []),
        ],
      },
      select: { id: true, name: true, teamId: true },
    });
    return members;
  }

  private async resolveLeastLoadUser(
    organizationId: string,
    scope: RoutingScope,
    pool: Array<{ id: string; name: string; teamId: string | null }>,
    loadMemo?: Map<string, number>,
    /** Also count these statuses as workload (status rules, e.g. incomplete). */
    extraWorkloadStatuses: string[] = [],
  ): Promise<{ userId: string; userName: string } | null> {
    if (!pool.length) return null;
    const ids = pool.map((m) => m.id);
    const counts =
      scope === 'order'
        ? await this.prisma.order.groupBy({
            by: ['assignedUserId'],
            where: {
              organizationId,
              deletedAt: null,
              assignedUserId: { in: ids },
              status: {
                in: [
                  ...new Set([
                    ...OPEN_ORDER_WORKLOAD_STATUSES,
                    ...extraWorkloadStatuses,
                  ]),
                ],
              },
            },
            _count: { _all: true },
          })
        : await this.prisma.order.groupBy({
            by: ['logisticAssignedUserId'],
            where: {
              organizationId,
              deletedAt: null,
              logisticAssignedUserId: { in: ids },
              courierStatusSlug: { in: [...ACTIVE_COURIER_WORKLOAD_SLUGS] },
            },
            _count: { _all: true },
          });

    const base = new Map<string, number>();
    for (const m of pool) base.set(m.id, 0);
    for (const row of counts) {
      const key =
        scope === 'order'
          ? (row as { assignedUserId: string | null }).assignedUserId
          : (row as { logisticAssignedUserId: string | null })
              .logisticAssignedUserId;
      if (key) base.set(key, row._count._all);
    }
    if (loadMemo) {
      for (const [id, delta] of loadMemo.entries()) {
        base.set(id, (base.get(id) ?? 0) + delta);
      }
    }
    const sorted = [...pool].sort((a, b) => {
      const diff = (base.get(a.id) ?? 0) - (base.get(b.id) ?? 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
    const pick = sorted[0];
    if (!pick) return null;
    return { userId: pick.id, userName: pick.name };
  }

  private parseStatusRules(raw: unknown): OrgStatusRoutingRule[] {
    const parsed = orgStatusRoutingRuleSchema.array().safeParse(raw);
    return parsed.success ? parsed.data : [];
  }

  async getRoutingConfig(organizationId: string): Promise<OrgRoutingConfig> {
    const cfg = await this.getOrCreateRoutingConfig(organizationId);
    return {
      statusRules: this.parseStatusRules(cfg.statusRules),
      orderRouting: {
        mode: this.normalizeRoutingMode(cfg.orderMode),
        teamIds: cfg.orderTeamIds ?? [],
        assigneeUserId: cfg.orderAssigneeUserId ?? undefined,
        disabledUserIds: cfg.orderDisabledUserIds ?? [],
      },
      courierRouting: {
        mode: this.normalizeRoutingMode(cfg.courierMode),
        teamIds: cfg.courierTeamIds ?? [],
        assigneeUserId: cfg.courierAssigneeUserId ?? undefined,
        disabledUserIds: cfg.courierDisabledUserIds ?? [],
      },
    };
  }

  async updateRoutingConfig(
    organizationId: string,
    input: Partial<OrgRoutingConfig>,
  ): Promise<OrgRoutingConfig> {
    const current = await this.getOrCreateRoutingConfig(organizationId);
    const nextOrderMode = this.normalizeRoutingMode(
      input.orderRouting?.mode ?? current.orderMode,
    );
    const nextCourierMode = this.normalizeRoutingMode(
      input.courierRouting?.mode ?? current.courierMode,
    );
    const nextOrderTeams = this.normalizeTeamIds(
      input.orderRouting?.teamIds ?? current.orderTeamIds,
    );
    const nextCourierTeams = this.normalizeTeamIds(
      input.courierRouting?.teamIds ?? current.courierTeamIds,
    );

    if (
      !ROUTING_MODES.includes(nextOrderMode) ||
      !ROUTING_MODES.includes(nextCourierMode)
    ) {
      throw new BadRequestException('Invalid routing mode');
    }

    const validateMember = async (
      teamIds: string[],
      userId: string | null | undefined,
      label: string,
      disabledUserIds: string[] = [],
    ) => {
      if (!userId) return null;
      const user = await this.prisma.user.findFirst({
        where: {
          organizationId,
          id: userId,
          status: 'active',
        },
        select: { id: true, teamId: true },
      });
      if (!user) throw new BadRequestException(`${label} assignee not found`);
      if (teamIds.length) {
        const pool = await this.resolveTeamMemberPool(organizationId, teamIds);
        if (!pool.some((member) => member.id === user.id)) {
          throw new BadRequestException(
            `${label} assignee must be a member of selected team(s)`,
          );
        }
      }
      if (disabledUserIds.includes(user.id)) {
        throw new BadRequestException(
          `${label} assignee is turned off in the team pool — turn them on or pick someone else`,
        );
      }
      return user.id;
    };

    const resolveAssigneeForMode = async (
      mode: AssignmentMode,
      teamIds: string[],
      requestedAssignee: string | null | undefined,
      fallbackAssignee: string | null | undefined,
      label: string,
      disabledUserIds: string[],
    ) => {
      // Auto-split never keeps a specific assignee — clear stale DB values so
      // saves from status rules / pool toggles are not blocked.
      if (mode === 'auto_split') return null;
      return validateMember(
        teamIds,
        requestedAssignee || fallbackAssignee,
        label,
        disabledUserIds,
      );
    };

    const normalizeDisabled = async (
      teamIds: string[],
      raw: string[] | undefined,
      label: string,
      mode: AssignmentMode,
    ) => {
      const requested = this.normalizeTeamIds(raw);
      if (!requested.length) return [] as string[];
      if (!teamIds.length) {
        throw new BadRequestException(
          `Select team(s) before turning members off for ${label}`,
        );
      }
      const pool = await this.resolveTeamMemberPool(organizationId, teamIds);
      const poolIds = new Set(pool.map((m) => m.id));
      const disabled = requested.filter((id) => poolIds.has(id));
      if (mode === 'auto_split' && pool.length > 0 && disabled.length >= pool.length) {
        throw new BadRequestException(
          `Keep at least one member on for ${label} auto split`,
        );
      }
      return disabled;
    };

    const orderDisabledUserIds = await normalizeDisabled(
      nextOrderTeams,
      input.orderRouting?.disabledUserIds ?? current.orderDisabledUserIds,
      'order routing',
      nextOrderMode,
    );
    const courierDisabledUserIds = await normalizeDisabled(
      nextCourierTeams,
      input.courierRouting?.disabledUserIds ?? current.courierDisabledUserIds,
      'courier routing',
      nextCourierMode,
    );

    const orderAssigneeUserId = await resolveAssigneeForMode(
      nextOrderMode,
      nextOrderTeams,
      input.orderRouting?.assigneeUserId,
      current.orderAssigneeUserId,
      'Order routing',
      orderDisabledUserIds,
    );
    const courierAssigneeUserId = await resolveAssigneeForMode(
      nextCourierMode,
      nextCourierTeams,
      input.courierRouting?.assigneeUserId,
      current.courierAssigneeUserId,
      'Courier routing',
      courierDisabledUserIds,
    );

    let statusRules: OrgStatusRoutingRule[] | undefined;
    if (input.statusRules !== undefined) {
      statusRules = [];
      const seen = new Set<string>();
      for (const rule of input.statusRules) {
        const status = rule.status?.trim();
        if (!status) throw new BadRequestException('Status rule needs a status');
        if (seen.has(status)) {
          throw new BadRequestException(`Duplicate routing rule for ${status}`);
        }
        if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
          throw new BadRequestException(`Invalid order status: ${status}`);
        }
        seen.add(status);
        const mode = this.normalizeRoutingMode(rule.mode);
        const teamIds = this.normalizeTeamIds(rule.teamIds);
        if (mode === 'auto_split' && !teamIds.length) {
          throw new BadRequestException(
            `Select at least one team for ${status} auto split`,
          );
        }
        const disabledUserIds = await normalizeDisabled(
          teamIds,
          rule.disabledUserIds,
          status,
          mode,
        );
        const assigneeUserId =
          mode === 'specific_member'
            ? await validateMember(teamIds, rule.assigneeUserId, status, disabledUserIds)
            : null;
        if (mode === 'specific_member' && !assigneeUserId) {
          throw new BadRequestException(`Select a member for ${status}`);
        }
        statusRules.push({
          status,
          mode,
          teamIds,
          disabledUserIds,
          ...(assigneeUserId ? { assigneeUserId } : {}),
        });
      }
    }

    await this.prisma.orgRoutingConfig.update({
      where: { organizationId },
      data: {
        ...(statusRules ? { statusRules } : {}),
        orderMode: nextOrderMode,
        orderTeamIds: nextOrderTeams,
        orderAssigneeUserId,
        orderDisabledUserIds,
        courierMode: nextCourierMode,
        courierTeamIds: nextCourierTeams,
        courierAssigneeUserId,
        courierDisabledUserIds,
      },
    });
    return this.getRoutingConfig(organizationId);
  }

  private async resolveRoutingAssignee(
    organizationId: string,
    scope: RoutingScope,
    override?: RoutingOverrideInput,
    loadMemo?: Map<string, number>,
    extraWorkloadStatuses: string[] = [],
  ): Promise<{ userId: string; userName: string } | null> {
    const cfg = await this.getOrCreateRoutingConfig(organizationId);
    const configuredMode = scope === 'order' ? cfg.orderMode : cfg.courierMode;
    const configuredTeamIds =
      scope === 'order' ? cfg.orderTeamIds : cfg.courierTeamIds;
    const configuredUserId =
      scope === 'order' ? cfg.orderAssigneeUserId : cfg.courierAssigneeUserId;

    const mode = this.normalizeRoutingMode(override?.mode ?? configuredMode);
    // Empty override teamIds must not wipe org defaults (`[] ?? configured` stays []).
    const teamIds = this.normalizeTeamIds(
      override?.teamIds != null && override.teamIds.length > 0
        ? override.teamIds
        : configuredTeamIds,
    );
    const explicitUserId =
      override?.assigneeUserId?.trim() || configuredUserId || null;
    const configuredDisabled =
      scope === 'order'
        ? (cfg.orderDisabledUserIds ?? [])
        : (cfg.courierDisabledUserIds ?? []);
    const disabledUserIds = this.normalizeTeamIds(
      override?.disabledUserIds ?? configuredDisabled,
    );

    const pool = excludeDisabledMembers(
      await this.resolveTeamMemberPool(organizationId, teamIds),
      disabledUserIds,
    );
    if (mode === 'specific_member') {
      if (!explicitUserId) return null;
      if (disabledUserIds.includes(explicitUserId)) return null;
      const match = pool.find((u) => u.id === explicitUserId);
      if (match) return { userId: match.id, userName: match.name };
      const user = await this.prisma.user.findFirst({
        where: { id: explicitUserId, organizationId, status: 'active' },
        select: { id: true, name: true },
      });
      if (!user) return null;
      return { userId: user.id, userName: user.name };
    }
    const pick = await this.resolveLeastLoadUser(
      organizationId,
      scope,
      pool,
      loadMemo,
      extraWorkloadStatuses,
    );
    return pick;
  }

  /** Agent from the org's per-status rule, or null when no rule / no active member. */
  private async statusRoutingPick(
    organizationId: string,
    status: string,
  ): Promise<{ userId: string; userName: string } | null> {
    const cfg = await this.getOrCreateRoutingConfig(organizationId);
    const rule = this.parseStatusRules(cfg.statusRules).find(
      (r) => r.status === status,
    );
    if (!rule) return null;
    return this.resolveRoutingAssignee(
      organizationId,
      'order',
      {
        mode: rule.mode,
        teamIds: rule.teamIds,
        assigneeUserId: rule.assigneeUserId,
        disabledUserIds: rule.disabledUserIds,
      },
      undefined,
      [status],
    );
  }

  /** First confirm/fulfillment status freezes sales KPI credit. Hold/pending/cancel never credit. */
  private async shouldSnapshotOrderCredit(
    organizationId: string,
    status: string,
  ): Promise<boolean> {
    const slug = status.trim().toLowerCase();
    if (!slug) return false;
    const blocked = new Set([
      'pending',
      'pending_2',
      'pending_3',
      'hold',
      'hold_followup',
      'cancelled',
      'canceled',
      'failed',
      'duplicate',
      'returned',
      'pending_return',
    ]);
    if (blocked.has(slug) || slug.includes('hold')) return false;
    if (slug.startsWith('confirmed')) return true;
    const fulfillment = new Set([
      'processing',
      'in_courier',
      'delivered',
      'completed',
      'hand_delivery_completed',
    ]);
    if (fulfillment.has(slug)) return true;
    const meta = await this.orgOrderStatuses.getStatusMeta(
      organizationId,
      slug,
    );
    if (!meta) return false;
    if (meta.group === 'confirm') return true;
    if (meta.group === 'fulfillment' || meta.group === 'delivery') return true;
    return false;
  }

  private async logisticFieldsForBook(
    organizationId: string,
    existing: {
      logisticAssignedUserId: string | null;
      logisticAssignedAgentName: string | null;
    },
    override?: RoutingOverrideInput,
    loadMemo?: Map<string, number>,
  ): Promise<{
    logisticAssignedUserId?: string;
    logisticAssignedAgentName?: string;
  }> {
    if (
      existing.logisticAssignedUserId ||
      existing.logisticAssignedAgentName?.trim()
    ) {
      return {};
    }
    const pick = await this.resolveRoutingAssignee(
      organizationId,
      'courier',
      override,
      loadMemo,
    );
    if (!pick) return {};
    if (loadMemo) {
      loadMemo.set(pick.userId, (loadMemo.get(pick.userId) ?? 0) + 1);
    }
    return {
      logisticAssignedUserId: pick.userId,
      logisticAssignedAgentName: pick.userName,
    };
  }

  private deriveInboundIncentiveFlags(input: {
    source: string;
    snapshot: unknown;
    nextLines: Array<{
      productId: string | null;
      variantId: string | null;
      sku: string | null;
      quantity: number;
      unitPrice: number;
    }>;
    nextAmount: number;
  }): OrderIncentiveFlags | null {
    return deriveInboundIncentiveFlagsShared(input);
  }

  private readIncentiveEventCredits(
    existing: unknown,
  ): IncentiveEventCredit[] | null {
    if (!Array.isArray(existing)) return null;
    return existing as IncentiveEventCredit[];
  }

  private appendIncentiveEventCredits(
    existing: unknown,
    credits: IncentiveEventCredit[],
  ): IncentiveEventCredit[] {
    const prev = this.readIncentiveEventCredits(existing) ?? [];
    const next = [...prev];
    for (const credit of credits) {
      const already =
        credit.kind === 'survey'
          ? next.some((row) => row.kind === 'survey')
          : next.some(
              (row) =>
                row.kind === credit.kind &&
                ((credit.userId && row.userId === credit.userId) ||
                  (!credit.userId &&
                    row.agentName.trim().toLowerCase() ===
                      credit.agentName.trim().toLowerCase())),
            );
      if (!already) next.push(credit);
    }
    return next;
  }

  private async resolveUserTeamMap(
    organizationId: string,
    userIds: Array<string | null | undefined>,
  ): Promise<
    Map<string, { teamId: string | null; teamName: string | null }>
  > {
    const ids = [
      ...new Set(
        userIds
          .map((id) => id?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (!ids.length) return new Map();
    const users = await this.prisma.user.findMany({
      where: { organizationId, id: { in: ids } },
      select: {
        id: true,
        teamId: true,
        team: { select: { name: true } },
      },
    });
    return new Map(
      users.map((user) => [
        user.id,
        {
          teamId: user.teamId ?? null,
          teamName: user.team?.name?.trim() || null,
        },
      ]),
    );
  }

  private async resolveTeamNameById(
    organizationId: string,
    teamIds: Array<string | null | undefined>,
  ): Promise<Map<string, string>> {
    const ids = [
      ...new Set(
        teamIds
          .map((id) => id?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (!ids.length) return new Map();
    const teams = await this.prisma.team.findMany({
      where: { organizationId, id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(
      teams
        .map((team) => [team.id, team.name.trim()] as const)
        .filter((entry) => Boolean(entry[1])),
    );
  }

  private withTouchTeam(
    touch: OrderEmployeeTouch,
    teamByUserId?: Map<
      string,
      { teamId: string | null; teamName: string | null }
    >,
    teamNameById?: Map<string, string>,
  ): OrderEmployeeTouch {
    if (touch.teamName?.trim()) {
      return {
        ...touch,
        teamName: touch.teamName.trim(),
      };
    }
    if (touch.teamId?.trim()) {
      const fromId = teamNameById?.get(touch.teamId.trim());
      if (fromId) {
        return { ...touch, teamId: touch.teamId.trim(), teamName: fromId };
      }
    }
    const fromUser =
      touch.userId?.trim() && teamByUserId
        ? teamByUserId.get(touch.userId.trim())
        : undefined;
    if (fromUser?.teamName || fromUser?.teamId) {
      return {
        ...touch,
        teamId: touch.teamId ?? fromUser.teamId,
        teamName: fromUser.teamName,
      };
    }
    return touch;
  }

  private buildEmployeeTouches(input: {
    assignedUserId?: string | null;
    assignedAgentName?: string | null;
    logisticAssignedUserId?: string | null;
    logisticAssignedAgentName?: string | null;
    orderCreditUserId?: string | null;
    orderCreditAgentName?: string | null;
    eventCredits?: IncentiveEventCredit[] | null;
    teamByUserId?: Map<
      string,
      { teamId: string | null; teamName: string | null }
    >;
  }): OrderEmployeeTouch[] {
    const byKey = new Map<string, OrderEmployeeTouch>();
    const upsert = (
      userId: string | null | undefined,
      name: string | null | undefined,
      role: OrderEmployeeTouch['roles'][number],
      team?: { teamId?: string | null; teamName?: string | null },
    ) => {
      const trimmed = name?.trim();
      if (!trimmed && !userId) return;
      const key = userId?.trim() || `n:${trimmed!.toLowerCase()}`;
      const fromUser =
        userId?.trim() && input.teamByUserId
          ? input.teamByUserId.get(userId.trim())
          : undefined;
      const teamId = team?.teamId ?? fromUser?.teamId ?? null;
      const teamName =
        team?.teamName?.trim() || fromUser?.teamName?.trim() || null;
      const current = byKey.get(key) ?? {
        userId: userId?.trim() || null,
        name: trimmed || 'Member',
        roles: [],
        teamId,
        teamName,
      };
      if (!current.roles.includes(role)) current.roles.push(role);
      if (trimmed) current.name = trimmed;
      if (!current.teamName && teamName) current.teamName = teamName;
      if (!current.teamId && teamId) current.teamId = teamId;
      byKey.set(key, current);
    };

    upsert(input.assignedUserId, input.assignedAgentName, 'assignee');
    upsert(
      input.logisticAssignedUserId,
      input.logisticAssignedAgentName,
      'logistic',
    );
    upsert(input.orderCreditUserId, input.orderCreditAgentName, 'credit');
    for (const credit of input.eventCredits ?? []) {
      const role =
        credit.kind === 'cross_sell'
          ? 'cross_sell'
          : credit.kind === 'upsell'
            ? 'upsell'
            : credit.kind === 'recovery'
              ? 'recovery'
              : credit.kind === 'survey'
                ? 'survey'
                : 'actor';
      upsert(credit.userId, credit.agentName, role, {
        teamId: credit.teamId,
        teamName: credit.teamName,
      });
    }
    return [...byKey.values()];
  }

  /** Active survey_count assignment = Relationship structure member. */
  private async userHasSurveyStructure(
    organizationId: string,
    userId?: string | null,
  ): Promise<boolean> {
    const id = userId?.trim();
    if (!id) return false;
    const today = new Date();
    const day = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
    );
    const row = await this.prisma.incentiveAssignment.findFirst({
      where: {
        organizationId,
        userId: id,
        isActive: true,
        startsOn: { lte: day },
        OR: [{ endsOn: null }, { endsOn: { gte: day } }],
        plan: { isActive: true, metricType: 'survey_count' },
      },
      select: { id: true },
    });
    return Boolean(row);
  }

  private async ensureSurveyCompletedOrderTag(
    organizationId: string,
  ): Promise<void> {
    await this.ensureFormOptions(organizationId);
    const rows = await this.prisma.orderFormOption.findMany({
      where: { organizationId, kind: 'order_tag' },
      select: { id: true, value: true, label: true, isActive: true },
    });
    const existing = rows.find((row) => isSurveyCompletedOrderTag(row.value));
    if (existing) {
      if (
        !existing.isActive ||
        existing.value !== SURVEY_COMPLETED_ORDER_TAG ||
        existing.label !== SURVEY_COMPLETED_ORDER_TAG
      ) {
        await this.prisma.orderFormOption.update({
          where: { id: existing.id },
          data: {
            value: SURVEY_COMPLETED_ORDER_TAG,
            label: SURVEY_COMPLETED_ORDER_TAG,
            isActive: true,
          },
        });
      }
      return;
    }
    const sortRow = await this.prisma.orderFormOption.findFirst({
      where: { organizationId, kind: 'order_tag' },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    await this.prisma.orderFormOption.create({
      data: {
        organizationId,
        kind: 'order_tag',
        value: SURVEY_COMPLETED_ORDER_TAG,
        label: SURVEY_COMPLETED_ORDER_TAG,
        sortOrder: (sortRow?.sortOrder ?? 0) + 1,
        isActive: true,
      },
    });
  }

  private async assertCanSetSurveyCompletedTag(
    organizationId: string,
    actor: ActorLabel,
    nextTag: string | null | undefined,
    prevTag?: string | null,
  ): Promise<void> {
    if (!isSurveyCompletedOrderTag(nextTag)) return;
    if (isSurveyCompletedOrderTag(prevTag)) return;
    const allowed = await this.userHasSurveyStructure(
      organizationId,
      actor.userId,
    );
    if (!allowed) {
      throw new BadRequestException(
        `"${SURVEY_COMPLETED_ORDER_TAG}" is only for members on a Relationship survey KPI structure`,
      );
    }
  }

  private async buildSurveyEventCredit(
    organizationId: string,
    actor: ActorLabel,
    existingCredits: unknown,
  ): Promise<IncentiveEventCredit[] | null> {
    if (!actor.userId?.trim()) return null;
    const prev = this.readIncentiveEventCredits(existingCredits) ?? [];
    if (prev.some((row) => row.kind === 'survey')) return null;
    const actorUser = await this.prisma.user.findFirst({
      where: { id: actor.userId, organizationId },
      select: { teamId: true, team: { select: { name: true } } },
    });
    return [
      {
        userId: actor.userId,
        agentName: actor.name?.trim() || 'Member',
        at: new Date().toISOString(),
        kind: 'survey',
        teamId: actorUser?.teamId ?? null,
        teamName: actorUser?.team?.name?.trim() || null,
      },
    ];
  }

  private resolveEmployeeTouchesForRow(
    row: {
      assignedUserId?: string | null;
      assignedAgentName?: string | null;
      logisticAssignedUserId?: string | null;
      logisticAssignedAgentName?: string | null;
      orderCreditUserId?: string | null;
      orderCreditAgentName?: string | null;
      incentiveEventCredits?: unknown;
      employeeTouches?: unknown;
    },
    teamByUserId?: Map<
      string,
      { teamId: string | null; teamName: string | null }
    >,
    teamNameById?: Map<string, string>,
  ): OrderEmployeeTouch[] {
    const raw = row.employeeTouches;
    const built =
      Array.isArray(raw) && raw.length
        ? (raw as OrderEmployeeTouch[])
        : this.buildEmployeeTouches({
            assignedUserId: row.assignedUserId,
            assignedAgentName: row.assignedAgentName,
            logisticAssignedUserId: row.logisticAssignedUserId,
            logisticAssignedAgentName: row.logisticAssignedAgentName,
            orderCreditUserId: row.orderCreditUserId,
            orderCreditAgentName: row.orderCreditAgentName,
            eventCredits: this.readIncentiveEventCredits(
              row.incentiveEventCredits,
            ),
            teamByUserId,
          });
    return built.map((touch) =>
      this.withTouchTeam(touch, teamByUserId, teamNameById),
    );
  }

  async ensureFormOptions(organizationId: string): Promise<void> {
    const existing = await this.prisma.orderFormOption.findMany({
      where: { organizationId },
      select: { kind: true },
    });
    const kinds = new Set(existing.map((row) => row.kind));

    const rows: Array<{
      organizationId: string;
      kind: string;
      value: string;
      label: string;
      sortOrder: number;
    }> = [];

    const addKind = (
      kind: string,
      items: Array<{ value: string; label: string }>,
    ) => {
      if (kinds.has(kind) || items.length === 0) return;
      items.forEach((item, index) =>
        rows.push({
          organizationId,
          kind,
          value: item.value,
          label: item.label,
          sortOrder: index,
        }),
      );
    };

    addKind('status', DEFAULT_STATUSES);
    addKind('payment_method', DEFAULT_PAYMENT_METHODS);
    addKind('source', DEFAULT_SOURCES);
    addKind(
      'district',
      DEFAULT_DISTRICTS.map((name) => ({ value: name, label: name })),
    );
    addKind(
      'order_tag',
      DEFAULT_ORDER_TAGS.map((name) => ({ value: name, label: name })),
    );
    addKind(
      'customer_tag',
      DEFAULT_CUSTOMER_TAGS.map((name) => ({ value: name, label: name })),
    );
    addKind('cancel_reason', DEFAULT_CANCEL_REASONS);
    addKind('hold_reason', DEFAULT_HOLD_REASONS);

    if (!kinds.has('default_courier_note')) {
      rows.push({
        organizationId,
        kind: 'default_courier_note',
        value: 'default',
        label: '',
        sortOrder: 0,
      });
    }
    if (!kinds.has('default_shipping')) {
      rows.push({
        organizationId,
        kind: 'default_shipping',
        value: 'default',
        label: '0',
        sortOrder: 0,
      });
    }
    if (!kinds.has('customer_create_source')) {
      rows.push({
        organizationId,
        kind: 'customer_create_source',
        value: DEFAULT_ORDER_SOURCE,
        label: 'TeleSales',
        sortOrder: 0,
      });
    }

    if (rows.length === 0) {
      await this.ensureTeleSalesSourceDefaults(organizationId);
      return;
    }
    await this.prisma.orderFormOption.createMany({ data: rows });
    await this.ensureTeleSalesSourceDefaults(organizationId);
  }

  /** Seed TeleSales + migrate unset customer→create default to TeleSales. */
  private async ensureTeleSalesSourceDefaults(organizationId: string) {
    const existingTele = await this.prisma.orderFormOption.findFirst({
      where: { organizationId, kind: 'source', value: DEFAULT_ORDER_SOURCE },
      select: { id: true },
    });
    if (!existingTele) {
      const maxSort = await this.prisma.orderFormOption.aggregate({
        where: { organizationId, kind: 'source' },
        _max: { sortOrder: true },
      });
      await this.prisma.orderFormOption.create({
        data: {
          organizationId,
          kind: 'source',
          value: DEFAULT_ORDER_SOURCE,
          label: 'TeleSales',
          isActive: true,
          sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
    }

    await this.prisma.orderFormOption.updateMany({
      where: {
        organizationId,
        kind: 'customer_create_source',
        value: '__none__',
      },
      data: {
        value: DEFAULT_ORDER_SOURCE,
        label: 'TeleSales',
      },
    });

    // Keep ecommerce source label aligned with dashboard ("Online Store").
    await this.prisma.orderFormOption.updateMany({
      where: {
        organizationId,
        kind: 'source',
        value: 'ecommerce',
        NOT: { label: 'Online Store' },
      },
      data: { label: 'Online Store' },
    });
  }

  async getFormOptions(
    organizationId: string,
    viewerUserId?: string | null,
  ): Promise<OrderFormOptionsResponse> {
    await this.ensureFormOptions(organizationId);
    await this.ensureSurveyCompletedOrderTag(organizationId);
    await this.orgOrderStatuses.ensureSeeded(organizationId);
    const rows = await this.prisma.orderFormOption.findMany({
      where: { organizationId, isActive: true },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    });

    const canSurveyTag = await this.userHasSurveyStructure(
      organizationId,
      viewerUserId,
    );
    const pick = (kind: string) =>
      rows
        .filter((r) => r.kind === kind)
        .filter(
          (r) =>
            kind !== 'order_tag' ||
            canSurveyTag ||
            !isSurveyCompletedOrderTag(r.value),
        )
        .map((r) => ({ value: r.value, label: r.label }));

    const noteRow = rows.find((r) => r.kind === 'default_courier_note');
    const shippingRow = rows.find((r) => r.kind === 'default_shipping');
    const customerCreateSourceRow =
      rows.find((r) => r.kind === 'customer_create_source') ??
      (await this.prisma.orderFormOption.findFirst({
        where: { organizationId, kind: 'customer_create_source' },
      }));
    const customerCreateSource =
      !customerCreateSourceRow || customerCreateSourceRow.value === '__none__'
        ? DEFAULT_ORDER_SOURCE
        : customerCreateSourceRow.value;

    return {
      statuses: pick('status'),
      paymentMethods: pick('payment_method'),
      sources: pick('source'),
      districts: listDistrictOptions(),
      orderTags: pick('order_tag'),
      customerTags: pick('customer_tag'),
      cancelReasons: pick('cancel_reason'),
      holdReasons: pick('hold_reason'),
      pathaoCities: listPathaoCityOptions(),
      pathaoZones: listPathaoZoneOptions(),
      defaultCourierNote: noteRow?.label ?? '',
      defaultShipping: Number(shippingRow?.label ?? 0) || 0,
      customerCreateSource,
    };
  }

  async setCustomerCreateSource(
    organizationId: string,
    sourceValue: string,
  ): Promise<{ customerCreateSource: string }> {
    await this.ensureFormOptions(organizationId);
    const value = sourceValue.trim();
    let label = 'Not set';
    let storedValue = '__none__';
    if (value) {
      const source = await this.prisma.orderFormOption.findFirst({
        where: { organizationId, kind: 'source', value, isActive: true },
      });
      if (!source) {
        throw new BadRequestException('Select an active order source');
      }
      storedValue = source.value;
      label = source.label;
    }

    const existing = await this.prisma.orderFormOption.findFirst({
      where: { organizationId, kind: 'customer_create_source' },
    });
    if (existing) {
      await this.prisma.orderFormOption.update({
        where: { id: existing.id },
        data: { value: storedValue, label, isActive: true },
      });
    } else {
      await this.prisma.orderFormOption.create({
        data: {
          organizationId,
          kind: 'customer_create_source',
          value: storedValue,
          label,
          sortOrder: 0,
          isActive: true,
        },
      });
    }
    return { customerCreateSource: value };
  }

  private async clearCustomerCreateSourceIfMatches(
    organizationId: string,
    sourceValue: string,
  ): Promise<void> {
    await this.prisma.orderFormOption.updateMany({
      where: {
        organizationId,
        kind: 'customer_create_source',
        value: sourceValue,
      },
      data: { value: '__none__', label: 'Not set' },
    });
  }

  async listFormOptionRows(organizationId: string, kind?: string) {
    await this.ensureFormOptions(organizationId);
    return this.prisma.orderFormOption.findMany({
      where: {
        organizationId,
        ...(kind ? { kind } : {}),
      },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    });
  }

  async createFormOption(
    organizationId: string,
    input: { kind: string; value?: string; label: string; sortOrder?: number },
  ) {
    await this.ensureFormOptions(organizationId);
    const kind = input.kind.trim();
    const label = input.label.trim();
    const requested = (input.value ?? '').trim().replace(/\s+/g, '_').toLowerCase();
    const fromLabel = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const generated = fromLabel
      ? /^[a-z]/.test(fromLabel)
        ? fromLabel
        : `n_${fromLabel}`
      : 'option';
    const value = requested || generated;
    if (!kind || !value || !label) {
      throw new BadRequestException('kind and label are required');
    }
    if (kind === 'district') {
      throw new BadRequestException('Districts are the fixed Bangladesh list');
    }
    if (
      kind === 'default_courier_note' ||
      kind === 'default_shipping' ||
      kind === 'customer_create_source'
    ) {
      throw new BadRequestException(
        'Use the dedicated setting for this option',
      );
    }
    const maxSort = await this.prisma.orderFormOption.aggregate({
      where: { organizationId, kind },
      _max: { sortOrder: true },
    });
    try {
      return await this.prisma.orderFormOption.create({
        data: {
          organizationId,
          kind,
          value,
          label,
          sortOrder: input.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
          isActive: true,
        },
      });
    } catch {
      throw new BadRequestException('Option with this value already exists');
    }
  }

  /** Upsert a status into org status config + form options whitelist. */
  async ensureStatusFormOption(
    organizationId: string,
    input: { value: string; label?: string },
  ): Promise<{ value: string; label: string; created: boolean }> {
    await this.ensureFormOptions(organizationId);
    const value = input.value.trim().replace(/\s+/g, '_').toLowerCase();
    if (!value || !/^[a-z][a-z0-9_]*$/.test(value)) {
      throw new BadRequestException('Invalid status slug');
    }
    const label =
      input.label?.trim() ||
      value
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');

    const before = await this.prisma.orgOrderStatus.findUnique({
      where: { organizationId_slug: { organizationId, slug: value } },
    });

    await this.orgOrderStatuses.upsert(organizationId, {
      slug: value,
      label,
      color: before?.color ?? 'hsl(174 58% 42%)',
      group: (before?.group as 'intake') ?? 'intake',
      displayMode: (before?.displayMode as 'filter_only') ?? 'filter_only',
      parentSlug: before?.parentSlug ?? undefined,
      showInSidebar: before?.showInSidebar ?? false,
      showInNestedTabs: before?.showInNestedTabs ?? false,
      sidebarOrder: before?.sidebarOrder ?? undefined,
      isTerminal: before?.isTerminal ?? false,
      isDefault: before?.isDefault ?? false,
      allowedTransitions: before?.allowedTransitions ?? [],
      bulkActions: (() => {
        const existingBulk = before?.bulkActions as never[] | undefined;
        return existingBulk?.length
          ? existingBulk
          : ([
              'status_change',
              'print_selected',
              'print_barcode',
              'print_info',
              'export',
              'send_sms',
              'set_followup',
              'transfer',
              'submit_pathao',
              'submit_carrybee',
              'courier_cancel',
              'courier_unlink',
            ] as never[]);
      })(),
      showInGroupByStatus: before?.showInGroupByStatus ?? true,
    });

    return { value, label, created: !before };
  }

  async updateFormOption(
    organizationId: string,
    id: string,
    input: {
      label?: string;
      value?: string;
      sortOrder?: number;
      isActive?: boolean;
    },
  ) {
    const existing = await this.prisma.orderFormOption.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Option not found');
    if (existing.kind === 'district') {
      throw new BadRequestException('Districts are the fixed Bangladesh list');
    }

    const data: {
      label?: string;
      value?: string;
      sortOrder?: number;
      isActive?: boolean;
    } = {};
    if (input.label !== undefined) data.label = input.label.trim();
    if (
      input.value !== undefined &&
      existing.kind !== 'default_courier_note' &&
      existing.kind !== 'default_shipping' &&
      existing.kind !== 'customer_create_source'
    ) {
      data.value = input.value.trim().replace(/\s+/g, '_').toLowerCase();
    }
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.isActive !== undefined) data.isActive = input.isActive;

    try {
      return await this.prisma.orderFormOption.update({
        where: { id },
        data,
      });
    } catch {
      throw new BadRequestException(
        'Could not update option (duplicate value?)',
      );
    }
  }

  async deleteFormOption(organizationId: string, id: string) {
    const existing = await this.prisma.orderFormOption.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Option not found');
    if (existing.kind === 'district') {
      throw new BadRequestException('Districts are the fixed Bangladesh list');
    }
    if (
      existing.kind === 'default_courier_note' ||
      existing.kind === 'default_shipping' ||
      existing.kind === 'customer_create_source'
    ) {
      throw new BadRequestException('Cannot delete this default setting');
    }
    if (existing.kind === 'source') {
      await this.clearCustomerCreateSourceIfMatches(
        organizationId,
        existing.value,
      );
    }
    await this.prisma.orderFormOption.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Order IDs for the Follow-ups Due queue — same rules as list(`followUpDue`).
   * Open follow-ups scheduled today or earlier, linked to a non-deleted order.
   */
  /** Hold / follow-up due date: UTC date-only compared to Dhaka calendar day. */
  private followUpDueOnOrBefore(): Date {
    const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
    const d = new Date(Date.now() + BD_OFFSET_MS);
    const todayYmd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const [y, m, day] = todayYmd.split('-').map((p) => Number.parseInt(p, 10));
    return new Date(Date.UTC(y, m - 1, day));
  }

  private async resolveFollowUpDueOrderIds(
    organizationId: string,
  ): Promise<string[]> {
    const dueOnOrBefore = this.followUpDueOnOrBefore();
    // Join in SQL — avoid loading tens of thousands of follow-up IDs into JS
    // (that path OOM / bind-limit'd and 500'd status-counts on large tenants).
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT o.id
      FROM "Followup" f
      INNER JOIN "Order" o
        ON o.id = f."orderId"
       AND o."organizationId" = f."organizationId"
      WHERE f."organizationId" = ${organizationId}
        AND f."orderId" IS NOT NULL
        AND f."scheduleDate" <= ${dueOnOrBefore}
        AND f.skipped = false
        AND f."followupStatus" NOT IN ('done', 'converted')
        AND o."deletedAt" IS NULL
    `;
    return rows.map((row) => row.id);
  }

  /** Sidebar follow-ups-due badge — single COUNT, no ID materialization. */
  private async countFollowUpsDue(
    organizationId: string,
    opts: { visibleToUserId?: string; allowedStatuses?: string[] } = {},
  ): Promise<number> {
    const dueOnOrBefore = this.followUpDueOnOrBefore();
    const filters: Prisma.Sql[] = [
      Prisma.sql`f."organizationId" = ${organizationId}`,
      Prisma.sql`f."orderId" IS NOT NULL`,
      Prisma.sql`f."scheduleDate" <= ${dueOnOrBefore}`,
      Prisma.sql`f.skipped = false`,
      Prisma.sql`f."followupStatus" NOT IN ('done', 'converted')`,
      Prisma.sql`o."deletedAt" IS NULL`,
      Prisma.sql`o."organizationId" = ${organizationId}`,
    ];
    if (opts.visibleToUserId) {
      filters.push(
        Prisma.sql`(o."assignedUserId" = ${opts.visibleToUserId} OR o."logisticAssignedUserId" = ${opts.visibleToUserId})`,
      );
    }
    if (opts.allowedStatuses) {
      const slugs = opts.allowedStatuses.length
        ? opts.allowedStatuses
        : ['__none__'];
      filters.push(Prisma.sql`o.status IN (${Prisma.join(slugs)})`);
    }
    const rows = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM "Followup" f
      INNER JOIN "Order" o ON o.id = f."orderId"
      WHERE ${Prisma.join(filters, ' AND ')}
    `;
    return Number(rows[0]?.count ?? 0);
  }

  /**
   * Sidebar badge counts — always from live `Order` rows (same source as list pages).
   * Do not use `OrderDailyStat` here: bulk cancel/delete can leave that table stale and
   * the sidebar would disagree with "Orders in view".
   */
  async getNavStatusCounts(
    organizationId: string,
    opts: { visibleToUserId?: string; allowedStatuses?: string[] } = {},
  ): Promise<NavStatusCounts> {
    const cacheKey = JSON.stringify([
      organizationId,
      opts.visibleToUserId ?? '',
      opts.allowedStatuses ?? [],
    ]);
    const cached = navStatusCountCache.get(cacheKey);
    if (cached && Date.now() - cached.at < NAV_STATUS_COUNT_TTL_MS) {
      return cached.value;
    }
    const scope = opts.visibleToUserId
      ? assignedToUserWhere(opts.visibleToUserId)
      : {};
    const statusScope = opts.allowedStatuses
      ? { status: { in: opts.allowedStatuses.length ? opts.allowedStatuses : ['__none__'] } }
      : {};

    const incompleteAllowed =
      !opts.allowedStatuses || opts.allowedStatuses.includes('incomplete');
    const [grouped, courierGrouped, incompleteGrouped, followupsDue] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['status'],
        where: { organizationId, deletedAt: null, ...scope, ...statusScope },
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['courierProvider', 'courierStatusSlug'],
        where: {
          organizationId,
          deletedAt: null,
          courierProvider: { not: null },
          courierStatusSlug: { not: null },
          ...scope,
          ...statusScope,
        },
        _count: { _all: true },
      }),
      incompleteAllowed
        ? this.prisma.order.groupBy({
            by: ['incompleteReason'],
            where: {
              organizationId,
              deletedAt: null,
              status: 'incomplete',
              ...scope,
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      this.countFollowUpsDue(organizationId, opts).catch((error) => {
        this.logger.warn(
          `followupsDue count failed for org ${organizationId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        return 0;
      }),
    ]);

    const byStatus: Record<string, number> = {};
    for (const row of grouped) {
      byStatus[row.status] = row._count._all;
    }

    const byCourier: Record<string, number> = {};
    for (const row of courierGrouped) {
      if (!row.courierProvider || !row.courierStatusSlug) continue;
      byCourier[`${row.courierProvider}:${row.courierStatusSlug}`] =
        row._count._all;
    }

    const byIncompleteReason: Record<string, number> = {};
    for (const row of incompleteGrouped) {
      const reason = row.incompleteReason?.trim() || 'other';
      byIncompleteReason[reason] = (byIncompleteReason[reason] ?? 0) + row._count._all;
    }

    const value = { byStatus, byCourier, byIncompleteReason, followupsDue };
    navStatusCountCache.set(cacheKey, { at: Date.now(), value });
    return value;
  }

  /** Minimal row for per-order ACL checks (status + assignees). */
  /**
   * Statuses this user recently moved *to* from `fromStatus` (Activity history only).
   * No default chips — empty until the user has made at least one such change.
   */
  async getStatusTransitionShortcuts(
    organizationId: string,
    actorUserId: string,
    fromStatus: string,
    opts?: { limit?: number; days?: number },
  ): Promise<OrderStatusTransitionShortcutsResponse> {
    const from = fromStatus.trim().toLowerCase();
    if (!from) {
      throw new BadRequestException('fromStatus is required');
    }
    // Top-N frequent chips for quick access (product: show at most 6).
    const limit = Math.min(Math.max(opts?.limit ?? 6, 1), 6);
    const days = Math.min(Math.max(opts?.days ?? 90, 7), 365);
    const since = new Date(Date.now() - days * 86_400_000);

    const statuses = await this.orgOrderStatuses.listAll(organizationId);
    const fromConfig = statuses.find(
      (s) => s.slug.trim().toLowerCase() === from,
    );
    // Unknown from-status → nothing. Custom statuses often have empty
    // allowedTransitions; still show real history (custom → custom included).
    if (!fromConfig) {
      return { fromStatus: from, items: [] };
    }

    const labelBySlug = new Map(
      statuses.map((s) => [s.slug.trim().toLowerCase(), s.label]),
    );
    const knownSlugs = new Set(labelBySlug.keys());

    const formatLabel = (status: string) =>
      labelBySlug.get(status) ||
      status
        .split('_')
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');

    // Over-fetch then rank by personal history (any valid status this user used).
    const fetchLimit = Math.min(limit * 4, 48);
    const rows = await this.prisma.$queryRaw<
      Array<{ toStatus: string; count: number }>
    >`
      SELECT
        lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) AS "toStatus",
        COUNT(*)::int AS count
      FROM "OrderActivity" a
      WHERE a."organizationId" = ${organizationId}
        AND a."actorUserId" = ${actorUserId}
        AND a."createdAt" >= ${since}
        AND a."label" LIKE 'Status changed to %'
        AND a."description" IS NOT NULL
        AND a."description" LIKE ${'%→%'}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 1))) = ${from}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) <> ${from}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) <> ''
      GROUP BY 1
      ORDER BY COUNT(*) DESC, 1 ASC
      LIMIT ${fetchLimit}
    `;

    const countByStatus = new Map<string, number>();
    for (const row of rows) {
      const status = String(row.toStatus ?? '')
        .trim()
        .toLowerCase();
      const count = Number(row.count) || 0;
      if (!status || count < 1) continue;
      // Keep custom / any known slug the user actually moved to — do not require
      // allowedTransitions (status change itself allows any valid status).
      if (!knownSlugs.has(status)) continue;
      countByStatus.set(status, count);
    }

    // Only statuses this user has actually moved to (no default chips).
    const items: OrderStatusTransitionShortcut[] = [];
    for (const [status, count] of countByStatus) {
      if (items.length >= limit) break;
      items.push({ status, label: formatLabel(status), count });
    }

    return { fromStatus: from, items };
  }

  async findOrderAccessFacts(
    organizationId: string,
    idOrNumber: string,
  ): Promise<{
    id: string;
    status: string;
    assignedUserId: string | null;
    logisticAssignedUserId: string | null;
  } | null> {
    return this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      select: {
        id: true,
        status: true,
        assignedUserId: true,
        logisticAssignedUserId: true,
      },
    });
  }

  async findOrdersAccessFacts(organizationId: string, ids: string[]) {
    return this.prisma.order.findMany({
      where: { organizationId, id: { in: ids } },
      select: {
        id: true,
        status: true,
        assignedUserId: true,
        logisticAssignedUserId: true,
      },
    });
  }

  /**
   * Schedule a callback: order → On Hold with follow-up date.
   * Hold workflow promotes to Hold Followup on the due date, and reverts to
   * Hold at Dhaka EOD if still unresolved. Due today/past → Hold Followup now.
   */
  async bulkSetFollowUp(
    organizationId: string,
    orderIds: string[],
    followUpDate: string,
    actor: ActorLabel,
    statusReason?: string,
  ): Promise<{ successCount: number; failedCount: number; message: string }> {
    const ids = [...new Set(orderIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) {
      throw new BadRequestException('orderIds required');
    }
    const { noteLine } = this.parseFollowUpDateOrThrow(followUpDate);
    const holdReason = await this.resolveStatusReason(
      organizationId,
      'hold',
      statusReason,
      true,
    );
    const dueYmd = followUpDate.trim().slice(0, 10);
    const todayYmd = dhakaYmd();
    const dueNow = dueYmd <= todayYmd;

    let successCount = 0;
    const errors: string[] = [];
    for (const orderId of ids) {
      const order = await this.prisma.order.findFirst({
        where: { id: orderId, organizationId, deletedAt: null },
        select: { id: true, status: true, notes: true },
      });
      if (!order) continue;

      try {
        if (order.status === 'hold') {
          await this.upsertOrderFollowUpSchedule(
            organizationId,
            { id: order.id },
            dueYmd,
            actor,
          );
          const notes = order.notes?.includes(noteLine)
            ? order.notes
            : order.notes
              ? `${order.notes}\n${noteLine}`
              : noteLine;
          await this.prisma.order.update({
            where: { id: order.id },
            data: {
              notes,
              skipFollowup: false,
              statusReason: holdReason?.value ?? null,
              statusReasonLabel: holdReason?.label ?? null,
              activities: {
                create: {
                  organizationId,
                  type: 'note',
                  label: 'Follow-up scheduled',
                  description: holdReason
                    ? `${noteLine} · ${holdReason.label}`
                    : noteLine,
                  actorUserId: actor.userId ?? null,
                  actorName: actor.name ?? null,
                },
              },
            },
          });
        } else {
          await this.updateStatus(organizationId, order.id, 'hold', actor, {
            followUpDate: dueYmd,
            statusReason: holdReason?.value,
            requireStatusReason: true,
          });
        }

        if (dueNow) {
          const current = await this.prisma.order.findFirst({
            where: { id: order.id, organizationId, deletedAt: null },
            select: { status: true },
          });
          if (current?.status === 'hold') {
            await this.updateStatus(
              organizationId,
              order.id,
              'hold_followup',
              actor,
            );
          }
        }

        successCount += 1;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Follow-up failed';
        if (errors.length < 5) errors.push(msg);
      }
    }

    if (successCount > 0) {
      this.orderRealtime.publish(organizationId, { reason: 'status' });
    }

    const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
    return {
      successCount,
      failedCount: ids.length - successCount,
      message: dueNow
        ? `Set follow-up for ${successCount} order(s) (due today → Hold Followup).${detail}`
        : `Moved ${successCount} order(s) to On Hold with scheduled follow-up.${detail}`,
    };
  }

  private assertHoldRequiresFollowUpDate(
    status: string,
    followUpDate?: string,
  ): void {
    if (status.trim().toLowerCase() !== 'hold') return;
    if (!followUpDate?.trim()) {
      throw new BadRequestException(
        'followUpDate is required when status is Hold',
      );
    }
  }

  private async resolveStatusReason(
    organizationId: string,
    status: string,
    raw: string | undefined,
    required: boolean,
  ): Promise<{ value: string; label: string } | null> {
    const kind = statusReasonKind(status);
    if (!kind) return null;
    const value = raw?.trim().toLowerCase() ?? '';
    if (!value) {
      if (!required) return null;
      throw new BadRequestException(
        kind === 'hold_reason'
          ? 'Select a hold reason'
          : 'Select a cancel reason',
      );
    }
    await this.ensureFormOptions(organizationId);
    const row = await this.prisma.orderFormOption.findFirst({
      where: { organizationId, kind, value, isActive: true },
      select: { value: true, label: true },
    });
    if (!row) {
      throw new BadRequestException(
        kind === 'hold_reason'
          ? 'Select a valid hold reason'
          : 'Select a valid cancel reason',
      );
    }
    return row;
  }

  private parseFollowUpDateOrThrow(followUpDate: string): {
    scheduleDate: Date;
    noteLine: string;
  } {
    const raw = followUpDate.trim();
    const parsed = new Date(raw);
    if (!raw || Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Valid followUpDate required (YYYY-MM-DD)');
    }
    return {
      scheduleDate: new Date(
        Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
      ),
      noteLine: `Follow-up due: ${raw.slice(0, 10)}`,
    };
  }

  private async upsertOrderFollowUpSchedule(
    organizationId: string,
    order: { id: string },
    followUpDate: string,
    actor: ActorLabel,
  ): Promise<void> {
    const { scheduleDate, noteLine } =
      this.parseFollowUpDateOrThrow(followUpDate);
    const fullOrder = await this.prisma.order.findFirst({
      where: { organizationId, id: order.id },
      include: { lineItems: true },
    });
    if (!fullOrder) return;
    const existingFu = await this.prisma.followup.findFirst({
      where: { organizationId, orderId: fullOrder.id },
    });
    if (existingFu) {
      // Re-open if previously closed (re-hold after confirm/cancel is valid ops).
      await this.prisma.followup.update({
        where: { id: existingFu.id },
        data: {
          scheduleDate,
          skipped: false,
          followupStatus: 'pending',
          followupNotes: noteLine,
        },
      });
      if (fullOrder.customerId) {
        await this.prisma.customer.updateMany({
          where: { id: fullOrder.customerId, organizationId },
          data: { hasFollowUp: true, followUpDue: scheduleDate },
        });
      }
      return;
    }
    await this.followups.createFromOrder(
      organizationId,
      {
        orderId: fullOrder.id,
        orderNumber: fullOrder.orderNumber,
        customerName: fullOrder.customerName,
        phone: fullOrder.customerPhone,
        address: fullOrder.shippingAddress,
        district: fullOrder.district ?? undefined,
        area: fullOrder.shippingArea,
        source: fullOrder.source,
        assignedAgentName: fullOrder.assignedAgentName ?? undefined,
        customerNotes: fullOrder.customerNote ?? undefined,
        lineItems: fullOrder.lineItems.map((l) => ({
          productName: l.productName,
          quantity: l.quantity,
        })),
        skipFollowup: false,
        customerId: fullOrder.customerId ?? undefined,
      },
      actor,
    );
    await this.prisma.followup.updateMany({
      where: { organizationId, orderId: fullOrder.id },
      data: { scheduleDate, followupNotes: noteLine },
    });
  }

  async bulkAction(
    organizationId: string,
    payload: {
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
    },
    actor: ActorLabel,
  ): Promise<{ successCount: number; failedCount: number; message: string }> {
    const ids = [
      ...new Set(payload.orderIds.map((id) => id.trim()).filter(Boolean)),
    ];
    if (ids.length === 0) {
      throw new BadRequestException('orderIds required');
    }

    if (payload.action === 'status_change') {
      const status = payload.status?.trim();
      if (!status)
        throw new BadRequestException('status required for status_change');
      const warehouseOverride =
        payload.fulfillmentWarehouseId?.trim() || undefined;
      if (warehouseOverride) {
        await this.assertActiveWarehouse(organizationId, warehouseOverride);
      }
      this.assertHoldRequiresFollowUpDate(status, payload.followUpDate);
      const bulkStatusReason = await this.resolveStatusReason(
        organizationId,
        status,
        payload.statusReason,
        true,
      );
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      for (const orderId of ids) {
        try {
          await this.updateStatus(organizationId, orderId, status, actor, {
            fulfillmentWarehouseId: warehouseOverride,
            followUpDate: payload.followUpDate,
            statusReason: bulkStatusReason?.value,
            requireStatusReason: true,
          });
          successCount += 1;
        } catch (e) {
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Status update failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      clearNavStatusCountCache(organizationId);
      return {
        successCount,
        failedCount,
        message: `Updated status for ${successCount}/${ids.length} order(s).${detail}`,
      };
    }

    if (payload.action === 'transfer_employee') {
      const teamIds = this.normalizeTeamIds(payload.routingTeamIds);
      const multiIds = [
        ...new Set(
          (payload.employeeUserIds ?? [])
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      ];
      if (
        payload.employeeUserId?.trim() &&
        !multiIds.includes(payload.employeeUserId.trim())
      ) {
        multiIds.push(payload.employeeUserId.trim());
      }

      const mode = payload.assignmentMode
        ? this.normalizeRoutingMode(payload.assignmentMode)
        : multiIds.length > 0
          ? 'specific_member'
          : teamIds.length > 0
            ? 'auto_split'
            : null;

      // Legacy: single name/id → assign every order to that person.
      if (
        !mode &&
        (payload.employeeName?.trim() || payload.employeeUserId?.trim())
      ) {
        const name = payload.employeeName?.trim() || null;
        const userId = payload.employeeUserId?.trim() || null;
        let successCount = 0;
        for (const orderId of ids) {
          const existing = await this.prisma.order.findFirst({
            where: { id: orderId, organizationId, deletedAt: null },
            select: {
              id: true,
              assignedAgentName: true,
              assignedUserId: true,
            },
          });
          if (!existing) continue;
          const sameUser =
            userId && existing.assignedUserId === userId
              ? true
              : !userId &&
                (existing.assignedAgentName ?? '') === (name ?? '');
          if (sameUser) {
            successCount += 1;
            continue;
          }
          const prev =
            existing.assignedAgentName?.trim() ||
            (existing.assignedUserId ? 'previous agent' : 'Unassigned');
          const next = name?.trim() || 'Unassigned';
          await this.prisma.order.update({
            where: { id: existing.id },
            data: {
              assignedAgentName: name,
              assignedUserId: userId,
              activities: {
                create: {
                  organizationId,
                  type: 'assigned',
                  label: 'Assignee updated',
                  description: `${prev} → ${next}`,
                  actorUserId: actor.userId ?? null,
                  actorName: actor.name ?? null,
                },
              },
            },
          });
          successCount += 1;
        }
        this.orderRealtime.publish(organizationId, { reason: 'updated' });
        return {
          successCount,
          failedCount: ids.length - successCount,
          message: `Assigned ${successCount} order(s)`,
        };
      }

      let pool: Array<{ id: string; name: string; teamId: string | null }> = [];
      if (mode === 'auto_split') {
        if (teamIds.length === 0) {
          throw new BadRequestException(
            'Select at least one team for auto split',
          );
        }
        pool = await this.resolveTeamMemberPool(organizationId, teamIds);
        if (pool.length === 0) {
          throw new BadRequestException(
            'No active members in the selected team(s)',
          );
        }
      } else if (mode === 'specific_member') {
        if (multiIds.length === 0) {
          throw new BadRequestException('Select at least one member');
        }
        const users = await this.prisma.user.findMany({
          where: {
            organizationId,
            id: { in: multiIds },
            status: 'active',
          },
          select: { id: true, name: true, teamId: true },
        });
        const byId = new Map(users.map((u) => [u.id, u]));
        pool = multiIds
          .map((id) => byId.get(id))
          .filter(
            (u): u is { id: string; name: string; teamId: string | null } =>
              Boolean(u),
          );
        if (pool.length === 0) {
          throw new BadRequestException('No active members selected');
        }
      } else {
        throw new BadRequestException(
          'Select teams (auto split) or members to transfer',
        );
      }

      const loadMemo = new Map<string, number>();
      let successCount = 0;
      for (const orderId of ids) {
        const existing = await this.prisma.order.findFirst({
          where: { id: orderId, organizationId, deletedAt: null },
          select: {
            id: true,
            assignedAgentName: true,
            assignedUserId: true,
          },
        });
        if (!existing) continue;

        const pick =
          pool.length === 1
            ? { userId: pool[0]!.id, userName: pool[0]!.name }
            : await this.resolveLeastLoadUser(
                organizationId,
                'order',
                pool,
                loadMemo,
              );
        if (!pick) continue;

        loadMemo.set(pick.userId, (loadMemo.get(pick.userId) ?? 0) + 1);

        if (existing.assignedUserId === pick.userId) {
          successCount += 1;
          continue;
        }

        const prev =
          existing.assignedAgentName?.trim() ||
          (existing.assignedUserId ? 'previous agent' : 'Unassigned');
        await this.prisma.order.update({
          where: { id: existing.id },
          data: {
            assignedAgentName: pick.userName,
            assignedUserId: pick.userId,
            activities: {
              create: {
                organizationId,
                type: 'assigned',
                label: 'Assignee updated',
                description: `${prev} → ${pick.userName}`,
                actorUserId: actor.userId ?? null,
                actorName: actor.name ?? null,
              },
            },
          },
        });
        successCount += 1;
      }

      this.orderRealtime.publish(organizationId, { reason: 'updated' });

      const splitHint =
        pool.length > 1
          ? ` · split across ${pool.length} member(s)`
          : ` · ${pool[0]?.name ?? 'member'}`;
      return {
        successCount,
        failedCount: ids.length - successCount,
        message: `Assigned ${successCount} order(s)${splitHint}`,
      };
    }

    if (payload.action === 'courier_submit') {
      const courier = (payload.courier ?? '').trim().toLowerCase();
      if (courier !== 'pathao' && courier !== 'carrybee') {
        throw new BadRequestException(
          'Bulk courier submit supports pathao or carrybee only',
        );
      }
      const warehouseId =
        payload.fulfillmentWarehouseId?.trim() ||
        (await this.inventory.ensureDefaultWarehouseId(organizationId));
      await this.assertActiveWarehouse(organizationId, warehouseId);
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      const loadMemo = new Map<string, number>();
      for (const orderId of ids) {
        try {
          const existing = await this.prisma.order.findFirst({
            where: { id: orderId, organizationId, deletedAt: null },
            select: {
              id: true,
              fulfillmentWarehouseId: true,
              stockDeductedAt: true,
            },
          });
          if (!existing) {
            throw new NotFoundException('Order not found');
          }
          if (
            !existing.stockDeductedAt &&
            existing.fulfillmentWarehouseId !== warehouseId
          ) {
            await this.prisma.order.update({
              where: { id: existing.id },
              data: { fulfillmentWarehouseId: warehouseId },
            });
          } else if (
            existing.stockDeductedAt &&
            existing.fulfillmentWarehouseId &&
            existing.fulfillmentWarehouseId !== warehouseId
          ) {
            throw new BadRequestException(
              'Cannot change fulfillment warehouse after stock was deducted',
            );
          } else if (
            !existing.fulfillmentWarehouseId &&
            !existing.stockDeductedAt
          ) {
            await this.prisma.order.update({
              where: { id: existing.id },
              data: { fulfillmentWarehouseId: warehouseId },
            });
          }
          const hasRoutingOverride = Boolean(
            payload.assignmentMode ||
              (payload.routingTeamIds && payload.routingTeamIds.length > 0) ||
              payload.routingUserId?.trim(),
          );
          const courierOverride = hasRoutingOverride
            ? {
                mode: payload.assignmentMode,
                teamIds:
                  payload.routingTeamIds && payload.routingTeamIds.length > 0
                    ? payload.routingTeamIds
                    : undefined,
                assigneeUserId: payload.routingUserId,
              }
            : undefined;
          if (courier === 'pathao') {
            await this.bookWithPathao(
              organizationId,
              orderId,
              actor,
              courierOverride,
              loadMemo,
            );
          } else {
            await this.bookWithCarrybee(
              organizationId,
              orderId,
              actor,
              courierOverride,
              loadMemo,
            );
          }
          successCount += 1;
        } catch (e) {
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Book failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      return {
        successCount,
        failedCount,
        message: `Booked ${successCount}/${ids.length} via ${courier}.${detail}`,
      };
    }

    if (payload.action === 'update_courier_status') {
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      for (const orderId of ids) {
        const existing = await this.prisma.order.findFirst({
          where: { id: orderId, organizationId, deletedAt: null },
          select: {
            id: true,
            courierProvider: true,
            courierConsignmentId: true,
          },
        });
        if (!existing?.courierConsignmentId || !existing.courierProvider) {
          failedCount += 1;
          if (errors.length < 5) errors.push('No courier booking to sync');
          continue;
        }
        try {
          const provider = existing.courierProvider.toLowerCase();
          if (provider === 'pathao') {
            await this.syncPathaoStatus(organizationId, existing.id);
          } else if (provider === 'carrybee') {
            await this.syncCarrybeeStatus(organizationId, existing.id);
          } else {
            failedCount += 1;
            if (errors.length < 5) {
              errors.push(`Unsupported courier: ${existing.courierProvider}`);
            }
            continue;
          }
          successCount += 1;
        } catch (e) {
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Sync failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      return {
        successCount,
        failedCount,
        message: `Synced courier status for ${successCount}/${ids.length} order(s).${detail}`,
      };
    }

    if (payload.action === 'courier_cancel') {
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      for (const orderId of ids) {
        try {
          await this.cancelCourierShipment(organizationId, orderId, actor);
          successCount += 1;
        } catch (e) {
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Courier cancel failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      return {
        successCount,
        failedCount,
        message: `Cancelled courier on ${successCount}/${ids.length} order(s).${detail}`,
      };
    }

    if (payload.action === 'courier_unlink') {
      let successCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      for (const orderId of ids) {
        try {
          await this.unlinkCourierShipment(organizationId, orderId, actor, {
            confirmRemoteCancelled: Boolean(payload.confirmRemoteCancelled),
          });
          successCount += 1;
        } catch (e) {
          const existing = await this.prisma.order.findFirst({
            where: { id: orderId, organizationId, deletedAt: null },
            select: {
              courierProvider: true,
              courierConsignmentId: true,
              courierTrackingCode: true,
            },
          });
          const hadLink = Boolean(
            existing?.courierProvider ||
              existing?.courierConsignmentId ||
              existing?.courierTrackingCode,
          );
          if (!existing || !hadLink) {
            skippedCount += 1;
            continue;
          }
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Unlink failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      return {
        successCount,
        failedCount,
        message: `Unlinked courier on ${successCount} order(s)${skippedCount ? `, skipped ${skippedCount}` : ''}${failedCount ? `, failed ${failedCount}` : ''}.${detail}`,
      };
    }

    if (payload.action === 'delete') {
      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      for (const orderId of ids) {
        try {
          await this.softDelete(organizationId, orderId, actor);
          successCount += 1;
        } catch (e) {
          failedCount += 1;
          const msg = e instanceof Error ? e.message : 'Delete failed';
          if (errors.length < 5) errors.push(msg);
        }
      }
      const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
      clearNavStatusCountCache(organizationId);
      return {
        successCount,
        failedCount,
        message: `Moved ${successCount}/${ids.length} order(s) to the recycle bin.${detail}`,
      };
    }

    throw new BadRequestException(
      `Bulk action "${payload.action}" is not implemented yet`,
    );
  }

  async list(
    organizationId: string,
    query: OrderListFilterQuery & {
      page?: number;
      pageSize?: number;
      part?: 'rows' | 'summary';
    },
  ): Promise<OrderListResponse> {
    const where = await this.buildListWhere(organizationId, query);
    return this.listPage(organizationId, query, where);
  }

  /** Incomplete itself, plus statuses the org parked under Incomplete. */
  private async statusesHiddenFromAllOrders(organizationId: string): Promise<string[]> {
    const settings = await readIncompleteSettings(this.prisma, organizationId);
    return [
      ...new Set([INCOMPLETE_ORDER_STATUS, ...settings.underIncompleteSlugs]),
    ];
  }

  /** Shared by the list and its summaries so the numbers always match the rows. */
  private async buildListWhere(
    organizationId: string,
    query: OrderListFilterQuery,
  ): Promise<Record<string, unknown>> {
    const where: Record<string, unknown> = { organizationId, deletedAt: null };
    const andFilters: Record<string, unknown>[] = [];

    // Incomplete, plus any status the org marked as under Incomplete, stays out of All Orders.
    const hiddenFromAll = await this.statusesHiddenFromAllOrders(organizationId);
    if (query.status) {
      if (query.excludeStatus) {
        andFilters.push({
          status: { notIn: [...new Set([query.status, ...hiddenFromAll])] },
        });
      } else {
        where.status = query.status;
      }
    } else if (query.allowedStatusSlugs?.length) {
      const allowed = query.allowedStatusSlugs.filter(
        (s) => !hiddenFromAll.includes(s),
      );
      where.status = { in: allowed.length ? allowed : ['__none__'] };
    } else if (
      query.allowedStatusSlugs &&
      query.allowedStatusSlugs.length === 0
    ) {
      // Restricted role with empty allow-list → no rows
      where.status = { in: ['__none__'] };
    } else {
      where.status = { notIn: hiddenFromAll };
    }
    if (
      query.status === INCOMPLETE_ORDER_STATUS &&
      !query.excludeStatus &&
      query.incompleteReason?.trim()
    ) {
      where.incompleteReason = query.incompleteReason.trim();
    }
    if (query.source) {
      if (query.excludeSource) {
        andFilters.push({ source: { not: query.source } });
      } else {
        where.source = query.source;
      }
    }
    const websiteStoreIds = parseIdList(query.websiteStoreIds);
    if (websiteStoreIds.length) where.websiteStoreId = { in: websiteStoreIds };
    const utmColumn = utmFilterColumn(query.utmProperty);
    const utmValue = query.utmValue?.trim();
    if (utmColumn && utmValue) {
      where[utmColumn] = { equals: utmValue, mode: 'insensitive' };
    }
    if (query.recoveredFromIncomplete) {
      andFilters.push(RECOVERED_FROM_INCOMPLETE_WHERE);
    }
    if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
    if (query.district?.trim()) {
      const d = query.district.trim();
      const districtMatch = {
        OR: addressFieldMatches(
          ['district', 'shippingArea', 'shippingAddress'],
          needlesForDistrict(d),
        ),
      };
      if (query.excludeDistrict) {
        andFilters.push({ NOT: districtMatch });
      } else {
        andFilters.push(districtMatch);
      }
    }
    if (query.employee?.trim() === UNASSIGNED_EMPLOYEE_FILTER) {
      andFilters.push({
        OR: [{ assignedAgentName: null }, { assignedAgentName: '' }],
      });
    } else if (query.employee?.trim()) {
      where.assignedAgentName = query.employee.trim();
    }
    if (query.courierStatusSlug)
      where.courierStatusSlug = query.courierStatusSlug;
    if (query.courier === 'unbooked') {
      where.courierProvider = null;
    } else if (query.courier === 'pathao' || query.courier === 'carrybee') {
      if (query.excludeCourier) {
        andFilters.push({
          OR: [
            { courierProvider: { not: query.courier } },
            { courierProvider: null },
          ],
        });
      } else {
        where.courierProvider = query.courier;
      }
    } else if (query.courier?.trim()) {
      if (query.excludeCourier) {
        andFilters.push({
          OR: [
            { courierProvider: { not: query.courier.trim() } },
            { courierProvider: null },
          ],
        });
      } else {
        where.courierProvider = query.courier.trim();
      }
    }

    if (query.productId?.trim()) {
      andFilters.push({
        lineItems: { some: { productId: query.productId.trim() } },
      });
    } else if (query.product?.trim()) {
      andFilters.push({
        lineItems: {
          some: {
            productName: {
              contains: query.product.trim(),
              mode: 'insensitive',
            },
          },
        },
      });
    }

    if (query.amountMin != null || query.amountMax != null) {
      const amount: Record<string, number> = {};
      if (query.amountMin != null) amount.gte = query.amountMin;
      if (query.amountMax != null) amount.lte = query.amountMax;
      where.amount = amount;
    }

    if (query.pathaoCity?.trim()) {
      andFilters.push({
        OR: addressFieldMatches(
          ['pathaoCity', 'district', 'shippingAddress', 'shippingArea'],
          needlesForCity(query.pathaoCity.trim()),
        ),
      });
    }
    if (query.pathaoZone?.trim()) {
      andFilters.push({
        OR: addressFieldMatches(
          ['pathaoZone', 'pathaoArea', 'shippingAddress', 'shippingArea'],
          needlesForZone(query.pathaoZone.trim()),
        ),
      });
    }

    if (query.noteStatus === 'has_note') {
      andFilters.push({
        notes: { not: null },
        NOT: { notes: '' },
      });
    } else if (query.noteStatus === 'no_note') {
      andFilters.push({
        OR: [{ notes: null }, { notes: '' }],
      });
    }

    const createdWindows = dailyWindowsFor(
      query.dateRange,
      query.dateFrom,
      query.dateTo,
      query.createdTimeFrom,
      query.createdTimeTo,
    );
    const createdAtFilter = createdWindows
      ? createdWindows[0]
      : resolveCreatedAtFilter(
          query.dateRange,
          query.dateFrom,
          query.dateTo,
          query.tz,
          query.createdTimeFrom,
          query.createdTimeTo,
        );
    if (createdWindows) {
      andFilters.push({ OR: createdWindows.map((window) => ({ createdAt: window })) });
    } else if (createdAtFilter) {
      where.createdAt = createdAtFilter;
    }

    const courierWindows = dailyWindowsFor(
      query.courierDateRange,
      query.courierDateFrom,
      query.courierDateTo,
      query.courierTimeFrom,
      query.courierTimeTo,
    );
    if (courierWindows) {
      andFilters.push({ OR: courierWindows.map((window) => ({ courierBookedAt: window })) });
    } else {
      const courierBookedFilter = resolveCreatedAtFilter(
        query.courierDateRange,
        query.courierDateFrom,
        query.courierDateTo,
        query.tz,
      );
      if (courierBookedFilter) where.courierBookedAt = courierBookedFilter;
    }

    if (query.followUpDue === true) {
      const dueOrderIds = await this.resolveFollowUpDueOrderIds(organizationId);
      where.id = { in: dueOrderIds.length > 0 ? dueOrderIds : ['__none__'] };
    }

    if (query.repeatCustomer === true || query.repeatCustomer === false) {
      const start = createdAtFilter?.gte;
      if (start) {
        const prior = await this.prisma.order.findMany({
          where: {
            organizationId,
            deletedAt: null,
            status: { not: INCOMPLETE_ORDER_STATUS },
            createdAt: { lt: start },
          },
          distinct: ['customerPhone'],
          select: { customerPhone: true },
        });
        const phones = prior
          .map((row) => row.customerPhone.trim())
          .filter(Boolean);
        if (query.repeatCustomer === true) {
          andFilters.push({
            customerPhone: { in: phones.length ? phones : ['__none__'] },
          });
        } else {
          andFilters.push({
            AND: [
              { customerPhone: { not: '' } },
              ...(phones.length
                ? [{ customerPhone: { notIn: phones } }]
                : []),
            ],
          });
        }
      }
    }

    if (query.courierSubmitFailed === true) {
      andFilters.push(courierSubmitFailedWhere());
    } else if (query.courierSubmitFailed === false) {
      andFilters.push({ NOT: courierSubmitFailedWhere() });
    }

    if (query.outcome) {
      const statuses = await this.prisma.orgOrderStatus.findMany({
        where: { organizationId },
        select: { slug: true, isTerminal: true },
      });
      const slugs = statuses
        .filter((status) => {
          const bucket = outcomeBucket(status.slug);
          if (query.outcome === 'returned') return bucket === 'returned';
          if (query.outcome === 'cancelled') return bucket === 'cancelled';
          return isSuccessStatus(status.slug, status.isTerminal);
        })
        .map((status) => status.slug);
      andFilters.push({
        status: { in: slugs.length ? slugs : ['__none__'] },
      });
    }

    const staleHours = Number(query.staleHours ?? 0);
    if (staleHours > 0) {
      where.updatedAt = {
        lte: new Date(Date.now() - staleHours * 60 * 60 * 1000),
      };
      if (!query.status) {
        const terminals = await this.prisma.orgOrderStatus.findMany({
          where: { organizationId, isTerminal: true },
          select: { slug: true },
        });
        andFilters.push({
          status: {
            notIn: [
              INCOMPLETE_ORDER_STATUS,
              ...terminals.map((row) => row.slug),
            ],
          },
        });
      }
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      andFilters.push({
        OR: [
          { orderNumber: { contains: q, mode: 'insensitive' } },
          { customerName: { contains: q, mode: 'insensitive' } },
          { customerPhone: { contains: q } },
        ],
      });
    }

    if (query.visibleToUserId) {
      andFilters.push(assignedToUserWhere(query.visibleToUserId));
    }

    if (andFilters.length > 0) {
      where.AND = andFilters;
    }
    return where;
  }

  private async listPage(
    organizationId: string,
    query: OrderListFilterQuery & {
      page?: number;
      pageSize?: number;
      part?: 'rows' | 'summary';
    },
    where: Record<string, unknown>,
  ): Promise<OrderListResponse> {
    const page = query.page ?? 1;
    const pageSize = clampPageSize(query.pageSize, 20);
    // Incomplete queue: newest activity (updatedAt) first so a lead that page-visits
    // again rises to the top. Pending/confirm and other queues keep createdAt.
    const incompleteQueue =
      query.status === INCOMPLETE_ORDER_STATUS && !query.excludeStatus;
    const orderBy = resolveOrderListSort(query.sortBy, query.sortDir, {
      incompleteQueue,
    });
    const part = query.part;

    if (part === 'summary') {
      const [total, moneyAgg, purchaseAmount] = await Promise.all([
        this.prisma.order.count({ where }),
        this.prisma.order.aggregate({
          where,
          _sum: {
            amount: true,
            subtotal: true,
            deliveryCharge: true,
            discount: true,
            paidAmount: true,
            courierChargedToMe: true,
          },
        }),
        this.sumPurchaseAmountForOrders(organizationId, where),
      ]);
      return {
        items: [],
        page,
        pageSize,
        total,
        summary: {
          count: total,
          totalAmount: moneyAgg._sum.amount ?? 0,
          productTotal: moneyAgg._sum.subtotal ?? 0,
          shippingCollected: moneyAgg._sum.deliveryCharge ?? 0,
          discountTotal: moneyAgg._sum.discount ?? 0,
          paidTotal: moneyAgg._sum.paidAmount ?? 0,
          courierChargeTotal: moneyAgg._sum.courierChargedToMe ?? 0,
          purchaseAmount,
        },
      };
    }

    const rowsOnly = part === 'rows';
    const [total, rows, moneyAgg, purchaseAmount] = await Promise.all([
      rowsOnly
        ? Promise.resolve(0)
        : this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          lineItems: { orderBy: { createdAt: 'asc' } },
          fulfillmentWarehouse: { select: { id: true, name: true } },
        },
      }),
      rowsOnly
        ? Promise.resolve({
            _sum: {
              amount: 0,
              subtotal: 0,
              deliveryCharge: 0,
              discount: 0,
              paidAmount: 0,
              courierChargedToMe: 0,
            },
          })
        : this.prisma.order.aggregate({
            where,
            _sum: {
              amount: true,
              subtotal: true,
              deliveryCharge: true,
              discount: true,
              paidAmount: true,
              courierChargedToMe: true,
            },
          }),
      rowsOnly
        ? Promise.resolve(0)
        : this.sumPurchaseAmountForOrders(organizationId, where),
    ]);

    const productIds = [
      ...new Set(
        rows
          .flatMap((r) => r.lineItems.map((l) => l.productId))
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const productImages =
      productIds.length > 0
        ? await this.prisma.product.findMany({
            where: { organizationId, id: { in: productIds } },
            select: { id: true, imageUrl: true },
          })
        : [];
    const imageByProductId = new Map(
      productImages.map((p) => [p.id, p.imageUrl ?? undefined]),
    );

    const phones = [
      ...new Set(
        rows.map((r) => r.customerPhone).filter((p) => Boolean(p?.trim())),
      ),
    ];
    const needsOrderHints = rows.some(
      (r) =>
        r.status === INCOMPLETE_ORDER_STATUS ||
        Boolean((r as { incompleteAt?: Date | null }).incompleteAt),
    );
    const incompleteSettings = needsOrderHints
      ? await readIncompleteSettings(this.prisma, organizationId)
      : null;
    const [courierByPhone, shopByPhone, orderHintsByPhone] = await Promise.all([
      this.courierPhoneHistory.loadCachedStatsByPhones(organizationId, phones),
      this.loadShopCourierByPhones(organizationId, phones),
      needsOrderHints && incompleteSettings
        ? this.loadCustomerOrderHintsByPhones(
            organizationId,
            phones,
            incompleteSettings.excludeStatusSlugs,
          )
        : Promise.resolve(
            new Map<
              string,
              { lastOrderedAt?: string; notConversionStatus?: string }
            >(),
          ),
    ]);
    // Cache-only on list — no background BD Courier warm (protects API quota).
    const notConversionSlugs = new Set(
      (incompleteSettings?.excludeStatusSlugs ?? []).map((s) =>
        s.trim().toLowerCase(),
      ),
    );

    const orderIds = rows.map((r) => r.id);
    const [followups, followUpActivities] = await Promise.all([
      orderIds.length
        ? this.prisma.followup.findMany({
            where: { organizationId, orderId: { in: orderIds } },
            select: { orderId: true, scheduleDate: true },
          })
        : Promise.resolve([]),
      orderIds.length
        ? this.prisma.orderActivity.findMany({
            where: {
              organizationId,
              orderId: { in: orderIds },
              label: 'Follow-up scheduled',
            },
            orderBy: { createdAt: 'desc' },
            select: { orderId: true, createdAt: true },
          })
        : Promise.resolve([]),
    ]);

    const followUpDueByOrderId = new Map<string, string>();
    for (const fu of followups) {
      if (!fu.orderId || !fu.scheduleDate) continue;
      followUpDueByOrderId.set(fu.orderId, fu.scheduleDate.toISOString());
    }

    const followUpSetByOrderId = new Map<string, string>();
    for (const act of followUpActivities) {
      if (followUpSetByOrderId.has(act.orderId)) continue;
      followUpSetByOrderId.set(act.orderId, act.createdAt.toISOString());
    }

    const listUserIds: Array<string | null | undefined> = [];
    const listTeamIds: Array<string | null | undefined> = [];
    for (const row of rows) {
      listUserIds.push(
        (row as { assignedUserId?: string | null }).assignedUserId,
        (row as { logisticAssignedUserId?: string | null })
          .logisticAssignedUserId,
        (row as { orderCreditUserId?: string | null }).orderCreditUserId,
      );
      const credits = this.readIncentiveEventCredits(
        (row as { incentiveEventCredits?: unknown }).incentiveEventCredits,
      );
      for (const credit of credits ?? []) {
        listUserIds.push(credit.userId);
        listTeamIds.push(credit.teamId);
      }
      const touches = (row as { employeeTouches?: unknown }).employeeTouches;
      if (Array.isArray(touches)) {
        for (const touch of touches as OrderEmployeeTouch[]) {
          listUserIds.push(touch.userId);
          listTeamIds.push(touch.teamId);
        }
      }
    }
    const [teamByUserId, teamNameById] = await Promise.all([
      this.resolveUserTeamMap(organizationId, listUserIds),
      this.resolveTeamNameById(organizationId, listTeamIds),
    ]);

    const items: OrderListItem[] = rows.map((row) => {
      const hint = orderHintsByPhone.get(row.customerPhone);
      const statusSlug = row.status.trim().toLowerCase();
      const incompleteAt = (row as { incompleteAt?: Date | null }).incompleteAt;
      const isNotConversion =
        Boolean(incompleteAt) && notConversionSlugs.has(statusSlug);
      return this.toListItem(
        row,
        imageByProductId,
        courierByPhone.get(row.customerPhone),
        {
          followUpDueAt: followUpDueByOrderId.get(row.id),
          followUpSetAt: followUpSetByOrderId.get(row.id),
        },
        shopByPhone.get(row.customerPhone),
        teamByUserId,
        teamNameById,
        {
          lastOrderedAt: hint?.lastOrderedAt,
          notConversionStatus: isNotConversion
            ? statusSlug
            : hint?.notConversionStatus,
          isNotConversion: isNotConversion || undefined,
        },
      );
    });
    const totalAmount = moneyAgg._sum.amount ?? 0;

    return {
      items,
      page,
      pageSize,
      total,
      summary: {
        count: total,
        totalAmount,
        productTotal: moneyAgg._sum.subtotal ?? 0,
        shippingCollected: moneyAgg._sum.deliveryCharge ?? 0,
        discountTotal: moneyAgg._sum.discount ?? 0,
        paidTotal: moneyAgg._sum.paidAmount ?? 0,
        courierChargeTotal: moneyAgg._sum.courierChargedToMe ?? 0,
        purchaseAmount,
      },
    };
  }

  /**
   * Estimated COGS for filtered orders: line qty × variant.costPrice.
   * Uses current catalog cost (last purchase/production approve), not historical lot cost.
   */
  private async sumPurchaseAmountForOrders(
    organizationId: string,
    orderWhere: Record<string, unknown>,
  ): Promise<number> {
    const lines = await this.prisma.orderItem.findMany({
      where: {
        organizationId,
        order: orderWhere as Prisma.OrderWhereInput,
        variantId: { not: null },
      },
      select: { quantity: true, variantId: true },
    });
    if (lines.length === 0) return 0;

    const variantIds = [
      ...new Set(
        lines
          .map((l) => l.variantId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (variantIds.length === 0) return 0;

    const variants = await this.prisma.productVariant.findMany({
      where: { organizationId, id: { in: variantIds } },
      select: { id: true, costPrice: true },
    });
    const costByVariant = new Map(
      variants.map((v) => [
        v.id,
        v.costPrice == null ? 0 : Number(v.costPrice),
      ]),
    );

    let sum = 0;
    for (const line of lines) {
      if (!line.variantId) continue;
      const unit = costByVariant.get(line.variantId) ?? 0;
      if (!Number.isFinite(unit) || unit <= 0) continue;
      sum += line.quantity * unit;
    }
    return Math.round(sum * 100) / 100;
  }

  /**
   * Per-assignee breakdown of exactly the orders the list filters select.
   * `self` narrows to the caller's own orders (members without team view).
   */
  async agentSummary(
    organizationId: string,
    query: OrderListFilterQuery & {
      groupBy?: OrderAgentSummaryGroupBy;
      self?: { userId: string; name: string };
    },
  ): Promise<OrderAgentSummary> {
    const groupBy: OrderAgentSummaryGroupBy =
      query.groupBy === 'logistic' ? 'logistic' : 'sales';
    const listWhere = (await this.buildListWhere(
      organizationId,
      query,
    )) as Prisma.OrderWhereInput;
    const ownOrders: Prisma.OrderWhereInput | undefined = query.self
      ? groupBy === 'logistic'
        ? {
            OR: [
              { logisticAssignedUserId: query.self.userId },
              { logisticAssignedAgentName: query.self.name },
            ],
          }
        : {
            OR: [
              { assignedUserId: query.self.userId },
              { assignedAgentName: query.self.name },
            ],
          }
      : undefined;
    const where: Prisma.OrderWhereInput = ownOrders
      ? { AND: [listWhere, ownOrders] }
      : listWhere;

    const [groups, flagged, statusConfigs] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['assignedAgentName', 'logisticAssignedAgentName', 'status'],
        where,
        _count: { _all: true },
        _sum: { amount: true, deliveryCharge: true },
      }),
      this.prisma.order.findMany({
        where: {
          AND: [
            where,
            {
              OR: [
                { incentiveFlags: { path: ['upsell'], equals: true } },
                { incentiveFlags: { path: ['crossSell'], equals: true } },
              ],
            },
          ],
        },
        select: {
          assignedAgentName: true,
          logisticAssignedAgentName: true,
          amount: true,
          incentiveFlags: true,
          inboundOriginalSnapshot: true,
        },
      }),
      this.orgOrderStatuses.listAll(organizationId),
    ]);

    const pickName = (row: {
      assignedAgentName: string | null;
      logisticAssignedAgentName: string | null;
    }) =>
      (groupBy === 'logistic'
        ? row.logisticAssignedAgentName
        : row.assignedAgentName
      )?.trim() || '';
    const rows = new Map<string, OrderAgentSummaryRow>();
    const rowFor = (key: string) => {
      let row = rows.get(key);
      if (!row) {
        row = emptyAgentSummaryRow(key || null);
        rows.set(key, row);
      }
      return row;
    };

    for (const group of groups) {
      addAgentSummaryOrders(
        rowFor(pickName(group)),
        group.status,
        group._count._all,
        group._sum.amount ?? 0,
        group._sum.deliveryCharge ?? 0,
      );
    }
    for (const order of flagged) {
      const flags = order.incentiveFlags as {
        upsell?: boolean;
        crossSell?: boolean;
      } | null;
      const snapshot = order.inboundOriginalSnapshot as {
        amount?: number;
      } | null;
      const row = rowFor(pickName(order));
      if (flags?.upsell) row.upsellCount += 1;
      if (flags?.crossSell) row.crossSellCount += 1;
      const original = Number(snapshot?.amount);
      if (Number.isFinite(original))
        row.addedValue += Math.max(0, order.amount - original);
    }

    const sortedRows = [...rows.values()].sort((a, b) => {
      if (!a.agentName !== !b.agentName) return a.agentName ? -1 : 1;
      return (
        b.orders - a.orders ||
        (a.agentName ?? '').localeCompare(b.agentName ?? '')
      );
    });
    const totals = emptyAgentSummaryRow(null);
    for (const row of sortedRows) mergeAgentSummaryRow(totals, row);

    const known = new Set(statusConfigs.map((s) => s.slug));
    const statuses = [
      ...statusConfigs
        .filter((s) => totals.byStatus[s.slug])
        .map((s) => ({
          slug: s.slug,
          label: s.label,
          color: s.color || undefined,
        })),
      ...Object.keys(totals.byStatus)
        .filter((slug) => !known.has(slug))
        .map((slug) => ({ slug, label: slug })),
    ];

    return {
      groupBy,
      scope: query.self ? 'self' : 'team',
      statuses,
      rows: sortedRows,
      totals,
    };
  }

  async getByOrderNumber(
    organizationId: string,
    orderNumber: string,
  ): Promise<OrderDetail> {
    const row = await this.prisma.order.findFirst({
      where: { organizationId, orderNumber, deletedAt: null },
      include: {
        lineItems: { orderBy: { createdAt: 'asc' } },
        fulfillmentWarehouse: { select: { id: true, name: true } },
      },
    });
    if (!row) throw new NotFoundException('Order not found');
    return this.toDetailEnriched(organizationId, {
      ...row,
      activities: [],
    });
  }

  async getById(organizationId: string, id: string): Promise<OrderDetail> {
    const row = await this.prisma.order.findFirst({
      where: { organizationId, id, deletedAt: null },
      include: {
        lineItems: { orderBy: { createdAt: 'asc' } },
        fulfillmentWarehouse: { select: { id: true, name: true } },
      },
    });
    if (!row) throw new NotFoundException('Order not found');
    return this.toDetailEnriched(organizationId, {
      ...row,
      activities: [],
    });
  }

  /** Accepts cuid id, ORD-… numbers, or plain numeric numbers like 000001. */
  async getByIdOrNumber(
    organizationId: string,
    idOrNumber: string,
  ): Promise<OrderDetail> {
    const key = idOrNumber.trim();
    if (!key) throw new NotFoundException('Order not found');
    if (key.startsWith('ORD-')) {
      return this.getByOrderNumber(organizationId, key);
    }
    try {
      return await this.getById(organizationId, key);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      return this.getByOrderNumber(organizationId, key);
    }
  }

  /**
   * Staff-visible Activity page (newest first). Skips website/system noise.
   * `before` = createdAt of the last item already shown (ISO).
   */
  async listTimeline(
    organizationId: string,
    idOrNumber: string,
    opts?: { before?: string; limit?: number; orderId?: string },
  ): Promise<{
    items: OrderDetail['timeline'];
    hasMore: boolean;
    nextBefore?: string;
  }> {
    const orderId =
      opts?.orderId ??
      (await this.findOrderAccessFacts(organizationId, idOrNumber))?.id;
    if (!orderId) throw new NotFoundException('Order not found');

    const limit = Math.min(Math.max(opts?.limit ?? 5, 1), 50);
    let beforeDate: Date | undefined;
    if (opts?.before) {
      const parsed = new Date(opts.before);
      if (!Number.isNaN(parsed.getTime())) beforeDate = parsed;
    }

    const mapped: OrderDetail['timeline'] = [];
    let cursor = beforeDate;
    let exhausted = false;

    while (mapped.length < limit + 1 && !exhausted) {
      const batch = await this.prisma.orderActivity.findMany({
        where: {
          organizationId,
          orderId,
          ...(cursor ? { createdAt: { lt: cursor } } : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 25,
        select: {
          id: true,
          type: true,
          label: true,
          description: true,
          actorName: true,
          actorUserId: true,
          createdAt: true,
        },
      });
      if (batch.length === 0) {
        exhausted = true;
        break;
      }
      for (const a of batch) {
        if (isHiddenOrderTimelineActivity(a)) continue;
        mapped.push({
          id: a.id,
          type: this.mapTimelineType(a.type),
          label: a.label,
          description: a.description ?? undefined,
          timestamp: a.createdAt.toISOString(),
          actorName: a.actorName ?? undefined,
        });
        if (mapped.length >= limit + 1) break;
      }
      cursor = batch[batch.length - 1]!.createdAt;
      if (batch.length < 25) exhausted = true;
    }

    const page = mapped.slice(0, limit);
    const hasMore = mapped.length > limit;
    const last = page[page.length - 1];
    return {
      items: page,
      hasMore,
      nextBefore: hasMore && last ? last.timestamp : undefined,
    };
  }

  /**
   * Status-derived courier progress until live courier booking is wired.
   * Honest UX: no fake tracking IDs.
   */
  async getCourierTracking(
    organizationId: string,
    idOrNumber: string,
  ): Promise<OrderCourierTracking> {
    const row = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: {
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!row) throw new NotFoundException('Order not found');

    const status = row.status;
    const courierRelevant = [
      'confirmed',
      'processing',
      'processing_2',
      'in_courier',
      'delivered',
      'completed',
    ];
    if (!courierRelevant.includes(status) && status !== 'cancelled') {
      throw new NotFoundException(
        'Courier tracking not available for this status',
      );
    }

    const findActivity = (match: (type: string, label: string) => boolean) =>
      row.activities.find((a) => match(a.type, a.label));

    const createdAt = row.createdAt.toISOString();
    const confirmed = findActivity(
      (t, l) => t === 'confirmed' || l.toLowerCase().includes('confirmed'),
    );
    const inCourier = findActivity(
      (_t, l) =>
        l.toLowerCase().includes('in_courier') ||
        l.toLowerCase().includes('in courier') ||
        l.toLowerCase().includes('courier'),
    );
    const delivered = findActivity(
      (t, l) => t === 'delivered' || l.toLowerCase().includes('delivered'),
    );

    const rank: Record<string, number> = {
      pending: 0,
      pending_2: 0,
      pending_3: 0,
      confirmed: 1,
      hold: 1,
      processing: 2,
      processing_2: 2,
      in_courier: 3,
      delivered: 4,
      completed: 5,
      cancelled: -1,
    };
    const currentRank = rank[status] ?? 0;

    const steps = [
      {
        id: 'created',
        label: 'Order created',
        completed: true,
        timestamp: createdAt,
      },
      {
        id: 'confirmed',
        label: 'Confirmed / ready for dispatch',
        completed: currentRank >= 1,
        timestamp: confirmed?.createdAt.toISOString(),
      },
      {
        id: 'processing',
        label: 'Processing / packing',
        completed: currentRank >= 2,
        timestamp:
          currentRank >= 2
            ? (findActivity((_t, l) =>
                l.toLowerCase().includes('processing'),
              )?.createdAt.toISOString() ?? undefined)
            : undefined,
      },
      {
        id: 'in_courier',
        label: 'Handed to courier',
        completed: currentRank >= 3,
        timestamp: inCourier?.createdAt.toISOString(),
      },
      {
        id: 'delivered',
        label: 'Delivered',
        completed: currentRank >= 4,
        timestamp: delivered?.createdAt.toISOString(),
      },
    ];

    const current =
      steps.filter((s) => s.completed).at(-1)?.label ??
      (status === 'cancelled' ? 'Cancelled' : status);

    return {
      courierName:
        row.courierProvider === 'pathao'
          ? 'Pathao'
          : row.courierProvider === 'carrybee'
            ? 'Carrybee'
            : row.pathaoCity
              ? 'Pathao'
              : row.carrybeeCity
                ? 'Carrybee'
                : 'Courier',
      trackingId:
        row.courierConsignmentId ?? row.courierTrackingCode ?? undefined,
      currentStatus:
        status === 'cancelled' ? 'Cancelled' : row.courierStatus || current,
      steps:
        status === 'cancelled'
          ? [
              ...steps.slice(0, 2),
              {
                id: 'cancelled',
                label: 'Order cancelled',
                completed: true,
                timestamp: findActivity(
                  (t) => t === 'cancelled',
                )?.createdAt.toISOString(),
              },
            ]
          : steps,
    };
  }

  /**
   * Parcel scan. Order number wins. A digits-only code falls back to the
   * customer mobile so stickers printed before order-number barcodes still scan.
   * Includes recycle-bin rows so the desk can say why a parcel will not move.
   */
  async lookupScanCode(
    organizationId: string,
    raw: string,
  ): Promise<{
    orders: Array<{
      id: string;
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      status: string;
      deleted: boolean;
    }>;
  }> {
    const code = raw.trim().replace(/^#/, '').replace(/\s+/g, '');
    if (!code) return { orders: [] };

    const select = {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      status: true,
      deletedAt: true,
      altMobile: true,
    } as const;

    const byNumber = await this.prisma.order.findMany({
      where: {
        organizationId,
        orderNumber: { equals: code, mode: 'insensitive' },
      },
      select,
      take: 5,
    });
    const mapRow = (row: {
      id: string;
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      status: string;
      deletedAt: Date | null;
    }) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      status: row.status,
      deleted: row.deletedAt != null,
    });
    if (byNumber.length) return { orders: byNumber.map(mapRow) };

    if (!/^\d{10,13}$/.test(code)) return { orders: [] };

    const rows = await this.prisma.order.findMany({
      where: {
        organizationId,
        OR: [
          { customerPhone: { contains: code } },
          { altMobile: { contains: code } },
        ],
      },
      select,
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    const matched = rows.filter((row) => {
      const primary = (row.customerPhone ?? '').replace(/\D/g, '');
      const alt = (row.altMobile ?? '').replace(/\D/g, '');
      return (
        primary === code ||
        alt === code ||
        primary.endsWith(code) ||
        code.endsWith(primary)
      );
    });
    return { orders: matched.map(mapRow) };
  }

  async listByPhone(
    organizationId: string,
    phone: string,
    excludeIdOrNumber?: string,
    accessFilters: Record<string, unknown>[] = [],
  ): Promise<OrderDetail[]> {
    const digits = phone.replace(/\D/g, '');
    if (!digits) return [];

    const rows = await this.prisma.order.findMany({
      where: {
        organizationId,
        ...(accessFilters.length ? { AND: accessFilters } : {}),
        OR: [
          { customerPhone: { contains: digits } },
          { altMobile: { contains: digits } },
        ],
        ...(excludeIdOrNumber
          ? {
              NOT: {
                OR: [
                  { id: excludeIdOrNumber },
                  { orderNumber: excludeIdOrNumber },
                ],
              },
            }
          : {}),
      },
      include: {
        lineItems: { orderBy: { createdAt: 'asc' } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const normalized = digits;
    const matched = rows.filter((row) => {
      const primary = (row.customerPhone ?? '').replace(/\D/g, '');
      const alt = (row.altMobile ?? '').replace(/\D/g, '');
      return (
        primary === normalized ||
        alt === normalized ||
        primary.endsWith(normalized) ||
        normalized.endsWith(primary)
      );
    });
    return Promise.all(
      matched.map((row) => this.toDetailEnriched(organizationId, row)),
    );
  }

  async checkDuplicate(
    organizationId: string,
    phone: string,
    options?: { windowHours?: number; productIds?: string[] },
  ): Promise<DuplicateCheckResult> {
    const normalized = phone.trim();
    if (!normalized) return { isDuplicate: false };

    const windowHours =
      options?.windowHours && options.windowHours > 0
        ? options.windowHours
        : 72;
    const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);
    const productIds = (options?.productIds ?? []).filter(Boolean);

    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        customerPhone: normalized,
        createdAt: { gte: since },
        deletedAt: null,
        status: {
          notIn: [
            'cancelled',
            'delivered',
            'completed',
            INCOMPLETE_ORDER_STATUS,
          ],
        },
        ...(productIds.length
          ? {
              lineItems: {
                some: {
                  OR: [
                    { productId: { in: productIds } },
                    { variantId: { in: productIds } },
                  ],
                },
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, orderNumber: true },
    });
    if (!existing) return { isDuplicate: false };
    return {
      isDuplicate: true,
      existingOrderId: existing.id,
      existingOrderNumber: existing.orderNumber,
      message: productIds.length
        ? `Similar order ${existing.orderNumber} found for this phone + product(s) within ${windowHours}h`
        : `Similar order ${existing.orderNumber} found for this phone within ${windowHours}h`,
    };
  }

  async lookupCustomer(organizationId: string, phone: string) {
    const normalized = phone.trim();
    if (!normalized) return null;

    const phoneKey = normalizeBdPhone(normalized);
    const profile = phoneKey
      ? await this.prisma.customer.findUnique({
          where: {
            organizationId_phoneNormalized: {
              organizationId,
              phoneNormalized: phoneKey,
            },
          },
        })
      : null;

    if (profile) {
      await this.customers.refreshStats(organizationId, profile.id);
      const fresh = await this.prisma.customer.findFirstOrThrow({
        where: { id: profile.id },
      });
      return {
        mobile: fresh.phone,
        name: fresh.name,
        email: fresh.email ?? '',
        address: fresh.address ?? '',
        district: fresh.district ?? fresh.area ?? '',
        orderSource: fresh.source ?? '',
        customerTag: fresh.tags[0] ?? '',
        stats: {
          totalOrders: fresh.orderCount,
          completedDelivered: fresh.deliveredCount,
          failedCount: fresh.failedCount,
          totalSpent: fresh.totalSpent,
        },
      };
    }

    const digits = normalized.replace(/\D/g, '');
    const orders = digits
      ? await this.prisma.order.findMany({
          where: {
            organizationId,
            deletedAt: null,
            status: { not: INCOMPLETE_ORDER_STATUS },
            OR: [
              { customerPhone: { contains: digits } },
              { altMobile: { contains: digits } },
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        })
      : [];
    const matched = orders.filter((row) => {
      const primary = (row.customerPhone ?? '').replace(/\D/g, '');
      const alt = (row.altMobile ?? '').replace(/\D/g, '');
      return primary === digits || alt === digits || primary.endsWith(digits) || digits.endsWith(primary);
    });
    if (matched.length === 0) return null;

    const deliveredStatuses = new Set(['delivered', 'completed', 'partial_delivered']);
    const failedStatuses = new Set(['failed', 'returned', 'pending_return', 'cancelled']);
    const latest = matched[0]!;
    const completedDelivered = matched.filter((order) => deliveredStatuses.has(order.status)).length;
    const failedCount = matched.filter((order) => failedStatuses.has(order.status)).length;
    const totalSpent = matched
      .filter((order) => order.status === 'delivered' || order.status === 'completed' || order.status === 'partial_delivered')
      .reduce((sum, order) => sum + (order.amount || 0), 0);

    return {
      mobile: latest.customerPhone,
      name: latest.customerName,
      email: latest.customerEmail ?? '',
      address: latest.shippingAddress ?? '',
      district: latest.district ?? latest.shippingArea,
      orderSource: latest.source,
      customerTag: latest.customerTag ?? '',
      stats: {
        totalOrders: matched.length,
        completedDelivered,
        failedCount,
        totalSpent,
      },
    };
  }

  async create(
    organizationId: string,
    input: CreateOrderInput,
    actor: ActorLabel,
    opts?: {
      /**
       * Internal intake only: a blocked shopper is parked in Incomplete
       * (status must be `incomplete`) instead of being rejected.
       */
      allowBlockedAsIncomplete?: boolean;
    },
  ): Promise<OrderDetail> {
    if (!input.lineItems?.length) {
      throw new BadRequestException('At least one line item is required');
    }
    if (!input.customerName?.trim() || !input.customerPhone?.trim()) {
      throw new BadRequestException('Customer name and phone are required');
    }
    if (!input.shippingAddress?.trim()) {
      throw new BadRequestException('Shipping address is required');
    }

    const clientIp = this.securityBlocks.sanitizeClientIp(input.clientIp);
    const skipBlockCheck =
      opts?.allowBlockedAsIncomplete &&
      input.status?.trim() === INCOMPLETE_ORDER_STATUS;
    if (!skipBlockCheck) {
      await this.securityBlocks.assertNotBlocked(organizationId, {
        phone: input.customerPhone,
        altMobile: input.altMobile,
        ip: clientIp,
      });
    }

    const options = await this.getFormOptions(organizationId);
    const inboundWebsite = Boolean(input.websiteStoreId?.trim());
    const status =
      input.status?.trim() ||
      (inboundWebsite ? options.statuses[0]?.value || 'pending' : '');
    if (!status) {
      throw new BadRequestException('Order status is required');
    }
    const source =
      input.source?.trim() ||
      (inboundWebsite
        ? options.sources[0]?.value || 'website'
        : DEFAULT_ORDER_SOURCE);
    if (!source) {
      throw new BadRequestException('Order source is required');
    }
    if (!inboundWebsite && !input.paymentMethod?.trim()) {
      throw new BadRequestException('Payment method is required');
    }
    // CRM creates require District; Woo / e-commerce intake may omit it.
    if (
      !isInboundEcommerceOrder({
        source,
        websiteStoreId: input.websiteStoreId,
      }) &&
      !hasUsableDistrict(input.district, input.shippingArea)
    ) {
      throw new BadRequestException('District is required');
    }
    if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
      throw new BadRequestException(`Invalid order status: ${status}`);
    }
    this.assertHoldRequiresFollowUpDate(status, input.followUpDate);
    const createdStatusReason = await this.resolveStatusReason(
      organizationId,
      status,
      input.statusReason,
      !inboundWebsite,
    );
    // Website/Woo ingest always uses website|ecommerce; allow even if org
    // dropdown was seeded without those values (common on older tenants).
    const inboundSystemSource =
      inboundWebsite && (source === 'website' || source === 'ecommerce');
    if (
      !inboundSystemSource &&
      !options.sources.some((s) => s.value === source)
    ) {
      throw new BadRequestException(`Invalid order source: ${source}`);
    }

    const lineRows = input.lineItems.map((line) => {
      const qty = Math.max(1, Math.floor(line.quantity));
      const unitPrice = Number(line.unitPrice) || 0;
      const discount = Number(line.discount ?? 0) || 0;
      const lineTotal = Math.max(0, qty * unitPrice - discount);
      return {
        productId: line.productId ?? null,
        variantId: line.variantId ?? null,
        productName: line.productName,
        variationLabel: line.variationLabel ?? null,
        sku: line.sku ?? null,
        quantity: qty,
        unitPrice,
        discount,
        lineTotal,
      };
    });

    const subtotal = lineRows.reduce((sum, l) => sum + l.lineTotal, 0);
    let discount = Number(input.discount ?? 0) || 0;
    const deliveryCharge = Number(input.deliveryCharge ?? 0) || 0;

    let couponCode = input.couponCode?.trim() || null;
    if (couponCode) {
      const validated = await this.coupons.validate(
        organizationId,
        couponCode,
        Math.max(0, subtotal),
      );
      if (!validated.valid || !validated.coupon) {
        throw new BadRequestException(validated.message || 'Invalid coupon');
      }
      const couponDiscount = this.coupons.calcDiscount(
        validated.coupon,
        Math.max(0, subtotal),
      );
      const manualPart = Math.max(0, discount - couponDiscount);
      discount = manualPart + couponDiscount;
      couponCode = validated.coupon.code;
    }

    const amount = Math.max(0, subtotal - discount + deliveryCharge);
    const paidAmount = Number(input.paidAmount ?? 0) || 0;
    const paymentMethod = input.paymentMethod ?? null;
    const paymentStatus = this.resolvePaymentStatus(
      input.paymentStatus,
      paymentMethod,
      paidAmount,
      amount,
    );

    const guessed = matchAddressLocation(
      [input.shippingAddress, input.shippingArea, input.district]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(' '),
    );
    const explicitDistrict = input.district?.trim() || '';
    const fromExplicit =
      explicitDistrict && explicitDistrict.toLowerCase() !== 'unknown'
        ? matchAddressLocation(explicitDistrict)
        : null;
    const typedArea = input.shippingArea?.trim();
    const shippingArea =
      (typedArea && typedArea.toLowerCase() !== 'unknown' ? typedArea : '') ||
      guessed?.zone ||
      guessed?.district ||
      fromExplicit?.district ||
      explicitDistrict ||
      input.pathaoCity?.trim() ||
      'Unknown';
    const district =
      fromExplicit?.district ||
      guessed?.district ||
      (explicitDistrict && explicitDistrict.toLowerCase() !== 'unknown' ? explicitDistrict : '') ||
      shippingArea;
    const pathaoCity = input.pathaoCity?.trim() || guessed?.city || null;
    const pathaoZone = input.pathaoZone?.trim() || guessed?.zone || null;
    const pathaoArea = input.pathaoArea?.trim() || guessed?.area || null;
    const explicitAssignedUserId = input.assignedUserId?.trim() || null;
    let explicitAssignedAgentName = input.assignedAgentName?.trim() || null;
    if (explicitAssignedUserId && !explicitAssignedAgentName) {
      const assignedUser = await this.prisma.user.findFirst({
        where: { id: explicitAssignedUserId, organizationId },
        select: { name: true },
      });
      explicitAssignedAgentName = assignedUser?.name?.trim() || null;
    }
    const hasRoutingOverride = Boolean(
      input.assignmentMode ||
        input.routingTeamIds?.length ||
        input.routingUserId,
    );
    const routingOverride = hasRoutingOverride
      ? {
          mode: input.assignmentMode,
          teamIds: input.routingTeamIds,
          assigneeUserId: input.routingUserId,
        }
      : undefined;

    let salesAssignedUserId: string | null = null;
    let salesAssignedName: string | null = null;

    if (explicitAssignedUserId || explicitAssignedAgentName) {
      salesAssignedUserId = explicitAssignedUserId;
      salesAssignedName = explicitAssignedAgentName;
    } else if (hasRoutingOverride) {
      const routed = await this.resolveRoutingAssignee(
        organizationId,
        'order',
        routingOverride,
      );
      salesAssignedUserId = routed?.userId ?? null;
      salesAssignedName = routed?.userName ?? null;
    } else if (inboundWebsite) {
      const routed =
        (await this.statusRoutingPick(organizationId, status)) ??
        (await this.resolveRoutingAssignee(organizationId, 'order'));
      salesAssignedUserId = routed?.userId ?? null;
      salesAssignedName = routed?.userName ?? null;
    } else {
      // CRM manual create — credit the logged-in creator unless explicitly overridden.
      salesAssignedUserId = actor.userId ?? null;
      salesAssignedName = actor.name?.trim() || null;
    }
    const creditNow = await this.shouldSnapshotOrderCredit(
      organizationId,
      status,
    );

    await this.assertCanSetSurveyCompletedTag(
      organizationId,
      actor,
      input.orderTag,
      null,
    );
    const createSurveyCredits = isSurveyCompletedOrderTag(input.orderTag)
      ? await this.buildSurveyEventCredit(organizationId, actor, null)
      : null;

    const created = await this.prisma.$transaction(async (tx) => {
      // Lock per org so concurrent Woo/webhook creates cannot reuse the same number.
      // Soft-deleted rows still occupy unique orderNumber — include them in MAX.
      const orderNumber = await this.nextOrderNumber(organizationId, tx);

      const customer = await this.customers.ensureFromOrder(
        organizationId,
        {
          name: input.customerName.trim(),
          phone: input.customerPhone.trim(),
          email: input.customerEmail,
          altMobile: input.altMobile,
          district,
          area: shippingArea,
          address: input.shippingAddress.trim(),
          source,
          assignedAgentName: salesAssignedName,
          notes: input.customerNote,
        },
        tx,
      );

      const order = await tx.order.create({
        data: {
          organizationId,
          orderNumber,
          status,
          statusReason: createdStatusReason?.value ?? null,
          statusReasonLabel: createdStatusReason?.label ?? null,
          customerId: customer.id,
          customerName: input.customerName.trim(),
          customerPhone: input.customerPhone.trim(),
          customerEmail: input.customerEmail?.trim() || null,
          altMobile: input.altMobile?.trim() || null,
          customerNote: input.customerNote?.trim() || null,
          customerTag: input.customerTag?.trim() || null,
          orderTag: input.orderTag?.trim() || null,
          source,
          itemsCount: lineRows.reduce((sum, l) => sum + l.quantity, 0),
          subtotal,
          discount,
          deliveryCharge,
          amount,
          paidAmount,
          paymentStatus,
          paymentMethod,
          assignedAgentName: salesAssignedName,
          assignedUserId: salesAssignedUserId,
          ...(creditNow
            ? {
                orderCreditUserId: salesAssignedUserId,
                orderCreditAgentName: salesAssignedName,
                orderCreditedAt: new Date(),
              }
            : {}),
          shippingArea,
          shippingAddress: input.shippingAddress.trim(),
          district,
          pathaoCity,
          pathaoZone,
          pathaoArea,
          pathaoCityId:
            input.pathaoCityId !== undefined && input.pathaoCityId !== null
              ? Math.floor(Number(input.pathaoCityId))
              : null,
          pathaoZoneId:
            input.pathaoZoneId !== undefined && input.pathaoZoneId !== null
              ? Math.floor(Number(input.pathaoZoneId))
              : null,
          pathaoAreaId:
            input.pathaoAreaId !== undefined && input.pathaoAreaId !== null
              ? Math.floor(Number(input.pathaoAreaId))
              : null,
          carrybeeCity: input.carrybeeCity?.trim() || null,
          carrybeeZone: input.carrybeeZone?.trim() || null,
          carrybeeArea: input.carrybeeArea?.trim() || null,
          carrybeeCityId:
            input.carrybeeCityId !== undefined && input.carrybeeCityId !== null
              ? Math.floor(Number(input.carrybeeCityId))
              : null,
          carrybeeZoneId:
            input.carrybeeZoneId !== undefined && input.carrybeeZoneId !== null
              ? Math.floor(Number(input.carrybeeZoneId))
              : null,
          carrybeeAreaId:
            input.carrybeeAreaId !== undefined && input.carrybeeAreaId !== null
              ? Math.floor(Number(input.carrybeeAreaId))
              : null,
          notes: input.notes?.trim() || null,
          courierNote: input.courierNote?.trim() || null,
          packingNote: input.packingNote?.trim() || null,
          referenceNo: input.referenceNo?.trim() || null,
          orderDate: input.orderDate
            ? new Date(input.orderDate)
            : (input.createdAt ?? new Date()),
          ...(input.createdAt ? { createdAt: input.createdAt } : {}),
          skipFollowup: Boolean(input.skipFollowup),
          couponCode,
          courierChargedToMe: Number(input.courierChargedToMe ?? 0) || 0,
          leadId: input.leadId || null,
          utmSource: input.utmSource?.trim() || null,
          utmId: input.utmId?.trim() || null,
          utmContent: input.utmContent?.trim() || null,
          utmCampaign: input.utmCampaign?.trim() || null,
          utmMedium: input.utmMedium?.trim() || null,
          landingUrl: input.landingUrl?.trim() || null,
          referrerUrl: input.referrerUrl?.trim() || null,
          courierWeightKg:
            input.courierWeightKg !== undefined &&
            input.courierWeightKg !== null
              ? Math.max(0.1, Number(input.courierWeightKg))
              : null,
          courierDeliveryType:
            input.courierDeliveryType === 'express' ||
            input.courierDeliveryType === 'normal'
              ? input.courierDeliveryType
              : null,
          attachmentNames: input.attachmentNames ?? [],
          attachmentUrls: input.attachmentUrls ?? [],
          websiteStoreId: input.websiteStoreId?.trim() || null,
          externalOrderId: input.externalOrderId?.trim() || null,
          inboundOriginalSnapshot: input.websiteStoreId
            ? {
                amount,
                lines: lineRows.map((l) => ({
                  productId: l.productId,
                  variantId: l.variantId,
                  sku: l.sku,
                  quantity: l.quantity,
                  unitPrice: l.unitPrice,
                })),
              }
            : Prisma.DbNull,
          incentiveFlags: Prisma.DbNull,
          ...(createSurveyCredits
            ? { incentiveEventCredits: createSurveyCredits }
            : {}),
          clientIp: clientIp ?? null,
          externalStatus: input.externalStatus?.trim().slice(0, 64) || null,
          ...(status === INCOMPLETE_ORDER_STATUS
            ? {
                incompleteAt: input.createdAt ?? new Date(),
                incompleteReason: normalizeIncompleteReason(
                  input.incompleteReason,
                  inboundWebsite ? 'other' : 'manual',
                ),
              }
            : {}),
          createdByUserId: actor.userId ?? null,
          createdByName: actor.name ?? null,
          lineItems: {
            create: lineRows.map((l) => ({
              organizationId,
              ...l,
            })),
          },
          activities: {
            create: [
              {
                organizationId,
                type: 'created',
                label: 'Order created',
                description: `Order ${orderNumber} created`,
                actorUserId: actor.userId ?? null,
                actorName: actor.name ?? null,
              },
              // Website ingest must not create a default "Note updated" activity —
              // only staff-entered notes (manual) belong in Activity.
              ...(input.notes?.trim() && !input.websiteStoreId
                ? [
                    {
                      organizationId,
                      type: 'note' as const,
                      label: 'Note updated',
                      description: input.notes.trim(),
                      actorUserId: actor.userId ?? null,
                      actorName: actor.name ?? null,
                    },
                  ]
                : []),
            ],
          },
        },
        include: {
          lineItems: { orderBy: { createdAt: 'asc' } },
          activities: { orderBy: { createdAt: 'asc' } },
        },
      });
      return order;
    });

    if (created.customerId) {
      await this.customers.refreshStats(organizationId, created.customerId);
    }

    if (couponCode) {
      await this.coupons.consumeUsage(organizationId, couponCode);
    }

    if (input.leadId) {
      await this.leads.markConverted(
        organizationId,
        input.leadId,
        created.orderNumber,
        actor,
      );
    }

    await this.followups.createFromOrder(
      organizationId,
      {
        orderId: created.id,
        orderNumber: created.orderNumber,
        customerName: created.customerName,
        phone: created.customerPhone,
        address: created.shippingAddress,
        district: created.district,
        area: created.shippingArea,
        source: created.source,
        assignedAgentName: created.assignedAgentName,
        customerNotes: created.customerNote,
        lineItems: created.lineItems.map((l) => ({
          productName: l.productName,
          quantity: l.quantity,
        })),
        skipFollowup: Boolean(input.skipFollowup),
        customerId: created.customerId,
      },
      actor,
    );

    await this.orderPayments.ensureForOrder(
      organizationId,
      {
        id: created.id,
        amount: created.amount,
        paidAmount: created.paidAmount,
        paymentStatus: created.paymentStatus,
        paymentMethod: created.paymentMethod,
      },
      actor,
    );

    if (created.status === 'hold' && input.followUpDate?.trim()) {
      await this.upsertOrderFollowUpSchedule(
        organizationId,
        created,
        input.followUpDate,
        actor,
      );
    }

    // List success rate is cache-only. Publish create immediately so the row
    // appears, then warm courier history and publish again when cache is ready.
    this.orderRealtime.publish(organizationId, {
      reason: 'created',
      orderId: created.id,
      status: created.status,
    });
    clearNavStatusCountCache(organizationId);
    void this.courierPhoneHistory
      .ensureFresh(organizationId, created.customerPhone)
      .then(() => {
        this.orderRealtime.publish(organizationId, {
          reason: 'updated',
          orderId: created.id,
          status: created.status,
        });
      });

    return this.toDetailEnriched(organizationId, created);
  }

  async updateStatus(
    organizationId: string,
    idOrNumber: string,
    nextStatus: string | undefined,
    actor: ActorLabel,
    options?: {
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
    },
  ): Promise<OrderDetail> {
    if (!nextStatus?.trim()) {
      throw new BadRequestException('status is required');
    }
    const status = nextStatus.trim();
    if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
      throw new BadRequestException(`Invalid order status: ${status}`);
    }

    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: { lineItems: true },
    });
    if (!existing) throw new NotFoundException('Order not found');

    const prev = existing.status;
    if (prev === status) {
      return this.getById(organizationId, existing.id);
    }

    // District field must be set (Unknown counts as empty) before any status change.
    if (isUnknownPlace(existing.district)) {
      throw new BadRequestException(
        'District is required. Set District on the order, then change status.',
      );
    }

    const incompleteSettings = await readIncompleteSettings(this.prisma, organizationId);
    const conversionExclude = new Set(incompleteSettings.excludeStatusSlugs);

    const resolvedStatusReason = await this.resolveStatusReason(
      organizationId,
      status,
      options?.statusReason,
      Boolean(options?.requireStatusReason),
    );

    // Cancelling a booked order must cancel the remote consignment first.
    if (status === 'cancelled' && existing.courierConsignmentId) {
      await this.cancelRemoteCourierOrThrow(organizationId, existing, {
        reason: 'Order cancelled in CRM',
      });
    }

    const shouldCut =
      STOCK_CUT_ON_ENTER_STATUSES.has(status) &&
      !STOCK_CUT_ON_ENTER_STATUSES.has(prev) &&
      !existing.stockDeductedAt;
    const shouldRestock = shouldRestockOnStatusChange({
      prev,
      next: status,
      stockDeducted: Boolean(existing.stockDeductedAt),
      courierBooked: Boolean(existing.courierConsignmentId),
    });

    let cutWarehouseId: string | undefined;
    if (shouldCut) {
      cutWarehouseId = await this.resolveFulfillmentWarehouseId(
        organizationId,
        existing,
        options?.fulfillmentWarehouseId,
      );
    }
    const restockWarehouseId = existing.fulfillmentWarehouseId ?? undefined;
    const hasAgent = Boolean(
      existing.assignedUserId || existing.assignedAgentName?.trim(),
    );
    // Shopper submitted the Incomplete lead themselves: the recovery agent did
    // not convert it, so route it like a fresh order (status rule → default sales).
    const customerSubmitted =
      prev === INCOMPLETE_ORDER_STATUS &&
      status !== INCOMPLETE_ORDER_STATUS &&
      options?.incompleteResolvedVia === 'customer';
    let statusRouted: { userId: string; userName: string } | null = null;
    if (customerSubmitted) {
      statusRouted =
        (await this.statusRoutingPick(organizationId, status)) ??
        (await this.resolveRoutingAssignee(organizationId, 'order'));
      if (statusRouted?.userId === existing.assignedUserId) statusRouted = null;
    } else if (!hasAgent) {
      statusRouted = await this.statusRoutingPick(organizationId, status);
    }

    const willSnapshotOrderCredit =
      (await this.shouldSnapshotOrderCredit(organizationId, status)) &&
      !existing.orderCreditedAt;
    // Recovery event credit = rescued from incomplete / hold / cancel — not a
    // normal pending→confirmed sale (that is order_count only).
    const recoveryFromStatuses = new Set([
      'hold',
      'hold_followup',
      'incomplete',
      'pending_incomplete',
      'cancelled',
      'canceled',
    ]);
    const willCreditRecovery =
      !customerSubmitted &&
      Boolean(actor.userId?.trim()) &&
      recoveryFromStatuses.has(prev.trim().toLowerCase()) &&
      (await this.shouldSnapshotOrderCredit(organizationId, status));
    const statusEventCredits: IncentiveEventCredit[] = [];
    if (
      !customerSubmitted &&
      actor.userId?.trim() &&
      (willSnapshotOrderCredit || willCreditRecovery)
    ) {
      const actorUser = await this.prisma.user.findFirst({
        where: { id: actor.userId, organizationId },
        select: { teamId: true, team: { select: { name: true } } },
      });
      const teamId = actorUser?.teamId ?? null;
      const teamName = actorUser?.team?.name?.trim() || null;
      const at = new Date().toISOString();
      const agentName = actor.name?.trim() || 'Member';
      if (willSnapshotOrderCredit) {
        statusEventCredits.push({
          userId: actor.userId,
          agentName,
          at,
          kind: 'order',
          teamId,
          teamName,
        });
      }
      if (willCreditRecovery) {
        statusEventCredits.push({
          userId: actor.userId,
          agentName,
          at,
          kind: 'recovery',
          teamId,
          teamName,
        });
      }
    }
    const nextStatusEventCredits =
      statusEventCredits.length > 0
        ? this.appendIncentiveEventCredits(
            (existing as { incentiveEventCredits?: unknown })
              .incentiveEventCredits,
            statusEventCredits,
          )
        : null;
    const statusTouchUserIds = [
      statusRouted?.userId ?? existing.assignedUserId,
      (existing as { logisticAssignedUserId?: string | null })
        .logisticAssignedUserId,
      willSnapshotOrderCredit
        ? (statusRouted?.userId ?? existing.assignedUserId ?? null)
        : (existing as { orderCreditUserId?: string | null }).orderCreditUserId,
      actor.userId,
    ];
    const statusTeamByUserId = await this.resolveUserTeamMap(
      organizationId,
      statusTouchUserIds,
    );
    const nextStatusEmployeeTouches = this.buildEmployeeTouches({
      assignedUserId: statusRouted?.userId ?? existing.assignedUserId,
      assignedAgentName:
        statusRouted?.userName ?? existing.assignedAgentName,
      logisticAssignedUserId: (
        existing as { logisticAssignedUserId?: string | null }
      ).logisticAssignedUserId,
      logisticAssignedAgentName: (
        existing as { logisticAssignedAgentName?: string | null }
      ).logisticAssignedAgentName,
      orderCreditUserId: willSnapshotOrderCredit
        ? (statusRouted?.userId ?? existing.assignedUserId ?? null)
        : (existing as { orderCreditUserId?: string | null }).orderCreditUserId,
      orderCreditAgentName: willSnapshotOrderCredit
        ? (statusRouted?.userName ?? existing.assignedAgentName ?? null)
        : (existing as { orderCreditAgentName?: string | null })
            .orderCreditAgentName,
      eventCredits:
        nextStatusEventCredits ??
        this.readIncentiveEventCredits(
          (existing as { incentiveEventCredits?: unknown })
            .incentiveEventCredits,
        ),
      teamByUserId: statusTeamByUserId,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      if (shouldCut && cutWarehouseId) {
        await this.inventory.applyOrderStockDeltas(
          tx,
          organizationId,
          existing.lineItems.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            quantity: l.quantity,
            productName: l.productName,
          })),
          {
            sign: -1,
            orderNumber: existing.orderNumber,
            orderId: existing.id,
            actor: { userId: actor.userId, name: actor.name },
            warehouseId: cutWarehouseId,
          },
        );
      }
      if (shouldRestock) {
        const restockLines = existing.lineItems
          .map((l) => {
            const already =
              (l as { returnedQuantity?: number }).returnedQuantity ?? 0;
            const qty = Math.max(0, l.quantity - already);
            return {
              productId: l.productId,
              variantId: l.variantId,
              quantity: qty,
              productName: l.productName,
              lineId: l.id,
              fullQty: l.quantity,
            };
          })
          .filter((l) => l.quantity > 0);
        if (restockLines.length > 0) {
          await this.inventory.applyOrderStockDeltas(
            tx,
            organizationId,
            restockLines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              quantity: l.quantity,
              productName: l.productName,
            })),
            {
              sign: 1,
              orderNumber: existing.orderNumber,
              orderId: existing.id,
              actor: { userId: actor.userId, name: actor.name },
              warehouseId: restockWarehouseId,
            },
          );
        }
        for (const line of existing.lineItems) {
          await tx.orderItem.update({
            where: { id: line.id },
            data: { returnedQuantity: line.quantity },
          });
        }
      }

      return tx.order.update({
        where: { id: existing.id },
        data: {
          status,
          ...(() => {
            const kind = statusReasonKind(status);
            if (!kind) {
              return { statusReason: null, statusReasonLabel: null };
            }
            if (resolvedStatusReason) {
              return {
                statusReason: resolvedStatusReason.value,
                statusReasonLabel: resolvedStatusReason.label,
              };
            }
            const prevKind = statusReasonKind(prev);
            if (prevKind === kind) {
              return {
                statusReason:
                  (existing as { statusReason?: string | null }).statusReason ??
                  null,
                statusReasonLabel:
                  (existing as { statusReasonLabel?: string | null })
                    .statusReasonLabel ?? null,
              };
            }
            return { statusReason: null, statusReasonLabel: null };
          })(),
          ...this.incompleteTrackingPatch(
            existing,
            status,
            options?.incompleteReason,
            options?.incompleteResolvedVia,
            options?.resolvedAt,
            conversionExclude,
          ),
          ...(shouldCut && cutWarehouseId
            ? { fulfillmentWarehouseId: cutWarehouseId }
            : {}),
          ...(status === 'cancelled' && existing.courierConsignmentId
            ? this.courierClearFields()
            : {}),
          ...(statusRouted
            ? {
                assignedUserId: statusRouted.userId,
                assignedAgentName: statusRouted.userName,
              }
            : {}),
          ...(willSnapshotOrderCredit
            ? {
                orderCreditUserId:
                  statusRouted?.userId ?? existing.assignedUserId ?? null,
                orderCreditAgentName:
                  statusRouted?.userName ?? existing.assignedAgentName ?? null,
                orderCreditedAt: new Date(),
              }
            : {}),
          ...(nextStatusEventCredits
            ? { incentiveEventCredits: nextStatusEventCredits }
            : {}),
          employeeTouches: nextStatusEmployeeTouches,
          stockDeductedAt: shouldCut
            ? new Date()
            : shouldRestock
              ? null
              : undefined,
          // Website "customer submitted" Incomplete→Pending is silent in Activity.
          // Manual status changes (staff) still get a timeline entry.
          ...(customerSubmitted
            ? {}
            : {
                activities: {
                  create: {
                    organizationId,
                    type:
                      status === 'cancelled'
                        ? 'cancelled'
                        : status === 'confirmed'
                          ? 'confirmed'
                          : 'note',
                    label: `Status changed to ${status}`,
                    description:
                      (status === 'cancelled' && existing.courierConsignmentId
                        ? `${prev} → ${status} · courier consignment cancelled`
                        : shouldCut && cutWarehouseId
                          ? `${prev} → ${status} · stock from warehouse`
                          : `${prev} → ${status}`) +
                      (resolvedStatusReason
                        ? ` · ${resolvedStatusReason.label}`
                        : '') +
                      (statusRouted
                        ? ` · auto-assigned to ${statusRouted.userName}`
                        : ''),
                    actorUserId: actor.userId ?? null,
                    actorName: actor.name ?? null,
                  },
                },
                ...(actor.userId
                  ? {
                      memberEditedAt: new Date(),
                      ...(!(existing as { memberOpenedAt?: Date | null })
                        .memberOpenedAt
                        ? { memberOpenedAt: new Date() }
                        : {}),
                    }
                  : {}),
              }),
        },
        include: {
          lineItems: { orderBy: { createdAt: 'asc' } },
          activities: { orderBy: { createdAt: 'asc' } },
          fulfillmentWarehouse: { select: { id: true, name: true } },
        },
      });
    });

    // Keep Follow-ups Due honest: close open order-linked follow-ups when the
    // order leaves Hold/Hold Followup or reaches a resolved/progressed status.
    // Awaited before automations so a status-map rule cannot race a stale open row.
    // Do not close while staying in hold / hold_followup (callback still owed).
    if (!HOLD_CALLBACK_STATUSES.has(status)) {
      const leftHoldCallback = HOLD_CALLBACK_STATUSES.has(prev);
      const enteredCloseStatus = ORDER_FOLLOWUP_CLOSE_STATUSES.has(status);
      if (leftHoldCallback || enteredCloseStatus) {
        const outcome =
          status === 'cancelled' || status === 'returned'
            ? 'done'
            : 'converted';
        try {
          await this.followups.closeOpenForOrder(organizationId, updated.id, {
            outcome,
            orderStatus: status,
            actor,
          });
        } catch (err) {
          this.logger.warn(
            `Follow-up close skipped for ${updated.orderNumber}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }

    if (
      updated.customerId &&
      (prev === INCOMPLETE_ORDER_STATUS || status === INCOMPLETE_ORDER_STATUS)
    ) {
      await this.customers
        .refreshStats(organizationId, updated.customerId)
        .catch(() => undefined);
    }

    // Best-effort auto SMS / follow-up — never fail the status change
    void this.sms
      .tryAutoSmsOnStatusChange(organizationId, updated.id, status)
      .catch(() => undefined);
    void this.automations
      .tryAutoFollowupOnStatusChange(organizationId, updated.id, status)
      .catch(() => undefined);
    void this.metaCapi
      ?.onStatusChange(organizationId, updated.id, status)
      .catch(() => undefined);

    if (status === 'hold') {
      // Courier sync can land on Hold without a date. Always schedule a callback
      // (today in Dhaka) so Follow-ups Due and Hold → Hold Followup stay honest.
      await this.upsertOrderFollowUpSchedule(
        organizationId,
        { id: updated.id },
        options?.followUpDate?.trim() || dhakaYmd(),
        actor,
      );
      this.orderRealtime.publish(organizationId, {
        reason: 'status',
        orderId: updated.id,
        status,
      });
      clearNavStatusCountCache(organizationId);
      return this.getById(organizationId, updated.id);
    }

    this.orderRealtime.publish(organizationId, {
      reason: 'status',
      orderId: updated.id,
      status,
    });
    clearNavStatusCountCache(organizationId);
    return this.toDetailEnriched(organizationId, updated);
  }

  /**
   * Incomplete funnel bookkeeping. `incompleteAt` marks when a lead entered
   * Incomplete; `incompleteResolvedAt` marks conversion to a real order
   * (any status except incomplete / cancelled), `incompleteResolvedVia` who did it.
   * On conversion `createdAt` / `orderDate` move to the submit time so the order
   * lists, date-filters and reports as a new order that day; the lead time stays
   * in `incompleteAt`. A shop time that is missing or still the checkout-start
   * time is ignored — the order is dated when this submit reached the CRM.
   */
  private incompleteTrackingPatch(
    existing: {
      incompleteAt: Date | null;
      incompleteResolvedAt: Date | null;
      incompleteReason: string | null;
      createdAt?: Date;
    },
    status: string,
    reason?: string,
    resolvedVia: IncompleteResolvedVia = 'team',
    resolvedAt?: Date,
    conversionExclude: Set<string> = new Set(['cancelled']),
  ): Pick<
    Prisma.OrderUncheckedUpdateInput,
    | 'incompleteAt'
    | 'incompleteResolvedAt'
    | 'incompleteResolvedVia'
    | 'incompleteReason'
    | 'createdAt'
    | 'orderDate'
  > {
    if (status === INCOMPLETE_ORDER_STATUS) {
      return {
        incompleteAt: existing.incompleteAt ?? new Date(),
        incompleteResolvedAt: null,
        incompleteResolvedVia: null,
        incompleteReason: normalizeIncompleteReason(
          reason ?? existing.incompleteReason,
          'manual',
        ),
      };
    }
    if (existing.incompleteAt && conversionExclude.has(status)) {
      return {
        incompleteResolvedAt: null,
        incompleteResolvedVia: null,
      };
    }
    if (existing.incompleteAt && !existing.incompleteResolvedAt) {
      const at = incompleteSubmitOrderTime(
        existing.incompleteAt,
        resolvedAt,
        new Date(),
      );
      // First conversion only moves the list date. If createdAt was already
      // moved past the lead (prior convert → reopen → convert again), keep it
      // so daily counts are not restamped onto "today" by Woo auto-sync.
      const createdMs = existing.createdAt?.getTime() ?? existing.incompleteAt.getTime();
      const alreadyDated =
        createdMs > existing.incompleteAt.getTime() + INCOMPLETE_SUBMIT_MATCHES_LEAD_MS;
      return {
        incompleteResolvedAt: at,
        incompleteResolvedVia: resolvedVia,
        ...(alreadyDated ? {} : { createdAt: at, orderDate: at }),
      };
    }
    return {};
  }

  /** Partial or full line returns — restocks returned qty and sets pending_return / returned. */
  async returnLines(
    organizationId: string,
    idOrNumber: string,
    payload: { lines: Array<{ lineItemId: string; quantity: number }> },
    actor: ActorLabel,
  ): Promise<OrderDetail> {
    const lines = payload.lines ?? [];
    if (lines.length === 0) throw new BadRequestException('lines required');

    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: { lineItems: true },
    });
    if (!existing) throw new NotFoundException('Order not found');

    const byId = new Map(existing.lineItems.map((l) => [l.id, l]));
    const deltas: Array<{
      lineId: string;
      addQty: number;
      productId: string | null;
      variantId: string | null;
      productName: string;
      nextReturned: number;
    }> = [];

    for (const row of lines) {
      const line = byId.get(row.lineItemId);
      if (!line)
        throw new BadRequestException(`Unknown line item: ${row.lineItemId}`);
      const addQty = Math.floor(row.quantity);
      if (addQty <= 0)
        throw new BadRequestException('Return quantity must be positive');
      const already =
        (line as { returnedQuantity?: number }).returnedQuantity ?? 0;
      const remaining = line.quantity - already;
      if (addQty > remaining) {
        throw new BadRequestException(
          `Cannot return ${addQty} of ${line.productName} — only ${remaining} left`,
        );
      }
      deltas.push({
        lineId: line.id,
        addQty,
        productId: line.productId,
        variantId: line.variantId,
        productName: line.productName,
        nextReturned: already + addQty,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      if (existing.stockDeductedAt) {
        await this.inventory.applyOrderStockDeltas(
          tx,
          organizationId,
          deltas.map((d) => ({
            productId: d.productId,
            variantId: d.variantId,
            quantity: d.addQty,
            productName: d.productName,
          })),
          {
            sign: 1,
            orderNumber: existing.orderNumber,
            orderId: existing.id,
            actor: { userId: actor.userId, name: actor.name },
            warehouseId: existing.fulfillmentWarehouseId ?? undefined,
          },
        );
      }

      for (const d of deltas) {
        await tx.orderItem.update({
          where: { id: d.lineId },
          data: { returnedQuantity: d.nextReturned },
        });
      }

      const refreshed = await tx.orderItem.findMany({
        where: { orderId: existing.id },
      });
      const allReturned = refreshed.every(
        (l) =>
          ((l as { returnedQuantity?: number }).returnedQuantity ?? 0) >=
          l.quantity,
      );
      const nextStatus = allReturned ? 'returned' : 'pending_return';

      await tx.order.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          stockDeductedAt: allReturned ? null : existing.stockDeductedAt,
          activities: {
            create: {
              organizationId,
              type: 'note',
              label: allReturned
                ? 'Return completed'
                : 'Partial return recorded',
              description: deltas
                .map((d) => `${d.productName} ×${d.addQty}`)
                .join(', ')
                .slice(0, 400),
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? null,
            },
          },
        },
      });
    });

    return this.getById(organizationId, existing.id);
  }

  /** Soft-delete → recycle bin; restock if stock was previously cut. */
  async softDelete(
    organizationId: string,
    idOrNumber: string,
    actor: ActorLabel,
  ): Promise<{ ok: true }> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: { lineItems: true },
    });
    if (!existing) throw new NotFoundException('Order not found');

    if (existing.courierConsignmentId) {
      throw new BadRequestException(
        'This order has an active courier booking. Cancel the courier (or Cancel order) first. Use Courier Unlink only if the parcel is already cancelled at Pathao/Carrybee.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (existing.stockDeductedAt) {
        const restockLines = existing.lineItems
          .map((l) => {
            const already =
              (l as { returnedQuantity?: number }).returnedQuantity ?? 0;
            const qty = Math.max(0, l.quantity - already);
            return {
              productId: l.productId,
              variantId: l.variantId,
              quantity: qty,
              productName: l.productName,
            };
          })
          .filter((l) => l.quantity > 0);
        if (restockLines.length > 0) {
          await this.inventory.applyOrderStockDeltas(
            tx,
            organizationId,
            restockLines,
            {
              sign: 1,
              orderNumber: existing.orderNumber,
              orderId: existing.id,
              actor: { userId: actor.userId, name: actor.name },
              warehouseId: existing.fulfillmentWarehouseId ?? undefined,
            },
          );
        }
      }

      await tx.order.update({
        where: { id: existing.id },
        data: {
          deletedAt: new Date(),
          stockDeductedAt: existing.stockDeductedAt
            ? null
            : existing.stockDeductedAt,
          stockRestockedOnDelete: Boolean(existing.stockDeductedAt),
          activities: {
            create: {
              organizationId,
              type: 'note',
              label: 'Order moved to recycle bin',
              description: existing.stockDeductedAt
                ? 'Soft-deleted and stock restocked'
                : 'Soft-deleted',
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? null,
            },
          },
        },
      });
    });

    this.orderRealtime.publish(organizationId, {
      reason: 'deleted',
      orderId: existing.id,
      status: existing.status,
    });
    clearNavStatusCountCache(organizationId);
    return { ok: true };
  }

  /** Incomplete page bulk delete → recycle bin. Only Incomplete orders are touched. */
  async bulkDeleteIncomplete(
    organizationId: string,
    ids: string[],
    actor: ActorLabel,
  ): Promise<{
    deleted: number;
    skipped: Array<{ id: string; reason: string }>;
  }> {
    const unique = [
      ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
    ].slice(0, 200);
    const rows = await this.prisma.order.findMany({
      where: { organizationId, id: { in: unique }, deletedAt: null },
      select: { id: true, status: true },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const skipped: Array<{ id: string; reason: string }> = [];
    let deleted = 0;
    for (const id of unique) {
      const row = byId.get(id);
      if (!row) {
        skipped.push({ id, reason: 'Order not found' });
        continue;
      }
      if (row.status !== INCOMPLETE_ORDER_STATUS) {
        skipped.push({ id, reason: 'Not an Incomplete order' });
        continue;
      }
      try {
        await this.softDelete(organizationId, id, actor);
        deleted += 1;
      } catch (error) {
        skipped.push({
          id,
          reason: error instanceof Error ? error.message : 'Delete failed',
        });
      }
    }
    clearNavStatusCountCache(organizationId);
    return { deleted, skipped };
  }

  async restoreDeleted(
    organizationId: string,
    orderId: string,
    actor: ActorLabel,
  ) {
    const existing = await this.prisma.order.findFirst({
      where: { organizationId, id: orderId, deletedAt: { not: null } },
      include: { lineItems: true },
    });
    if (!existing) throw new NotFoundException('Deleted order not found');

    const needsRehold =
      existing.stockRestockedOnDelete &&
      !existing.stockDeductedAt &&
      (STOCK_CUT_ON_ENTER_STATUSES.has(existing.status) ||
        STOCK_KEEP_DEDUCTED_STATUSES.has(existing.status));

    if (needsRehold) {
      const warehouseId = await this.resolveFulfillmentWarehouseId(
        organizationId,
        existing,
        existing.fulfillmentWarehouseId ?? undefined,
      );
      const cutLines = existing.lineItems
        .map((l) => {
          const already =
            (l as { returnedQuantity?: number }).returnedQuantity ?? 0;
          const qty = Math.max(0, l.quantity - already);
          return {
            productId: l.productId,
            variantId: l.variantId,
            quantity: qty,
            productName: l.productName,
          };
        })
        .filter((l) => l.quantity > 0);

      await this.prisma.$transaction(async (tx) => {
        if (cutLines.length > 0) {
          await this.inventory.applyOrderStockDeltas(
            tx,
            organizationId,
            cutLines,
            {
              sign: -1,
              orderNumber: existing.orderNumber,
              orderId: existing.id,
              actor: { userId: actor.userId, name: actor.name },
              warehouseId,
            },
          );
        }
        await tx.order.update({
          where: { id: existing.id },
          data: {
            deletedAt: null,
            stockDeductedAt: new Date(),
            stockRestockedOnDelete: false,
            fulfillmentWarehouseId: warehouseId,
            activities: {
              create: {
                organizationId,
                type: 'note',
                label: 'Order restored from recycle bin',
                description:
                  'Restored and stock re-held for fulfillment status',
                actorUserId: actor.userId ?? null,
                actorName: actor.name ?? null,
              },
            },
          },
        });
      });
      this.orderRealtime.publish(organizationId, {
        reason: 'restored',
        orderId: existing.id,
        status: existing.status,
      });
      clearNavStatusCountCache(organizationId);
      return { ok: true };
    }

    await this.prisma.order.update({
      where: { id: existing.id },
      data: {
        deletedAt: null,
        stockRestockedOnDelete: false,
        activities: {
          create: {
            organizationId,
            type: 'note',
            label: 'Order restored from recycle bin',
            actorUserId: actor.userId ?? null,
            actorName: actor.name ?? null,
          },
        },
      },
    });
    this.orderRealtime.publish(organizationId, {
      reason: 'restored',
      orderId: existing.id,
      status: existing.status,
    });
    clearNavStatusCountCache(organizationId);
    return { ok: true };
  }

  async purgeDeleted(organizationId: string, orderId: string) {
    const existing = await this.prisma.order.findFirst({
      where: { organizationId, id: orderId, deletedAt: { not: null } },
    });
    if (!existing) throw new NotFoundException('Deleted order not found');
    await this.prisma.order.delete({ where: { id: existing.id } });
    return { ok: true };
  }

  private recycleRetentionCutoff(now = new Date()) {
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 30);
    return cutoff;
  }

  /** Hard-delete soft-deleted orders older than the 30-day recycle window. */
  async purgeExpiredRecycleOrders(organizationId?: string): Promise<number> {
    const result = await this.prisma.order.deleteMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        deletedAt: { not: null, lt: this.recycleRetentionCutoff() },
      },
    });
    return result.count;
  }

  async listDeletedForRecycleBin(
    organizationId: string,
    opts: { search?: string; page?: number; pageSize?: number } = {},
  ): Promise<{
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
  }> {
    await this.purgeExpiredRecycleOrders(organizationId);
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));
    const where = {
      organizationId,
      deletedAt: {
        not: null,
        gte: this.recycleRetentionCutoff(),
      },
      ...(opts.search?.trim()
        ? {
            OR: [
              {
                orderNumber: {
                  contains: opts.search.trim(),
                  mode: 'insensitive' as const,
                },
              },
              {
                customerName: {
                  contains: opts.search.trim(),
                  mode: 'insensitive' as const,
                },
              },
              {
                customerPhone: {
                  contains: opts.search.trim(),
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { deletedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          customerPhone: true,
          status: true,
          createdByName: true,
          deletedAt: true,
        },
      }),
    ]);
    return { rows, total, page, pageSize };
  }

  async bulkRestoreDeleted(
    organizationId: string,
    ids: string[],
    actor: ActorLabel,
  ): Promise<{ restored: number; failed: number }> {
    let restored = 0;
    let failed = 0;
    for (const id of [...new Set(ids.map((x) => x.trim()).filter(Boolean))].slice(
      0,
      200,
    )) {
      try {
        await this.restoreDeleted(organizationId, id, actor);
        restored += 1;
      } catch {
        failed += 1;
      }
    }
    clearNavStatusCountCache(organizationId);
    return { restored, failed };
  }

  async bulkPurgeDeleted(
    organizationId: string,
    ids: string[],
  ): Promise<{ purged: number; failed: number }> {
    let purged = 0;
    let failed = 0;
    for (const id of [...new Set(ids.map((x) => x.trim()).filter(Boolean))].slice(
      0,
      200,
    )) {
      try {
        await this.purgeDeleted(organizationId, id);
        purged += 1;
      } catch {
        failed += 1;
      }
    }
    return { purged, failed };
  }

  /**
   * First staff open of order detail → list single ✓ + Activity "Viewed by".
   * Returns true when this call was the first open.
   */
  async markMemberOpened(
    organizationId: string,
    orderId: string,
    actor?: ActorLabel,
  ): Promise<boolean> {
    const result = await this.prisma.order.updateMany({
      where: {
        id: orderId,
        organizationId,
        memberOpenedAt: null,
      },
      data: { memberOpenedAt: new Date() },
    });
    if (result.count === 0) return false;

    if (actor?.userId) {
      const name = memberActivityDisplayName(actor.name);
      await this.orderActivity.record({
        organizationId,
        orderId,
        type: 'note',
        label: `Viewed by (${name})`,
        description: 'Opened this order for the first time',
        actorUserId: actor.userId,
        actorName: actor.name ?? null,
      });
    }

    this.orderRealtime.publish(organizationId, {
      reason: 'updated',
      orderId,
    });
    return true;
  }

  /** Staff saved a real change → list shows double ✓✓. */
  async markMemberEdited(
    organizationId: string,
    orderId: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.order.updateMany({
      where: { id: orderId, organizationId },
      data: {
        memberEditedAt: now,
        memberOpenedAt: now, // edited implies opened
      },
    });
    this.orderRealtime.publish(organizationId, {
      reason: 'updated',
      orderId,
    });
  }

  /** Record a detail-page client action (WhatsApp / print / phone copy) in Activity. */
  async recordClientActivity(
    organizationId: string,
    idOrNumber: string,
    action: OrderClientActivityAction,
    actor: ActorLabel,
    description?: string,
  ): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const meta = ORDER_CLIENT_ACTIVITY_LABELS[action];
    await this.orderActivity.record({
      organizationId,
      orderId: order.id,
      type: meta.type,
      label: meta.label,
      description: description?.trim() || undefined,
      actorUserId: actor.userId ?? null,
      actorName: actor.name ?? null,
    });
    if (actor.userId) {
      await this.markMemberEdited(organizationId, order.id);
    }
    return this.getById(organizationId, order.id);
  }

  async update(
    organizationId: string,
    idOrNumber: string,
    input: UpdateOrderInput,
    actor: ActorLabel,
    opts?: {
      /** Internal intake only: refresh a parked Incomplete lead even if the shopper is blocked. */
      allowBlockedIncomplete?: boolean;
    },
  ): Promise<OrderDetail> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: { lineItems: true, activities: true },
    });
    if (!existing) throw new NotFoundException('Order not found');

    // Drop form-default no-ops so Activity / DB stay honest.
    if (
      input.courierDeliveryType !== undefined &&
      !existing.courierDeliveryType &&
      input.courierDeliveryType === 'normal'
    ) {
      input = { ...input, courierDeliveryType: undefined };
    }
    // Ignore Area when payload just copied District over a more specific saved area
    // (e.g. Sylhet Sadar → Sylhet from the District form field).
    if (
      input.shippingArea !== undefined &&
      input.district !== undefined &&
      existing.shippingArea?.trim() &&
      input.shippingArea.trim() === input.district.trim() &&
      input.shippingArea.trim() !== existing.shippingArea.trim()
    ) {
      input = { ...input, shippingArea: undefined };
    }

    const statusOnly =
      input.status !== undefined &&
      Object.entries(input).every(
        ([key, value]) =>
          key === 'status' ||
          key === 'followUpDate' ||
          key === 'statusReason' ||
          key === 'fulfillmentWarehouseId' ||
          value === undefined,
      );
    if (existing.courierConsignmentId) {
      const blocked = COURIER_LOCKED_EDIT_FIELDS.filter(
        (key) => input[key] !== undefined,
      );
      if (blocked.length) {
        throw new BadRequestException(
          'This order is with the courier and can no longer be edited.',
        );
      }
    }

    if (statusOnly) {
      this.assertHoldRequiresFollowUpDate(input.status!, input.followUpDate);
      return this.updateStatus(
        organizationId,
        existing.id,
        input.status,
        actor,
        {
          fulfillmentWarehouseId: input.fulfillmentWarehouseId ?? undefined,
          followUpDate: input.followUpDate,
          statusReason: input.statusReason,
          requireStatusReason: true,
        },
      );
    }

    if (input.lineItems !== undefined && input.lineItems.length === 0) {
      throw new BadRequestException('At least one line item is required');
    }

    // Blocklist is re-checked when contact identity changes (not on pure status updates).
    const nextPhone = input.customerPhone?.trim() || existing.customerPhone;
    const nextAlt =
      input.altMobile !== undefined
        ? input.altMobile?.trim() || null
        : existing.altMobile;
    const skipBlockCheck =
      opts?.allowBlockedIncomplete &&
      existing.status === INCOMPLETE_ORDER_STATUS &&
      (input.status === undefined || input.status === INCOMPLETE_ORDER_STATUS);
    if (
      !skipBlockCheck &&
      (input.customerPhone !== undefined || input.altMobile !== undefined)
    ) {
      await this.securityBlocks.assertNotBlocked(organizationId, {
        phone: nextPhone,
        altMobile: nextAlt,
        ip: (existing as { clientIp?: string | null }).clientIp,
      });
    }

    if (
      (input.attachmentNames !== undefined ||
        input.attachmentUrls !== undefined) &&
      (input.attachmentNames?.length ?? 0) !==
        (input.attachmentUrls?.length ?? 0)
    ) {
      throw new BadRequestException(
        'attachmentNames and attachmentUrls length must match',
      );
    }

    if (input.source) {
      const options = await this.getFormOptions(organizationId);
      if (!options.sources.some((s) => s.value === input.source)) {
        throw new BadRequestException(`Invalid order source: ${input.source}`);
      }
    }

    let nextFulfillmentWarehouseId: string | null | undefined = undefined;
    if (input.fulfillmentWarehouseId !== undefined) {
      if (
        existing.stockDeductedAt &&
        (input.fulfillmentWarehouseId ?? null) !==
          existing.fulfillmentWarehouseId
      ) {
        throw new BadRequestException(
          'Cannot change fulfillment warehouse after stock was deducted',
        );
      }
      if (
        input.fulfillmentWarehouseId === null ||
        input.fulfillmentWarehouseId === ''
      ) {
        nextFulfillmentWarehouseId = null;
      } else {
        await this.assertActiveWarehouse(
          organizationId,
          input.fulfillmentWarehouseId.trim(),
        );
        nextFulfillmentWarehouseId = input.fulfillmentWarehouseId.trim();
      }
    }

    // Single-warehouse auto-default on first open: save id only, no Edited-by noise.
    const quietFulfillmentDefault =
      Boolean(input.quietFulfillmentDefault) &&
      nextFulfillmentWarehouseId !== undefined &&
      nextFulfillmentWarehouseId !== null &&
      !existing.fulfillmentWarehouseId &&
      !existing.stockDeductedAt;

    let lineRows:
      | Array<{
          productId: string | null;
          variantId: string | null;
          productName: string;
          variationLabel: string | null;
          sku: string | null;
          quantity: number;
          unitPrice: number;
          discount: number;
          lineTotal: number;
        }>
      | undefined;

    if (input.lineItems) {
      lineRows = input.lineItems.map((line) => {
        const qty = Math.max(1, Math.floor(line.quantity));
        const unitPrice = Number(line.unitPrice) || 0;
        const discount = Number(line.discount ?? 0) || 0;
        return {
          productId: line.productId ?? null,
          variantId: line.variantId ?? null,
          productName: line.productName,
          variationLabel: line.variationLabel ?? null,
          sku: line.sku ?? null,
          quantity: qty,
          unitPrice,
          discount,
          lineTotal: Math.max(0, qty * unitPrice - discount),
        };
      });
    }

    const subtotal = lineRows
      ? lineRows.reduce((sum, l) => sum + l.lineTotal, 0)
      : existing.subtotal;
    const discount =
      input.discount !== undefined
        ? Number(input.discount) || 0
        : existing.discount;
    const deliveryCharge =
      input.deliveryCharge !== undefined
        ? Number(input.deliveryCharge) || 0
        : existing.deliveryCharge;
    const amount = Math.max(0, subtotal - discount + deliveryCharge);
    const paidAmount =
      input.paidAmount !== undefined
        ? Number(input.paidAmount) || 0
        : existing.paidAmount;
    const paymentMethod =
      input.paymentMethod !== undefined
        ? input.paymentMethod?.trim() || null
        : existing.paymentMethod;
    const paymentStatus = this.resolvePaymentStatus(
      input.paymentStatus as PaymentStatus | undefined,
      paymentMethod,
      paidAmount,
      amount,
    );

    const addressForDistrict =
      input.shippingAddress !== undefined
        ? input.shippingAddress
        : existing.shippingAddress;
    const districtInput =
      input.district !== undefined ? input.district : existing.district;
    const resolvedDistrict =
      input.district !== undefined || input.shippingAddress !== undefined
        ? districtForForm(
            districtInput,
            addressForDistrict,
            input.shippingArea ?? existing.shippingArea,
          ) || null
        : undefined;
    const shippingArea =
      (resolvedDistrict &&
      isUnknownPlace(input.district?.trim() || input.shippingArea?.trim() || '')
        ? resolvedDistrict
        : '') ||
      input.district?.trim() ||
      input.shippingArea?.trim() ||
      existing.shippingArea;
    const nextLinesForFlags = (lineRows ??
      existing.lineItems.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        sku: l.sku,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      }))) as Array<{
      productId: string | null;
      variantId: string | null;
      sku: string | null;
      quantity: number;
      unitPrice: number;
    }>;
    const nextIncentiveFlags =
      lineRows ||
      input.discount !== undefined ||
      input.deliveryCharge !== undefined
        ? this.deriveInboundIncentiveFlags({
            source: existing.source,
            snapshot: (existing as { inboundOriginalSnapshot?: unknown })
              .inboundOriginalSnapshot,
            nextLines: nextLinesForFlags,
            nextAmount: amount,
          })
        : undefined;

    const prevFlags = (existing as { incentiveFlags?: OrderIncentiveFlags | null })
      .incentiveFlags;
    const eventCreditAdds: IncentiveEventCredit[] = [];
    const isStaffForCredits = Boolean(actor.userId?.trim());
    if (isStaffForCredits && nextIncentiveFlags) {
      const at = new Date().toISOString();
      const actorUser = actor.userId
        ? await this.prisma.user.findFirst({
            where: { id: actor.userId, organizationId },
            select: { teamId: true, team: { select: { name: true } } },
          })
        : null;
      const teamId = actorUser?.teamId ?? null;
      const teamName = actorUser?.team?.name?.trim() || null;
      if (nextIncentiveFlags.crossSell && !prevFlags?.crossSell) {
        eventCreditAdds.push({
          userId: actor.userId ?? null,
          agentName: actor.name?.trim() || 'Member',
          at,
          kind: 'cross_sell',
          teamId,
          teamName,
        });
      }
      if (nextIncentiveFlags.upsell && !prevFlags?.upsell) {
        eventCreditAdds.push({
          userId: actor.userId ?? null,
          agentName: actor.name?.trim() || 'Member',
          at,
          kind: 'upsell',
          teamId,
          teamName,
        });
      }
    }
    if (input.orderTag !== undefined) {
      await this.assertCanSetSurveyCompletedTag(
        organizationId,
        actor,
        input.orderTag,
        existing.orderTag,
      );
      if (
        isSurveyCompletedOrderTag(input.orderTag) &&
        !isSurveyCompletedOrderTag(existing.orderTag)
      ) {
        const surveyAdds = await this.buildSurveyEventCredit(
          organizationId,
          actor,
          (existing as { incentiveEventCredits?: unknown })
            .incentiveEventCredits,
        );
        if (surveyAdds?.length) eventCreditAdds.push(...surveyAdds);
      }
    }
    const nextEventCredits =
      eventCreditAdds.length > 0
        ? this.appendIncentiveEventCredits(
            (existing as { incentiveEventCredits?: unknown })
              .incentiveEventCredits,
            eventCreditAdds,
          )
        : undefined;

    const nextAssignedUserId =
      input.assignedUserId !== undefined
        ? input.assignedUserId
        : existing.assignedUserId;
    const nextAssignedAgentName =
      input.assignedAgentName !== undefined
        ? input.assignedAgentName
        : existing.assignedAgentName;
    const updateTeamByUserId = await this.resolveUserTeamMap(organizationId, [
      nextAssignedUserId,
      (existing as { logisticAssignedUserId?: string | null })
        .logisticAssignedUserId,
      (existing as { orderCreditUserId?: string | null }).orderCreditUserId,
      actor.userId,
    ]);
    const nextEmployeeTouches = this.buildEmployeeTouches({
      assignedUserId: nextAssignedUserId,
      assignedAgentName: nextAssignedAgentName,
      logisticAssignedUserId: (
        existing as { logisticAssignedUserId?: string | null }
      ).logisticAssignedUserId,
      logisticAssignedAgentName: (
        existing as { logisticAssignedAgentName?: string | null }
      ).logisticAssignedAgentName,
      orderCreditUserId: (
        existing as { orderCreditUserId?: string | null }
      ).orderCreditUserId,
      orderCreditAgentName: (
        existing as { orderCreditAgentName?: string | null }
      ).orderCreditAgentName,
      eventCredits:
        nextEventCredits ??
        this.readIncentiveEventCredits(
          (existing as { incentiveEventCredits?: unknown })
            .incentiveEventCredits,
        ),
      teamByUserId: updateTeamByUserId,
    });

    const activityCreates: Array<{
      organizationId: string;
      type: string;
      label: string;
      description?: string;
      actorUserId: string | null;
      actorName: string | null;
    }> = [];
    const actorFields = {
      actorUserId: actor.userId ?? null,
      actorName: actor.name ?? null,
    };
    // Staff-only Activity: website/customer sync has no userId — skip (keep Order created).
    const isStaffActor = Boolean(actor.userId?.trim());
    const editedByLabel = `Edited by (${memberActivityDisplayName(actor.name)})`;

    if (
      isStaffActor &&
      input.notes !== undefined &&
      input.notes !== (existing.notes ?? '')
    ) {
      activityCreates.push({
        organizationId,
        type: 'note',
        label: 'Note updated',
        description: input.notes?.trim() || undefined,
        ...actorFields,
      });
    }
    if (
      isStaffActor &&
      input.assignedAgentName !== undefined &&
      input.assignedAgentName !== (existing.assignedAgentName ?? '')
    ) {
      activityCreates.push({
        organizationId,
        type: 'assigned',
        label: 'Assignee updated',
        description: input.assignedAgentName?.trim() || 'Unassigned',
        ...actorFields,
      });
    }

    const warehouseIdsForLabel = [
      existing.fulfillmentWarehouseId,
      nextFulfillmentWarehouseId,
    ].filter((id): id is string => Boolean(id));
    const warehouseNameById = new Map<string, string>();
    if (warehouseIdsForLabel.length > 0) {
      const warehouses = await this.prisma.warehouse.findMany({
        where: {
          organizationId,
          id: { in: [...new Set(warehouseIdsForLabel)] },
        },
        select: { id: true, name: true },
      });
      for (const w of warehouses) warehouseNameById.set(w.id, w.name);
    }
    const warehouseLabel = (id: string | null | undefined) => {
      if (!id) return '';
      return warehouseNameById.get(id) || id;
    };

    const fieldDiff = describeFieldChanges(
      {
        customerName: existing.customerName,
        customerPhone: existing.customerPhone,
        customerEmail: existing.customerEmail ?? '',
        altMobile: existing.altMobile ?? '',
        shippingAddress: existing.shippingAddress,
        shippingArea: existing.shippingArea,
        district: existing.district ?? '',
        source: existing.source,
        paymentMethod: existing.paymentMethod ?? '',
        paymentStatus: existing.paymentStatus,
        deliveryCharge: existing.deliveryCharge,
        discount: existing.discount,
        paidAmount: existing.paidAmount,
        amount: existing.amount,
        customerNote: existing.customerNote ?? '',
        courierNote: existing.courierNote ?? '',
        packingNote: existing.packingNote ?? '',
        referenceNo: existing.referenceNo ?? '',
        skipFollowup: existing.skipFollowup,
        couponCode: existing.couponCode ?? '',
        customerTag: existing.customerTag ?? '',
        orderTag: existing.orderTag ?? '',
        fulfillmentWarehouseId: warehouseLabel(existing.fulfillmentWarehouseId),
        courierWeightKg: existing.courierWeightKg ?? null,
        courierDeliveryType: existing.courierDeliveryType ?? null,
        pathaoCity: existing.pathaoCity ?? '',
        pathaoZone: existing.pathaoZone ?? '',
        pathaoArea: existing.pathaoArea ?? '',
        carrybeeCity: existing.carrybeeCity ?? '',
        carrybeeZone: existing.carrybeeZone ?? '',
        carrybeeArea: existing.carrybeeArea ?? '',
        utmSource: existing.utmSource ?? '',
        utmCampaign: existing.utmCampaign ?? '',
        attachments: (existing.attachmentNames ?? []).join(', '),
      },
      {
        ...(input.customerName !== undefined
          ? { customerName: input.customerName.trim() }
          : {}),
        ...(input.customerPhone !== undefined
          ? { customerPhone: input.customerPhone.trim() }
          : {}),
        ...(input.customerEmail !== undefined
          ? { customerEmail: input.customerEmail.trim() || '' }
          : {}),
        ...(input.altMobile !== undefined
          ? { altMobile: input.altMobile.trim() || '' }
          : {}),
        ...(input.shippingAddress !== undefined
          ? { shippingAddress: input.shippingAddress.trim() }
          : {}),
        ...(input.district !== undefined || input.shippingArea !== undefined
          ? {
              shippingArea,
              district:
                resolvedDistrict !== undefined
                  ? (resolvedDistrict ?? '')
                  : (existing.district ?? ''),
            }
          : {}),
        ...(input.source !== undefined ? { source: input.source } : {}),
        ...(input.paymentMethod !== undefined
          ? { paymentMethod: paymentMethod ?? '' }
          : {}),
        ...(input.paymentStatus !== undefined ||
        input.paymentMethod !== undefined ||
        input.paidAmount !== undefined
          ? { paymentStatus }
          : {}),
        ...(input.deliveryCharge !== undefined ? { deliveryCharge } : {}),
        ...(input.discount !== undefined || lineRows ? { discount } : {}),
        ...(input.paidAmount !== undefined ? { paidAmount } : {}),
        ...(lineRows ||
        input.discount !== undefined ||
        input.deliveryCharge !== undefined
          ? { amount }
          : {}),
        ...(input.customerNote !== undefined
          ? { customerNote: input.customerNote.trim() || '' }
          : {}),
        ...(input.courierNote !== undefined
          ? { courierNote: input.courierNote.trim() || '' }
          : {}),
        ...(input.packingNote !== undefined
          ? { packingNote: input.packingNote.trim() || '' }
          : {}),
        ...(input.referenceNo !== undefined
          ? { referenceNo: input.referenceNo.trim() || '' }
          : {}),
        ...(input.skipFollowup !== undefined
          ? { skipFollowup: Boolean(input.skipFollowup) }
          : {}),
        ...(input.couponCode !== undefined
          ? { couponCode: input.couponCode.trim() || '' }
          : {}),
        ...(input.customerTag !== undefined
          ? { customerTag: input.customerTag.trim() || '' }
          : {}),
        ...(input.orderTag !== undefined
          ? { orderTag: input.orderTag.trim() || '' }
          : {}),
        ...(nextFulfillmentWarehouseId !== undefined
          ? {
              fulfillmentWarehouseId: warehouseLabel(
                nextFulfillmentWarehouseId,
              ),
            }
          : {}),
        ...(input.courierWeightKg !== undefined
          ? {
              courierWeightKg:
                input.courierWeightKg === null
                  ? null
                  : Math.max(0.1, Number(input.courierWeightKg)),
            }
          : {}),
        ...(input.courierDeliveryType !== undefined
          ? {
              courierDeliveryType:
                input.courierDeliveryType === 'express' ||
                input.courierDeliveryType === 'normal'
                  ? input.courierDeliveryType
                  : null,
            }
          : {}),
        ...(input.pathaoCity !== undefined
          ? { pathaoCity: input.pathaoCity.trim() || '' }
          : {}),
        ...(input.pathaoZone !== undefined
          ? { pathaoZone: input.pathaoZone.trim() || '' }
          : {}),
        ...(input.pathaoArea !== undefined
          ? { pathaoArea: input.pathaoArea.trim() || '' }
          : {}),
        ...(input.carrybeeCity !== undefined
          ? { carrybeeCity: input.carrybeeCity.trim() || '' }
          : {}),
        ...(input.carrybeeZone !== undefined
          ? { carrybeeZone: input.carrybeeZone.trim() || '' }
          : {}),
        ...(input.carrybeeArea !== undefined
          ? { carrybeeArea: input.carrybeeArea.trim() || '' }
          : {}),
        ...(input.utmSource !== undefined
          ? { utmSource: input.utmSource.trim() || '' }
          : {}),
        ...(input.utmCampaign !== undefined
          ? { utmCampaign: input.utmCampaign.trim() || '' }
          : {}),
        ...(input.attachmentNames !== undefined
          ? { attachments: input.attachmentNames.join(', ') }
          : {}),
      },
      {
        customerName: 'Customer name',
        customerPhone: 'Phone',
        customerEmail: 'Email',
        altMobile: 'Alt mobile',
        shippingAddress: 'Address',
        shippingArea: 'Area',
        district: 'District',
        source: 'Source',
        paymentMethod: 'Payment method',
        paymentStatus: 'Payment status',
        deliveryCharge: 'Delivery charge',
        discount: 'Discount',
        paidAmount: 'Paid amount',
        amount: 'Order total',
        customerNote: 'Customer note',
        courierNote: 'Courier note',
        packingNote: 'Packing note',
        referenceNo: 'Reference',
        skipFollowup: 'Skip follow-up',
        couponCode: 'Coupon',
        customerTag: 'Customer tag',
        orderTag: 'Order tag',
        fulfillmentWarehouseId: 'Warehouse',
        courierWeightKg: 'Courier weight',
        courierDeliveryType: 'Courier delivery type',
        pathaoCity: 'Pathao city',
        pathaoZone: 'Pathao zone',
        pathaoArea: 'Pathao area',
        carrybeeCity: 'Carrybee city',
        carrybeeZone: 'Carrybee zone',
        carrybeeArea: 'Carrybee area',
        utmSource: 'UTM source',
        utmCampaign: 'UTM campaign',
        attachments: 'Attachments',
      },
    );
    if (isStaffActor && !quietFulfillmentDefault) {
      const editLines: string[] = [];
      if (fieldDiff) editLines.push(fieldDiff);
      if (lineRows) {
        const prevSummary = existing.lineItems
          .map(
            (l) =>
              `${l.productName}${l.variationLabel ? ` (${l.variationLabel})` : ''} ×${l.quantity}`,
          )
          .join(', ');
        const nextSummary = lineRows
          .map(
            (l) =>
              `${l.productName}${l.variationLabel ? ` (${l.variationLabel})` : ''} ×${l.quantity}`,
          )
          .join(', ');
        if (prevSummary !== nextSummary) {
          editLines.push(`Products: ${prevSummary || '—'} → ${nextSummary || '—'}`);
        }
      }
      if (editLines.length) {
        activityCreates.push({
          organizationId,
          type: 'note',
          label: editedByLabel,
          description: editLines.join('\n'),
          ...actorFields,
        });
      }
    }

    let statsCustomerId: string | null = null;
    const updated = await this.prisma.$transaction(async (tx) => {
      let nextStockDeductedAt: Date | null | undefined = undefined;
      const warehouseForStock =
        nextFulfillmentWarehouseId !== undefined
          ? (nextFulfillmentWarehouseId ?? undefined)
          : (existing.fulfillmentWarehouseId ?? undefined);

      if (lineRows) {
        const stillNeedsStockHeld =
          STOCK_CUT_ON_ENTER_STATUSES.has(existing.status) ||
          STOCK_KEEP_DEDUCTED_STATUSES.has(existing.status);

        if (existing.stockDeductedAt) {
          const restockLines = existing.lineItems
            .map((l) => {
              const already =
                (l as { returnedQuantity?: number }).returnedQuantity ?? 0;
              const qty = Math.max(0, l.quantity - already);
              return {
                productId: l.productId,
                variantId: l.variantId,
                quantity: qty,
                productName: l.productName,
              };
            })
            .filter((l) => l.quantity > 0);
          if (restockLines.length > 0) {
            await this.inventory.applyOrderStockDeltas(
              tx,
              organizationId,
              restockLines,
              {
                sign: 1,
                orderNumber: existing.orderNumber,
                orderId: existing.id,
                actor: { userId: actor.userId, name: actor.name },
                warehouseId: existing.fulfillmentWarehouseId ?? undefined,
              },
            );
          }
          nextStockDeductedAt = null;
        }

        await tx.orderItem.deleteMany({ where: { orderId: existing.id } });
        await tx.orderItem.createMany({
          data: lineRows.map((l) => ({
            orderId: existing.id,
            organizationId,
            ...l,
          })),
        });

        if (stillNeedsStockHeld) {
          if (!warehouseForStock) {
            throw new BadRequestException(FULFILLMENT_WAREHOUSE_REQUIRED_MSG);
          }
          await this.inventory.applyOrderStockDeltas(
            tx,
            organizationId,
            lineRows.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              quantity: l.quantity,
              productName: l.productName,
            })),
            {
              sign: -1,
              orderNumber: existing.orderNumber,
              orderId: existing.id,
              actor: { userId: actor.userId, name: actor.name },
              warehouseId: warehouseForStock,
            },
          );
          nextStockDeductedAt = new Date();
        }
      }

      const updated = await tx.order.update({
        where: { id: existing.id },
        data: {
          ...(nextStockDeductedAt !== undefined
            ? { stockDeductedAt: nextStockDeductedAt }
            : {}),
          ...(nextFulfillmentWarehouseId !== undefined
            ? { fulfillmentWarehouseId: nextFulfillmentWarehouseId }
            : {}),
          customerName: input.customerName?.trim() ?? undefined,
          customerPhone: input.customerPhone?.trim() ?? undefined,
          customerEmail:
            input.customerEmail !== undefined
              ? input.customerEmail.trim() || null
              : undefined,
          altMobile:
            input.altMobile !== undefined
              ? input.altMobile.trim() || null
              : undefined,
          shippingAddress: input.shippingAddress?.trim() ?? undefined,
          shippingArea:
            input.district || input.shippingArea ? shippingArea : undefined,
          district:
            resolvedDistrict !== undefined ? resolvedDistrict : undefined,
          source: input.source ?? undefined,
          paymentStatus,
          paymentMethod:
            input.paymentMethod !== undefined ? paymentMethod : undefined,
          deliveryCharge:
            input.deliveryCharge !== undefined ? deliveryCharge : undefined,
          discount:
            input.discount !== undefined || lineRows ? discount : undefined,
          paidAmount: input.paidAmount !== undefined ? paidAmount : undefined,
          amount:
            lineRows ||
            input.discount !== undefined ||
            input.deliveryCharge !== undefined
              ? amount
              : undefined,
          subtotal: lineRows ? subtotal : undefined,
          itemsCount: lineRows
            ? lineRows.reduce((sum, l) => sum + l.quantity, 0)
            : undefined,
          notes:
            input.notes !== undefined ? input.notes.trim() || null : undefined,
          customerNote:
            input.customerNote !== undefined
              ? input.customerNote.trim() || null
              : undefined,
          courierNote:
            input.courierNote !== undefined
              ? input.courierNote.trim() || null
              : undefined,
          packingNote:
            input.packingNote !== undefined
              ? input.packingNote.trim() || null
              : undefined,
          referenceNo:
            input.referenceNo !== undefined
              ? input.referenceNo.trim() || null
              : undefined,
          utmSource:
            input.utmSource !== undefined
              ? input.utmSource.trim() || null
              : undefined,
          utmId:
            input.utmId !== undefined ? input.utmId.trim() || null : undefined,
          utmContent:
            input.utmContent !== undefined
              ? input.utmContent.trim() || null
              : undefined,
          utmCampaign:
            input.utmCampaign !== undefined
              ? input.utmCampaign.trim() || null
              : undefined,
          courierWeightKg:
            input.courierWeightKg !== undefined
              ? input.courierWeightKg === null
                ? null
                : Math.max(0.1, Number(input.courierWeightKg))
              : undefined,
          courierDeliveryType:
            input.courierDeliveryType !== undefined
              ? input.courierDeliveryType === 'express' ||
                input.courierDeliveryType === 'normal'
                ? input.courierDeliveryType
                : null
              : undefined,
          skipFollowup:
            input.skipFollowup !== undefined
              ? Boolean(input.skipFollowup)
              : undefined,
          couponCode:
            input.couponCode !== undefined
              ? input.couponCode.trim() || null
              : undefined,
          customerTag:
            input.customerTag !== undefined
              ? input.customerTag.trim() || null
              : undefined,
          orderTag:
            input.orderTag !== undefined
              ? input.orderTag.trim() || null
              : undefined,
          assignedAgentName:
            input.assignedAgentName !== undefined
              ? input.assignedAgentName.trim() || null
              : undefined,
          assignedUserId:
            input.assignedUserId !== undefined
              ? input.assignedUserId.trim() || null
              : undefined,
          incentiveFlags:
            nextIncentiveFlags === undefined
              ? undefined
              : nextIncentiveFlags === null
                ? Prisma.DbNull
                : nextIncentiveFlags,
          ...(nextEventCredits
            ? { incentiveEventCredits: nextEventCredits }
            : {}),
          employeeTouches: nextEmployeeTouches,
          pathaoCity:
            input.pathaoCity !== undefined
              ? input.pathaoCity.trim() || null
              : undefined,
          pathaoZone:
            input.pathaoZone !== undefined
              ? input.pathaoZone.trim() || null
              : undefined,
          pathaoArea:
            input.pathaoArea !== undefined
              ? input.pathaoArea.trim() || null
              : undefined,
          pathaoCityId:
            input.pathaoCityId !== undefined
              ? input.pathaoCityId === null
                ? null
                : Math.floor(Number(input.pathaoCityId))
              : undefined,
          pathaoZoneId:
            input.pathaoZoneId !== undefined
              ? input.pathaoZoneId === null
                ? null
                : Math.floor(Number(input.pathaoZoneId))
              : undefined,
          pathaoAreaId:
            input.pathaoAreaId !== undefined
              ? input.pathaoAreaId === null
                ? null
                : Math.floor(Number(input.pathaoAreaId))
              : undefined,
          carrybeeCity:
            input.carrybeeCity !== undefined
              ? input.carrybeeCity.trim() || null
              : undefined,
          carrybeeZone:
            input.carrybeeZone !== undefined
              ? input.carrybeeZone.trim() || null
              : undefined,
          carrybeeArea:
            input.carrybeeArea !== undefined
              ? input.carrybeeArea.trim() || null
              : undefined,
          carrybeeCityId:
            input.carrybeeCityId !== undefined
              ? input.carrybeeCityId === null
                ? null
                : Math.floor(Number(input.carrybeeCityId))
              : undefined,
          carrybeeZoneId:
            input.carrybeeZoneId !== undefined
              ? input.carrybeeZoneId === null
                ? null
                : Math.floor(Number(input.carrybeeZoneId))
              : undefined,
          carrybeeAreaId:
            input.carrybeeAreaId !== undefined
              ? input.carrybeeAreaId === null
                ? null
                : Math.floor(Number(input.carrybeeAreaId))
              : undefined,
          attachmentNames:
            input.attachmentNames !== undefined
              ? input.attachmentNames
              : undefined,
          attachmentUrls:
            input.attachmentUrls !== undefined
              ? input.attachmentUrls
              : undefined,
          activities:
            activityCreates.length > 0
              ? { create: activityCreates }
              : undefined,
          ...(isStaffActor && activityCreates.length > 0
            ? {
                memberEditedAt: new Date(),
                ...(!(existing as { memberOpenedAt?: Date | null })
                  .memberOpenedAt
                  ? { memberOpenedAt: new Date() }
                  : {}),
              }
            : {}),
        },
        include: {
          lineItems: { orderBy: { createdAt: 'asc' } },
          activities: { orderBy: { createdAt: 'asc' } },
          fulfillmentWarehouse: { select: { id: true, name: true } },
        },
      });

      // Keep buyer profile in sync so detail-page customer lookup does not
      // overwrite order fields with a stale CRM customer after reload.
      const touchedCustomer =
        input.customerName !== undefined ||
        input.customerPhone !== undefined ||
        input.customerEmail !== undefined ||
        input.altMobile !== undefined ||
        input.shippingAddress !== undefined ||
        input.district !== undefined ||
        input.customerNote !== undefined;
      const nextName = (input.customerName ?? updated.customerName).trim();
      const nextPhone = (input.customerPhone ?? updated.customerPhone).trim();
      if (touchedCustomer && nextName && nextPhone) {
        const customer = await this.customers.ensureFromOrder(
          organizationId,
          {
            name: nextName,
            phone: nextPhone,
            email:
              input.customerEmail !== undefined
                ? input.customerEmail
                : updated.customerEmail,
            altMobile:
              input.altMobile !== undefined
                ? input.altMobile
                : updated.altMobile,
            district: updated.district,
            area: updated.shippingArea,
            address:
              input.shippingAddress !== undefined
                ? input.shippingAddress
                : updated.shippingAddress,
            source: input.source ?? updated.source,
            assignedAgentName:
              input.assignedAgentName !== undefined
                ? input.assignedAgentName
                : updated.assignedAgentName,
            notes:
              input.customerNote !== undefined
                ? input.customerNote
                : updated.customerNote,
          },
          tx,
        );
        statsCustomerId = customer.id;
        if (updated.customerId !== customer.id) {
          await tx.order.update({
            where: { id: updated.id },
            data: { customerId: customer.id },
          });
        }
      }

      return updated;
    });

    if (statsCustomerId) {
      await this.customers.refreshStats(organizationId, statsCustomerId);
    }

    if (input.status && input.status !== existing.status) {
      this.assertHoldRequiresFollowUpDate(input.status, input.followUpDate);
      const detail = await this.updateStatus(
        organizationId,
        updated.id,
        input.status,
        actor,
        {
          followUpDate: input.followUpDate,
          statusReason: input.statusReason,
          requireStatusReason: true,
        },
      );
      await this.orderPayments.ensureForOrder(
        organizationId,
        {
          id: updated.id,
          amount: updated.amount,
          paidAmount: updated.paidAmount,
          paymentStatus: updated.paymentStatus,
          paymentMethod: updated.paymentMethod,
        },
        actor,
      );
      return detail;
    }

    if (existing.status === 'hold' && input.followUpDate?.trim()) {
      const { noteLine } = this.parseFollowUpDateOrThrow(input.followUpDate);
      await this.upsertOrderFollowUpSchedule(
        organizationId,
        updated,
        input.followUpDate,
        actor,
      );
      await this.orderActivity.record({
        organizationId,
        orderId: updated.id,
        type: 'note',
        label: 'Follow-up scheduled',
        description: noteLine,
        actorUserId: actor.userId ?? null,
        actorName: actor.name ?? null,
      });
      this.orderRealtime.publish(organizationId, {
        reason: 'updated',
        orderId: updated.id,
        status: updated.status,
      });
      return this.getById(organizationId, updated.id);
    }

    await this.orderPayments.ensureForOrder(
      organizationId,
      {
        id: updated.id,
        amount: updated.amount,
        paidAmount: updated.paidAmount,
        paymentStatus: updated.paymentStatus,
        paymentMethod: updated.paymentMethod,
      },
      actor,
    );

    this.orderRealtime.publish(organizationId, {
      reason: 'updated',
      orderId: updated.id,
      status: updated.status,
    });
    return this.toDetailEnriched(organizationId, updated);
  }

  /**
   * Hold inventory before calling a courier API (industry-standard: reserve → book).
   * Returns true when this call newly held stock (caller must release on abort).
   */
  private async holdStockForCourierBook(
    organizationId: string,
    order: {
      id: string;
      orderNumber: string;
      stockDeductedAt: Date | null;
      fulfillmentWarehouseId: string | null;
      lineItems: Array<{
        productId: string | null;
        variantId: string | null;
        quantity: number;
        productName: string;
      }>;
    },
    actor: ActorLabel,
  ): Promise<boolean> {
    if (order.stockDeductedAt) return false;

    const warehouseId = await this.resolveFulfillmentWarehouseId(
      organizationId,
      order,
    );

    await this.prisma.$transaction(async (tx) => {
      await this.inventory.applyOrderStockDeltas(
        tx,
        organizationId,
        order.lineItems.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          quantity: l.quantity,
          productName: l.productName,
        })),
        {
          sign: -1,
          orderNumber: order.orderNumber,
          orderId: order.id,
          actor: { userId: actor.userId, name: actor.name },
          warehouseId,
        },
      );
      await tx.order.update({
        where: { id: order.id },
        data: {
          stockDeductedAt: new Date(),
          fulfillmentWarehouseId: warehouseId,
        },
      });
    });
    return true;
  }

  /** Undo a pre-book stock hold when the courier API / CRM persist step fails. */
  private async releaseStockForCourierBook(
    organizationId: string,
    order: {
      id: string;
      orderNumber: string;
      fulfillmentWarehouseId?: string | null;
      lineItems: Array<{
        productId: string | null;
        variantId: string | null;
        quantity: number;
        productName: string;
      }>;
    },
    actor: ActorLabel,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.order.findUnique({
        where: { id: order.id },
        select: { stockDeductedAt: true, fulfillmentWarehouseId: true },
      });
      if (!fresh?.stockDeductedAt) return;

      await this.inventory.applyOrderStockDeltas(
        tx,
        organizationId,
        order.lineItems.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          quantity: l.quantity,
          productName: l.productName,
        })),
        {
          sign: 1,
          orderNumber: order.orderNumber,
          orderId: order.id,
          actor: { userId: actor.userId, name: actor.name },
          warehouseId:
            fresh.fulfillmentWarehouseId ??
            order.fulfillmentWarehouseId ??
            undefined,
        },
      );
      await tx.order.update({
        where: { id: order.id },
        data: { stockDeductedAt: null },
      });
    });
  }

  /**
   * If CRM never saved the consignment, best-effort cancel the remote parcel and
   * release any stock we held in this attempt.
   */
  private async compensateFailedCourierBook(
    organizationId: string,
    order: {
      id: string;
      orderNumber: string;
      lineItems: Array<{
        productId: string | null;
        variantId: string | null;
        quantity: number;
        productName: string;
      }>;
    },
    actor: ActorLabel,
    opts: {
      stockHeldNow: boolean;
      provider: 'pathao' | 'carrybee';
      remoteConsignmentId?: string | null;
    },
  ): Promise<void> {
    const fresh = await this.prisma.order.findUnique({
      where: { id: order.id },
      select: { courierConsignmentId: true },
    });
    if (fresh?.courierConsignmentId) return;

    const remoteId = opts.remoteConsignmentId?.trim();
    if (remoteId) {
      try {
        if (opts.provider === 'pathao') {
          await this.pathao.cancelOrder(
            organizationId,
            remoteId,
            'CRM book aborted after courier accept',
          );
        } else {
          await this.carrybee.cancelOrder(
            organizationId,
            remoteId,
            'CRM book aborted after courier accept',
          );
        }
      } catch {
        // Pathao cancel may be Unauthorized on some accounts — stock still released below.
      }
    }

    if (opts.stockHeldNow) {
      try {
        await this.releaseStockForCourierBook(organizationId, order, actor);
      } catch {
        // Do not mask the original book error.
      }
    }
  }

  /** Persist last courier submit failure so list rows can highlight failed attempts. */
  private async recordCourierSubmitFailure(
    orderId: string,
    organizationId: string,
    error: unknown,
    actor?: ActorLabel,
  ): Promise<void> {
    const message = formatCourierBookError(error);
    try {
      const linked = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { courierConsignmentId: true },
      });
      if (linked?.courierConsignmentId) return;

      await this.prisma.order.update({
        where: { id: orderId },
        data: {
          courierSubmitError: message,
          courierSubmitFailedAt: new Date(),
          activities: {
            create: {
              organizationId,
              type: 'note',
              label: 'Courier submit failed',
              description: message,
              actorUserId: actor?.userId ?? null,
              actorName: actor?.name ?? null,
            },
          },
        },
      });
    } catch (persistError) {
      // Never mask the original book/validation failure with a secondary Prisma error.
      this.logger.warn(
        `recordCourierSubmitFailure skipped for ${orderId}: ${
          persistError instanceof Error
            ? persistError.message
            : String(persistError)
        }`,
      );
      // Fallback when client is stale but DB columns exist (post migrate).
      try {
        await this.prisma.$executeRaw`
          UPDATE "Order"
          SET
            "courierSubmitError" = ${message},
            "courierSubmitFailedAt" = ${new Date()}
          WHERE id = ${orderId}
            AND "courierConsignmentId" IS NULL
        `;
      } catch (rawError) {
        this.logger.warn(
          `recordCourierSubmitFailure raw fallback failed for ${orderId}: ${
            rawError instanceof Error ? rawError.message : String(rawError)
          }`,
        );
      }
    }
  }

  /**
   * Book order on Pathao sandbox/live.
   * amount_to_collect = due; success → status in_courier.
   * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
   */
  private assertCourierBookable(order: {
    status: string;
    deletedAt: Date | null;
    courierConsignmentId: string | null;
    courierProvider: string | null;
  }): void {
    if (order.deletedAt) {
      throw new BadRequestException(
        'Deleted orders cannot be booked — restore it first',
      );
    }
    if (order.status === 'cancelled') {
      throw new BadRequestException('Cancelled orders cannot be booked');
    }
    if (order.status === INCOMPLETE_ORDER_STATUS) {
      throw new BadRequestException(
        'Incomplete orders cannot be booked — move it to a confirmed status first',
      );
    }
    if (order.courierConsignmentId) {
      throw new BadRequestException(
        `Already booked with ${order.courierProvider ?? 'courier'} (${order.courierConsignmentId})`,
      );
    }
  }

  async bookWithPathao(
    organizationId: string,
    idOrNumber: string,
    actor: ActorLabel,
    routingOverride?: RoutingOverrideInput,
    loadMemo?: Map<string, number>,
  ): Promise<OrderDetail> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: {
        lineItems: { orderBy: { createdAt: 'asc' } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!existing) throw new NotFoundException('Order not found');

    let stockHeldNow = false;
    let remoteConsignmentId: string | null = null;
    try {
      this.assertCourierBookable(existing);
      const address = existing.shippingAddress?.trim() ?? '';
      // Pathao accepts address-only booking (city/zone/area optional — API can auto-detect).
      if (address.length < 10) {
        throw new BadRequestException(
          'Add a delivery address (min 10 characters) before booking with Pathao',
        );
      }

      const phoneDigits = existing.customerPhone.replace(/\D/g, '');
      const phone =
        phoneDigits.length === 11
          ? phoneDigits
          : phoneDigits.length === 10
            ? `0${phoneDigits}`
            : phoneDigits.slice(-11);
      if (phone.length !== 11) {
        throw new BadRequestException(
          'Customer phone must be an 11-digit Bangladesh number for Pathao',
        );
      }

      const due = Math.max(0, existing.amount - (existing.paidAmount ?? 0));
      const itemQuantity = Math.max(
        1,
        existing.lineItems.reduce((sum, l) => sum + l.quantity, 0),
      );
      const itemDescription = existing.lineItems
        .map((l) =>
          l.variationLabel
            ? `${l.productName} (${l.variationLabel})`
            : l.productName,
        )
        .slice(0, 5)
        .join(', ')
        .slice(0, 200);

      const itemWeightKg = await this.resolveCourierWeightKg(
        organizationId,
        existing,
      );
      const deliveryType = this.resolvePathaoDeliveryType(
        (existing as { courierDeliveryType?: string | null })
          .courierDeliveryType,
      );

      const storeId = await this.pathao.resolveStoreId(organizationId);

      stockHeldNow = await this.holdStockForCourierBook(
        organizationId,
        existing,
        actor,
      );

      const booked = await this.pathao.createOrder(organizationId, {
        storeId,
        merchantOrderId: existing.orderNumber,
        recipientName: existing.customerName.trim().slice(0, 100),
        recipientPhone: phone,
        recipientSecondaryPhone: (() => {
          const alt = existing.altMobile?.replace(/\D/g, '') ?? '';
          const normalized =
            alt.length === 11
              ? alt
              : alt.length === 10
                ? `0${alt}`
                : alt.slice(-11);
          return normalized.length === 11 ? normalized : undefined;
        })(),
        recipientAddress: address.slice(0, 220),
        recipientCity: existing.pathaoCityId ?? undefined,
        recipientZone: existing.pathaoZoneId ?? undefined,
        recipientArea: existing.pathaoAreaId ?? undefined,
        deliveryType,
        specialInstruction: existing.courierNote?.trim() || undefined,
        itemQuantity,
        itemWeight: itemWeightKg,
        itemDescription: itemDescription || existing.orderNumber,
        amountToCollect: due,
      });
      remoteConsignmentId = booked.consignmentId;

      const mapped = await this.courierIntegrations.resolveStatusMapping(
        organizationId,
        'pathao',
        booked.orderStatus || 'pending',
      );
      const logistic = await this.logisticFieldsForBook(
        organizationId,
        existing,
        routingOverride,
        loadMemo,
      );

      await this.prisma.order.update({
        where: { id: existing.id },
        data: {
          courierProvider: 'pathao',
          courierConsignmentId: booked.consignmentId,
          courierTrackingCode: booked.consignmentId,
          courierCollectAmount: due,
          courierBookedAt: new Date(),
          courierStatus: mapped.label,
          courierStatusSlug: mapped.slug,
          courierStatusSyncedAt: new Date(),
          courierSubmitError: null,
          courierSubmitFailedAt: null,
          ...logistic,
          activities: {
            create: {
              organizationId,
              type: 'note',
              label: 'Booked with Pathao',
              description: `Consignment ${booked.consignmentId} · collect ৳${due}`,
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? null,
            },
          },
        },
      });

      // Stock already held — status move will not cut again.
      return this.updateStatus(
        organizationId,
        existing.id,
        'in_courier',
        actor,
      );
    } catch (error) {
      if (!existing.courierConsignmentId) {
        await this.compensateFailedCourierBook(
          organizationId,
          existing,
          actor,
          {
            stockHeldNow,
            provider: 'pathao',
            remoteConsignmentId,
          },
        );
        // "Already booked" is not a failed submit of an unbooked order.
        if (!isAlreadyBookedCourierError(error)) {
          await this.recordCourierSubmitFailure(
            existing.id,
            organizationId,
            error,
            actor,
          );
        }
      }
      throw error;
    }
  }

  async syncPathaoStatus(
    organizationId: string,
    idOrNumber: string,
  ): Promise<OrderDetail> {
    await this.pathaoSync.syncOrder(organizationId, idOrNumber);
    return this.getByIdOrNumber(organizationId, idOrNumber);
  }

  /**
   * Book order on Carrybee sandbox/live.
   * collectable_amount = due; success → status in_courier.
   * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
   */
  async bookWithCarrybee(
    organizationId: string,
    idOrNumber: string,
    actor: ActorLabel,
    routingOverride?: RoutingOverrideInput,
    loadMemo?: Map<string, number>,
  ): Promise<OrderDetail> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      include: {
        lineItems: { orderBy: { createdAt: 'asc' } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!existing) throw new NotFoundException('Order not found');

    let stockHeldNow = false;
    let remoteConsignmentId: string | null = null;
    try {
      this.assertCourierBookable(existing);
      // Carrybee accepts address-only booking (city/zone optional — API auto-resolves).
      if (
        !existing.shippingAddress?.trim() ||
        existing.shippingAddress.trim().length < 10
      ) {
        throw new BadRequestException(
          'Shipping address must be at least 10 characters for Carrybee',
        );
      }

      const phoneDigits = existing.customerPhone.replace(/\D/g, '');
      const phone =
        phoneDigits.length === 11
          ? phoneDigits
          : phoneDigits.length === 10
            ? `0${phoneDigits}`
            : phoneDigits.slice(-11);
      if (phone.length !== 11) {
        throw new BadRequestException(
          'Customer phone must be an 11-digit Bangladesh number for Carrybee',
        );
      }

      const due = Math.max(0, existing.amount - (existing.paidAmount ?? 0));
      const itemQuantity = Math.max(
        1,
        existing.lineItems.reduce((sum, l) => sum + l.quantity, 0),
      );
      const itemDescription = existing.lineItems
        .map((l) =>
          l.variationLabel
            ? `${l.productName} (${l.variationLabel})`
            : l.productName,
        )
        .slice(0, 5)
        .join(', ')
        .slice(0, 200);

      const itemWeightKg = await this.resolveCourierWeightKg(
        organizationId,
        existing,
      );
      const itemWeightGrams = Math.max(1, Math.round(itemWeightKg * 1000));
      const deliveryType = this.resolveCarrybeeDeliveryType(
        (existing as { courierDeliveryType?: string | null })
          .courierDeliveryType,
      );

      const storeId = await this.carrybee.assertStoreReady(organizationId);

      stockHeldNow = await this.holdStockForCourierBook(
        organizationId,
        existing,
        actor,
      );

      const booked = await this.carrybee.createOrder(organizationId, {
        storeId,
        merchantOrderId: existing.orderNumber,
        recipientName: existing.customerName.trim().slice(0, 99),
        recipientPhone: phone,
        recipientSecondaryPhone: (() => {
          const alt = existing.altMobile?.replace(/\D/g, '') ?? '';
          const normalized =
            alt.length === 11
              ? alt
              : alt.length === 10
                ? `0${alt}`
                : alt.slice(-11);
          return normalized.length === 11 ? normalized : undefined;
        })(),
        recipientAddress: existing.shippingAddress.trim().slice(0, 200),
        cityId: existing.carrybeeCityId ?? undefined,
        zoneId: existing.carrybeeZoneId ?? undefined,
        areaId: existing.carrybeeAreaId ?? undefined,
        deliveryType,
        specialInstruction: existing.courierNote?.trim() || undefined,
        itemQuantity,
        itemWeight: itemWeightGrams,
        productDescription: itemDescription || existing.orderNumber,
        collectableAmount: due,
      });
      remoteConsignmentId = booked.consignmentId;

      const mapped = await this.courierIntegrations.resolveStatusMapping(
        organizationId,
        'carrybee',
        'created',
      );
      const logistic = await this.logisticFieldsForBook(
        organizationId,
        existing,
        routingOverride,
        loadMemo,
      );

      await this.prisma.order.update({
        where: { id: existing.id },
        data: {
          courierProvider: 'carrybee',
          courierConsignmentId: booked.consignmentId,
          courierTrackingCode: booked.consignmentId,
          courierCollectAmount: due,
          courierBookedAt: new Date(),
          courierStatus: mapped.label,
          courierStatusSlug: mapped.slug,
          courierStatusSyncedAt: new Date(),
          courierSubmitError: null,
          courierSubmitFailedAt: null,
          ...logistic,
          activities: {
            create: {
              organizationId,
              type: 'note',
              label: 'Booked with Carrybee',
              description: `Consignment ${booked.consignmentId} · collect ৳${due}`,
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? null,
            },
          },
        },
      });

      // Stock already held — status move will not cut again.
      return this.updateStatus(
        organizationId,
        existing.id,
        'in_courier',
        actor,
      );
    } catch (error) {
      if (!existing.courierConsignmentId) {
        await this.compensateFailedCourierBook(
          organizationId,
          existing,
          actor,
          {
            stockHeldNow,
            provider: 'carrybee',
            remoteConsignmentId,
          },
        );
        if (!isAlreadyBookedCourierError(error)) {
          await this.recordCourierSubmitFailure(
            existing.id,
            organizationId,
            error,
            actor,
          );
        }
      }
      throw error;
    }
  }

  /**
   * Cancel remote Pathao/Carrybee consignment and clear local courier link.
   * Does not cancel the CRM order — use Cancel order for that.
   * If status is in_courier, moves back to confirmed so the order can be rebooked.
   */
  async cancelCourierShipment(
    organizationId: string,
    idOrNumber: string,
    actor: ActorLabel,
    reason = 'Cancelled from CRM',
  ): Promise<OrderDetail> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
    });
    if (!existing) throw new NotFoundException('Order not found');
    if (!existing.courierConsignmentId || !existing.courierProvider) {
      throw new BadRequestException(
        'No courier booking to cancel on this order',
      );
    }

    const remote = await this.cancelRemoteCourierOrThrow(
      organizationId,
      existing,
      {
        reason,
      },
    );

    await this.prisma.order.update({
      where: { id: existing.id },
      data: {
        ...this.courierClearFields(),
        activities: {
          create: {
            organizationId,
            type: 'note',
            label: 'Courier cancelled',
            description: remote.consignmentId
              ? `Cancelled ${remote.provider} consignment ${remote.consignmentId}`
              : 'Courier consignment cancelled',
            actorUserId: actor.userId ?? null,
            actorName: actor.name ?? null,
          },
        },
      },
    });

    if (existing.status === 'in_courier') {
      return this.updateStatus(organizationId, existing.id, 'confirmed', actor);
    }
    return this.getById(organizationId, existing.id);
  }

  /**
   * Clear local courier fields. Tries remote cancel first; force-clear only when
   * confirmRemoteCancelled is true (parcel already cancelled in courier panel).
   */
  async unlinkCourierShipment(
    organizationId: string,
    idOrNumber: string,
    actor: ActorLabel,
    opts?: { confirmRemoteCancelled?: boolean },
  ): Promise<OrderDetail> {
    const existing = await this.prisma.order.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
    });
    if (!existing) throw new NotFoundException('Order not found');
    const hadLink = Boolean(
      existing.courierProvider ||
        existing.courierConsignmentId ||
        existing.courierTrackingCode,
    );
    if (!hadLink) {
      throw new BadRequestException('No courier link to unlink on this order');
    }

    const prev = [
      existing.courierProvider,
      existing.courierConsignmentId ?? existing.courierTrackingCode,
    ]
      .filter(Boolean)
      .join(' · ');

    let clearedAfterRemoteCancel = false;
    if (existing.courierConsignmentId && existing.courierProvider) {
      try {
        await this.cancelRemoteCourierOrThrow(organizationId, existing, {
          reason: 'Unlinked from CRM',
        });
        clearedAfterRemoteCancel = true;
      } catch (error) {
        if (!opts?.confirmRemoteCancelled) {
          const msg = error instanceof Error ? error.message : String(error);
          throw new BadRequestException(
            `${msg} Use Cancel Courier to cancel the real shipment, or confirm the parcel is already cancelled in the courier panel to force-unlink.`,
          );
        }
      }
    } else if (!opts?.confirmRemoteCancelled) {
      throw new BadRequestException(
        'Confirm the parcel is already cancelled in the courier panel before force-unlinking a local-only link.',
      );
    }

    await this.prisma.order.update({
      where: { id: existing.id },
      data: {
        ...this.courierClearFields(),
        activities: {
          create: {
            organizationId,
            type: 'note',
            label: clearedAfterRemoteCancel
              ? 'Courier cancelled and unlinked'
              : 'Courier force-unlinked',
            description: clearedAfterRemoteCancel
              ? prev
                ? `Cancelled remotely then cleared local link (${prev}).`
                : 'Cancelled remotely then cleared local courier link.'
              : prev
                ? `Force-cleared local link (${prev}). Remote cancel was skipped/failed — confirm parcel status in courier panel.`
                : 'Force-cleared local courier link. Confirm parcel status in courier panel.',
            actorUserId: actor.userId ?? null,
            actorName: actor.name ?? null,
          },
        },
      },
    });

    if (existing.status === 'in_courier' && clearedAfterRemoteCancel) {
      return this.updateStatus(organizationId, existing.id, 'confirmed', actor);
    }
    return this.getById(organizationId, existing.id);
  }

  private courierClearFields() {
    return {
      courierProvider: null as null,
      courierConsignmentId: null as null,
      courierTrackingCode: null as null,
      courierCollectAmount: null as null,
      courierBookedAt: null as null,
      courierStatus: null as null,
      courierStatusSlug: null as null,
      courierStatusSyncedAt: null as null,
      courierSubmitError: null as null,
      courierSubmitFailedAt: null as null,
    };
  }

  /** Pathao: 48 = Normal, 12 = On Demand / Express. */
  private resolvePathaoDeliveryType(value?: string | null): number {
    return value === 'express' ? 12 : 48;
  }

  /** Carrybee: 1 = Normal, 2 = Express (when supported). */
  private resolveCarrybeeDeliveryType(value?: string | null): number {
    return value === 'express' ? 2 : 1;
  }

  /**
   * Package weight in kg: order override → sum(variant.weightKg × qty) → 0.5 minimum.
   */
  private async resolveCourierWeightKg(
    organizationId: string,
    order: {
      courierWeightKg?: number | null;
      lineItems: Array<{ variantId?: string | null; quantity: number }>;
    },
  ): Promise<number> {
    const override = order.courierWeightKg;
    if (override != null && Number(override) > 0) {
      return Math.max(0.5, Number(override));
    }

    const variantIds = [
      ...new Set(
        order.lineItems
          .map((l) => l.variantId?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (!variantIds.length) return 0.5;

    const variants = await this.prisma.productVariant.findMany({
      where: { organizationId, id: { in: variantIds } },
      select: { id: true, weightKg: true },
    });
    const weightById = new Map(
      variants.map((v) => [
        v.id,
        Number((v as { weightKg?: number }).weightKg ?? 0.5) || 0.5,
      ]),
    );

    let total = 0;
    let matched = false;
    for (const line of order.lineItems) {
      const id = line.variantId?.trim();
      if (!id) continue;
      const unit = weightById.get(id);
      if (unit == null) continue;
      total += unit * Math.max(1, line.quantity);
      matched = true;
    }

    return Math.max(0.5, matched ? total : 0.5);
  }

  private isRemoteCourierAlreadyGone(message: string): boolean {
    return /already\s*cancel|not\s*found|does\s*not\s*exist|no longer|already\s*been\s*cancel/i.test(
      message,
    );
  }

  private isRemoteCourierCancelledStatus(
    status: string,
    slug?: string,
  ): boolean {
    return isPathaoCancelledStatus(status, slug);
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Pathao status can lag a second or two after cancel — poll briefly before failing.
   */
  private async waitForPathaoCancelled(
    organizationId: string,
    consignmentId: string,
  ): Promise<{ orderStatus: string; orderStatusSlug?: string }> {
    const delaysMs = [0, 700, 1500, 2500];
    let last: { orderStatus: string; orderStatusSlug?: string } | null = null;
    for (const delay of delaysMs) {
      if (delay > 0) await this.sleep(delay);
      last = await this.pathao.getOrderInfo(organizationId, consignmentId);
      if (
        this.isRemoteCourierCancelledStatus(
          last.orderStatus,
          last.orderStatusSlug,
        )
      ) {
        return last;
      }
    }
    throw new BadRequestException(
      `Pathao still shows “${last?.orderStatus || last?.orderStatusSlug || 'active'}” for ${consignmentId}. Cancel it in the Pathao panel, then use Unlink if needed.`,
    );
  }

  private async cancelRemoteCourierOrThrow(
    organizationId: string,
    order: {
      courierProvider?: string | null;
      courierConsignmentId?: string | null;
    },
    opts: { reason: string },
  ): Promise<{ provider: string; consignmentId: string }> {
    const consignmentId = order.courierConsignmentId?.trim() ?? '';
    const provider = (order.courierProvider ?? '').trim().toLowerCase();
    if (!consignmentId || !provider) {
      throw new BadRequestException('No courier booking to cancel');
    }

    try {
      if (provider === 'pathao') {
        try {
          await this.pathao.cancelOrder(
            organizationId,
            consignmentId,
            opts.reason,
          );
        } catch (cancelErr) {
          const cancelMsg =
            cancelErr instanceof Error ? cancelErr.message : String(cancelErr);
          // Some Pathao apps return Unauthorized on cancel but the parcel may
          // already be cancelled in the merchant panel — verify before failing.
          if (/unauthorized/i.test(cancelMsg)) {
            try {
              await this.waitForPathaoCancelled(organizationId, consignmentId);
              return { provider, consignmentId };
            } catch {
              throw new BadRequestException(
                `Pathao cancel API Unauthorized for ${consignmentId}. If the parcel is already cancelled in the Pathao panel, use Unlink. Otherwise ask Pathao to enable cancel on your developer app.`,
              );
            }
          }
          throw cancelErr;
        }
        await this.waitForPathaoCancelled(organizationId, consignmentId);
      } else if (provider === 'carrybee') {
        await this.carrybee.cancelOrder(
          organizationId,
          consignmentId,
          opts.reason,
        );
        try {
          const details = await this.carrybee.getOrderDetails(
            organizationId,
            consignmentId,
          );
          if (
            details.transferStatus &&
            !this.isRemoteCourierCancelledStatus(details.transferStatus)
          ) {
            throw new BadRequestException(
              `Carrybee still shows “${details.transferStatus}” for ${consignmentId}. Cancel it in the Carrybee panel, then use Unlink if needed.`,
            );
          }
        } catch (e) {
          if (e instanceof BadRequestException) throw e;
          // Some Carrybee accounts omit status on cancel — accept API success.
        }
      } else {
        throw new BadRequestException(
          `Cannot cancel unsupported courier provider: ${provider}`,
        );
      }
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (!this.isRemoteCourierAlreadyGone(msg)) {
        throw new BadRequestException(
          `Courier cancel failed (${provider} ${consignmentId}): ${msg}. Cancel it in the courier panel, or use Courier Unlink only if it is already cancelled there.`,
        );
      }
    }

    return { provider, consignmentId };
  }

  async syncCarrybeeStatus(
    organizationId: string,
    idOrNumber: string,
  ): Promise<OrderDetail> {
    await this.carrybeeSync.syncOrder(organizationId, idOrNumber);
    return this.getByIdOrNumber(organizationId, idOrNumber);
  }

  private resolvePaymentStatus(
    explicit: PaymentStatus | undefined,
    paymentMethod: string | null,
    paidAmount: number,
    amount: number,
  ): PaymentStatus {
    if (explicit) return explicit;
    if (paymentMethod === 'paid' || (amount > 0 && paidAmount >= amount))
      return 'paid';
    if (paidAmount > 0) return 'partial';
    return 'cod';
  }

  /**
   * Next plain numeric order number (000001…).
   * Must run inside a transaction that already holds the org advisory lock.
   * Counts soft-deleted rows too — unique(organizationId, orderNumber) still
   * applies in the recycle bin, so reusing those numbers breaks Woo ingest.
   */
  async nextOrderNumber(
    organizationId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    await db.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${`laam-ord:${organizationId}`}))
    `;
    const rows = await db.$queryRaw<Array<{ maxSeq: bigint | number | null }>>`
      SELECT MAX(
        CASE
          WHEN o."orderNumber" ~ '^[0-9]+$'
          THEN CAST(o."orderNumber" AS BIGINT)
          ELSE NULL
        END
      ) AS "maxSeq"
      FROM "Order" o
      WHERE o."organizationId" = ${organizationId}
    `;
    const maxSeq = Number(rows[0]?.maxSeq ?? 0);
    const seq = Number.isFinite(maxSeq) && maxSeq > 0 ? maxSeq + 1 : 1;
    // 6 digits now; past 999999 padStart naturally grows (1000000, ...).
    return String(seq).padStart(6, '0');
  }

  /** BD phone formats that may appear on Order.customerPhone for one identity. */
  private bdPhoneVariants(raw: string): string[] {
    const key = normalizeBdPhone(raw);
    if (!key) return raw.trim() ? [raw.trim()] : [];
    const out = new Set<string>([key, raw.trim()]);
    if (key.length === 11 && key.startsWith('01')) {
      out.add(`880${key.slice(1)}`);
      out.add(`+880${key.slice(1)}`);
    }
    return [...out].filter(Boolean);
  }

  /**
   * Per-phone hints for Incomplete agents: last real order + any “not
   * conversion” (exclude) status order. Matched by normalized mobile.
   */
  private async loadCustomerOrderHintsByPhones(
    organizationId: string,
    phones: string[],
    excludeStatusSlugs: string[],
  ): Promise<
    Map<
      string,
      {
        lastOrderedAt?: string;
        notConversionStatus?: string;
      }
    >
  > {
    const result = new Map<
      string,
      { lastOrderedAt?: string; notConversionStatus?: string }
    >();
    if (phones.length === 0) return result;

    const keyToRaws = new Map<string, string[]>();
    const allVariants = new Set<string>();
    for (const phone of phones) {
      const key = normalizeBdPhone(phone);
      if (!key) continue;
      const list = keyToRaws.get(key) ?? [];
      list.push(phone);
      keyToRaws.set(key, list);
      for (const v of this.bdPhoneVariants(phone)) allVariants.add(v);
    }
    const keys = [...keyToRaws.keys()];
    if (keys.length === 0) return result;

    const customers = await this.prisma.customer.findMany({
      where: { organizationId, phoneNormalized: { in: keys } },
      select: { id: true, phoneNormalized: true },
    });
    const customerIds = customers.map((c) => c.id);
    const customerKeyById = new Map(
      customers.map((c) => [c.id, c.phoneNormalized]),
    );

    const exclude = [
      ...new Set(
        excludeStatusSlugs
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s && s !== INCOMPLETE_ORDER_STATUS),
      ),
    ];

    const related = await this.prisma.order.findMany({
      where: {
        organizationId,
        deletedAt: null,
        OR: [
          ...(customerIds.length
            ? [{ customerId: { in: customerIds } }]
            : []),
          ...(allVariants.size
            ? [{ customerPhone: { in: [...allVariants] } }]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        customerPhone: true,
        customerId: true,
        createdAt: true,
        incompleteResolvedAt: true,
      },
      take: Math.min(2000, Math.max(200, keys.length * 40)),
    });

    type Acc = {
      lastOrderedAt?: Date;
      notConversionStatus?: string;
      notConversionAt?: Date;
    };
    const byKey = new Map<string, Acc>();

    const resolveKey = (row: {
      customerPhone: string;
      customerId: string | null;
    }): string | null => {
      if (row.customerId) {
        const fromCustomer = customerKeyById.get(row.customerId);
        if (fromCustomer) return fromCustomer;
      }
      return normalizeBdPhone(row.customerPhone) || null;
    };

    for (const row of related) {
      const key = resolveKey(row);
      if (!key || !keyToRaws.has(key)) continue;
      const status = row.status.trim().toLowerCase();
      const acc = byKey.get(key) ?? {};
      const isExclude = exclude.includes(status);
      const isIncomplete = status === INCOMPLETE_ORDER_STATUS;

      if (!isIncomplete && !isExclude && !acc.lastOrderedAt) {
        // Prefer convert/submit time when the row left Incomplete.
        acc.lastOrderedAt = row.incompleteResolvedAt ?? row.createdAt;
      }
      if (isExclude && !acc.notConversionStatus) {
        acc.notConversionStatus = status;
        acc.notConversionAt = row.createdAt;
      }
      byKey.set(key, acc);
    }

    for (const [key, raws] of keyToRaws) {
      const acc = byKey.get(key);
      if (!acc) continue;
      const hint = {
        lastOrderedAt: acc.lastOrderedAt?.toISOString(),
        notConversionStatus: acc.notConversionStatus,
      };
      for (const raw of raws) result.set(raw, hint);
    }

    return result;
  }

  private async loadShopCourierByPhones(
    organizationId: string,
    phones: string[],
  ): Promise<Map<string, CourierShopStats>> {
    const result = new Map<string, CourierShopStats>();
    if (phones.length === 0) return result;

    const normalizedToRaw = new Map<string, string[]>();
    for (const phone of phones) {
      const key = normalizeBdPhone(phone);
      if (!key) continue;
      const list = normalizedToRaw.get(key) ?? [];
      list.push(phone);
      normalizedToRaw.set(key, list);
    }
    const keys = [...normalizedToRaw.keys()];
    if (keys.length === 0) return result;

    const customers = await this.prisma.customer.findMany({
      where: { organizationId, phoneNormalized: { in: keys } },
      select: { phoneNormalized: true, orderCount: true, deliveredCount: true },
    });

    for (const c of customers) {
      const shop = { to: c.orderCount, co: c.deliveredCount };
      for (const raw of normalizedToRaw.get(c.phoneNormalized) ?? []) {
        result.set(raw, shop);
      }
    }

    const missing = phones.filter((p) => !result.has(p));
    if (missing.length === 0) return result;

    const orders = await this.prisma.order.findMany({
      where: {
        organizationId,
        customerPhone: { in: missing },
        deletedAt: null,
      },
      select: { customerPhone: true, status: true },
    });

    const agg = new Map<string, CourierShopStats>();
    for (const o of orders) {
      const cur = agg.get(o.customerPhone) ?? { to: 0, co: 0 };
      cur.to += 1;
      if (o.status === 'delivered' || o.status === 'completed') cur.co += 1;
      agg.set(o.customerPhone, cur);
    }
    for (const [phone, stats] of agg) {
      result.set(phone, stats);
    }

    for (const phone of missing) {
      if (!result.has(phone)) result.set(phone, { to: 0, co: 0 });
    }

    return result;
  }

  private async assertActiveWarehouse(
    organizationId: string,
    warehouseId: string,
  ): Promise<{ id: string; name: string }> {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, organizationId, isActive: true },
      select: { id: true, name: true },
    });
    if (!warehouse) {
      throw new BadRequestException('Select a valid fulfillment warehouse');
    }
    return warehouse;
  }

  /**
   * Resolves warehouse for stock cut. Optional override is persisted when stock
   * has not been deducted yet. After deduction, warehouse is locked.
   * When no warehouse is set, org default warehouse is used (warehouse UI hidden).
   */
  private async resolveFulfillmentWarehouseId(
    organizationId: string,
    order: {
      id: string;
      fulfillmentWarehouseId: string | null;
      stockDeductedAt: Date | null;
    },
    override?: string | null,
  ): Promise<string> {
    const trimmedOverride = override?.trim() || undefined;
    if (order.stockDeductedAt) {
      if (
        trimmedOverride &&
        order.fulfillmentWarehouseId &&
        trimmedOverride !== order.fulfillmentWarehouseId
      ) {
        throw new BadRequestException(
          'Cannot change fulfillment warehouse after stock was deducted',
        );
      }
      if (order.fulfillmentWarehouseId) {
        return order.fulfillmentWarehouseId;
      }
      const fallback = await this.inventory.ensureDefaultWarehouseId(organizationId);
      return fallback;
    }

    const warehouseId =
      trimmedOverride ||
      order.fulfillmentWarehouseId ||
      (await this.inventory.ensureDefaultWarehouseId(organizationId));
    await this.assertActiveWarehouse(organizationId, warehouseId);
    return warehouseId;
  }

  private toListItem(
    row: {
      id: string;
      orderNumber: string;
      status: string;
      customerName: string;
      customerPhone: string;
      source: string;
      itemsCount: number;
      amount: number;
      paymentStatus: string;
      assignedAgentName: string | null;
      shippingArea: string;
      createdAt: Date;
      updatedAt: Date;
      courierBookedAt?: Date | null;
      shippingAddress?: string | null;
      subtotal?: number;
      discount?: number;
      paidAmount?: number;
      notes?: string | null;
      lineItems?: Array<{
        productId?: string | null;
        productName: string;
        variationLabel?: string | null;
        sku: string | null;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }>;
    },
    imageByProductId?: Map<string, string | undefined>,
    courier?: OrderCourierStats,
    dates?: {
      followUpDueAt?: string;
      followUpSetAt?: string;
    },
    courierShop?: CourierShopStats,
    teamByUserId?: Map<
      string,
      { teamId: string | null; teamName: string | null }
    >,
    teamNameById?: Map<string, string>,
    customerOrderHint?: {
      lastOrderedAt?: string;
      notConversionStatus?: string;
      isNotConversion?: boolean;
    },
  ): OrderListItem {
    const incompleteAt = (row as { incompleteAt?: Date | null }).incompleteAt;
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      status: row.status as OrderStatusType,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      source: row.source as OrderSource,
      itemsCount: row.itemsCount,
      amount: row.amount,
      paymentStatus: row.paymentStatus as PaymentStatus,
      assignedAgentName: row.assignedAgentName ?? undefined,
      assignedUserId:
        (row as { assignedUserId?: string | null }).assignedUserId ?? undefined,
      logisticAssignedUserId:
        (row as { logisticAssignedUserId?: string | null })
          .logisticAssignedUserId ?? undefined,
      logisticAssignedAgentName:
        (row as { logisticAssignedAgentName?: string | null })
          .logisticAssignedAgentName ?? undefined,
      shippingArea: row.shippingArea,
      incompleteReason:
        row.status === INCOMPLETE_ORDER_STATUS
          ? ((row as { incompleteReason?: string | null }).incompleteReason ??
            'other')
          : undefined,
      landingUrl:
        (row as { landingUrl?: string | null }).landingUrl?.trim() || undefined,
      externalStatus:
        (row as { externalStatus?: string | null }).externalStatus ?? undefined,
      incompleteAt: incompleteAt ? incompleteAt.toISOString() : undefined,
      customerLastOrderedAt: customerOrderHint?.lastOrderedAt,
      customerNotConversionStatus: customerOrderHint?.notConversionStatus,
      isNotConversion: customerOrderHint?.isNotConversion,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      followUpDueAt: dates?.followUpDueAt,
      followUpSetAt: dates?.followUpSetAt,
      statusReason:
        (row as { statusReason?: string | null }).statusReason ?? undefined,
      statusReasonLabel:
        (row as { statusReasonLabel?: string | null }).statusReasonLabel ??
        undefined,
      courierBookedAt: row.courierBookedAt
        ? row.courierBookedAt.toISOString()
        : undefined,
      recoveredFromIncomplete: isRecoveredFromIncomplete(
        row as {
          incompleteResolvedAt?: Date | null;
          incompleteResolvedVia?: string | null;
        },
      ),
      products: (row.lineItems ?? []).map((l) => ({
        name: l.productName,
        variationLabel: l.variationLabel ?? undefined,
        sku: l.sku ?? undefined,
        quantity: l.quantity,
        price: l.unitPrice,
        imageUrl:
          (l.productId && imageByProductId?.get(l.productId)) || undefined,
      })),
      shippingAddress: row.shippingAddress ?? row.shippingArea,
      subtotal: row.subtotal ?? row.amount,
      discount: row.discount ?? 0,
      paidAmount: row.paidAmount ?? 0,
      hasNote: Boolean(row.notes?.trim()),
      lastNotePreview: row.notes?.trim() || undefined,
      courierProvider:
        (row as { courierProvider?: string | null }).courierProvider ??
        undefined,
      courierStatus:
        (row as { courierStatus?: string | null }).courierStatus ?? undefined,
      courierStatusSlug:
        (row as { courierStatusSlug?: string | null }).courierStatusSlug ??
        undefined,
      courierConsignmentId:
        (row as { courierConsignmentId?: string | null })
          .courierConsignmentId ?? undefined,
      memberEngagement: (() => {
        const edited = (row as { memberEditedAt?: Date | null }).memberEditedAt;
        const opened = (row as { memberOpenedAt?: Date | null }).memberOpenedAt;
        if (edited) return 'edited' as const;
        if (opened) return 'opened' as const;
        return undefined;
      })(),
      employeeTouches: this.resolveEmployeeTouchesForRow(
        {
          assignedUserId: (row as { assignedUserId?: string | null })
            .assignedUserId,
          assignedAgentName: row.assignedAgentName,
          logisticAssignedUserId: (
            row as { logisticAssignedUserId?: string | null }
          ).logisticAssignedUserId,
          logisticAssignedAgentName: (
            row as { logisticAssignedAgentName?: string | null }
          ).logisticAssignedAgentName,
          orderCreditUserId: (
            row as { orderCreditUserId?: string | null }
          ).orderCreditUserId,
          orderCreditAgentName: (
            row as { orderCreditAgentName?: string | null }
          ).orderCreditAgentName,
          incentiveEventCredits: (row as { incentiveEventCredits?: unknown })
            .incentiveEventCredits,
          employeeTouches: (row as { employeeTouches?: unknown })
            .employeeTouches,
        },
        teamByUserId,
        teamNameById,
      ),
      courierSubmitFailed: Boolean(
        (row as { courierSubmitFailedAt?: Date | null })
          .courierSubmitFailedAt ||
          (
            row as { courierSubmitError?: string | null }
          ).courierSubmitError?.trim(),
      ),
      courierSubmitError:
        (
          row as { courierSubmitError?: string | null }
        ).courierSubmitError?.trim() || undefined,
      fulfillmentWarehouseId:
        (row as { fulfillmentWarehouseId?: string | null })
          .fulfillmentWarehouseId ??
        (row as { fulfillmentWarehouse?: { id: string } | null })
          .fulfillmentWarehouse?.id ??
        undefined,
      fulfillmentWarehouseName:
        (row as { fulfillmentWarehouse?: { name: string } | null })
          .fulfillmentWarehouse?.name ?? undefined,
      stockDeducted: Boolean(
        (row as { stockDeductedAt?: Date | null }).stockDeductedAt,
      ),
      courierShop: courierShop ?? { to: 0, co: 0 },
      courier: courier ?? {
        to: 0,
        co: 0,
        su: 0,
        fa: 0,
        label: '—',
        percent: 0,
      },
    };
  }

  private toDetail(
    row: {
      id: string;
      orderNumber: string;
      status: string;
      customerName: string;
      customerPhone: string;
      customerEmail: string | null;
      altMobile?: string | null;
      source: string;
      itemsCount: number;
      subtotal: number;
      discount: number;
      deliveryCharge: number;
      amount: number;
      paidAmount?: number;
      paymentStatus: string;
      paymentMethod?: string | null;
      assignedAgentName: string | null;
      shippingArea: string;
      shippingAddress: string | null;
      district?: string | null;
      notes: string | null;
      customerNote?: string | null;
      courierNote?: string | null;
      packingNote?: string | null;
      referenceNo?: string | null;
      skipFollowup?: boolean;
      couponCode?: string | null;
      customerTag?: string | null;
      orderTag?: string | null;
      pathaoCity?: string | null;
      pathaoZone?: string | null;
      pathaoArea?: string | null;
      pathaoCityId?: number | null;
      pathaoZoneId?: number | null;
      pathaoAreaId?: number | null;
      carrybeeCity?: string | null;
      carrybeeZone?: string | null;
      carrybeeArea?: string | null;
      carrybeeCityId?: number | null;
      carrybeeZoneId?: number | null;
      carrybeeAreaId?: number | null;
      courierProvider?: string | null;
      courierConsignmentId?: string | null;
      courierTrackingCode?: string | null;
      courierCollectAmount?: number | null;
      courierBookedAt?: Date | null;
      courierStatus?: string | null;
      courierStatusSlug?: string | null;
      courierStatusSyncedAt?: Date | null;
      attachmentNames?: string[];
      attachmentUrls?: string[];
      stockDeductedAt?: Date | null;
      leadId: string | null;
      createdAt: Date;
      updatedAt: Date;
      lineItems: Array<{
        id: string;
        productId?: string | null;
        variantId?: string | null;
        productName: string;
        variationLabel?: string | null;
        sku: string | null;
        quantity: number;
        unitPrice: number;
        discount?: number;
        lineTotal: number;
      }>;
      activities?: Array<{
        id: string;
        type: string;
        label: string;
        description: string | null;
        actorName: string | null;
        actorUserId?: string | null;
        createdAt: Date;
      }>;
    },
    imageByProductId?: Map<string, string | undefined>,
    teamByUserId?: Map<
      string,
      { teamId: string | null; teamName: string | null }
    >,
    teamNameById?: Map<string, string>,
  ): OrderDetail {
    const names = row.attachmentNames ?? [];
    const urls = row.attachmentUrls ?? [];
    const attachments = urls.map((url, index) => ({
      id: `att-${row.id}-${index}`,
      url,
      name: names[index] || url.split('/').pop() || `Attachment ${index + 1}`,
    }));

    return {
      ...this.toListItem(
        row,
        undefined,
        undefined,
        undefined,
        undefined,
        teamByUserId,
        teamNameById,
      ),
      customerEmail: row.customerEmail ?? undefined,
      shippingAddress: row.shippingAddress ?? '',
      deliveryCharge: row.deliveryCharge,
      discount: row.discount,
      subtotal: row.subtotal,
      notes: stripSystemIngestNoteLines(row.notes),
      leadId: row.leadId ?? undefined,
      altMobile: row.altMobile ?? undefined,
      district: row.district ?? undefined,
      websiteStoreId:
        (row as { websiteStoreId?: string | null }).websiteStoreId ?? undefined,
      paymentMethod: row.paymentMethod ?? undefined,
      paidAmount: row.paidAmount ?? 0,
      couponCode: row.couponCode ?? undefined,
      referenceNo: row.referenceNo ?? undefined,
      skipFollowup: row.skipFollowup ?? false,
      customerNote: row.customerNote ?? undefined,
      courierNote: row.courierNote ?? undefined,
      packingNote: row.packingNote ?? undefined,
      customerTag: row.customerTag ?? undefined,
      orderTag: row.orderTag ?? undefined,
      utmSource: (row as { utmSource?: string | null }).utmSource ?? undefined,
      utmId: (row as { utmId?: string | null }).utmId ?? undefined,
      utmContent:
        (row as { utmContent?: string | null }).utmContent ?? undefined,
      utmCampaign:
        (row as { utmCampaign?: string | null }).utmCampaign ?? undefined,
      utmMedium: (row as { utmMedium?: string | null }).utmMedium ?? undefined,
      landingUrl:
        (row as { landingUrl?: string | null }).landingUrl ?? undefined,
      referrerUrl:
        (row as { referrerUrl?: string | null }).referrerUrl ?? undefined,
      incompleteAt:
        (row as { incompleteAt?: Date | null }).incompleteAt?.toISOString() ??
        undefined,
      courierWeightKg:
        (row as { courierWeightKg?: number | null }).courierWeightKg ??
        undefined,
      courierDeliveryType: (() => {
        const v = (row as { courierDeliveryType?: string | null })
          .courierDeliveryType;
        return v === 'express' || v === 'normal' ? v : undefined;
      })(),
      pathaoCity: row.pathaoCity ?? undefined,
      pathaoZone: row.pathaoZone ?? undefined,
      pathaoArea: row.pathaoArea ?? undefined,
      pathaoCityId: row.pathaoCityId ?? undefined,
      pathaoZoneId: row.pathaoZoneId ?? undefined,
      pathaoAreaId: row.pathaoAreaId ?? undefined,
      carrybeeCity: row.carrybeeCity ?? undefined,
      carrybeeZone: row.carrybeeZone ?? undefined,
      carrybeeArea: row.carrybeeArea ?? undefined,
      carrybeeCityId: row.carrybeeCityId ?? undefined,
      carrybeeZoneId: row.carrybeeZoneId ?? undefined,
      carrybeeAreaId: row.carrybeeAreaId ?? undefined,
      courierProvider: row.courierProvider ?? undefined,
      courierConsignmentId: row.courierConsignmentId ?? undefined,
      courierTrackingCode: row.courierTrackingCode ?? undefined,
      courierCollectAmount: row.courierCollectAmount ?? undefined,
      courierBookedAt: row.courierBookedAt?.toISOString(),
      courierStatus: row.courierStatus ?? undefined,
      courierStatusSlug: row.courierStatusSlug ?? undefined,
      courierStatusSyncedAt: row.courierStatusSyncedAt?.toISOString(),
      courierSubmitFailed: Boolean(
        (row as { courierSubmitFailedAt?: Date | null })
          .courierSubmitFailedAt ||
          (
            row as { courierSubmitError?: string | null }
          ).courierSubmitError?.trim(),
      ),
      courierSubmitError:
        (
          row as { courierSubmitError?: string | null }
        ).courierSubmitError?.trim() || undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
      stockDeducted: Boolean(row.stockDeductedAt),
      clientIp:
        (row as { clientIp?: string | null }).clientIp?.trim() || undefined,
      assignedUserId:
        (row as { assignedUserId?: string | null }).assignedUserId?.trim() ||
        undefined,
      orderCreditUserId:
        (
          row as { orderCreditUserId?: string | null }
        ).orderCreditUserId?.trim() || undefined,
      orderCreditAgentName:
        (
          row as { orderCreditAgentName?: string | null }
        ).orderCreditAgentName?.trim() || undefined,
      orderCreditedAt:
        (
          row as { orderCreditedAt?: Date | null }
        ).orderCreditedAt?.toISOString() || undefined,
      incentiveFlags: (() => {
        const raw = (row as { incentiveFlags?: unknown }).incentiveFlags as
          | OrderIncentiveFlags
          | null
          | undefined;
        if (!raw) return undefined;
        return {
          crossSell: Boolean(raw.crossSell),
          upsell: Boolean(raw.upsell),
          originalAmount:
            typeof raw.originalAmount === 'number'
              ? raw.originalAmount
              : undefined,
          currentAmount:
            typeof raw.currentAmount === 'number'
              ? raw.currentAmount
              : undefined,
        };
      })(),
      inboundOriginalSnapshot: (() => {
        const snap = (row as { inboundOriginalSnapshot?: unknown })
          .inboundOriginalSnapshot;
        if (!snap || typeof snap !== 'object') return undefined;
        const s = snap as {
          amount?: number;
          lines?: Array<Record<string, unknown>>;
        };
        if (!Array.isArray(s.lines) || !Number.isFinite(s.amount ?? NaN)) {
          return undefined;
        }
        return {
          amount: Number(s.amount),
          lines: s.lines.map((l) => ({
            productId: (l.productId as string | null | undefined) ?? null,
            variantId: (l.variantId as string | null | undefined) ?? null,
            sku: (l.sku as string | null | undefined) ?? null,
            quantity: Number(l.quantity ?? 0),
            productName: (l.productName as string | undefined) || undefined,
          })),
        };
      })(),
      incentiveEventCredits: (() => {
        const raw = (row as { incentiveEventCredits?: unknown })
          .incentiveEventCredits;
        return Array.isArray(raw)
          ? (raw as IncentiveEventCredit[])
          : undefined;
      })(),
      employeeTouches: this.resolveEmployeeTouchesForRow(
        {
          assignedUserId: (row as { assignedUserId?: string | null })
            .assignedUserId,
          assignedAgentName: row.assignedAgentName,
          logisticAssignedUserId: (
            row as { logisticAssignedUserId?: string | null }
          ).logisticAssignedUserId,
          logisticAssignedAgentName: (
            row as { logisticAssignedAgentName?: string | null }
          ).logisticAssignedAgentName,
          orderCreditUserId: (
            row as { orderCreditUserId?: string | null }
          ).orderCreditUserId,
          orderCreditAgentName: (
            row as { orderCreditAgentName?: string | null }
          ).orderCreditAgentName,
          incentiveEventCredits: (row as { incentiveEventCredits?: unknown })
            .incentiveEventCredits,
          employeeTouches: (row as { employeeTouches?: unknown })
            .employeeTouches,
        },
        teamByUserId,
        teamNameById,
      ),
      lineItems: row.lineItems.map((l) => ({
        id: l.id,
        productName: l.productName,
        sku: l.sku ?? undefined,
        quantity: l.quantity,
        returnedQuantity:
          (l as { returnedQuantity?: number }).returnedQuantity ?? 0,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
        productId: l.productId ?? undefined,
        variantId: l.variantId ?? undefined,
        variationLabel: l.variationLabel ?? undefined,
        discount: l.discount ?? undefined,
        imageUrl:
          (l.productId && imageByProductId?.get(l.productId)) || undefined,
      })),
      timeline: (row.activities ?? [])
        .filter((a) => !isHiddenOrderTimelineActivity(a))
        .map((a) => ({
          id: a.id,
          type: this.mapTimelineType(a.type),
          label: a.label,
          description: a.description ?? undefined,
          timestamp: a.createdAt.toISOString(),
          actorName: a.actorName ?? undefined,
        })),
      timelineHasMore: false,
    };
  }

  private async toDetailEnriched(
    organizationId: string,
    row: Parameters<OrdersService['toDetail']>[0],
  ): Promise<OrderDetail> {
    const productIds = [
      ...new Set(
        row.lineItems
          .map((l) => l.productId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const productImages =
      productIds.length > 0
        ? await this.prisma.product.findMany({
            where: { organizationId, id: { in: productIds } },
            select: { id: true, imageUrl: true },
          })
        : [];
    const imageByProductId = new Map(
      productImages.map((p) => [p.id, p.imageUrl ?? undefined]),
    );

    const eventCredits = this.readIncentiveEventCredits(
      (row as { incentiveEventCredits?: unknown }).incentiveEventCredits,
    );
    const storedTouches = Array.isArray(
      (row as { employeeTouches?: unknown }).employeeTouches,
    )
      ? ((row as { employeeTouches?: unknown }).employeeTouches as OrderEmployeeTouch[])
      : [];
    const [followup, followUpActivity, teamByUserId, teamNameById] =
      await Promise.all([
        this.prisma.followup.findFirst({
          where: { organizationId, orderId: row.id },
          select: { scheduleDate: true },
          orderBy: { scheduleDate: 'desc' },
        }),
        this.prisma.orderActivity.findFirst({
          where: {
            organizationId,
            orderId: row.id,
            label: 'Follow-up scheduled',
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        this.resolveUserTeamMap(organizationId, [
          (row as { assignedUserId?: string | null }).assignedUserId,
          (row as { logisticAssignedUserId?: string | null })
            .logisticAssignedUserId,
          (row as { orderCreditUserId?: string | null }).orderCreditUserId,
          ...(eventCredits ?? []).map((credit) => credit.userId),
          ...storedTouches.map((touch) => touch.userId),
        ]),
        this.resolveTeamNameById(organizationId, [
          ...(eventCredits ?? []).map((credit) => credit.teamId),
          ...storedTouches.map((touch) => touch.teamId),
        ]),
      ]);

    const [detail, timelinePage] = await Promise.all([
      Promise.resolve(
        this.toDetail(row, imageByProductId, teamByUserId, teamNameById),
      ),
      this.listTimeline(organizationId, row.id, {
        limit: 5,
        orderId: row.id,
      }),
    ]);
    return {
      ...detail,
      timeline: timelinePage.items,
      timelineHasMore: timelinePage.hasMore,
      followUpDueAt: followup?.scheduleDate
        ? followup.scheduleDate.toISOString()
        : detail.followUpDueAt,
      followUpSetAt: followUpActivity?.createdAt
        ? followUpActivity.createdAt.toISOString()
        : detail.followUpSetAt,
    };
  }

  private mapTimelineType(
    type: string,
  ):
    | 'created'
    | 'confirmed'
    | 'hold'
    | 'cancelled'
    | 'delivered'
    | 'note'
    | 'assigned' {
    if (
      type === 'created' ||
      type === 'confirmed' ||
      type === 'hold' ||
      type === 'cancelled' ||
      type === 'delivered' ||
      type === 'note' ||
      type === 'assigned'
    ) {
      return type;
    }
    return 'note';
  }
}

/** Day bounds in the shopper-facing business zone, never the server's local TZ. */
function dailyWindowsFor(
  dateRange?: string,
  dateFrom?: string,
  dateTo?: string,
  timeFrom?: string,
  timeTo?: string,
): Array<{ gte: Date; lte: Date }> | undefined {
  if (dateRange !== 'hourly' || !dateFrom || !dateTo || !timeFrom || !timeTo) return undefined;
  try {
    return dailyClockWindows(dateFrom, dateTo, timeFrom, timeTo);
  } catch (error) {
    throw new BadRequestException(
      error instanceof Error ? error.message : 'Choose a valid hourly range',
    );
  }
}

function resolveCreatedAtFilter(
  dateRange?: string,
  dateFrom?: string,
  dateTo?: string,
  timeZone?: string,
  timeFrom?: string,
  timeTo?: string,
): { gte?: Date; lte?: Date } | undefined {
  return applyClockToRange(
    resolveZonedDateFilter({ dateRange, dateFrom, dateTo, timeZone }),
    { dateRange, timeFrom, timeTo, timeZone },
  );
}

const AGENT_SUMMARY_DELIVERED = new Set([
  'delivered',
  'completed',
  'partial_delivered',
]);
const AGENT_SUMMARY_RETURNED = new Set(['returned', 'pending_return']);
const AGENT_SUMMARY_CANCELLED = new Set(['cancelled']);

function emptyAgentSummaryRow(agentName: string | null): OrderAgentSummaryRow {
  return {
    agentName,
    orders: 0,
    amount: 0,
    deliveryCharge: 0,
    byStatus: {},
    upsellCount: 0,
    crossSellCount: 0,
    addedValue: 0,
    delivered: 0,
    returned: 0,
    cancelled: 0,
  };
}

function addAgentSummaryOrders(
  row: OrderAgentSummaryRow,
  status: string,
  count: number,
  amount: number,
  deliveryCharge: number,
): void {
  row.orders += count;
  row.amount += amount;
  row.deliveryCharge += deliveryCharge;
  const cell = row.byStatus[status] ?? {
    count: 0,
    amount: 0,
    deliveryCharge: 0,
  };
  cell.count += count;
  cell.amount += amount;
  cell.deliveryCharge += deliveryCharge;
  row.byStatus[status] = cell;
  if (AGENT_SUMMARY_DELIVERED.has(status)) row.delivered += count;
  if (AGENT_SUMMARY_RETURNED.has(status)) row.returned += count;
  if (AGENT_SUMMARY_CANCELLED.has(status)) row.cancelled += count;
}

function mergeAgentSummaryRow(
  into: OrderAgentSummaryRow,
  from: OrderAgentSummaryRow,
): void {
  into.orders += from.orders;
  into.amount += from.amount;
  into.deliveryCharge += from.deliveryCharge;
  into.upsellCount += from.upsellCount;
  into.crossSellCount += from.crossSellCount;
  into.addedValue += from.addedValue;
  into.delivered += from.delivered;
  into.returned += from.returned;
  into.cancelled += from.cancelled;
  for (const [status, cell] of Object.entries(from.byStatus)) {
    const target = into.byStatus[status] ?? {
      count: 0,
      amount: 0,
      deliveryCharge: 0,
    };
    target.count += cell.count;
    target.amount += cell.amount;
    target.deliveryCharge += cell.deliveryCharge;
    into.byStatus[status] = target;
  }
}

const UTM_FILTER_COLUMNS: Record<string, string> = {
  utm_id: 'utmId',
  utmid: 'utmId',
  utm_campaign: 'utmCampaign',
  utmcampaign: 'utmCampaign',
  utm_source: 'utmSource',
  utmsource: 'utmSource',
  utm_medium: 'utmMedium',
  utmmedium: 'utmMedium',
  utm_content: 'utmContent',
  utmcontent: 'utmContent',
};

/** Auto website-ingest / customer-submit noise that should not appear in Activity. */
function isSystemIngestNoteActivity(
  type: string,
  label: string | null | undefined,
  description: string | null | undefined,
): boolean {
  const text = description ?? '';
  // Auto Incomplete → Pending (customer submitted) — hide; manual status changes stay.
  if (
    label?.startsWith('Status changed to ') &&
    text.includes('customer submitted')
  ) {
    return true;
  }
  if (type !== 'note') return false;
  if (label && label !== 'Note updated') return false;
  if (!text.trim()) return false;
  return (
    text.includes('Ingested from ') ||
    text.includes('Client IP:') ||
    text.includes('Linked website submit') ||
    text.includes('Website status ') ||
    text.includes('Unmatched SKU(s):') ||
    /\bext #\S+/.test(text)
  );
}

/**
 * Activity shows staff work + Order created only.
 * Website/customer sync edits are hidden (even legacy "Order updated" rows).
 */
function isHiddenOrderTimelineActivity(a: {
  type: string;
  label: string | null;
  description: string | null;
  actorUserId?: string | null;
  actorName?: string | null;
}): boolean {
  if (a.label === 'Order created') return false;
  if (isSystemIngestNoteActivity(a.type, a.label, a.description)) return true;
  const actor = a.actorName?.trim() ?? '';
  if (/^Website\s*·/i.test(actor)) return true;
  if (actor === 'System' || actor === 'Customer') return true;
  // Field edits without a logged-in member (website ingest / automation).
  if (
    !a.actorUserId &&
    (a.label === 'Order updated' ||
      a.label === 'Products updated' ||
      a.label?.startsWith('Edited by'))
  ) {
    return true;
  }
  return false;
}

/** Strip system ingest lines from the Notes field for display/editing. */
function stripSystemIngestNoteLines(notes: string | null | undefined): string | undefined {
  if (!notes?.trim()) return notes ?? undefined;
  const cleaned = notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !isSystemIngestNoteActivity('note', 'Note updated', line))
    .join('\n')
    .trim();
  return cleaned || undefined;
}

/** Whitelisted order UTM column. Unknown properties are ignored. */
function utmFilterColumn(property?: string): string | undefined {
  const key = property?.trim().toLowerCase().replace(/[\s-]+/g, '_') ?? '';
  return UTM_FILTER_COLUMNS[key];
}

function parseIdList(raw: string | undefined, max = 50): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id && id.length <= 64),
    ),
  ].slice(0, max);
}

function resolveOrderListSort(
  sortBy?: string,
  sortDir?: 'asc' | 'desc',
  opts?: { incompleteQueue?: boolean },
): Record<string, 'asc' | 'desc'> {
  const dir = sortDir === 'asc' ? 'asc' : 'desc';
  const incompleteQueue = Boolean(opts?.incompleteQueue);
  const allowed = new Set([
    'createdAt',
    'updatedAt',
    'amount',
    'orderNumber',
    'customerName',
    'status',
    'paymentStatus',
  ]);
  // UI Date column id is `date` — Incomplete sorts by last activity, others by created.
  let key = sortBy?.trim();
  if (key === 'date') {
    key = incompleteQueue ? 'updatedAt' : 'createdAt';
  }
  if (key && allowed.has(key)) {
    return { [key]: dir };
  }
  return incompleteQueue ? { updatedAt: 'desc' } : { createdAt: 'desc' };
}
