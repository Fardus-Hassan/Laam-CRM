import type { CourierPhoneHistory, OrderCourierStats } from '@laam/types';
import { BdCourierService } from './bdcourier.service';
import { PrismaService } from '../prisma/prisma.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { PathaoCourierService } from './pathao-courier.service';
export declare class CourierPhoneHistoryService {
    private readonly prisma;
    private readonly integrations;
    private readonly pathao;
    private readonly bdcourier;
    private readonly logger;
    constructor(prisma: PrismaService, integrations: CourierIntegrationsService, pathao: PathaoCourierService, bdcourier: BdCourierService);
    check(organizationId: string, phoneRaw: string, options?: {
        refresh?: boolean;
    }): Promise<CourierPhoneHistory>;
    /**
     * Ensure org cache exists and is within TTL. No-op when fresh.
     * Await after order create before a second realtime tick so list success rate is ready.
     */
    ensureFresh(organizationId: string, phoneRaw: string): Promise<void>;
    /** Cache-only map for list enrichment (no upstream calls). */
    loadCachedStatsByPhones(organizationId: string, phones: string[]): Promise<Map<string, OrderCourierStats>>;
    private fetchLive;
    private fetchLivePathaoFallback;
    private readCache;
    private writeCache;
    private toResponse;
}
//# sourceMappingURL=courier-phone-history.service.d.ts.map