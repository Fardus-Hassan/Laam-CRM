export declare const META_GRAPH_VERSION: string;
export declare const META_SYNC_DAYS = 30;
/** One manual sync can cover at most this many days. */
export declare const META_SYNC_MAX_DAYS = 90;
export declare const META_SYNC_INTERVAL_MS: number;
export declare function graphUrl(path: string): URL;
/** Follow Meta paging.next only when it stays on the Graph host. */
export declare function safeGraphNext(next: unknown): URL | null;
export declare function normalizeAdAccountId(raw: string): string;
export declare function uniqueAdAccountIds(raw: string[]): string[];
export declare function ymdInDhaka(date?: Date): string;
export declare function addDaysYmd(ymd: string, days: number): string;
/** Percent change vs the compare period. Null when the compare value is 0 and this one is not. */
export declare function changePercent(current: number, previous: number): number | null;
export declare const REAL_SALES_STATUS_KEYS: readonly ["incomplete", "pending", "confirmed", "processing", "in_courier", "delivered", "returned", "cancelled", "other"];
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
export declare function realSalesStatusKey(status: string): RealSalesStatusKey;
/**
 * Match an order to a Meta campaign id.
 * UTM campaign wins when it is the id; UTM id is the fallback.
 */
export declare function matchRealSalesCampaignId(order: Pick<RealSalesOrderSlice, 'utmCampaign' | 'utmId'>, known: Set<string>): {
    campaignId: string;
    matched: boolean;
};
/** Orders + Meta spend for one date range. Spend stays the full campaign spend. */
export declare function buildRealSalesRows(orders: RealSalesOrderSlice[], campaigns: RealSalesCampaignSlice[]): RealSalesBuiltRow[];
export declare function rate(part: number, whole: number, scale?: number): number;
/** Prefer omni_purchase so purchase is not counted twice. */
export declare function metaActionValue(actions: unknown, types?: string[]): number;
export declare function metaErrorMessage(body: unknown, fallback: string): string;
export declare function metaSha256(value: string): string;
/** Meta wants country code digits, no plus. Bangladesh mobiles become 8801… */
export declare function metaPhoneDigits(raw: string | null | undefined): string | null;
/** Delivered (and completed) unless the org chose Confirmed. */
export declare function capiCountsSale(basis: string, status: string): boolean;
export declare function capiEventIsFresh(createdAt: Date, now?: number): boolean;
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
/** Purchase payload. Phone and email are hashed. The token is never included. */
export declare function buildCapiPurchase(input: CapiPurchaseInput): Record<string, unknown>;
export declare function assertNotMaskedSecret(value: string | undefined, label: string): void;
//# sourceMappingURL=meta-ads.util.d.ts.map