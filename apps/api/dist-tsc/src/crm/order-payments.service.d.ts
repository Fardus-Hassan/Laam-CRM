import type { OrderPaymentListQuery, OrderPaymentListResponse, OrderPaymentRecord } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
import { AccountingService } from './accounting.service';
export declare class OrderPaymentsService {
    private readonly prisma;
    private readonly accounting;
    constructor(prisma: PrismaService, accounting: AccountingService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    findOrderIdForPayment(organizationId: string, paymentId: string): Promise<string | null>;
    list(organizationId: string, query: Partial<OrderPaymentListQuery> & {
        page?: number;
        pageSize?: number;
    }, 
    /** Role order ACL (status allow-list / assigned only) applied to the parent order. */
    orderAccessFilters?: Record<string, unknown>[]): Promise<OrderPaymentListResponse>;
    reconcile(organizationId: string, paymentId: string, actor?: ActorLabel): Promise<OrderPaymentRecord>;
    /** Ensure a payment tracking row exists; sync collected amount from order. */
    ensureForOrder(organizationId: string, order: {
        id: string;
        amount: number;
        paidAmount: number;
        paymentStatus: string;
        paymentMethod?: string | null;
    }, actor?: ActorLabel): Promise<void>;
    recordCollection(organizationId: string, orderId: string, input: {
        amount: number;
        method?: string;
        note?: string;
    }, actor?: ActorLabel): Promise<OrderPaymentRecord>;
    private toRecord;
}
//# sourceMappingURL=order-payments.service.d.ts.map