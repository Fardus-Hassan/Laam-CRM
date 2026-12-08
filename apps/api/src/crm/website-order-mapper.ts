import { BadRequestException } from '@nestjs/common';
import type { IncompleteReason, WebsiteOrderIngestPayload } from '@laam/types';
import { z } from 'zod';

export const websiteIngestLineSchema = z.object({
  sku: z.string().optional(),
  productName: z.string().min(1),
  variationLabel: z.string().optional(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
  discount: z.number().nonnegative().optional(),
});

export const websiteIngestPayloadSchema = z.object({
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
  /** When the shopper actually placed the order (ISO). Becomes the CRM order time. */
  submittedAt: z.string().max(40).optional(),
  /** Shopper IP; prefer body over transport IP when your shop backend relays the request. */
  clientIp: z.string().min(3).max(64).optional(),
  utmSource: z.string().optional(),
  utmId: z.string().optional(),
  utmContent: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmMedium: z.string().max(200).optional(),
  landingUrl: z.string().max(2000).optional(),
  referrerUrl: z.string().max(500).optional(),
  status: z.string().min(1).max(64).optional(),
  incompleteReason: z.string().max(40).optional(),
  externalStatus: z.string().max(64).optional(),
  lineItems: z.array(websiteIngestLineSchema).min(1),
});

function metaValue(
  meta: Array<Record<string, unknown>>,
  key: string,
): string | undefined {
  const hit = meta.find((m) => String(m['key'] ?? '') === key);
  const value = hit?.['value'];
  if (value == null) return undefined;
  const text = String(value).trim();
  return text || undefined;
}

/**
 * Money already collected online. Woo also stamps `date_paid` when a COD order
 * moves to processing, so COD (or an unknown gateway) is never counted as paid —
 * the courier must collect the full amount.
 */
export function wooPrepaidAmount(
  order: Record<string, unknown>,
  paymentMethod: string | undefined,
): number {
  if (!paymentMethod || paymentMethod === 'cod') return 0;
  if (!String(order['date_paid'] ?? order['date_paid_gmt'] ?? '').trim()) return 0;
  return Number(order['total']) || 0;
}

/** Woo `*_gmt` fields are UTC without a zone suffix ("2026-09-30T20:00:00"). */
export function wooGmtDate(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  if (!text) return undefined;
  const iso = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** http(s) URL only, truncated — anything else (javascript:, junk) is dropped. */
export function safeHttpUrl(value: string | undefined, max: number): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  } catch {
    return undefined;
  }
  return text.slice(0, max);
}

function urlQueryParam(url: string | undefined, key: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).searchParams.get(key)?.trim() || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Landing attribution from Woo meta. Laam checkout plugin writes `laam_*` keys;
 * plain `utm_*` meta (other plugins) and the landing URL query are fallbacks.
 */
function wooAttribution(meta: Array<Record<string, unknown>>) {
  const landingUrl = safeHttpUrl(metaValue(meta, 'laam_landing_url'), 2000);
  const referrerUrl = safeHttpUrl(metaValue(meta, 'laam_referrer'), 500);
  const pick = (key: string) =>
    (
      metaValue(meta, `laam_${key}`) ||
      metaValue(meta, key) ||
      urlQueryParam(landingUrl, key)
    )?.slice(0, 200);
  return {
    landingUrl,
    referrerUrl,
    utmSource: pick('utm_source'),
    utmMedium: pick('utm_medium'),
    utmCampaign: pick('utm_campaign'),
    utmContent: pick('utm_content'),
    utmId: pick('utm_id'),
  };
}

/** First non-empty trimmed string (empty Woo shipping fields must not block billing). */
function firstNonEmpty(...values: unknown[]): string {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
}

/**
 * Map Woo payment_method / title → CRM form-option values (cod, bkash, …).
 * Unknown methods keep the original text so ingest still succeeds.
 */
export function normalizeWooPaymentMethod(
  method?: string | null,
  title?: string | null,
): string | undefined {
  const slug = String(method ?? '')
    .trim()
    .toLowerCase();
  const label = String(title ?? '')
    .trim()
    .toLowerCase();
  const haystack = `${slug} ${label}`.trim();
  if (!haystack) return undefined;

  // Prefer Woo gateway id, then fuzzy title (EN + common BN).
  if (
    slug === 'cod' ||
    /\bcod\b/.test(haystack) ||
    haystack.includes('cash on delivery') ||
    haystack.includes('ক্যাশ অন ডেলিভারি') ||
    haystack.includes('ক্যাশ অন')
  ) {
    return 'cod';
  }
  if (
    slug === 'bkash' ||
    slug.includes('bkash') ||
    haystack.includes('bkash') ||
    haystack.includes('বিকাশ')
  ) {
    return 'bkash';
  }
  if (
    slug === 'nagad' ||
    slug.includes('nagad') ||
    haystack.includes('nagad') ||
    haystack.includes('নগদ')
  ) {
    return 'nagad';
  }
  if (
    slug === 'stripe' ||
    slug === 'paypal' ||
    slug.includes('card') ||
    haystack.includes('card') ||
    haystack.includes('credit') ||
    haystack.includes('debit')
  ) {
    return 'card';
  }
  if (
    slug === 'bacs' ||
    slug === 'cheque' ||
    haystack.includes('bank transfer') ||
    haystack.includes('direct bank') ||
    haystack.includes('already paid') ||
    haystack.includes('prepaid')
  ) {
    return 'paid';
  }

  // Keep original title (or slug) when no CRM match — better than dropping.
  return String(title ?? method ?? '').trim() || undefined;
}

export type WooStatusIntake = {
  /** CRM status slug: `incomplete` for leads, `pending` for real submits. */
  status: string;
  incompleteReason?: IncompleteReason;
  /** Normalized Woo slug (no `wc-` prefix), for display. */
  externalStatus?: string;
};

/**
 * Map WooCommerce order status (core + Laam plugin custom statuses) → CRM intake.
 * Only Processing / Completed are real orders; everything else is an Incomplete
 * lead with a reason. Custom slugs are matched by keyword so small naming
 * differences in the plugin (`wc-blocked-ip`, `blocked_ip`, …) still land right.
 */
export function classifyWooStatus(wooStatus?: string | null): WooStatusIntake {
  const slug = String(wooStatus ?? '')
    .trim()
    .toLowerCase()
    .replace(/^wc-/, '')
    .replace(/[\s_]+/g, '-');

  if (!slug) return { status: 'pending' };
  const incomplete = (incompleteReason: IncompleteReason): WooStatusIntake => ({
    status: 'incomplete',
    incompleteReason,
    externalStatus: slug,
  });

  if (slug === 'processing' || slug === 'completed') {
    return { status: 'pending', externalStatus: slug };
  }
  if (slug.includes('blocked-origin') || slug.includes('block-origin')) {
    return incomplete('blocked_origin');
  }
  if (slug.includes('noad') || slug.includes('no-ad')) return incomplete('blocked_noad');
  if (slug.includes('blocked-bot') || slug.includes('block-bot')) {
    return incomplete('blocked_bot');
  }
  if (slug.includes('block')) {
    return incomplete(/(^|-)ip($|-)/.test(slug) ? 'blocked_ip' : 'repeat_order');
  }
  if (slug.includes('repeat') || slug.includes('duplicate')) return incomplete('repeat_order');
  if (slug.includes('abandon')) return incomplete('abandoned');
  if (slug === 'page-visit' || slug.includes('page-visit')) return incomplete('page_visit');
  if (
    slug === 'cip' ||
    slug.includes('progress') ||
    slug === 'checkout-draft' ||
    slug === 'draft'
  ) {
    return incomplete('checkout_in_progress');
  }
  if (slug === 'pending' || slug === 'pending-payment' || slug === 'on-hold') {
    return incomplete('pending_payment');
  }
  if (slug === 'cancelled' || slug === 'canceled' || slug === 'failed' || slug === 'refunded') {
    return incomplete('cancelled');
  }

  // Unknown Woo statuses still create a real intake row.
  return { status: 'pending', externalStatus: slug };
}

/** CRM status slug only (see `classifyWooStatus` for the reason). */
export function normalizeWooOrderStatus(wooStatus?: string | null): string {
  return classifyWooStatus(wooStatus).status;
}

/**
 * Map WooCommerce order.created / order.updated webhook (REST v3 shape) → canonical.
 */
export function mapWooCommercePayload(body: unknown): WebsiteOrderIngestPayload {
  const root = (body ?? {}) as Record<string, unknown>;
  const order =
    root['id'] != null
      ? root
      : ((root['data'] as Record<string, unknown> | undefined) ??
        (root['order'] as Record<string, unknown> | undefined) ??
        root);

  const id = order['id'];
  if (id == null) {
    throw new BadRequestException('WooCommerce payload missing order id');
  }

  const billing = (order['billing'] as Record<string, unknown> | undefined) ?? {};
  const shipping = (order['shipping'] as Record<string, unknown> | undefined) ?? {};
  const meta = Array.isArray(order['meta_data'])
    ? (order['meta_data'] as Array<Record<string, unknown>>)
    : [];

  const phone =
    firstNonEmpty(
      billing['phone'],
      shipping['phone'],
      order['billing_phone'],
      metaValue(meta, '_billing_phone'),
    ) || '';
  const first = firstNonEmpty(billing['first_name'], shipping['first_name']);
  const last = firstNonEmpty(billing['last_name'], shipping['last_name']);
  const name =
    `${first} ${last}`.trim() ||
    firstNonEmpty(billing['company'], shipping['company']) ||
    'Website customer';

  if (!phone) {
    throw new BadRequestException('WooCommerce order missing billing phone');
  }

  // Woo often sends shipping: { address_1: "", city: "", ... } when unset.
  // `??` does not fall through empty strings — prefer first non-empty of shipping then billing.
  const address1 = firstNonEmpty(shipping['address_1'], billing['address_1']);
  const address2 = firstNonEmpty(shipping['address_2'], billing['address_2']);
  const city = firstNonEmpty(shipping['city'], billing['city']);
  const state = firstNonEmpty(shipping['state'], billing['state']);
  const postcode = firstNonEmpty(shipping['postcode'], billing['postcode']);
  const country = firstNonEmpty(shipping['country'], billing['country']);
  const shippingAddress =
    [address1, address2, city, state, postcode, country].filter(Boolean).join(', ') ||
    'Address not provided';

  const lineItemsRaw = Array.isArray(order['line_items'])
    ? (order['line_items'] as Array<Record<string, unknown>>)
    : [];
  if (!lineItemsRaw.length) {
    throw new BadRequestException('WooCommerce order has no line items');
  }

  const lineItems = lineItemsRaw.map((line) => {
    const qty = Math.max(1, Math.floor(Number(line['quantity']) || 1));
    const total = Number(line['total']) || 0;
    const subtotal = Number(line['subtotal']) || total;
    const unitPrice = qty > 0 ? subtotal / qty : 0;
    const discount = Math.max(0, subtotal - total);
    return {
      sku: String(line['sku'] ?? '').trim() || undefined,
      productName: String(line['name'] ?? 'Product').trim() || 'Product',
      quantity: qty,
      unitPrice,
      discount: discount || undefined,
    };
  });

  const shippingTotal = Number(order['shipping_total']) || 0;
  const discountTotal = Number(order['discount_total']) || 0;
  const paymentMethod = normalizeWooPaymentMethod(
    String(order['payment_method'] ?? ''),
    String(order['payment_method_title'] ?? ''),
  );
  const paidAmount = wooPrepaidAmount(order, paymentMethod);

  const clientIp = firstNonEmpty(
    order['customer_ip_address'],
    order['customer_ip'],
    metaValue(meta, '_customer_ip_address'),
  );
  const intake = classifyWooStatus(String(order['status'] ?? ''));

  return websiteIngestPayloadSchema.parse({
    externalOrderId: String(id),
    customerName: name,
    customerPhone: phone,
    customerEmail: String(billing['email'] ?? '').trim() || undefined,
    shippingAddress,
    shippingArea: city || state || undefined,
    district: state || city || undefined,
    paymentMethod,
    paidAmount: paidAmount > 0 ? paidAmount : undefined,
    deliveryCharge: shippingTotal,
    discount: discountTotal,
    notes: String(order['customer_note'] ?? '').trim() || undefined,
    orderDate: wooGmtDate(order['date_created_gmt']),
    // Only date_paid is the shopper submit. date_created is the checkout start and
    // must not be reused when an Incomplete lead is submitted days later.
    submittedAt:
      intake.status === 'incomplete' ? undefined : wooGmtDate(order['date_paid_gmt']),
    clientIp: clientIp || undefined,
    ...wooAttribution(meta),
    status: intake.status,
    incompleteReason: intake.incompleteReason,
    externalStatus: intake.externalStatus,
    lineItems,
  });
}
