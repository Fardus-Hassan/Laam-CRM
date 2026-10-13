import { z } from 'zod';

export const TIKTOK_ADS_LEVELS = ['campaign', 'adgroup', 'ad'] as const;
export type TikTokAdsLevel = (typeof TIKTOK_ADS_LEVELS)[number];

export const TIKTOK_ACCOUNT_CURRENCIES = ['USD', 'BDT'] as const;
export type TikTokAccountCurrency = (typeof TIKTOK_ACCOUNT_CURRENCIES)[number];

/** Local sample rows use this id. A real sync never writes it. */
export const TIKTOK_SAMPLE_ADVERTISER_ID = 'sample';

const advertiserIdSchema = z
  .string()
  .trim()
  .regex(/^\d{5,30}$/, 'Use the numeric TikTok advertiser id');

export const tiktokAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  advertiserIds: z.array(z.string()),
  accountNames: z.record(z.string(), z.string()),
  hasAccessToken: z.boolean(),
  /** Currency TikTok returns for this account. USD is converted with the Marketing dollar rate. */
  currency: z.enum(TIKTOK_ACCOUNT_CURRENCIES),
  lastTestedAt: z.string().nullable(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
});
export type TikTokAdsSettings = z.infer<typeof tiktokAdsSettingsSchema>;

export const updateTikTokAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  advertiserIds: z.array(advertiserIdSchema).max(10),
  /** Blank keeps the saved token. */
  accessToken: z.string().trim().max(2000).optional(),
  currency: z.enum(TIKTOK_ACCOUNT_CURRENCIES),
});
export type UpdateTikTokAdsSettings = z.infer<typeof updateTikTokAdsSettingsSchema>;

export const tiktokAdsTestResultSchema = z.object({
  ok: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type TikTokAdsTestResult = z.infer<typeof tiktokAdsTestResultSchema>;

export const tiktokAdsSyncRequestSchema = z.object({
  advertiserIds: z.array(z.string().trim().min(1)).max(10).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type TikTokAdsSyncRequest = z.infer<typeof tiktokAdsSyncRequestSchema>;

export const tiktokAdsSyncResultSchema = z.object({
  syncedAt: z.string(),
  accounts: z.number().int(),
  rows: z.number().int(),
  failed: z.array(z.string()).optional(),
});
export type TikTokAdsSyncResult = z.infer<typeof tiktokAdsSyncResultSchema>;

const metricSchema = z.object({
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

const changeSchema = z.object({
  purchases: z.number().nullable(),
  costPerPurchase: z.number().nullable(),
  spend: z.number().nullable(),
  purchaseValue: z.number().nullable(),
  roas: z.number().nullable(),
  ctr: z.number().nullable(),
  cpm: z.number().nullable(),
});

export const tiktokAdsDashboardRowSchema = z.object({
  advertiserId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string(),
  campaignName: z.string(),
  status: z.string().nullable(),
  objective: z.string().nullable(),
  dailyBudget: z.number().nullable(),
  ...metricSchema.shape,
  compare: metricSchema,
  change: changeSchema,
});
export type TikTokAdsDashboardRow = z.infer<typeof tiktokAdsDashboardRowSchema>;

export const tiktokAdsDashboardSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  currency: z.enum(TIKTOK_ACCOUNT_CURRENCIES),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
  sample: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  objectives: z.array(z.string()),
  items: z.array(tiktokAdsDashboardRowSchema),
});
export type TikTokAdsDashboard = z.infer<typeof tiktokAdsDashboardSchema>;

export const tiktokAdsRowSchema = z.object({
  objectId: z.string(),
  objectName: z.string(),
  advertiserId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string().nullable(),
  campaignName: z.string().nullable(),
  adgroupId: z.string().nullable(),
  adgroupName: z.string().nullable(),
  status: z.string().nullable(),
  objective: z.string().nullable(),
  dailyBudget: z.number().nullable(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
  ctr: z.number(),
  cpm: z.number(),
  costPerPurchase: z.number(),
  roas: z.number(),
  compare: metricSchema.pick({
    purchases: true,
    costPerPurchase: true,
    spend: true,
    purchaseValue: true,
    roas: true,
    ctr: true,
    cpm: true,
  }),
  change: changeSchema,
});
export type TikTokAdsRow = z.infer<typeof tiktokAdsRowSchema>;

export const tiktokAdsListTotalsSchema = z.object({
  count: z.number().int(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
});
export type TikTokAdsListTotals = z.infer<typeof tiktokAdsListTotalsSchema>;

export const tiktokAdsListSchema = z.object({
  from: z.string(),
  to: z.string(),
  level: z.enum(TIKTOK_ADS_LEVELS),
  items: z.array(tiktokAdsRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  totals: tiktokAdsListTotalsSchema,
  currency: z.enum(TIKTOK_ACCOUNT_CURRENCIES),
  sample: z.boolean(),
  connected: z.boolean(),
  lastSyncAt: z.string().nullable(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  objectives: z.array(z.string()),
});
export type TikTokAdsList = z.infer<typeof tiktokAdsListSchema>;

const realCountsSchema = z.object({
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

const realMetricsSchema = z.object({
  orders: z.number(),
  tiktokOrders: z.number(),
  courierSubmitted: z.number(),
  courierSubmittedAmount: z.number(),
  spend: z.number(),
  costPerPurchase: z.number(),
  roas: z.number(),
  conversion: z.number(),
});

export const tiktokAdsRealSalesRowSchema = z.object({
  advertiserId: z.string(),
  accountName: z.string().nullable(),
  campaignId: z.string(),
  campaignName: z.string(),
  status: z.string().nullable(),
  dailyBudget: z.number().nullable(),
  matched: z.boolean(),
  statuses: realCountsSchema,
  ...realMetricsSchema.shape,
  compare: realMetricsSchema,
  change: z.object({
    orders: z.number().nullable(),
    tiktokOrders: z.number().nullable(),
    courierSubmitted: z.number().nullable(),
    courierSubmittedAmount: z.number().nullable(),
    spend: z.number().nullable(),
    costPerPurchase: z.number().nullable(),
    roas: z.number().nullable(),
    conversion: z.number().nullable(),
  }),
});
export type TikTokAdsRealSalesRow = z.infer<typeof tiktokAdsRealSalesRowSchema>;

export const tiktokAdsRealSalesSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  currency: z.enum(TIKTOK_ACCOUNT_CURRENCIES),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  sample: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  districts: z.array(z.string()),
  objectives: z.array(z.string()),
  items: z.array(tiktokAdsRealSalesRowSchema),
});
export type TikTokAdsRealSales = z.infer<typeof tiktokAdsRealSalesSchema>;
