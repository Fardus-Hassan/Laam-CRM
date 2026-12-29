import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeCourierService } from './carrybee-courier.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import type { OrdersService } from './orders.service';
import { NotificationsService } from './notifications.service';
import { OrderRealtimeService } from './order-realtime.service';
export declare class CarrybeeSyncService {
    private readonly prisma;
    private readonly integrations;
    private readonly carrybee;
    private readonly orders;
    private readonly notifications;
    private readonly orderRealtime;
    private readonly logger;
    constructor(prisma: PrismaService, integrations: CourierIntegrationsService, carrybee: CarrybeeCourierService, orders: OrdersService, notifications: NotificationsService, orderRealtime: OrderRealtimeService);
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
}
//# sourceMappingURL=carrybee-sync.service.d.ts.map