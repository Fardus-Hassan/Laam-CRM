import { z } from 'zod';

export const websitePlatformSchema = z.enum(['woocommerce', 'custom']);
export type WebsitePlatform = z.infer<typeof websitePlatformSchema>;

export const websiteStoreSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Stable key for docs / logs (unique per org). */
  slug: z.string(),
  platform: websitePlatformSchema,
  enabled: z.boolean(),
  storeUrl: z.string().nullable(),
  hasIngestToken: z.boolean(),
  /** Present only right after create/rotate — show once. */
  ingestToken: z.string().optional(),
  hasWooCredentials: z.boolean(),
  /** Woo webhook HMAC secret is stored (shown only on create/rotate-secret). */
  hasWooWebhookSecret: z.boolean().default(false),
  /** Present only right after create / rotate-webhook-secret for Woo stores. */
  wooWebhookSecret: z.string().optional(),
  lastIngestAt: z.string().nullable(),
  lastError: z.string().nullable(),
  /** Background Woo pull that recovers missed webhooks. */
  lastAutoSyncAt: z.string().nullable().default(null),
  lastAutoSyncError: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type WebsiteStore = z.infer<typeof websiteStoreSchema>;

export const createWebsiteStorePayloadSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  platform: websitePlatformSchema,
  enabled: z.boolean().optional(),
  storeUrl: z.string().url().optional().nullable(),
  /** WooCommerce REST consumer key (optional; for future pull). Leave blank to skip. */
  wooConsumerKey: z.string().optional(),
  wooConsumerSecret: z.string().optional(),
  /**
   * Optional override for Woo webhook HMAC secret.
   * If omitted on Woo store create, CRM generates one (show once).
   */
  wooWebhookSecret: z.string().min(8).max(200).optional(),
});

export type CreateWebsiteStorePayload = z.infer<typeof createWebsiteStorePayloadSchema>;

export const updateWebsiteStorePayloadSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  storeUrl: z.string().url().optional().nullable(),
  wooConsumerKey: z.string().optional(),
  /** Leave blank to keep existing secret. */
  wooConsumerSecret: z.string().optional(),
  /** Replace webhook secret (paste from Woo or set then put same in Woo “Secret”). */
  wooWebhookSecret: z.string().min(8).max(200).optional(),
});

export type UpdateWebsiteStorePayload = z.infer<typeof updateWebsiteStorePayloadSchema>;

/** Canonical ingest line — industry-standard normalized shape. */
export const websiteOrderIngestLineSchema = z.object({
  sku: z.string().optional(),
  productName: z.string().min(1),
  variationLabel: z.string().optional(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
  discount: z.number().nonnegative().optional(),
});

export type WebsiteOrderIngestLine = z.infer<typeof websiteOrderIngestLineSchema>;

/**
 * Canonical website → CRM order payload.
 * Custom sites POST this directly. WooCommerce adapter maps into this.
 */
export const websiteOrderIngestPayloadSchema = z.object({
  externalOrderId: z.string().min(1).max(120),
  customerName: z.string().min(1),
  customerPhone: z.string().min(5),
  customerEmail: z.string().email().optional().or(z.literal('')),
  altMobile: z.string().optional(),
  shippingAddress: z.string().min(1),
  shippingArea: z.string().optional(),
  district: z.string().optional(),
  paymentMethod: z.string().optional(),
  paidAmount: z.number().nonnegative().optional(),
  deliveryCharge: z.number().nonnegative().optional(),
  discount: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  orderDate: z.string().optional(),
  /** When the shopper placed the order (ISO 8601). Used as the CRM order time. */
  submittedAt: z.string().max(40).optional(),
  /**
   * Shopper public IP (IPv4/IPv6). Prefer this when your backend posts on behalf of the browser.
   * If omitted, CRM falls back to the HTTP request IP (X-Forwarded-For).
   */
  clientIp: z.string().min(3).max(64).optional(),
  utmSource: z.string().optional(),
  utmId: z.string().optional(),
  utmContent: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmMedium: z.string().max(200).optional(),
  /** Full URL the shopper landed on (http/https, utm/fbclid query kept). */
  landingUrl: z.string().max(2000).optional(),
  referrerUrl: z.string().max(500).optional(),
  /**
   * CRM order status slug (e.g. incomplete | pending).
   * Woo adapter maps WooCommerce status → this field.
   */
  status: z.string().min(1).max(64).optional(),
  /** With status `incomplete`: why (checkout_in_progress, abandoned, repeat_order, blocked_ip, …). */
  incompleteReason: z.string().max(40).optional(),
  /** Raw status slug in the source shop, kept for display. */
  externalStatus: z.string().max(64).optional(),
  lineItems: z.array(websiteOrderIngestLineSchema).min(1),
});

export type WebsiteOrderIngestPayload = z.infer<typeof websiteOrderIngestPayloadSchema>;

export const websiteOrderIngestResultSchema = z.object({
  ok: z.boolean(),
  duplicate: z.boolean().default(false),
  /** created | duplicate (no change) | updated (incomplete data refreshed) | linked */
  action: z.enum(['created', 'duplicate', 'updated', 'linked']).optional(),
  orderId: z.string().optional(),
  orderNumber: z.string().optional(),
  unmatchedSkus: z.array(z.string()).default([]),
  message: z.string().optional(),
});

export type WebsiteOrderIngestResult = z.infer<typeof websiteOrderIngestResultSchema>;

export const websiteIngestChannelSchema = z.enum(['webhook', 'auto_sync', 'manual_sync']);
export type WebsiteIngestChannel = z.infer<typeof websiteIngestChannelSchema>;

export const websiteIngestLogResultSchema = z.enum([
  'created',
  'updated',
  'linked',
  'duplicate',
  'rejected',
]);
export type WebsiteIngestLogResult = z.infer<typeof websiteIngestLogResultSchema>;

export const websiteIngestLogEntrySchema = z.object({
  id: z.string(),
  channel: websiteIngestChannelSchema,
  result: websiteIngestLogResultSchema,
  externalOrderId: z.string().nullable(),
  externalStatus: z.string().nullable(),
  orderId: z.string().nullable(),
  orderNumber: z.string().nullable(),
  crmStatus: z.string().nullable(),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  amount: z.number().nullable(),
  message: z.string().nullable(),
  createdAt: z.string(),
});
export type WebsiteIngestLogEntry = z.infer<typeof websiteIngestLogEntrySchema>;

export const websiteIngestLogListResponseSchema = z.object({
  items: z.array(websiteIngestLogEntrySchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  /** Log rows older than this many days are purged. */
  retentionDays: z.number(),
});
export type WebsiteIngestLogListResponse = z.infer<typeof websiteIngestLogListResponseSchema>;

/** Per-day counts for one store, bucketed in the caller's time zone. */
export const websiteIngestSummaryDaySchema = z.object({
  /** YYYY-MM-DD */
  date: z.string(),
  /** CRM orders from this store (Incomplete excluded — same as the order list). */
  orders: z.number(),
  cancelled: z.number(),
  /** Leads still sitting in Incomplete. */
  incomplete: z.number(),
  /** Deliveries CRM could not accept (see log for the reason). */
  rejected: z.number(),
});
export type WebsiteIngestSummaryDay = z.infer<typeof websiteIngestSummaryDaySchema>;

export const websiteIngestSummarySchema = z.object({
  storeId: z.string(),
  from: z.string(),
  to: z.string(),
  timeZone: z.string(),
  days: z.array(websiteIngestSummaryDaySchema),
  totals: websiteIngestSummaryDaySchema.omit({ date: true }),
});
export type WebsiteIngestSummary = z.infer<typeof websiteIngestSummarySchema>;

/** Org-level Woo/website ingest ops rules (stored in Organization.settings). */
export const websiteIngestConfigSchema = z.object({
  /** Numeric amount for the duplicate-match window. */
  duplicateMatchWindowValue: z.number().int().positive().max(10_080).default(60),
  duplicateMatchWindowUnit: z.enum(['minutes', 'hours']).default('minutes'),
});

export type WebsiteIngestConfig = z.infer<typeof websiteIngestConfigSchema>;

export const updateWebsiteIngestConfigPayloadSchema = websiteIngestConfigSchema.partial();
export type UpdateWebsiteIngestConfigPayload = z.infer<
  typeof updateWebsiteIngestConfigPayloadSchema
>;

/** Resolve config to minutes for matching (default 60). */
export function websiteIngestMatchWindowMinutes(config: WebsiteIngestConfig): number {
  const value = Math.max(1, Math.floor(config.duplicateMatchWindowValue || 60));
  const minutes = config.duplicateMatchWindowUnit === 'hours' ? value * 60 : value;
  return Math.min(minutes, 10_080);
}
