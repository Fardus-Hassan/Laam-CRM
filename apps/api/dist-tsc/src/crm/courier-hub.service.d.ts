import type { CourierFloor, CourierOverview, CourierSubmitItem } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { OrdersService } from './orders.service';
import { NotificationsService } from './notifications.service';
export declare class CourierHubService {
    private readonly prisma;
    private readonly integrations;
    private readonly orders;
    private readonly notifications;
    constructor(prisma: PrismaService, integrations: CourierIntegrationsService, orders: OrdersService, notifications: NotificationsService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    /** Sidebar badge: orders ready to book with a courier. */
    readyCount(organizationId: string): Promise<number>;
    listReadyToSubmit(organizationId: string, query: {
        page?: number;
        pageSize?: number;
        search?: string;
    }): Promise<{
        items: CourierSubmitItem[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    getFloorSnapshot(organizationId: string): Promise<CourierFloor>;
    getOverview(organizationId: string, userId?: string | null): Promise<CourierOverview>;
    submitOrders(organizationId: string, orderIds: string[], providerInput: string | undefined, actor: ActorLabel): Promise<{
        submitted: number;
        failed: number;
        message: string;
    }>;
    markInboxRead(organizationId: string, eventId: string, userId: string): Promise<{
        ok: true;
    }>;
    /**
     * Mark COD as paid for a delivered courier order (settlement shortcut).
     */
    settleCod(organizationId: string, orderId: string, actor: ActorLabel): Promise<{
        ok: true;
    }>;
    private readyWhere;
    private consignmentsToday;
    private successRate;
    private toInboxEvent;
    private mapEventType;
}
//# sourceMappingURL=courier-hub.service.d.ts.map