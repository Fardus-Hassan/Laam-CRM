import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IncompleteOrdersService } from './incomplete-orders.service';
import { WebsiteIntegrationsService } from './website-integrations.service';
/**
 * Two-layer safety net for missed Woo webhooks. The webhook stays the primary
 * path. Every few minutes the API pulls only recent changes, newest first, so
 * a miss is retried for two hours. About once an hour it reconciles the last
 * 3 days, newest first, in case the short window or the page cap dropped one.
 *
 * Runs on the API process (not while someone has the page open). Multi-instance
 * safe: each store is claimed with `autoSyncLeaseUntil` before either pass.
 */
export declare class WooAutoSyncService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly websites;
    private readonly incomplete;
    private readonly logger;
    private timer;
    private running;
    constructor(prisma: PrismaService, websites: WebsiteIntegrationsService, incomplete: IncompleteOrdersService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    private tick;
    /** Claims the store, pulls, then releases. Returns false when this pass was not due. */
    private runStore;
}
//# sourceMappingURL=woo-auto-sync.service.d.ts.map