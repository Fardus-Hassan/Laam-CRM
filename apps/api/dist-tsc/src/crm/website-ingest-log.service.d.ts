import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { WebsiteIngestChannel, WebsiteIngestLogListResponse, WebsiteIngestLogResult, WebsiteIngestSummary } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare const WEBSITE_INGEST_LOG_RETENTION_DAYS = 90;
export type WebsiteIngestLogInput = {
    organizationId: string;
    websiteStoreId: string;
    channel: WebsiteIngestChannel;
    result: WebsiteIngestLogResult;
    externalOrderId?: string | null;
    externalStatus?: string | null;
    orderId?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
    message?: string | null;
};
export declare class WebsiteIngestLogService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly logger;
    private timer;
    constructor(prisma: PrismaService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    /** Best effort — a log write must never fail or slow down order intake. */
    record(entry: WebsiteIngestLogInput): Promise<void>;
    list(organizationId: string, storeId: string, query: {
        from?: string;
        to?: string;
        result?: string;
        channel?: string;
        search?: string;
        page?: number;
        pageSize?: number;
    }): Promise<WebsiteIngestLogListResponse>;
    /**
     * Orders per day for one store (by order time, same as the order list date
     * filter) plus rejected deliveries from the log.
     */
    summary(organizationId: string, storeId: string, query: {
        from?: string;
        to?: string;
        timeZone?: string;
    }): Promise<WebsiteIngestSummary>;
    purgeExpired(): Promise<number>;
    private assertStore;
}
//# sourceMappingURL=website-ingest-log.service.d.ts.map