import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MetaAdsService } from './meta-ads.service';
import { MetaCapiService } from './meta-capi.service';
/** Pulls Meta insights for orgs that turned the connection on. Off under jest. */
export declare class MetaAdsSyncService implements OnModuleInit, OnModuleDestroy {
    private readonly meta;
    private readonly capi;
    private readonly prisma;
    private readonly logger;
    private timer;
    private running;
    private adsSync;
    constructor(meta: MetaAdsService, capi: MetaCapiService, prisma: PrismaService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    private tick;
}
//# sourceMappingURL=meta-ads-sync.service.d.ts.map