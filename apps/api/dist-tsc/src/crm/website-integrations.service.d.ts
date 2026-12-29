import type { CreateWebsiteStorePayload, UpdateWebsiteIngestConfigPayload, UpdateWebsiteStorePayload, WebsiteIngestConfig, WebsiteStore as WebsiteStoreDto } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export type StoredWebsiteSecrets = {
    wooConsumerKey?: string;
    wooConsumerSecret?: string;
    /** HMAC secret for X-WC-Webhook-Signature (WooCommerce webhook "Secret" field). */
    wooWebhookSecret?: string;
};
/** Woo store ready for REST pull. Holds decrypted keys — never return to a client. */
export type WooSyncTarget = {
    store: {
        id: string;
        organizationId: string;
        name: string;
        slug: string;
        platform: string;
        storeUrl: string | null;
    };
    storeUrl: string;
    consumerKey: string;
    consumerSecret: string;
    lastAutoSyncAt: Date | null;
    lastAutoSyncError: string | null;
};
export declare class WebsiteIntegrationsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string): Promise<WebsiteStoreDto[]>;
    get(organizationId: string, id: string): Promise<WebsiteStoreDto>;
    create(organizationId: string, payload: CreateWebsiteStorePayload): Promise<WebsiteStoreDto>;
    update(organizationId: string, id: string, payload: UpdateWebsiteStorePayload): Promise<WebsiteStoreDto>;
    rotateToken(organizationId: string, id: string): Promise<WebsiteStoreDto>;
    /** Rotate Woo webhook HMAC secret (show once). */
    rotateWebhookSecret(organizationId: string, id: string): Promise<WebsiteStoreDto>;
    disconnect(organizationId: string, id: string): Promise<{
        ok: true;
    }>;
    resolveByIngestToken(token: string): Promise<{
        id: string;
        createdAt: Date;
        name: string;
        organizationId: string;
        platform: string;
        slug: string;
        updatedAt: Date;
        enabled: boolean;
        lastError: string | null;
        credentialsEnc: string | null;
        storeUrl: string | null;
        ingestTokenHash: string;
        lastIngestAt: Date | null;
        lastAutoSyncAt: Date | null;
        autoSyncLeaseUntil: Date | null;
        lastAutoSyncError: string | null;
    }>;
    /**
     * Enabled Woo stores for REST pull ("Sync from Woo"). Server-side only —
     * the consumer key/secret must never be returned to a client.
     */
    listWooSyncTargets(organizationId: string): Promise<{
        ready: WooSyncTarget[];
        missingKeys: number;
    }>;
    /** Every org's enabled Woo stores with REST keys — background auto-sync only. */
    listAllWooSyncTargets(): Promise<WooSyncTarget[]>;
    private toWooSyncTargets;
    getWebhookSecret(credentialsEnc: string | null | undefined): string | undefined;
    markIngestSuccess(storeId: string): Promise<void>;
    markIngestError(storeId: string, message: string): Promise<void>;
    getIngestConfig(organizationId: string): Promise<WebsiteIngestConfig>;
    updateIngestConfig(organizationId: string, payload: UpdateWebsiteIngestConfigPayload): Promise<WebsiteIngestConfig>;
    private readSecrets;
    private toPublic;
}
//# sourceMappingURL=website-integrations.service.d.ts.map