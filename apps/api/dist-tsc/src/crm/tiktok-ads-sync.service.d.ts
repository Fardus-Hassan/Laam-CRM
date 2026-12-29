import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TikTokAdsService } from './tiktok-ads.service';
/** Pulls TikTok insights for orgs that turned the connection on. Off under jest. */
export declare class TikTokAdsSyncService implements OnModuleInit, OnModuleDestroy {
    private readonly tiktok;
    private readonly prisma;
    private readonly logger;
    private timer;
    private running;
    constructor(tiktok: TikTokAdsService, prisma: PrismaService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    private tick;
}
//# sourceMappingURL=tiktok-ads-sync.service.d.ts.map