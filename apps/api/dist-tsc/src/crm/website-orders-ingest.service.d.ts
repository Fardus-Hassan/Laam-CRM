import type { WebsiteIngestChannel, WebsiteIngestConfig, WebsiteOrderIngestResult } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { OrderRealtimeService } from './order-realtime.service';
import { OrdersService } from './orders.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { SecurityBlocksService } from './security-blocks.service';
import { WebsiteIngestLogService } from './website-ingest-log.service';
import { WebsiteIntegrationsService } from './website-integrations.service';
export type IngestOptions = {
    channel: WebsiteIngestChannel;
    clientIp?: string;
};
type WebsiteStoreRow = {
    id: string;
    organizationId: string;
    name: string;
    slug: string;
    platform: string;
    storeUrl: string | null;
};
/**
 * Shop-reported time (ISO). Rejected when unparseable, absurdly old, or ahead of
 * our clock beyond skew tolerance — callers then fall back to "now".
 */
export declare function shopperTimestamp(raw: string | null | undefined, now?: Date): Date | undefined;
export declare class WebsiteOrdersIngestService {
    private readonly prisma;
    private readonly orders;
    private readonly websites;
    private readonly securityBlocks;
    private readonly orgOrderStatuses;
    private readonly orderRealtime;
    private readonly ingestLog;
    constructor(prisma: PrismaService, orders: OrdersService, websites: WebsiteIntegrationsService, securityBlocks: SecurityBlocksService, orgOrderStatuses: OrgOrderStatusesService, orderRealtime: OrderRealtimeService, ingestLog: WebsiteIngestLogService);
    getIngestConfig(organizationId: string): Promise<WebsiteIngestConfig>;
    /** WooCommerce order JSON (webhook body or REST row) → canonical ingest, logged. */
    ingestWooCommerce(store: WebsiteStoreRow, body: unknown, opts: IngestOptions): Promise<WebsiteOrderIngestResult>;
    /**
     * Canonical ingest path — used by custom sites, the WooCommerce webhook and
     * "Sync from Woo". Real submits become `pending`; everything else (checkout
     * in progress, abandoned, repeat/IP blocked, cancelled, CRM-blocked shopper)
     * is parked in Incomplete and kept live as the shop updates it.
     * Every outcome is written to the store's ingest log (sync no-ops excepted).
     */
    ingestCanonical(store: WebsiteStoreRow, raw: unknown, opts: IngestOptions): Promise<WebsiteOrderIngestResult>;
    private ingestCanonicalInner;
    private findDeletedByExternalId;
    private findByExternalId;
    /**
     * CRM status + incomplete reason for this webhook.
     * Website `cancelled` never cancels anything in CRM — it is an Incomplete lead.
     * A CRM-blocked phone / IP never becomes a real order.
     */
    private resolveIntake;
    private resolveCreateStatus;
    /** Changed customer / address / money / product fields vs the stored order. */
    private diffIncompleteFields;
    /**
     * Team already took the Incomplete lead (confirm / cancel / hold / …).
     * Shopper later submitted the same Woo order (Woo status actually changed) →
     * park it back in Incomplete as `customer_again_submitted`.
     *
     * Do NOT reopen website-owned `pending` on every auto-sync of a stable
     * processing order — that flip-flopped Pending ↔ Incomplete and restamped
     * createdAt onto "today". Fulfilled / courier-booked rows stay with the team.
     */
    private shouldReopenAsCustomerAgainSubmitted;
    /**
     * Same external order again. Incomplete leads follow the shop live (data,
     * reason, submit → Pending). If the team already moved the lead out of
     * Incomplete and the shopper submits again, reopen as Incomplete
     * (`customer_again_submitted`). Other real CRM rows only get externalStatus.
     */
    private syncExistingExternalOrder;
    /**
     * Real submit with a new external id: same phone + store + window + same cart
     * → attach to the existing CRM order (e.g. team already confirmed the
     * Incomplete lead) instead of creating a second one.
     */
    private tryLinkSameJourney;
    private resolveLines;
}
export {};
//# sourceMappingURL=website-orders-ingest.service.d.ts.map