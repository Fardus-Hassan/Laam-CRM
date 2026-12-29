import { PrismaService } from '../prisma/prisma.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import type { OrdersService } from './orders.service';
import { PathaoCourierService } from './pathao-courier.service';
import { NotificationsService } from './notifications.service';
import { OrderRealtimeService } from './order-realtime.service';
export declare class PathaoSyncService {
    private readonly prisma;
    private readonly integrations;
    private readonly pathao;
    private readonly orders;
    private readonly notifications;
    private readonly orderRealtime;
    private readonly logger;
    constructor(prisma: PrismaService, integrations: CourierIntegrationsService, pathao: PathaoCourierService, orders: OrdersService, notifications: NotificationsService, orderRealtime: OrderRealtimeService);
    /** Sync one order (manual refresh / after book / webhook). */
    syncOrder(organizationId: string, orderIdOrNumber: string, opts?: {
        fromWebhook?: boolean;
    }): Promise<{
        updated: boolean;
        ok: boolean;
        error?: string;
    }>;
    /** Status changes in one pass reach open browsers as one realtime event. */
    syncOrganization(organizationId: string, staleMs?: number): Promise<{
        synced: number;
    }>;
    private syncOrganizationPass;
    private syncOne;
    private isRateLimit;
    private pause;
}
//# sourceMappingURL=pathao-sync.service.d.ts.map