import { z } from 'zod';

export const GOOGLE_ADS_LEVELS = ['campaign', 'adgroup', 'ad'] as const;
export type GoogleAdsLevel = (typeof GOOGLE_ADS_LEVELS)[number];

export const GOOGLE_ACCOUNT_CURRENCIES = ['USD', 'BDT'] as const;
export type GoogleAccountCurrency = (typeof GOOGLE_ACCOUNT_CURRENCIES)[number];

/** Local sample rows use this id. A real sync never writes it. */
export const GOOGLE_SAMPLE_CUSTOMER_ID = 'sample';

const customerIdSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/-/g, ''))
  .pipe(z.string().regex(/^\d{6,12}$/, 'Use the Google Ads customer id, digits only'));

export const googleAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  customerIds: z.array(z.string()),
  /** Manager (MCC) id, digits only. Empty when the customer is opened directly. */
  loginCustomerId: z.string().nullable(),
  clientId: z.string().nullable(),
  accountNames: z.record(z.string(), z.string()),
  hasClientSecret: z.boolean(),
  hasDeveloperToken: z.boolean(),
  hasRefreshToken: z.boolean(),
  /** Currency Google returns for this account. USD is converted with the Marketing dollar rate. */
  currency: z.enum(GOOGLE_ACCOUNT_CURRENCIES),
  lastTestedAt: z.string().nullable(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
});
export type GoogleAdsSettings = z.infer<typeof googleAdsSettingsSchema>;

const optionalSecret = z.string().trim().max(4000).optional();

export const updateGoogleAdsSettingsSchema = z.object({
  enabled: z.boolean(),
  customerIds: z.array(customerIdSchema).max(10),
  loginCustomerId: z.string().trim().max(20).nullable().optional(),
  clientId: z.string().trim().max(300).optional(),
  /** Blank keeps the saved secret. */
  clientSecret: optionalSecret,
  developerToken: optionalSecret,
  refreshToken: optionalSecret,
  currency: z.enum(GOOGLE_ACCOUNT_CURRENCIES),
});
export type UpdateGoogleAdsSettings = z.infer<typeof updateGoogleAdsSettingsSchema>;

export const googleAdsTestResultSchema = z.object({
  ok: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type GoogleAdsTestResult = z.infer<typeof googleAdsTestResultSchema>;

export const googleAdsSyncRequestSchema = z.object({
  customerIds: z.array(z.string().trim().min(1)).max(10).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type GoogleAdsSyncRequest = z.infer<typeof googleAdsSyncRequestSchema>;

export const googleAdsSyncResultSchema = z.object({
  syncedAt: z.string(),
  accounts: z.number().int(),
  rows: z.number().int(),
  failed: z.array(z.string()).optional(),
});
export type GoogleAdsSyncResult = z.infer<typeof googleAdsSyncResultSchema>;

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

export const googleAdsDashboardRowSchema = z.object({
  customerId: z.string(),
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
export type GoogleAdsDashboardRow = z.infer<typeof googleAdsDashboardRowSchema>;

export const googleAdsDashboardSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  currency: z.enum(GOOGLE_ACCOUNT_CURRENCIES),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  syncDays: z.number().int(),
  sample: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  objectives: z.array(z.string()),
  items: z.array(googleAdsDashboardRowSchema),
});
export type GoogleAdsDashboard = z.infer<typeof googleAdsDashboardSchema>;

export const googleAdsRowSchema = z.object({
  objectId: z.string(),
  objectName: z.string(),
  customerId: z.string(),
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
export type GoogleAdsRow = z.infer<typeof googleAdsRowSchema>;

export const googleAdsListTotalsSchema = z.object({
  count: z.number().int(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
});
export type GoogleAdsListTotals = z.infer<typeof googleAdsListTotalsSchema>;

export const googleAdsListSchema = z.object({
  from: z.string(),
  to: z.string(),
  level: z.enum(GOOGLE_ADS_LEVELS),
  items: z.array(googleAdsRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  totals: googleAdsListTotalsSchema,
  currency: z.enum(GOOGLE_ACCOUNT_CURRENCIES),
  sample: z.boolean(),
  connected: z.boolean(),
  lastSyncAt: z.string().nullable(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  objectives: z.array(z.string()),
});
export type GoogleAdsList = z.infer<typeof googleAdsListSchema>;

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
  googleOrders: z.number(),
  courierSubmitted: z.number(),
  courierSubmittedAmount: z.number(),
  spend: z.number(),
  costPerPurchase: z.number(),
  roas: z.number(),
  conversion: z.number(),
});

export const googleAdsRealSalesRowSchema = z.object({
  customerId: z.string(),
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
    googleOrders: z.number().nullable(),
    courierSubmitted: z.number().nullable(),
    courierSubmittedAmount: z.number().nullable(),
    spend: z.number().nullable(),
    costPerPurchase: z.number().nullable(),
    roas: z.number().nullable(),
    conversion: z.number().nullable(),
  }),
});
export type GoogleAdsRealSalesRow = z.infer<typeof googleAdsRealSalesRowSchema>;

export const googleAdsRealSalesSchema = z.object({
  from: z.string(),
  to: z.string(),
  compareFrom: z.string(),
  compareTo: z.string(),
  connected: z.boolean(),
  currency: z.enum(GOOGLE_ACCOUNT_CURRENCIES),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  sample: z.boolean(),
  accounts: z.array(z.object({ id: z.string(), name: z.string() })),
  districts: z.array(z.string()),
  objectives: z.array(z.string()),
  items: z.array(googleAdsRealSalesRowSchema),
});
export type GoogleAdsRealSales = z.infer<typeof googleAdsRealSalesSchema>;
