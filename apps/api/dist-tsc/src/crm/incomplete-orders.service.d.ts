import type { IncompleteReport, IncompleteSettings, IncompleteSyncResult, IncompleteSyncStatus } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { FailedOrdersService } from './failed-orders.service';
import { OrderRealtimeService } from './order-realtime.service';
import { WebsiteIntegrationsService, type WooSyncTarget } from './website-integrations.service';
import { WebsiteOrdersIngestService } from './website-orders-ingest.service';
/** Woo `date_modified_gmt` ("2026-10-07T05:00:00", no zone) as a UTC Date. */
export declare function wooModifiedGmt(wooOrder: unknown): Date | undefined;
export declare class IncompleteOrdersService {
    private readonly prisma;
    private readonly websites;
    private readonly ingest;
    private readonly legacyFailed;
    private readonly orderRealtime;
    private readonly logger;
    private readonly lastSyncAt;
    constructor(prisma: PrismaService, websites: WebsiteIntegrationsService, ingest: WebsiteOrdersIngestService, legacyFailed: FailedOrdersService, orderRealtime: OrderRealtimeService);
    /** One-time move of the old Failed-orders queue; never blocks the page. */
    ensureLegacyMigrated(organizationId: string): Promise<void>;
    /**
     * Funnel for leads that entered Incomplete within [from, to] (Dhaka dates).
     * Recovered = became a real order; cancelled = moved to Cancelled; deleted =
     * sent to the recycle bin while still incomplete.
     */
    report(organizationId: string, raw: unknown, websiteStoreIds?: string[]): Promise<IncompleteReport>;
    getSettings(organizationId: string): Promise<IncompleteSettings>;
    updateSettings(organizationId: string, raw: unknown): Promise<IncompleteSettings>;
    syncStatus(organizationId: string): Promise<IncompleteSyncStatus>;
    /**
     * Pull recently modified Woo orders over REST and run each through the same
     * ingest path as webhooks. Catches missed webhooks and live CIP edits.
     */
    syncFromWoo(organizationId: string): Promise<IncompleteSyncResult>;
    /**
     * Pull one store's Woo orders modified since `modifiedAfter` through the
     * webhook ingest path. Never throws — store-level failure is `summary.error`.
     * Shared by the manual button and the background auto-sync.
     *
     * Newest-first (`desc`) so a new order is on the first page. The 5-minute
     * job asks for the last 2 hours; the hourly reconcile and the manual button
     * ask for 3 days. `order: 'asc'` still returns `resumeFrom` when a caller
     * needs to walk a backlog oldest-first.
     */
    syncStore(target: WooSyncTarget, modifiedAfter: Date, opts: {
        channel: 'auto_sync' | 'manual_sync';
        order: 'asc' | 'desc';
        maxPages?: number;
    }): Promise<{
        summary: IncompleteSyncResult['stores'][number];
        resumeFrom?: Date;
    }>;
    private syncStoreInner;
    private ingestOne;
    /** Woo id → stored Woo status for this store's recent, still-open Incomplete leads. */
    private openLeadExternalIds;
    /**
     * Recently modified Woo orders (core + plugin statuses), de-duplicated by id.
     * `truncated` when any status query hit `maxPages`; with `order: 'asc'`,
     * `resumeFrom` is the earliest last-read `date_modified_gmt` among those queries.
     */
    private fetchRecentWooOrders;
    private fetchWooPage;
    /** Store URL must be a public http(s) host; production requires https. */
    private assertSafeStoreUrl;
}
//# sourceMappingURL=incomplete-orders.service.d.ts.map