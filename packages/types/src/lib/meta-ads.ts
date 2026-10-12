import { z } from 'zod';

export const META_ADS_LEVELS = ['campaign', 'adset', 'ad'] as const;
export type MetaAdsLevel = (typeof META_ADS_LEVELS)[number];

export const META_SALE_BASIS = ['confirm', 'delivered'] as const;
export type MetaSaleBasis = (typeof META_SALE_BASIS)[number];

const adAccountIdSchema = z
  .string()
  .trim()
  .regex(/^(act_)?\d{3,20}$/i, 'Use the numeric Ad Account ID');

export const metaAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  adAccountIds: z.array(z.string()),
  accountNames: z.record(z.string(), z.string()),
  hasAccessToken: z.boolean(),
  pixelId: z.string().nullable(),
  hasCapiToken: z.boolean(),
  saleBasis: z.enum(META_SALE_BASIS),
  lastTestedAt: z.string().nullable(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  /** Days of history each sync stores. */
  syncDays: z.number().int(),
  /** Taka per 1 USD. Null keeps Meta amounts in dollars. */
  usdToBdt: z.number().nullable(),
});
export type MetaAdsSettings = z.infer<typeof metaAdsSettingsSchema>;

export const updateMetaAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  adAccountIds: z.array(adAccountIdSchema).max(10),
  /** Blank keeps the saved token. */
  accessToken: z.string().trim().max(500).optional(),
  pixelId: z.string().trim().max(32).nullable().optional(),
  /** Blank keeps the saved token. */
  capiToken: z.string().trim().max(500).optional(),
  saleBasis: z.enum(META_SALE_BASIS),
});
export type UpdateMetaAdsSettings = z.infer<typeof updateMetaAdsSettingsSchema>;

export const metaAdsFxSchema = z.object({
  usdToBdt: z.number().gt(0).max(1_000_000).nullable(),
});
export type MetaAdsFx = z.infer<typeof metaAdsFxSchema>;

export const metaAdsTestResultSchema = z.object({
  ok: z.boolean(),
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      currency: z.string().nullable(),
      error: z.string().optional(),
    }),
  ),
  pixel: z
    .object({
      ok: z.boolean(),
      name: z.string().nullable(),
      error: z.string().optional(),
    })
    .optional(),
});
export type MetaAdsTestResult = z.infer<typeof metaAdsTestResultSchema>;

export const metaAdsSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  reach: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
  ctr: z.number(),
  cpc: z.number(),
  cpm: z.number(),
  connected: z.boolean(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  objectives: z.array(z.string()),
  locations: z.array(z.string()),
  audienceReady: z.boolean(),
});
export type MetaAdsSummary = z.infer<typeof metaAdsSummarySchema>;

export const metaAdsRowSchema = z.object({
  objectId: z.string(),
  objectName: z.string(),
  adAccountId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string().nullable(),
  campaignName: z.string().nullable(),
  adsetId: z.string().nullable(),
  adsetName: z.string().nullable(),
  status: z.string().nullable(),
  /** Campaign budget, or the sum of ad set budgets when the campaign has none. Null on ads. */
  dailyBudget: z.number().nullable(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  reach: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
  ctr: z.number(),
  cpc: z.number(),
  cpm: z.number(),
  costPerPurchase: z.number(),
  roas: z.number(),
  compare: z.object({
    purchases: z.number(),
    costPerPurchase: z.number(),
    spend: z.number(),
    purchaseValue: z.number(),
    roas: z.number(),
    ctr: z.number(),
    cpm: z.number(),
  }),
  change: z.object({
    purchases: z.number().nullable(),
    costPerPurchase: z.number().nullable(),
    spend: z.number().nullable(),
    purchaseValue: z.number().nullable(),
    roas: z.number().nullable(),
    ctr: z.number().nullable(),
    cpm: z.number().nullable(),
  }),
});
export type MetaAdsRow = z.infer<typeof metaAdsRowSchema>;

export const metaAdsListTotalsSchema = z.object({
  count: z.number().int(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
});
export type MetaAdsListTotals = z.infer<typeof metaAdsListTotalsSchema>;

export const metaAdsListSchema = z.object({
  from: z.string(),
  to: z.string(),
  level: z.enum(META_ADS_LEVELS),
  items: z.array(metaAdsRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  totals: metaAdsListTotalsSchema,
});
export type MetaAdsList = z.infer<typeof metaAdsListSchema>;

const metaAdsMetricSchema = z.object({
  purchases: z.number(),
  costPerPurchase: z.number(),
  spend: z.number(),
  purchaseValue: z.number(),
  roas: z.number(),
  ctr: z.number(),
  cpm: z.number(),
  impressions: z.number(),
  clicks: z.number(),
});

export const metaAdsDashboardRowSchema = z.object({
  adAccountId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string(),
  campaignName: z.string(),
  status: z.string().nullable(),
  dailyBudget: z.number().nullable(),
  ...metaAdsMetricSchema.shape,
  compare: metaAdsMetricSchema,
  change: z.object({
    purchases: z.number().nullable(),
    costPerPurchase: z.number().nullable(),
    spend: z.number().nullable(),
    purchaseValue: z.number().nullable(),
    roas: z.number().nullable(),
    ctr: z.number().nullable(),
    cpm: z.number().nullable(),
  }),
});
export type MetaAdsDashboardRow = z.infer<typeof metaAdsDashboardRowSchema>;

export const metaAdsDashboardSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  locations: z.array(z.string()),
  objectives: z.array(z.string()),
  /** False until a sync has stored gender and age rows. */
  audienceReady: z.boolean(),
  items: z.array(metaAdsDashboardRowSchema),
});
export type MetaAdsDashboard = z.infer<typeof metaAdsDashboardSchema>;

const realSalesCountsSchema = z.object({
  incomplete: z.number(),
  pending: z.number(),
  confirmed: z.number(),
  processing: z.number(),
  in_courier: z.number(),
  delivered: z.number(),
  returned: z.number(),
  cancelled: z.number(),
  other: z.number(),
});

const realSalesMetricsSchema = z.object({
  orders: z.number(),
  /** Purchases Meta reported for this campaign. Not split by CRM district. */
  metaOrders: z.number(),
  courierSubmitted: z.number(),
  courierSubmittedAmount: z.number(),
  spend: z.number(),
  costPerPurchase: z.number(),
  roas: z.number(),
  conversion: z.number(),
});

export const metaAdsRealSalesRowSchema = z.object({
  adAccountId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string(),
  campaignName: z.string(),
  status: z.string().nullable(),
  dailyBudget: z.number().nullable(),
  /** False when the order UTM is not a Meta campaign id. */
  matched: z.boolean(),
  statuses: realSalesCountsSchema,
  ...realSalesMetricsSchema.shape,
  compare: realSalesMetricsSchema,
  change: z.object({
    orders: z.number().nullable(),
    metaOrders: z.number().nullable(),
    courierSubmitted: z.number().nullable(),
    courierSubmittedAmount: z.number().nullable(),
    spend: z.number().nullable(),
    costPerPurchase: z.number().nullable(),
    roas: z.number().nullable(),
    conversion: z.number().nullable(),
  }),
});
export type MetaAdsRealSalesRow = z.infer<typeof metaAdsRealSalesRowSchema>;

export const metaAdsRealSalesSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  districts: z.array(z.string()),
  objectives: z.array(z.string()),
  items: z.array(metaAdsRealSalesRowSchema),
});
export type MetaAdsRealSales = z.infer<typeof metaAdsRealSalesSchema>;

export const META_ADS_SYNC_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type MetaAdsSyncStatus = (typeof META_ADS_SYNC_STATUSES)[number];

export const META_ADS_SYNC_DEPTHS = ['campaign', 'full'] as const;
export type MetaAdsSyncDepth = (typeof META_ADS_SYNC_DEPTHS)[number];

/** Optional. Omitted fields mean every account, the last 30 days, full depth, and every status. */
export const metaAdsSyncRequestSchema = z.object({
  adAccountIds: z.array(z.string().trim().min(1)).max(10).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  depth: z.enum(META_ADS_SYNC_DEPTHS).optional(),
  statuses: z.array(z.enum(META_ADS_SYNC_STATUSES)).max(3).optional(),
});
export type MetaAdsSyncRequest = z.infer<typeof metaAdsSyncRequestSchema>;

export const metaAdsSyncResultSchema = z.object({
  syncedAt: z.string(),
  accounts: z.number().int(),
  rows: z.number().int(),
  failed: z.array(z.string()).optional(),
});
export type MetaAdsSyncResult = z.infer<typeof metaAdsSyncResultSchema>;
