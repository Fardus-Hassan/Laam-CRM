import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleAdsService } from './google-ads.service';
/** Pulls Google insights for orgs that turned the connection on. Off under jest. */
export declare class GoogleAdsSyncService implements OnModuleInit, OnModuleDestroy {
    private readonly google;
    private readonly prisma;
    private readonly logger;
    private timer;
    private running;
    constructor(google: GoogleAdsService, prisma: PrismaService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    private tick;
}
//# sourceMappingURL=google-ads-sync.service.d.ts.map