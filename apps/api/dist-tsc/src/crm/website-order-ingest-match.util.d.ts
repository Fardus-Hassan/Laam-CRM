import type { WebsiteOrderIngestLine } from '@laam/types';
/** Statuses that can still absorb a website re-submit (pre-shipment). */
export declare const WEBSITE_INGEST_LINKABLE_STATUSES: Set<string>;
/** Already fulfilled / courier — never auto-merge. */
export declare const WEBSITE_INGEST_BLOCK_LINK_STATUSES: Set<string>;
export declare function normalizePhoneDigits(phone: string): string;
export declare function cartFingerprint(lines: Array<{
    sku?: string | null;
    productName?: string | null;
    quantity?: number | null;
}>): string;
export declare function cartFingerprintFromIngestLines(lines: WebsiteOrderIngestLine[]): string;
/**
 * Decide next CRM status when linking a website submit onto an existing order.
 * Team-confirmed / hold stays; incomplete promotes to pending on Woo processing.
 */
export declare function resolveLinkedStatus(params: {
    existingStatus: string;
    incomingStatus: string;
}): {
    nextStatus: string | null;
    reason: string;
};
export type LinkCandidate = {
    id: string;
    orderNumber: string;
    status: string;
    externalOrderId: string | null;
    notes: string | null;
    createdAt: Date;
    lineItems: Array<{
        sku: string | null;
        productName: string;
        quantity: number;
    }>;
};
/**
 * Pick the best same-journey order within the match window (newest first).
 * Same cart required. Returns null when no safe link.
 */
export declare function pickLinkCandidate(params: {
    candidates: LinkCandidate[];
    incomingCart: string;
    now?: Date;
    windowMs: number;
}): LinkCandidate | null;
//# sourceMappingURL=website-order-ingest-match.util.d.ts.map