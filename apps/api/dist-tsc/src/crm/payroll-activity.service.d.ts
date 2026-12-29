import type { ListPayrollActivitiesQuery, PayrollActivityEntityType, PayrollActivityListResult } from '@laam/types';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
type Client = PrismaService | Prisma.TransactionClient;
export type PayrollActivityInput = {
    organizationId: string;
    entityType: PayrollActivityEntityType;
    entityId?: string | null;
    yearMonth?: string | null;
    action: string;
    label: string;
    description?: string | null;
    actorUserId?: string | null;
};
/** Last 4 characters only, e.g. "•••• 7890". Never log full account numbers. */
export declare function maskAccount(value: string | null | undefined): string | null;
/** "a → b" lines for the fields that changed. */
export declare function describeChanges(before: Record<string, unknown>, after: Record<string, unknown>, labels: Record<string, string>): string | null;
export declare class PayrollActivityService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    actorName(userId: string | null | undefined): Promise<string | null>;
    /**
     * Pass `client` inside a transaction so the trail commits with the change.
     * Outside one, a failed write is logged and never breaks the payroll action.
     */
    record(input: PayrollActivityInput, client?: Client): Promise<void>;
    list(organizationId: string, query: ListPayrollActivitiesQuery): Promise<PayrollActivityListResult>;
}
export {};
//# sourceMappingURL=payroll-activity.service.d.ts.map