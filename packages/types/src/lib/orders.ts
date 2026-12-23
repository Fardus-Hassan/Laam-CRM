import { z } from 'zod';
import { orderStatusTypeSchema } from './dashboard.js';
import {
  incentiveEventCreditSchema,
  orderEmployeeTouchSchema,
} from './order-incentive-flags.js';

export { orderStatusTypeSchema, type OrderStatusType } from './dashboard.js';

export const orderSourceSchema = z.enum([
  'facebook',
  'campaign',
  'website',
  'landing_page',
  'call',
  'ecommerce',
  'walk_in',
  'telesales',
]);

export type OrderSource = z.infer<typeof orderSourceSchema>;

/** System default for CRM-created orders (Customers → Order, blank create form). */
export const DEFAULT_ORDER_SOURCE: OrderSource = 'telesales';

const INBOUND_ECOMMERCE_SOURCES = new Set([
  'website',
  'ecommerce',
  'landing_page',
  'woo',
  'woocommerce',
]);

/**
 * Woo / website / other e-commerce intake — District may be blank without blocking.
 * CRM TeleSales / Call / Facebook creates still require District.
 */
export function isInboundEcommerceOrder(input: {
  source?: string | null;
  websiteStoreId?: string | null;
}): boolean {
  if (input.websiteStoreId?.trim()) return true;
  const source = (input.source ?? '').trim().toLowerCase();
  return INBOUND_ECOMMERCE_SOURCES.has(source);
}

const PENDING_LIKE_STATUSES = new Set([
  'pending',
  'pending_2',
  'pending_3',
]);

export function isPendingLikeStatus(status: string | null | undefined): boolean {
  return PENDING_LIKE_STATUSES.has((status ?? '').trim().toLowerCase());
}

export const paymentStatusSchema = z.enum([
  'cod',
  'paid',
  'partial',
  'refunded',
]);

export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const orderListProductPreviewSchema = z.object({
  name: z.string(),
  imageUrl: z.string().optional(),
  price: z.number(),
  sku: z.string().optional(),
  quantity: z.number().int().positive().optional(),
  variationLabel: z.string().optional(),
});

export type OrderListProductPreview = z.infer<
  typeof orderListProductPreviewSchema
>;

/** Phone-wise delivery trust score shown in the orders Courier column. */
export const orderCourierStatsSchema = z.object({
  to: z.number().int().nonnegative(),
  co: z.number().int().nonnegative(),
  su: z.number().int().nonnegative(),
  fa: z.number().int().nonnegative(),
  label: z.string(),
  percent: z.number().min(0).max(100),
});

export type OrderCourierStats = z.infer<typeof orderCourierStatsSchema>;

/** This-shop CRM counts for Bizmation-style top row (To / Co). */
export const courierShopStatsSchema = z.object({
  to: z.number().int().nonnegative(),
  co: z.number().int().nonnegative(),
});

export type CourierShopStats = z.infer<typeof courierShopStatsSchema>;

export const orderListItemSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  status: orderStatusTypeSchema,
  customerName: z.string(),
  customerPhone: z.string(),
  source: orderSourceSchema,
  itemsCount: z.number().int().nonnegative(),
  amount: z.number(),
  paymentStatus: paymentStatusSchema,
  assignedAgentName: z.string().optional(),
  /** Stable CRM user id for assignee (incentive KPI). */
  assignedUserId: z.string().optional(),
  /** Courier workload assignee (logistic team split). */
  logisticAssignedUserId: z.string().optional(),
  logisticAssignedAgentName: z.string().optional(),
  shippingArea: z.string(),
  createdAt: z.string(),
  /** Last order field update. */
  updatedAt: z.string().optional(),
  /** Follow-up callback due date (date-only ISO). */
  followUpDueAt: z.string().optional(),
  /** When follow-up was scheduled on the order. */
  followUpSetAt: z.string().optional(),
  /** Cancelled / On Hold reason slug. */
  statusReason: z.string().optional(),
  /** Cancelled / On Hold reason label snapshot. */
  statusReasonLabel: z.string().optional(),
  /** When courier consignment was booked. */
  courierBookedAt: z.string().optional(),
  /** Team turned this Incomplete lead into a real order. */
  recoveredFromIncomplete: z.boolean().optional(),
  /** Present on live list responses for the orders table. */
  products: z.array(orderListProductPreviewSchema).optional(),
  shippingAddress: z.string().optional(),
  subtotal: z.number().optional(),
  discount: z.number().optional(),
  paidAmount: z.number().optional(),
  hasNote: z.boolean().optional(),
  /** Latest internal note text for list tooltip / preview. */
  lastNotePreview: z.string().optional(),
  courierStatus: z.string().optional(),
  courierStatusSlug: z.string().optional(),
  courierConsignmentId: z.string().optional(),
  courierProvider: z.string().optional(),
  /**
   * Member engagement for list icons:
   * - opened = viewed detail, no save yet (single ✓)
   * - edited = saved a change (double ✓✓)
   */
  memberEngagement: z.enum(['opened', 'edited']).optional(),
  /** True when last courier book/submit attempt failed (until rebook succeeds). */
  courierSubmitFailed: z.boolean().optional(),
  /** Human-readable last courier submit error (tooltip / detail). */
  courierSubmitError: z.string().optional(),
  /** Warehouse stock is cut from on confirm / courier book. */
  fulfillmentWarehouseId: z.string().optional(),
  fulfillmentWarehouseName: z.string().optional(),
  /** True after inventory was reserved/cut for this order. */
  stockDeducted: z.boolean().optional(),
  /** Shopper / request IP at order create (website ingest). */
  clientIp: z.string().optional(),
  /** Why the order sits in Incomplete (checkout in progress, blocked, …). */
  incompleteReason: z.string().optional(),
  /** Full landing page URL from the website (Incomplete list column). */
  landingUrl: z.string().optional(),
  /** Raw status slug from the source shop (e.g. Woo). */
  externalStatus: z.string().optional(),
  /** First time this order entered Incomplete (list hint / not-conversion). */
  incompleteAt: z.string().optional(),
  /**
   * Same phone’s latest real order (not Incomplete, not a “not conversion”
   * exclude status). Used on Incomplete rows so agents see prior history.
   */
  customerLastOrderedAt: z.string().optional(),
  /**
   * Same phone’s latest order currently in an Incomplete “not conversion”
   * exclude status (e.g. cancelled). Agents should not treat as a fresh lead.
   */
  customerNotConversionStatus: z.string().optional(),
  /** True when this row itself sits in a configured not-conversion status. */
  isNotConversion: z.boolean().optional(),
  /** This shop (CRM): Total orders / Completed — top row. */
  courierShop: courierShopStatsSchema.optional(),
  /** Network lifetime To/Su/Fa + % — bottom row + bar. */
  courier: orderCourierStatsSchema.optional(),
  /** Members who were assigned or did KPI work (list Employee column). */
  employeeTouches: z.array(orderEmployeeTouchSchema).optional(),
});

export type OrderListItem = z.infer<typeof orderListItemSchema>;

/** Per-user recent status moves from a given from-status (shortcuts bar). */
export const orderStatusTransitionShortcutSchema = z.object({
  status: z.string().min(1),
  label: z.string().min(1),
  /** 0 = configured next status with no personal history yet. */
  count: z.number().int().nonnegative(),
});
export type OrderStatusTransitionShortcut = z.infer<
  typeof orderStatusTransitionShortcutSchema
>;

export const orderStatusTransitionShortcutsResponseSchema = z.object({
  fromStatus: z.string(),
  items: z.array(orderStatusTransitionShortcutSchema),
});
export type OrderStatusTransitionShortcutsResponse = z.infer<
  typeof orderStatusTransitionShortcutsResponseSchema
>;

export const orderLineItemSchema = z.object({
  id: z.string(),
  productName: z.string(),
  sku: z.string().optional(),
  quantity: z.number().int().positive(),
  returnedQuantity: z.number().int().nonnegative().optional(),
  unitPrice: z.number(),
  lineTotal: z.number(),
  productId: z.string().optional(),
  variantId: z.string().optional(),
  variationLabel: z.string().optional(),
  discount: z.number().optional(),
  imageUrl: z.string().optional(),
});

export type OrderLineItem = z.infer<typeof orderLineItemSchema>;

export const returnOrderLinesPayloadSchema = z.object({
  lines: z
    .array(
      z.object({
        lineItemId: z.string().min(1),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1),
});

export type ReturnOrderLinesPayload = z.infer<
  typeof returnOrderLinesPayloadSchema
>;

export const orderAttachmentSchema = z.object({
  id: z.string(),
  url: z.string(),
  name: z.string(),
  mimeType: z.string().optional(),
  size: z.number().optional(),
});

export type OrderAttachment = z.infer<typeof orderAttachmentSchema>;

export const orderTimelineEventSchema = z.object({
  id: z.string(),
  type: z.enum([
    'created',
    'confirmed',
    'hold',
    'cancelled',
    'delivered',
    'note',
    'assigned',
  ]),
  label: z.string(),
  description: z.string().optional(),
  timestamp: z.string(),
  actorName: z.string().optional(),
});

export type OrderTimelineEvent = z.infer<typeof orderTimelineEventSchema>;

export const orderDetailSchema = orderListItemSchema.extend({
  customerEmail: z.string().email().optional().or(z.literal('')),
  shippingAddress: z.string(),
  deliveryCharge: z.number(),
  discount: z.number().default(0),
  subtotal: z.number(),
  lineItems: z.array(orderLineItemSchema),
  timeline: z.array(orderTimelineEventSchema),
  /** True when older Activity pages exist (load via GET …/activities). */
  timelineHasMore: z.boolean().optional(),
  notes: z.string().optional(),
  leadId: z.string().optional(),
  leadNumber: z.string().optional(),
  confirmedAt: z.string().optional(),
  deliveredAt: z.string().optional(),
  altMobile: z.string().optional(),
  district: z.string().optional(),
  paymentMethod: z.string().optional(),
  paidAmount: z.number().optional(),
  couponCode: z.string().optional(),
  referenceNo: z.string().optional(),
  skipFollowup: z.boolean().optional(),
  customerNote: z.string().optional(),
  courierNote: z.string().optional(),
  packingNote: z.string().optional(),
  customerTag: z.string().optional(),
  orderTag: z.string().optional(),
  pathaoCity: z.string().optional(),
  pathaoZone: z.string().optional(),
  pathaoArea: z.string().optional(),
  pathaoCityId: z.number().int().optional(),
  pathaoZoneId: z.number().int().optional(),
  pathaoAreaId: z.number().int().optional(),
  carrybeeCity: z.string().optional(),
  carrybeeZone: z.string().optional(),
  carrybeeArea: z.string().optional(),
  carrybeeCityId: z.number().int().optional(),
  carrybeeZoneId: z.number().int().optional(),
  carrybeeAreaId: z.number().int().optional(),
  courierProvider: z.string().optional(),
  courierConsignmentId: z.string().optional(),
  courierTrackingCode: z.string().optional(),
  courierCollectAmount: z.number().optional(),
  courierBookedAt: z.string().optional(),
  courierStatus: z.string().optional(),
  courierStatusSlug: z.string().optional(),
  courierStatusSyncedAt: z.string().optional(),
  attachments: z.array(orderAttachmentSchema).optional(),
  /** True when stock was already cut for this order (blocks line-item edits). */
  stockDeducted: z.boolean().optional(),
  utmSource: z.string().optional(),
  utmId: z.string().optional(),
  utmContent: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmMedium: z.string().optional(),
  /** Full landing page URL captured by the website (utm / fbclid kept). */
  landingUrl: z.string().optional(),
  referrerUrl: z.string().optional(),
  /** When the lead was first captured as Incomplete (form fill), ISO. */
  incompleteAt: z.string().optional(),
  /** Override package weight for courier booking (kg). When omitted, sum of variant weights. */
  courierWeightKg: z.number().positive().optional(),
  /** Courier service level: normal | express */
  courierDeliveryType: z.enum(['normal', 'express']).optional(),
  /** Shopper / request IP captured at intake */
  clientIp: z.string().optional(),
  /** Linked website / Woo store when order was ingested from e-commerce. */
  websiteStoreId: z.string().optional(),
  /** Stable CRM user id for assignee (incentive KPI). */
  assignedUserId: z.string().optional(),
  /** Snapshot when order KPI credit was locked. */
  orderCreditUserId: z.string().optional(),
  orderCreditAgentName: z.string().optional(),
  orderCreditedAt: z.string().optional(),
  /** Cross-sell / upsell flags derived from inbound snapshot compare. */
  incentiveFlags: z
    .object({
      crossSell: z.boolean().optional(),
      upsell: z.boolean().optional(),
      originalAmount: z.number().optional(),
      currentAmount: z.number().optional(),
    })
    .optional(),
  /** Customer-submit cart snapshot for live CS/US preview. */
  inboundOriginalSnapshot: z
    .object({
      amount: z.number(),
      lines: z.array(
        z.object({
          productId: z.string().nullable().optional(),
          variantId: z.string().nullable().optional(),
          sku: z.string().nullable().optional(),
          quantity: z.number().optional(),
          productName: z.string().optional(),
        }),
      ),
    })
    .nullable()
    .optional(),
  /** Actor-level KPI credits (CS then US by different members, etc.). */
  incentiveEventCredits: z.array(incentiveEventCreditSchema).optional(),
  /** Compact employee touches for list Employee column. */
  employeeTouches: z.array(orderEmployeeTouchSchema).optional(),
});

export type OrderDetail = z.infer<typeof orderDetailSchema>;

export const orderListQuerySchema = z.object({
  status: orderStatusTypeSchema.optional(),
  search: z.string().optional(),
  source: orderSourceSchema.optional(),
  employee: z.string().optional(),
  district: z.string().optional(),
  /** When true with district — exclude matching districts instead of include */
  excludeDistrict: z.boolean().optional(),
  excludeStatus: z.boolean().optional(),
  excludeSource: z.boolean().optional(),
  excludeCourier: z.boolean().optional(),
  /** Comma-separated connected store ids (Settings → Website integrations). */
  websiteStoreIds: z.string().optional(),
  /** Order UTM column: utm_id, utm_campaign, utm_source, utm_medium, utm_content. */
  utmProperty: z.string().max(40).optional(),
  /** Exact value for utmProperty. Applied together with the other list filters. */
  utmValue: z.string().max(500).optional(),
  /** Only orders the team recovered from Incomplete (shopper self-completes excluded). */
  recoveredFromIncomplete: z.boolean().optional(),
  /** IANA zone the date filters are meant in (browser zone). Defaults to the business zone. */
  tz: z.string().max(64).optional(),
  paymentStatus: paymentStatusSchema.optional(),
  courier: z.string().optional(),
  courierStatusSlug: z.string().optional(),
  product: z.string().optional(),
  /** Catalog product id — preferred over free-text product name */
  productId: z.string().optional(),
  /** Order grand total range */
  amountMin: z.number().nonnegative().optional(),
  amountMax: z.number().nonnegative().optional(),
  pathaoCity: z.string().optional(),
  pathaoZone: z.string().optional(),
  noteStatus: z.enum(['all', 'has_note', 'no_note']).optional(),
  dateRange: z
    .enum([
      'today',
      'yesterday',
      'last_7',
      'last_30',
      'this_month',
      'last_month',
      'this_year',
      'last_year',
      'all_time',
      'custom',
      'hourly',
    ])
    .optional(),
  /** ISO date (YYYY-MM-DD) — used with custom or to pin preset bounds */
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  /**
   * Clock window (HH:mm, 24h) applied on top of the created-at date range.
   * Each selected day keeps only orders inside this time of day.
   */
  createdTimeFrom: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  createdTimeTo: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  /** Courier booked / submitted at — same presets as dateRange */
  courierDateRange: z
    .enum([
      'today',
      'yesterday',
      'last_7',
      'last_30',
      'this_month',
      'last_month',
      'this_year',
      'last_year',
      'all_time',
      'custom',
      'hourly',
    ])
    .optional(),
  courierDateFrom: z.string().optional(),
  courierDateTo: z.string().optional(),
  courierTimeFrom: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  courierTimeTo: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  followUpDue: z.boolean().optional(),
  /** Open pipeline: last update at least this many hours ago. */
  staleHours: z.number().int().positive().max(2160).optional(),
  /** True = phone had an order before dateFrom. False = first order in this range. */
  repeatCustomer: z.boolean().optional(),
  /** Booked-parcel outcome: success (delivered/completed), returned, cancelled. */
  outcome: z.enum(['success', 'returned', 'cancelled']).optional(),
  /** Last courier book/submit failed and consignment is still missing. */
  courierSubmitFailed: z.boolean().optional(),
  /** Incomplete queue only: filter by why the order is incomplete. */
  incompleteReason: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().default(20),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
/** List filters without paging / sort — what summaries over the list accept. */
export type OrderListFilters = Omit<
  OrderListQuery,
  'page' | 'pageSize' | 'sortBy' | 'sortDir'
>;

// ── Incomplete orders ───────────────────────────────────────────────────────

/** Leads that never became a real order. Not counted in All Orders / reports. */
export const INCOMPLETE_ORDER_STATUS = 'incomplete';

export const incompleteReasonSchema = z.enum([
  'page_visit',
  'checkout_in_progress',
  'abandoned',
  'pending_payment',
  'blocked_origin',
  'blocked_noad',
  'blocked_bot',
  'blocked_ip',
  'repeat_order',
  'blocked',
  'cancelled',
  /** Team already moved the lead out of Incomplete; shopper submitted again on Woo. */
  'customer_again_submitted',
  'manual',
  'other',
]);
export type IncompleteReason = z.infer<typeof incompleteReasonSchema>;

/** Statuses that do not count as a conversion until the org changes the list. */
export const DEFAULT_INCOMPLETE_EXCLUDE_STATUSES = ['cancelled'] as const;

export const incompleteWebsiteStatusSchema = z.object({
  /** WooCommerce status slug, without the wc- prefix. */
  wooSlug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/i, 'Use the website status slug'),
  /** Name shown in Incomplete. */
  label: z.string().trim().min(1).max(80),
});
export type IncompleteWebsiteStatus = z.infer<typeof incompleteWebsiteStatusSchema>;

export const incompleteSettingsSchema = z.object({
  /** Order statuses that do not count as a conversion. */
  excludeStatusSlugs: z.array(z.string().trim().min(1).max(64)).max(80),
  /**
   * Extra statuses treated as Incomplete. Their orders stay out of All Orders.
   * The Incomplete status itself is always excluded.
   */
  underIncompleteSlugs: z.array(z.string().trim().min(1).max(64)).max(80).default([]),
  /** Plugin statuses to park in Incomplete under a chosen name. */
  websiteStatuses: z.array(incompleteWebsiteStatusSchema).max(40),
});
export type IncompleteSettings = z.infer<typeof incompleteSettingsSchema>;

export const updateIncompleteSettingsSchema = incompleteSettingsSchema;
export type UpdateIncompleteSettings = z.infer<typeof updateIncompleteSettingsSchema>;

export const INCOMPLETE_REASON_LABELS: Record<IncompleteReason, string> = {
  page_visit: 'Page visit',
  checkout_in_progress: 'Checkout in progress',
  abandoned: 'Abandoned checkout',
  pending_payment: 'Pending payment',
  blocked_origin: 'Blocked Origin',
  blocked_noad: 'No Ad Click',
  blocked_bot: 'Blocked Bot',
  blocked_ip: 'Blocked (IP)',
  repeat_order: 'Blocked (repeat order)',
  blocked: 'Blocked in CRM',
  cancelled: 'Cancelled on website',
  customer_again_submitted: 'Customer again submitted',
  manual: 'Moved by team',
  other: 'Other',
};

/** Who turned an Incomplete lead into a real order. */
export type IncompleteResolvedVia = 'customer' | 'team';

export function incompleteReasonLabel(reason?: string | null): string {
  const parsed = incompleteReasonSchema.safeParse(reason);
  return parsed.success ? INCOMPLETE_REASON_LABELS[parsed.data] : 'Other';
}

const ymdString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const incompleteReportQuerySchema = z
  .object({
    from: ymdString,
    to: ymdString,
    timeFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    timeTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  })
  .refine((v) => v.from <= v.to, {
    message: 'From must be on or before To',
    path: ['to'],
  });
export type IncompleteReportQuery = z.infer<typeof incompleteReportQuerySchema>;

export const incompleteReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  /** Entered Incomplete in the range (including later deleted). */
  total: z.number().int(),
  /** Recovered by the team (CRM user moved it to a real status). */
  recovered: z.number().int(),
  /** Customer finished the checkout on the website themselves. */
  selfCompleted: z.number().int(),
  stillIncomplete: z.number().int(),
  /** Moved to Cancelled from Incomplete. */
  cancelled: z.number().int(),
  deleted: z.number().int(),
  /** Team recoveries / total × 100, 2 decimals (customer self-completes excluded). */
  recoveryRate: z.number(),
  /** Customer finished checkout themselves / total × 100. */
  selfRate: z.number().optional(),
  /** Team recoveries + customer submits / total × 100. */
  conversionRate: z.number().optional(),
  /** Still Incomplete, or sitting in a status that is not a conversion. */
  notConverted: z.number().int().optional(),
  /** notConverted / total × 100. */
  notConvertedRate: z.number().optional(),
  /** Entered Incomplete in the range and are now in a return status. */
  returned: z.number().int().optional(),
  /** Display names for custom website reasons. Built-in reasons use their own labels. */
  reasonLabels: z.record(z.string(), z.string()).optional(),
  /** Entered Incomplete in the range and are now Delivered. */
  delivered: z.number().int().optional(),
  /** The equal-length window immediately before this range. */
  compare: z
    .object({
      from: z.string(),
      to: z.string(),
      total: z.number().int(),
      recovered: z.number().int(),
      selfCompleted: z.number().int(),
      delivered: z.number().int(),
      stillIncomplete: z.number().int(),
    })
    .optional(),
  trend: z
    .array(
      z.object({
        date: z.string(),
        orders: z.number().int(),
        converted: z.number().int(),
        delivered: z.number().int(),
        /** Left Incomplete into another status without becoming an order. */
        moved: z.number().int().optional(),
      }),
    )
    .optional(),
  byWebsite: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        total: z.number().int(),
      }),
    )
    .optional(),
  byReason: z.array(
    z.object({
      reason: z.string(),
      total: z.number().int(),
      recovered: z.number().int(),
      selfCompleted: z.number().int(),
      stillIncomplete: z.number().int(),
    }),
  ),
});
export type IncompleteReport = z.infer<typeof incompleteReportSchema>;

export const incompleteSyncResultSchema = z.object({
  syncedAt: z.string(),
  stores: z.array(
    z.object({
      storeId: z.string(),
      name: z.string(),
      fetched: z.number().int(),
      created: z.number().int(),
      updated: z.number().int(),
      failed: z.number().int(),
      /** First few per-order ingest failures (Woo order id + reason). */
      failures: z
        .array(z.object({ externalOrderId: z.string(), message: z.string() }))
        .optional(),
      /** More orders changed in the window than one run reads; auto-sync catches up. */
      truncated: z.boolean().optional(),
      error: z.string().optional(),
    }),
  ),
});
export type IncompleteSyncResult = z.infer<typeof incompleteSyncResultSchema>;

export const incompleteSyncStatusSchema = z.object({
  /** Woo stores with REST keys + URL (sync possible). */
  syncableStores: z.number().int(),
  /** Enabled Woo stores missing REST keys or URL. */
  storesMissingKeys: z.number().int(),
  /** Background sync that re-pulls recent Woo orders (missed-webhook safety net). */
  autoSync: z
    .object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int(),
      /** Oldest successful run across syncable stores (ISO). */
      lastRunAt: z.string().optional(),
      lastError: z.string().optional(),
    })
    .optional(),
});
export type IncompleteSyncStatus = z.infer<typeof incompleteSyncStatusSchema>;

export const bulkDeleteIncompletePayloadSchema = z
  .object({ ids: z.array(z.string().min(1)).min(1).max(200) })
  .strict();
export type BulkDeleteIncompletePayload = z.infer<
  typeof bulkDeleteIncompletePayloadSchema
>;

export const bulkDeleteIncompleteResultSchema = z.object({
  deleted: z.number().int(),
  skipped: z.array(z.object({ id: z.string(), reason: z.string() })),
});
export type BulkDeleteIncompleteResult = z.infer<
  typeof bulkDeleteIncompleteResultSchema
>;

export const orderListSummarySchema = z.object({
  count: z.number(),
  /** Filtered view grand total (sum of order.amount). */
  totalAmount: z.number(),
  /** Sum of line/product subtotals before shipping. */
  productTotal: z.number().optional(),
  /** Sum of deliveryCharge collected from customers. */
  shippingCollected: z.number().optional(),
  discountTotal: z.number().optional(),
  paidTotal: z.number().optional(),
  /** Sum of courierChargedToMe (API / booked courier cost). */
  courierChargeTotal: z.number().optional(),
  /**
   * Estimated purchase/COGS for line items in this filtered view
   * (qty × variant.costPrice from last purchase/production approve).
   */
  purchaseAmount: z.number().optional(),
});

export type OrderListSummary = z.infer<typeof orderListSummarySchema>;

export const orderListResponseSchema = z.object({
  items: z.array(orderListItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  summary: orderListSummarySchema,
});

export type OrderListResponse = z.infer<typeof orderListResponseSchema>;

// ── Agent summary (order list filters → per-assignee breakdown) ─────────────

/** `employee` filter value that matches orders with no sales assignee. */
export const UNASSIGNED_EMPLOYEE_FILTER = '__unassigned__';

export const orderAgentSummaryGroupBySchema = z.enum(['sales', 'logistic']);
export type OrderAgentSummaryGroupBy = z.infer<
  typeof orderAgentSummaryGroupBySchema
>;

export const orderAgentSummaryCellSchema = z.object({
  count: z.number().int().nonnegative(),
  /** Order totals, delivery charge included. */
  amount: z.number(),
  deliveryCharge: z.number(),
});

export const orderAgentSummaryRowSchema = z.object({
  /** Agent name, or null for unassigned orders. */
  agentName: z.string().nullable(),
  orders: z.number().int().nonnegative(),
  amount: z.number(),
  deliveryCharge: z.number(),
  byStatus: z.record(z.string(), orderAgentSummaryCellSchema),
  upsellCount: z.number().int().nonnegative(),
  crossSellCount: z.number().int().nonnegative(),
  /** Value added over the original website cart on upsell / cross-sell orders. */
  addedValue: z.number(),
  delivered: z.number().int().nonnegative(),
  returned: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
});
export type OrderAgentSummaryRow = z.infer<typeof orderAgentSummaryRowSchema>;

export const orderAgentSummarySchema = z.object({
  groupBy: orderAgentSummaryGroupBySchema,
  /** `self` when the caller may only see their own orders. */
  scope: z.enum(['team', 'self']),
  statuses: z.array(
    z.object({
      slug: z.string(),
      label: z.string(),
      color: z.string().optional(),
    }),
  ),
  rows: z.array(orderAgentSummaryRowSchema),
  totals: orderAgentSummaryRowSchema,
});
export type OrderAgentSummary = z.infer<typeof orderAgentSummarySchema>;

export const failedOrderTypeSchema = z.enum(['duplicate', 'blocked', 'other']);

export type FailedOrderType = z.infer<typeof failedOrderTypeSchema>;

export const failedOrderListItemSchema = z.object({
  id: z.string(),
  customerName: z.string(),
  customerPhone: z.string(),
  address: z.string(),
  products: z.array(z.string()),
  status: orderStatusTypeSchema,
  failedType: failedOrderTypeSchema,
  website: z.string().optional(),
  lastUpdateNote: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type FailedOrderListItem = z.infer<typeof failedOrderListItemSchema>;

export const failedOrderListQuerySchema = z.object({
  search: z.string().optional(),
  failedType: failedOrderTypeSchema.optional(),
  noteStatus: z.enum(['all', 'has_note', 'no_note']).optional(),
  website: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().default(10),
});

export type FailedOrderListQuery = z.infer<typeof failedOrderListQuerySchema>;

export const failedOrderReportSchema = z.object({
  totalTracked: z.number(),
  confirmed: z.number(),
  failedToConfirmedPercent: z.number(),
});

export type FailedOrderReport = z.infer<typeof failedOrderReportSchema>;

export const failedOrderListResponseSchema = z.object({
  items: z.array(failedOrderListItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  report: failedOrderReportSchema,
  /** Distinct websites in queue (for filter dropdown). */
  websites: z.array(z.string()).default([]),
});

export type FailedOrderListResponse = z.infer<
  typeof failedOrderListResponseSchema
>;

/** Rich table row for order list (Batch 5b). */
export const orderListRowSchema = orderListItemSchema.extend({
  serialNumber: z.number().int().positive().optional(),
  hasNote: z.boolean().default(false),
  products: z.array(orderListProductPreviewSchema).default([]),
  shippingAddress: z.string(),
  subtotal: z.number(),
  discount: z.number(),
  paid: z.number(),
  due: z.number(),
});

export type OrderListRow = z.infer<typeof orderListRowSchema>;

export const orderListRowResponseSchema = orderListResponseSchema.extend({
  items: z.array(orderListRowSchema),
});

export type OrderListRowResponse = z.infer<typeof orderListRowResponseSchema>;

export const orderSalesSummarySchema = z.object({
  productTotal: z.number(),
  shippingCollected: z.number(),
  orderTotalWithShipping: z.number(),
  courierChargeApi: z.number(),
  courierChargeOther: z.number(),
  totalCourierCharge: z.number(),
  afterCourierCharge: z.number(),
  purchaseAmount: z.number(),
  salesProfitLoss: z.number(),
  otherExpense: z.number(),
  netIncome: z.number(),
  orderCount: z.number().int().nonnegative(),
});

export type OrderSalesSummary = z.infer<typeof orderSalesSummarySchema>;

/**
 * Operational sales summary from list aggregates (no fabricated %).
 * Purchase/COGS uses variant costPrice when the list summary includes it.
 */
export function buildOrderSalesSummaryFromListSummary(
  summary: OrderListSummary,
): OrderSalesSummary {
  const productTotal = summary.productTotal ?? summary.totalAmount;
  const shippingCollected = summary.shippingCollected ?? 0;
  const orderTotalWithShipping = summary.totalAmount;
  const courierChargeApi = summary.courierChargeTotal ?? 0;
  const courierChargeOther = 0;
  const totalCourierCharge = courierChargeApi + courierChargeOther;
  const afterCourierCharge = orderTotalWithShipping - totalCourierCharge;
  const purchaseAmount = summary.purchaseAmount ?? 0;
  const salesProfitLoss = afterCourierCharge - purchaseAmount;
  const otherExpense = 0;
  const netIncome = salesProfitLoss - otherExpense;

  return {
    productTotal,
    shippingCollected,
    orderTotalWithShipping,
    courierChargeApi,
    courierChargeOther,
    totalCourierCharge,
    afterCourierCharge,
    purchaseAmount,
    salesProfitLoss,
    otherExpense,
    netIncome,
    orderCount: summary.count,
  };
}

export const createOrderLinePayloadSchema = z.object({
  productName: z.string(),
  sku: z.string().optional(),
  productId: z.string().optional(),
  variantId: z.string().optional(),
  variationLabel: z.string().optional(),
  quantity: z.number().int().positive(),
  unitPrice: z.number(),
  discount: z.number().optional(),
});

export type CreateOrderLinePayload = z.infer<
  typeof createOrderLinePayloadSchema
>;

export const createOrderPayloadSchema = z.object({
  customerName: z.string(),
  customerPhone: z.string(),
  customerEmail: z.string().email().optional().or(z.literal('')),
  altMobile: z.string().optional(),
  shippingAddress: z.string(),
  shippingArea: z.string(),
  district: z.string().optional(),
  source: z.string().min(1),
  status: z.string().default('pending'),
  followUpDate: z.string().optional(),
  /** Required for CRM creates when status is On Hold or Cancelled. */
  statusReason: z.string().optional(),
  paymentStatus: paymentStatusSchema.optional(),
  paymentMethod: z.string().optional(),
  deliveryCharge: z.number().default(0),
  discount: z.number().default(0),
  lineItems: z.array(createOrderLinePayloadSchema).min(1),
  notes: z.string().optional(),
  customerNote: z.string().optional(),
  courierNote: z.string().optional(),
  packingNote: z.string().optional(),
  assignedAgentName: z.string().optional(),
  assignedUserId: z.string().optional(),
  assignmentMode: z.enum(['auto_split', 'specific_member']).optional(),
  routingTeamIds: z.array(z.string()).optional(),
  routingUserId: z.string().optional(),
  skipFollowup: z.boolean().optional(),
  couponCode: z.string().optional(),
  paidAmount: z.number().nonnegative().optional(),
  leadId: z.string().optional(),
  customerTag: z.string().optional(),
  orderTag: z.string().optional(),
  referenceNo: z.string().optional(),
  orderDate: z.string().optional(),
  courierChargedToMe: z.number().optional(),
  pathaoCity: z.string().optional(),
  pathaoZone: z.string().optional(),
  pathaoArea: z.string().optional(),
  pathaoCityId: z.number().int().optional(),
  pathaoZoneId: z.number().int().optional(),
  pathaoAreaId: z.number().int().optional(),
  carrybeeCity: z.string().optional(),
  carrybeeZone: z.string().optional(),
  carrybeeArea: z.string().optional(),
  carrybeeCityId: z.number().int().optional(),
  carrybeeZoneId: z.number().int().optional(),
  carrybeeAreaId: z.number().int().optional(),
  utmSource: z.string().optional(),
  utmId: z.string().optional(),
  utmContent: z.string().optional(),
  utmCampaign: z.string().optional(),
  courierWeightKg: z.number().positive().optional(),
  courierDeliveryType: z.enum(['normal', 'express']).optional(),
  attachmentNames: z.array(z.string()).optional(),
  attachmentUrls: z.array(z.string()).optional(),
});

export type CreateOrderPayload = z.infer<typeof createOrderPayloadSchema>;

/** Enqueue a failed intake row (website webhook / manual divert). */
export const enqueueFailedOrderPayloadSchema = createOrderPayloadSchema.extend({
  failedType: failedOrderTypeSchema.optional(),
  website: z.string().optional(),
  lastUpdateNote: z.string().optional(),
});

export type EnqueueFailedOrderPayload = z.infer<
  typeof enqueueFailedOrderPayloadSchema
>;

export const orderFormOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export type OrderFormOption = z.infer<typeof orderFormOptionSchema>;

export const orderFormOptionsResponseSchema = z.object({
  statuses: z.array(orderFormOptionSchema),
  paymentMethods: z.array(orderFormOptionSchema),
  sources: z.array(orderFormOptionSchema),
  districts: z.array(orderFormOptionSchema),
  orderTags: z.array(orderFormOptionSchema),
  customerTags: z.array(orderFormOptionSchema),
  cancelReasons: z.array(orderFormOptionSchema).default([]),
  holdReasons: z.array(orderFormOptionSchema).default([]),
  /** Distinct Pathao cities from org orders (filter dropdown). */
  pathaoCities: z.array(orderFormOptionSchema).default([]),
  pathaoZones: z.array(orderFormOptionSchema).default([]),
  defaultCourierNote: z.string(),
  defaultShipping: z.number(),
  /** Source slug used when Create Order is opened from a customer. Empty = leave blank / last order. */
  customerCreateSource: z.string().default(''),
});

export type OrderFormOptionsResponse = z.infer<
  typeof orderFormOptionsResponseSchema
>;

export const orderCustomerLookupSchema = z.object({
  mobile: z.string(),
  name: z.string(),
  email: z.string(),
  address: z.string(),
  district: z.string(),
  orderSource: z.string(),
  customerTag: z.string(),
  stats: z.object({
    totalOrders: z.number(),
    completedDelivered: z.number(),
    /** Returned, cancelled, or failed. Same bucket as All Customers. */
    failedCount: z.number().optional(),
    /** Delivered spend. Same as All Customers lifetime. */
    totalSpent: z.number().optional(),
  }),
});

export type OrderCustomerLookup = z.infer<typeof orderCustomerLookupSchema>;

export const updateOrderPayloadSchema = z.object({
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  customerEmail: z.string().email().optional().or(z.literal('')),
  altMobile: z.string().optional(),
  shippingAddress: z.string().optional(),
  shippingArea: z.string().optional(),
  district: z.string().optional(),
  source: orderSourceSchema.optional(),
  status: orderStatusTypeSchema.optional(),
  followUpDate: z.string().optional(),
  /** Required when status changes to On Hold or Cancelled. */
  statusReason: z.string().optional(),
  paymentStatus: paymentStatusSchema.optional(),
  paymentMethod: z.string().optional(),
  deliveryCharge: z.number().optional(),
  discount: z.number().optional(),
  paidAmount: z.number().optional(),
  notes: z.string().optional(),
  customerNote: z.string().optional(),
  courierNote: z.string().optional(),
  packingNote: z.string().optional(),
  referenceNo: z.string().optional(),
  skipFollowup: z.boolean().optional(),
  couponCode: z.string().optional(),
  customerTag: z.string().optional(),
  orderTag: z.string().optional(),
  assignedAgentName: z.string().optional(),
  assignedUserId: z.string().optional(),
  pathaoCity: z.string().optional(),
  pathaoZone: z.string().optional(),
  pathaoArea: z.string().optional(),
  pathaoCityId: z.number().int().optional().nullable(),
  pathaoZoneId: z.number().int().optional().nullable(),
  pathaoAreaId: z.number().int().optional().nullable(),
  carrybeeCity: z.string().optional(),
  carrybeeZone: z.string().optional(),
  carrybeeArea: z.string().optional(),
  carrybeeCityId: z.number().int().optional().nullable(),
  carrybeeZoneId: z.number().int().optional().nullable(),
  carrybeeAreaId: z.number().int().optional().nullable(),
  lineItems: z.array(createOrderLinePayloadSchema).optional(),
  attachmentNames: z.array(z.string()).optional(),
  attachmentUrls: z.array(z.string()).optional(),
  utmSource: z.string().optional(),
  utmId: z.string().optional(),
  utmContent: z.string().optional(),
  utmCampaign: z.string().optional(),
  courierWeightKg: z.number().positive().nullable().optional(),
  courierDeliveryType: z.enum(['normal', 'express']).nullable().optional(),
  fulfillmentWarehouseId: z.string().nullable().optional(),
  /** Persist sole active warehouse quietly (no Edited-by Activity). */
  quietFulfillmentDefault: z.boolean().optional(),
});

export type UpdateOrderPayload = z.infer<typeof updateOrderPayloadSchema>;

/** Detail-page client actions that should appear in Activity. */
export const orderClientActivityActionSchema = z.enum([
  'whatsapp_opened',
  'phone_copied',
  'print_invoice',
  'print_packing',
  'print_barcode',
]);

export type OrderClientActivityAction = z.infer<
  typeof orderClientActivityActionSchema
>;

export const recordOrderActivityPayloadSchema = z.object({
  action: orderClientActivityActionSchema,
  description: z.string().max(500).optional(),
});

export type RecordOrderActivityPayload = z.infer<
  typeof recordOrderActivityPayloadSchema
>;

/** Paginated Activity feed for order detail (newest first). */
export const orderTimelinePageSchema = z.object({
  items: z.array(orderTimelineEventSchema),
  hasMore: z.boolean(),
  /** Pass as `before` on the next request (ISO timestamp of the last item). */
  nextBefore: z.string().optional(),
});

export type OrderTimelinePage = z.infer<typeof orderTimelinePageSchema>;

export const duplicateCheckQuerySchema = z.object({
  phone: z.string(),
  productIds: z.array(z.string()).optional(),
  windowHours: z.number().int().positive().optional(),
});

export type DuplicateCheckQuery = z.infer<typeof duplicateCheckQuerySchema>;

export const duplicateCheckResultSchema = z.object({
  isDuplicate: z.boolean(),
  existingOrderId: z.string().optional(),
  existingOrderNumber: z.string().optional(),
  message: z.string().optional(),
});

export type DuplicateCheckResult = z.infer<typeof duplicateCheckResultSchema>;

export const orderBulkActionTypeSchema = z.enum([
  'sms',
  'status_change',
  'courier_submit',
  'courier_cancel',
  'courier_unlink',
  'update_courier_status',
  'transfer_employee',
  'export',
  'print',
  'barcode',
  'delete',
]);

export type OrderBulkActionType = z.infer<typeof orderBulkActionTypeSchema>;

export const orderBulkActionPayloadSchema = z.object({
  action: orderBulkActionTypeSchema,
  orderIds: z.array(z.string()).min(1),
  status: orderStatusTypeSchema.optional(),
  /** Required when bulk status_change target is hold. */
  followUpDate: z.string().optional(),
  /** Required when bulk status_change target is hold or cancelled. */
  statusReason: z.string().optional(),
  employeeName: z.string().optional(),
  /** Stable assignee id for KPI matching (preferred over name-only). */
  employeeUserId: z.string().optional(),
  /** Multi-member transfer pool (equal / least-load split). */
  employeeUserIds: z.array(z.string()).optional(),
  courier: z.string().optional(),
  smsTemplateId: z.string().optional(),
  smsMessage: z.string().optional(),
  /** Required when confirming / booking courier (stock cut). */
  fulfillmentWarehouseId: z.string().optional(),
  /**
   * For courier_unlink: acknowledge remote parcel is already cancelled
   * when remote cancel API fails (force local clear).
   */
  confirmRemoteCancelled: z.boolean().optional(),
  /** Assignment mode for order/courier routing override. */
  assignmentMode: z.enum(['auto_split', 'specific_member']).optional(),
  /** Team pool for auto split / validation of specific member. */
  routingTeamIds: z.array(z.string()).optional(),
  /** Explicit member under the selected team pool. */
  routingUserId: z.string().optional(),
});

export type OrderBulkActionPayload = z.infer<
  typeof orderBulkActionPayloadSchema
>;

export const bulkActionResultSchema = z.object({
  successCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  message: z.string().optional(),
});

export type BulkActionResult = z.infer<typeof bulkActionResultSchema>;

export const orgRoutingModeSchema = z.enum(['auto_split', 'specific_member']);
export type OrgRoutingMode = z.infer<typeof orgRoutingModeSchema>;

export const orgRoutingRuleSchema = z.object({
  mode: orgRoutingModeSchema,
  teamIds: z.array(z.string()),
  assigneeUserId: z.string().optional(),
  /**
   * Members in the selected team(s) who must not receive auto-split orders.
   * Empty = everyone in the pool is eligible. Specific-member mode still uses
   * assigneeUserId; keep that person out of this list.
   */
  disabledUserIds: z.array(z.string()).default([]),
});
export type OrgRoutingRule = z.infer<typeof orgRoutingRuleSchema>;

/** Assign the order agent when an unassigned order enters `status`. */
export const orgStatusRoutingRuleSchema = orgRoutingRuleSchema.extend({
  status: z.string().min(1),
});
export type OrgStatusRoutingRule = z.infer<typeof orgStatusRoutingRuleSchema>;

export const orgRoutingConfigSchema = z.object({
  orderRouting: orgRoutingRuleSchema,
  courierRouting: orgRoutingRuleSchema,
  statusRules: z.array(orgStatusRoutingRuleSchema).optional(),
});
export type OrgRoutingConfig = z.infer<typeof orgRoutingConfigSchema>;

export const orderPaymentStatusSchema = z.enum([
  'pending',
  'collected',
  'reconciled',
]);

export type OrderPaymentRecordStatus = z.infer<typeof orderPaymentStatusSchema>;

export const orderPaymentMethodSchema = z.enum([
  'cod',
  'bkash',
  'nagad',
  'bank',
  'cash',
]);

export type OrderPaymentMethod = z.infer<typeof orderPaymentMethodSchema>;

export const orderPaymentRecordSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  orderNumber: z.string(),
  customerName: z.string(),
  amount: z.number(),
  paid: z.number(),
  due: z.number(),
  method: orderPaymentMethodSchema,
  status: orderPaymentStatusSchema,
  collectedAt: z.string().optional(),
  createdAt: z.string(),
});

export type OrderPaymentRecord = z.infer<typeof orderPaymentRecordSchema>;

export const orderPaymentListQuerySchema = z.object({
  search: z.string().optional(),
  status: orderPaymentStatusSchema.optional(),
  method: orderPaymentMethodSchema.optional(),
  dateRange: z.enum(['last_30', 'this_month', 'all_time']).optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().default(20),
});

export type OrderPaymentListQuery = z.infer<typeof orderPaymentListQuerySchema>;

export const orderPaymentListResponseSchema = z.object({
  items: z.array(orderPaymentRecordSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  summary: z.object({
    totalCollected: z.number(),
    totalPending: z.number(),
    recordCount: z.number(),
  }),
});

export type OrderPaymentListResponse = z.infer<
  typeof orderPaymentListResponseSchema
>;

export const orderCourierTrackingStepSchema = z.object({
  id: z.string(),
  label: z.string(),
  timestamp: z.string().optional(),
  completed: z.boolean(),
});

export type OrderCourierTrackingStep = z.infer<
  typeof orderCourierTrackingStepSchema
>;

export const orderCourierTrackingSchema = z.object({
  courierName: z.string(),
  trackingId: z.string().optional(),
  currentStatus: z.string(),
  steps: z.array(orderCourierTrackingStepSchema),
});

export type OrderCourierTracking = z.infer<typeof orderCourierTrackingSchema>;

/** Live parcel tracking fetched from the courier (read-only, no side effects). */
export const courierLiveTrackingSchema = z.object({
  provider: z.enum(['pathao', 'carrybee']),
  consignmentId: z.string(),
  trackingUrl: z.string(),
  currentStatus: z.string(),
  estimatedDate: z.string().optional(),
  receiver: z
    .object({
      name: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
    })
    .optional(),
  collectableAmount: z.number().optional(),
  collectedAmount: z.number().optional(),
  charges: z
    .object({
      delivery: z.number().optional(),
      cod: z.number().optional(),
      total: z.number().optional(),
    })
    .optional(),
  attempt: z.number().optional(),
  parcel: z
    .object({
      quantity: z.number().optional(),
      weightGrams: z.number().optional(),
      description: z.string().optional(),
      bookedAt: z.string().optional(),
    })
    .optional(),
  deliveryAgent: z
    .object({ name: z.string(), phone: z.string().optional() })
    .optional(),
  steps: z.array(
    z.object({
      label: z.string(),
      done: z.boolean(),
      at: z.string().optional(),
    }),
  ),
  events: z.array(
    z.object({
      at: z.string(),
      description: z.string(),
      note: z.string().optional(),
    }),
  ),
});

export type CourierLiveTracking = z.infer<typeof courierLiveTrackingSchema>;

export const orderFilterPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  filters: z.record(z.string(), z.string()),
  createdAt: z.string(),
});

export type OrderFilterPreset = z.infer<typeof orderFilterPresetSchema>;

export {
  bulkActionIdSchema,
  orderPageKindSchema,
  orderQueuePageSchema,
  orderStatusConfigSchema,
  orderStatusCountSchema,
  orderNavStatusCountsSchema,
  orderStatusDisplayModeSchema,
  orderWorkflowGroupSchema,
  upsertOrderStatusConfigSchema,
  upsertOrderQueuePageSchema,
  type BulkActionId,
  type OrderPageKind,
  type OrderQueuePage,
  type OrderStatusConfig,
  type OrderStatusCount,
  type OrderNavStatusCounts,
  type OrderStatusDisplayMode,
  type OrderWorkflowGroup,
  type UpsertOrderStatusConfigPayload,
  type UpsertOrderQueuePagePayload,
} from './order-status-config.js';
