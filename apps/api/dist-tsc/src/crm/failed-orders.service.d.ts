import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';
/**
 * Legacy "Failed orders" queue → Incomplete orders.
 * Pending rows are moved once per org into real `incomplete` orders so the
 * team manages everything from one place. Rows are claimed atomically, so
 * concurrent calls never create the same order twice.
 */
export declare class FailedOrdersService {
    private readonly prisma;
    private readonly orders;
    private readonly logger;
    private readonly migratedOrgs;
    constructor(prisma: PrismaService, orders: OrdersService);
    migratePendingToIncomplete(organizationId: string): Promise<number>;
}
//# sourceMappingURL=failed-orders.service.d.ts.map