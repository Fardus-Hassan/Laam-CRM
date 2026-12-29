import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { OrdersService } from './orders.service';
export declare class OrderHoldWorkflowService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly orders;
    private readonly orgOrderStatuses;
    private readonly logger;
    private scanTimer;
    private lastEodYmd;
    private running;
    constructor(prisma: PrismaService, orders: OrdersService, orgOrderStatuses: OrgOrderStatusesService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    /**
     * Same path as the background scanner.
     * One process at a time (`running`). Status changes are idempotent, so a
     * second API replica repeating a tick is safe. A long interactive transaction
     * used to sit open while each order was updated and then Prisma reported
     * "Transaction not found".
     */
    runScheduledTransitions(): Promise<{
        promoted: number;
        reverted: number;
    }>;
    /**
     * Due date reached: Hold → Hold Followup (call center queue for today).
     *
     * Start from Hold orders (usually small), then match due follow-ups in
     * chunks. Loading every open follow-up first blew past Postgres' 32767 bind
     * limit when tens of thousands of orphan rows existed.
     */
    private promoteDueHoldOrders;
    /**
     * Day end: unresolved Hold Followup → Hold with follow-up rescheduled for tomorrow.
     */
    private revertUnresolvedHoldFollowup;
}
//# sourceMappingURL=order-hold-workflow.service.d.ts.map