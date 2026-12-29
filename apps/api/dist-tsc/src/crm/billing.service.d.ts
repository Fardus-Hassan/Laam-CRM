import type { BillingInvoice, BillingOverview, BillingPaymentMethod, BillingPlanOption, CreateBillingInvoicePayload, PlatformBillingTenant, RechargeCreditsPayload, UpsertBillingPaymentMethodPayload } from '@laam/types';
import type { OrgBillingSubscription as SubRow } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
export declare class BillingService {
    private readonly prisma;
    private readonly notifications;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    listPlans(): BillingPlanOption[];
    getOverview(organizationId: string): Promise<BillingOverview>;
    listInvoices(organizationId: string): Promise<BillingInvoice[]>;
    recordCredits(organizationId: string, input: RechargeCreditsPayload): Promise<BillingOverview>;
    createInvoice(organizationId: string, input: CreateBillingInvoicePayload): Promise<BillingInvoice>;
    markInvoicePaid(organizationId: string, id: string): Promise<BillingInvoice>;
    addPaymentMethod(organizationId: string, input: UpsertBillingPaymentMethodPayload): Promise<BillingPaymentMethod>;
    listPlatformBilling(): Promise<PlatformBillingTenant[]>;
    ensureSubscription(organizationId: string): Promise<SubRow>;
    private nextInvoiceNumber;
    private toSubscription;
    private toInvoice;
    private toPaymentMethod;
    private normalizePlan;
    private parseDate;
    private todayDateOnly;
    private addMonths;
}
//# sourceMappingURL=billing.service.d.ts.map