import { z } from 'zod';

import { courierShopStatsSchema } from './orders.js';

export const customerCourierScoreSchema = z.object({
  total: z.number().int().nonnegative(),
  success: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  rate: z.number().min(0).max(100),
});

export type CustomerCourierScore = z.infer<typeof customerCourierScoreSchema>;

export const customerProductHistorySchema = z.object({
  orderedAt: z.string(),
  productName: z.string(),
  quantity: z.number().int().positive().optional(),
});

export type CustomerProductHistory = z.infer<typeof customerProductHistorySchema>;

/** Admin-defined status slug (or legacy loyalty labels). */
export const customerStatusSchema = z.string().min(1).max(64);
export type CustomerStatus = z.infer<typeof customerStatusSchema>;

export const customerCompareOpSchema = z.enum([
  'gte',
  'lte',
  'eq',
  'gt',
  'lt',
]);
export type CustomerCompareOp = z.infer<typeof customerCompareOpSchema>;

export const SYSTEM_CUSTOMER_SEGMENTS = [
  'all',
  'new',
  'repeat',
  'follow_up',
  'high_risk',
] as const;
export type SystemCustomerSegment = (typeof SYSTEM_CUSTOMER_SEGMENTS)[number];

export const customerListItemSchema = z.object({
  id: z.string(),
  customerNumber: z.string(),
  name: z.string(),
  phone: z.string(),
  altMobile: z.string().optional(),
  email: z.string().email().optional(),
  area: z.string().optional(),
  district: z.string().optional(),
  address: z.string().optional(),
  source: z.string().optional(),
  createdAt: z.string(),
  orderCount: z.number().int().nonnegative(),
  deliveredCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative().optional(),
  totalSpent: z.number().nonnegative(),
  firstOrderAt: z.string().optional(),
  /** This shop (CRM) To/Co for courier column top row. */
  courierShop: courierShopStatsSchema.optional(),
  /** Network score (bottom row / filters). */
  courierScore: customerCourierScoreSchema,
  recentProducts: z.array(customerProductHistorySchema).default([]),
  tags: z.array(z.string()).default([]),
  status: customerStatusSchema,
  statusLabel: z.string().optional(),
  hasNotes: z.boolean().optional(),
  /** Truncated / full note text for list tooltip (mirrors order lastNotePreview). */
  lastNotePreview: z.string().optional(),
  hasFollowUp: z.boolean().optional(),
  followUpDue: z.string().optional(),
  assignedAgentName: z.string().optional(),
  assignedUserId: z.string().optional(),
  lastOrderAt: z.string().optional(),
});

export type CustomerListItem = z.infer<typeof customerListItemSchema>;

export const customerActivitySchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string().optional(),
  timestamp: z.string(),
  actorName: z.string().optional(),
});

export type CustomerActivity = z.infer<typeof customerActivitySchema>;

export const customerDetailSchema = customerListItemSchema.extend({
  notes: z.string().optional(),
  activities: z.array(customerActivitySchema).default([]),
});

export type CustomerDetail = z.infer<typeof customerDetailSchema>;

export const customerTimelineResponseSchema = z.object({
  items: z.array(customerActivitySchema),
  nextCursor: z.string().nullable(),
});

export type CustomerTimelineResponse = z.infer<typeof customerTimelineResponseSchema>;

export const customerListQuerySchema = z.object({
  segment: z.string().optional(),
  status: customerStatusSchema.optional(),
  search: z.string().optional(),
  district: z.string().optional(),
  employee: z.string().optional(),
  product: z.string().optional(),
  /** When true, customers who never ordered this product. */
  productExclude: z.boolean().optional(),
  createdFrom: z.string().optional(),
  createdTo: z.string().optional(),
  /** Customers who placed at least one order inside this window. */
  orderDateFrom: z.string().optional(),
  orderDateTo: z.string().optional(),
  lastOrderFrom: z.string().optional(),
  lastOrderTo: z.string().optional(),
  /** No orders placed inside this window. */
  noOrderFrom: z.string().optional(),
  noOrderTo: z.string().optional(),
  followupFrom: z.string().optional(),
  followupTo: z.string().optional(),
  followupStatus: z.enum(['pending', 'none', 'overdue']).optional(),
  deliveredFrom: z.string().optional(),
  deliveredTo: z.string().optional(),
  orderCount: z.number().int().nonnegative().optional(),
  orderCountOp: customerCompareOpSchema.optional(),
  deliveredCount: z.number().int().nonnegative().optional(),
  deliveredCountOp: customerCompareOpSchema.optional(),
  /** Comma-separated order status slugs. */
  orderStatuses: z.string().optional(),
  orderStatusesExclude: z.boolean().optional(),
  /** Comma-separated order source values. */
  orderSources: z.string().optional(),
  orderSourcesExclude: z.boolean().optional(),
  customerTag: z.string().optional(),
  amountMin: z.number().nonnegative().optional(),
  amountMax: z.number().nonnegative().optional(),
  courierScoreMin: z.number().min(0).max(100).optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().default(20),
});

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;

export const customerSegmentCountSchema = z.object({
  id: z.string(),
  label: z.string(),
  count: z.number(),
});

export type CustomerSegmentCount = z.infer<typeof customerSegmentCountSchema>;

export const customerListSummarySchema = z.object({
  count: z.number(),
  totalSpent: z.number(),
  avgCourierRate: z.number(),
  withFollowUpCount: z.number(),
});

export type CustomerListSummary = z.infer<typeof customerListSummarySchema>;

export const customerListResponseSchema = z.object({
  items: z.array(customerListItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  summary: customerListSummarySchema,
  segments: z.array(customerSegmentCountSchema),
  /** Admin statuses with live counts (for pills). */
  statuses: z.array(customerSegmentCountSchema).default([]),
  /** Purchase-count segments (1x / 2x / Loyal…) with live counts. */
  purchaseSegments: z.array(customerSegmentCountSchema).default([]),
  /** Customer tags with live counts (for pills under statuses). */
  tags: z.array(customerSegmentCountSchema).default([]),
});

export type CustomerListResponse = z.infer<typeof customerListResponseSchema>;

export const createCustomerPayloadSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().min(1).max(40),
  email: z.string().email().optional().or(z.literal('')),
  altMobile: z.string().max(40).optional(),
  district: z.string().max(120).optional(),
  area: z.string().max(120).optional(),
  address: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
  tags: z.array(z.string()).max(20).optional(),
  status: customerStatusSchema.optional(),
  source: z.string().max(64).optional(),
  assignedAgentName: z.string().max(120).optional(),
});

export type CreateCustomerPayload = z.infer<typeof createCustomerPayloadSchema>;

export const updateCustomerPayloadSchema = createCustomerPayloadSchema.partial().extend({
  hasFollowUp: z.boolean().optional(),
  followUpDue: z.string().nullable().optional(),
  assignedUserId: z.string().nullable().optional(),
});

export type UpdateCustomerPayload = z.infer<typeof updateCustomerPayloadSchema>;

export const mergeCustomersPayloadSchema = z.object({
  primaryId: z.string().min(1),
  duplicateIds: z.array(z.string().min(1)).min(1).max(20),
});

export type MergeCustomersPayload = z.infer<typeof mergeCustomersPayloadSchema>;

export const customerDuplicateGroupSchema = z.object({
  phone: z.string(),
  phoneNormalized: z.string(),
  customers: z.array(customerDetailSchema),
});

export type CustomerDuplicateGroup = z.infer<typeof customerDuplicateGroupSchema>;

export const customerDuplicatesResponseSchema = z.object({
  groups: z.array(customerDuplicateGroupSchema),
});

export type CustomerDuplicatesResponse = z.infer<
  typeof customerDuplicatesResponseSchema
>;

/** `employee` filter value that matches customers with no assignee. */
export const UNASSIGNED_CUSTOMER_EMPLOYEE_FILTER = '__unassigned__';

export const customerAgentSummaryRowSchema = z.object({
  /** Agent name, or null for unassigned customers. */
  agentName: z.string().nullable(),
  customers: z.number().int().nonnegative(),
  byStatus: z.record(z.string(), z.number().int().nonnegative()),
  byTag: z.record(z.string(), z.number().int().nonnegative()),
});
export type CustomerAgentSummaryRow = z.infer<typeof customerAgentSummaryRowSchema>;

export const customerAgentSummarySchema = z.object({
  /** `self` when the caller may only see their own customers. */
  scope: z.enum(['team', 'self']),
  statuses: z.array(
    z.object({
      slug: z.string(),
      label: z.string(),
    }),
  ),
  tags: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
    }),
  ),
  rows: z.array(customerAgentSummaryRowSchema),
  totals: customerAgentSummaryRowSchema,
});
export type CustomerAgentSummary = z.infer<typeof customerAgentSummarySchema>;
