import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { type AuthUserPayload } from '../common/decorators';
import { WebsiteIngestLogService } from './website-ingest-log.service';
import { WebsiteIntegrationsService } from './website-integrations.service';
import { WebsiteOrdersIngestService } from './website-orders-ingest.service';
export declare class WebsiteIntegrationsController {
    private readonly websites;
    private readonly ingestLog;
    constructor(websites: WebsiteIntegrationsService, ingestLog: WebsiteIngestLogService);
    list(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }[]>;
    create(user: AuthUserPayload, body: unknown): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }>;
    getIngestConfig(user: AuthUserPayload): Promise<{
        duplicateMatchWindowValue: number;
        duplicateMatchWindowUnit: "hours" | "minutes";
    }>;
    updateIngestConfig(user: AuthUserPayload, body: unknown): Promise<{
        duplicateMatchWindowValue: number;
        duplicateMatchWindowUnit: "hours" | "minutes";
    }>;
    ingestSummary(user: AuthUserPayload, id: string, from?: string, to?: string, tz?: string): Promise<{
        storeId: string;
        from: string;
        to: string;
        timeZone: string;
        days: {
            date: string;
            orders: number;
            cancelled: number;
            incomplete: number;
            rejected: number;
        }[];
        totals: {
            rejected: number;
            orders: number;
            cancelled: number;
            incomplete: number;
        };
    }>;
    ingestLogs(user: AuthUserPayload, id: string, from?: string, to?: string, result?: string, channel?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            channel: "manual_sync" | "auto_sync" | "webhook";
            result: "rejected" | "linked" | "created" | "updated" | "duplicate";
            externalOrderId: string | null;
            externalStatus: string | null;
            orderId: string | null;
            orderNumber: string | null;
            crmStatus: string | null;
            customerName: string | null;
            customerPhone: string | null;
            amount: number | null;
            message: string | null;
            createdAt: string;
        }[];
        total: number;
        page: number;
        pageSize: number;
        retentionDays: number;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: unknown): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }>;
    rotate(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }>;
    rotateWebhookSecret(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        slug: string;
        platform: "custom" | "woocommerce";
        enabled: boolean;
        storeUrl: string | null;
        hasIngestToken: boolean;
        hasWooCredentials: boolean;
        hasWooWebhookSecret: boolean;
        lastIngestAt: string | null;
        lastError: string | null;
        lastAutoSyncAt: string | null;
        lastAutoSyncError: string | null;
        createdAt: string;
        updatedAt: string;
        ingestToken?: string | undefined;
        wooWebhookSecret?: string | undefined;
    }>;
    disconnect(user: AuthUserPayload, id: string): Promise<{
        ok: true;
    }>;
}
export declare class WebsiteOrdersIngestController {
    private readonly websites;
    private readonly ingest;
    private readonly logger;
    constructor(websites: WebsiteIntegrationsService, ingest: WebsiteOrdersIngestService);
    ingestCanonical(headers: Record<string, string | string[] | undefined>, query: Record<string, string | string[] | undefined>, body: unknown, req: Request): Promise<{
        ok: boolean;
        duplicate: boolean;
        unmatchedSkus: string[];
        action?: "linked" | "created" | "updated" | "duplicate" | undefined;
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        message?: string | undefined;
    }>;
    ingestWooCommerce(headers: Record<string, string | string[] | undefined>, query: Record<string, string | string[] | undefined>, body: unknown, req: RawBodyRequest<Request>): Promise<{
        ok: boolean;
        duplicate: boolean;
        unmatchedSkus: string[];
        action?: "linked" | "created" | "updated" | "duplicate" | undefined;
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        message?: string | undefined;
    } | {
        ok: boolean;
        message: string;
        accepted?: undefined;
    } | {
        ok: boolean;
        accepted: boolean;
        message: string;
    }>;
}
//# sourceMappingURL=website-orders.controller.d.ts.map