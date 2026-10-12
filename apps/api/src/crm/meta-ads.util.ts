import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import { normalizeBdPhone } from './phone.util';

export const META_GRAPH_VERSION = process.env['META_GRAPH_VERSION']?.trim() || 'v23.0';
export const META_SYNC_DAYS = 30;
/** One manual sync can cover at most this many days. */
export const META_SYNC_MAX_DAYS = 90;
export const META_SYNC_INTERVAL_MS = 3 * 60 * 60 * 1000;

const GRAPH_HOSTS = new Set(['graph.facebook.com', 'graph.facebook.net']);

export function graphUrl(path: string): URL {
  const clean = path.replace(/^\//, '');
  return new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${clean}`);
}

/** Follow Meta paging.next only when it stays on the Graph host. */
export function safeGraphNext(next: unknown): URL | null {
  if (typeof next !== 'string' || !next.trim()) return null;
  let url: URL;
  try {
    url = new URL(next);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !GRAPH_HOSTS.has(url.hostname)) return null;
  return url;
}

export function normalizeAdAccountId(raw: string): string {
  const id = raw.trim().replace(/^act_/i, '');
  if (!/^\d{3,20}$/.test(id)) {
    throw new BadRequestException(`Invalid Ad Account ID: ${raw.trim() || '(empty)'}`);
  }
  return id;
}

export function uniqueAdAccountIds(raw: string[]): string[] {
  const ids = raw.map((id) => normalizeAdAccountId(id));
  return [...new Set(ids)];
}

export function ymdInDhaka(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDaysYmd(ymd: string, days: number): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Percent change vs the compare period. Null when the compare value is 0 and this one is not. */
export function changePercent(current: number, previous: number): number | null {
  if (!previous) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 10000) / 100;
}

export const REAL_SALES_STATUS_KEYS = [
  'incomplete',
  'pending',
  'confirmed',
  'processing',
  'in_courier',
  'delivered',
  'returned',
  'cancelled',
  'other',
] as const;
export type RealSalesStatusKey = (typeof REAL_SALES_STATUS_KEYS)[number];

export type RealSalesOrderSlice = {
  status: string;
  amount: number;
  utmCampaign: string | null;
  utmId: string | null;
  courierConsignmentId: string | null;
};

export type RealSalesCampaignSlice = {
  campaignId: string;
  campaignName: string;
  adAccountId: string;
  status: string | null;
  dailyBudget: number | null;
  spend: number;
  /** Meta-reported purchases for the campaign. */
  purchases?: number;
};

export type RealSalesBuiltRow = {
  campaignId: string;
  campaignName: string;
  adAccountId: string;
  status: string | null;
  dailyBudget: number | null;
  matched: boolean;
  orders: number;
  metaOrders: number;
  statuses: Record<RealSalesStatusKey, number>;
  courierSubmitted: number;
  courierSubmittedAmount: number;
  spend: number;
};

/** Group CRM statuses into the Real Sales columns. */
export function realSalesStatusKey(status: string): RealSalesStatusKey {
  const slug = status.trim().toLowerCase();
  if (slug === 'incomplete') return 'incomplete';
  if (slug.startsWith('pending')) return 'pending';
  if (slug.startsWith('confirmed')) return 'confirmed';
  if (slug.startsWith('processing') || slug.startsWith('convert')) return 'processing';
  if (slug === 'in_courier' || slug === 'cod_changed') return 'in_courier';
  if (slug === 'delivered' || slug === 'completed' || slug === 'hand_delivery_completed') return 'delivered';
  if (slug.includes('return')) return 'returned';
  if (slug === 'cancelled') return 'cancelled';
  return 'other';
}

function emptyStatuses(): Record<RealSalesStatusKey, number> {
  return {
    incomplete: 0,
    pending: 0,
    confirmed: 0,
    processing: 0,
    in_courier: 0,
    delivered: 0,
    returned: 0,
    cancelled: 0,
    other: 0,
  };
}

function isCampaignId(value: string): boolean {
  return /^\d{8,20}$/.test(value);
}

/**
 * Match an order to a Meta campaign id.
 * UTM campaign wins when it is the id; UTM id is the fallback.
 */
export function matchRealSalesCampaignId(
  order: Pick<RealSalesOrderSlice, 'utmCampaign' | 'utmId'>,
  known: Set<string>,
): { campaignId: string; matched: boolean } {
  const campaign = order.utmCampaign?.trim() ?? '';
  const utmId = order.utmId?.trim() ?? '';
  if (known.has(campaign)) return { campaignId: campaign, matched: true };
  if (known.has(utmId)) return { campaignId: utmId, matched: true };
  if (isCampaignId(campaign)) return { campaignId: campaign, matched: true };
  if (isCampaignId(utmId)) return { campaignId: utmId, matched: true };
  const label = (campaign || utmId || 'No UTM').slice(0, 120);
  return { campaignId: `unmatched:${label}`, matched: false };
}

/** Orders + Meta spend for one date range. Spend stays the full campaign spend. */
export function buildRealSalesRows(
  orders: RealSalesOrderSlice[],
  campaigns: RealSalesCampaignSlice[],
): RealSalesBuiltRow[] {
  const known = new Map(campaigns.map((row) => [row.campaignId, row]));
  const rows = new Map<string, RealSalesBuiltRow>();
  for (const campaign of campaigns) {
    rows.set(campaign.campaignId, {
      campaignId: campaign.campaignId,
      campaignName: campaign.campaignName,
      adAccountId: campaign.adAccountId,
      status: campaign.status,
      dailyBudget: campaign.dailyBudget,
      matched: true,
      orders: 0,
      metaOrders: campaign.purchases ?? 0,
      statuses: emptyStatuses(),
      courierSubmitted: 0,
      courierSubmittedAmount: 0,
      spend: campaign.spend,
    });
  }
  for (const order of orders) {
    const match = matchRealSalesCampaignId(order, new Set(known.keys()));
    let row = rows.get(match.campaignId);
    if (!row) {
      const label = match.campaignId.replace(/^unmatched:/, '');
      row = {
        campaignId: match.campaignId,
        campaignName: match.matched ? label : label,
        adAccountId: '',
        status: null,
        dailyBudget: null,
        matched: match.matched,
        orders: 0,
        metaOrders: 0,
        statuses: emptyStatuses(),
        courierSubmitted: 0,
        courierSubmittedAmount: 0,
        spend: 0,
      };
      rows.set(match.campaignId, row);
    }
    row.orders += 1;
    row.statuses[realSalesStatusKey(order.status)] += 1;
    if (order.courierConsignmentId?.trim()) {
      row.courierSubmitted += 1;
      row.courierSubmittedAmount += Number(order.amount) || 0;
    }
  }
  return [...rows.values()];
}

export function rate(part: number, whole: number, scale = 1): number {
  if (!whole) return 0;
  return Math.round((part / whole) * scale * 100) / 100;
}

type ActionRow = { action_type?: string; value?: string };

/** Prefer omni_purchase so purchase is not counted twice. */
export function metaActionValue(
  actions: unknown,
  types: string[] = ['omni_purchase', 'purchase'],
): number {
  if (!Array.isArray(actions)) return 0;
  for (const type of types) {
    const hit = (actions as ActionRow[]).find((row) => row?.action_type === type);
    if (hit) return Number(hit.value) || 0;
  }
  return 0;
}

export function metaErrorMessage(body: unknown, fallback: string): string {
  const error = (body as { error?: { message?: string } } | null)?.error;
  const message = error?.message?.trim();
  return message ? message.slice(0, 300) : fallback;
}

const CAPI_MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000;

export function metaSha256(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

/** Meta wants country code digits, no plus. Bangladesh mobiles become 8801… */
export function metaPhoneDigits(raw: string | null | undefined): string | null {
  const local = normalizeBdPhone(raw);
  if (local.length === 11 && local.startsWith('01')) return `880${local.slice(1)}`;
  if (/^\d{8,15}$/.test(local)) return local;
  return null;
}

/** Delivered (and completed) unless the org chose Confirmed. */
export function capiCountsSale(basis: string, status: string): boolean {
  const slug = status.trim().toLowerCase();
  if (basis === 'confirm') return slug === 'confirmed' || slug.startsWith('confirmed_');
  return slug === 'delivered' || slug === 'completed' || slug === 'hand_delivery_completed';
}

export function capiEventIsFresh(createdAt: Date, now = Date.now()): boolean {
  return now - createdAt.getTime() <= CAPI_MAX_AGE_MS;
}

export type CapiPurchaseInput = {
  eventId: string;
  eventTimeSec: number;
  orderNumber: string;
  amount: number;
  phone: string | null;
  email: string | null;
  customerName: string | null;
  district: string | null;
  clientIp: string | null;
  landingUrl: string | null;
  contentIds: string[];
  numItems: number;
};

function cleanName(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z]/g, '');
}

function websiteUrl(raw: string | null): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString().slice(0, 1000);
  } catch {
    return null;
  }
}

/** Purchase payload. Phone and email are hashed. The token is never included. */
export function buildCapiPurchase(input: CapiPurchaseInput): Record<string, unknown> {
  const userData: Record<string, string> = { country: metaSha256('bd') };
  const phone = metaPhoneDigits(input.phone);
  if (phone) userData['ph'] = metaSha256(phone);
  const email = input.email?.trim().toLowerCase();
  if (email?.includes('@')) userData['em'] = metaSha256(email);
  const parts = (input.customerName ?? '').split(/\s+/).map(cleanName).filter(Boolean);
  if (parts[0]) userData['fn'] = metaSha256(parts[0]);
  if (parts.length > 1) userData['ln'] = metaSha256(parts[parts.length - 1]!);
  const city = cleanName(input.district ?? '');
  if (city) userData['ct'] = metaSha256(city);
  if (input.clientIp?.trim()) userData['client_ip_address'] = input.clientIp.trim().slice(0, 64);
  const source = websiteUrl(input.landingUrl);
  let fbc: string | null = null;
  if (source) {
    const fbclid = new URL(source).searchParams.get('fbclid')?.trim() ?? '';
    if (/^[\w-]{8,}$/.test(fbclid)) fbc = `fb.1.${input.eventTimeSec}.${fbclid}`;
  }
  if (fbc) userData['fbc'] = fbc;
  const event: Record<string, unknown> = {
    event_name: 'Purchase',
    event_time: input.eventTimeSec,
    event_id: input.eventId,
    action_source: source ? 'website' : 'system_generated',
    user_data: userData,
    custom_data: {
      currency: 'BDT',
      value: Math.round(Math.max(0, input.amount) * 100) / 100,
      order_id: input.orderNumber.slice(0, 80),
      content_ids: input.contentIds.filter(Boolean).slice(0, 20),
      content_type: 'product',
      num_items: Math.max(1, input.numItems),
    },
  };
  if (source) event['event_source_url'] = source;
  return event;
}

export function assertNotMaskedSecret(value: string | undefined, label: string): void {
  const text = value?.trim() ?? '';
  if (!text) return;
  if (text.includes('***') || text.includes('••••')) {
    throw new BadRequestException(
      `${label} looks masked. Paste the full token, or leave the field blank to keep the saved one.`,
    );
  }
}
