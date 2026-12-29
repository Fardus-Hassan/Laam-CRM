import type { SendSmsResult, SmsIntegrationSettings, SmsTemplate, UpsertSmsIntegrationPayload, UpsertSmsTemplatePayload } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
export declare class SmsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    getPublic(organizationId: string): Promise<SmsIntegrationSettings>;
    upsert(organizationId: string, input: UpsertSmsIntegrationPayload): Promise<SmsIntegrationSettings>;
    disconnect(organizationId: string): Promise<SmsIntegrationSettings>;
    /** Update auto-SMS toggle/map without requiring credential re-entry. */
    updateStatusAutomation(organizationId: string, input: {
        autoSmsOnStatusChange?: boolean;
        statusSmsMap?: Record<string, string>;
    }): Promise<SmsIntegrationSettings>;
    listTemplates(organizationId: string): Promise<SmsTemplate[]>;
    upsertTemplate(organizationId: string, input: UpsertSmsTemplatePayload): Promise<SmsTemplate>;
    testSend(organizationId: string, phone: string, message?: string, actor?: ActorLabel): Promise<SendSmsResult>;
    sendToCustomer(organizationId: string, customerId: string, message: string, actor?: ActorLabel): Promise<SendSmsResult>;
    sendToOrder(organizationId: string, orderId: string, message: string, actor?: ActorLabel): Promise<SendSmsResult>;
    /**
     * Delayed follow-up. A retry passes the claim time so a text that already
     * reached the gateway is not sent again after a crash.
     */
    sendFollowupToOrder(organizationId: string, orderId: string, message: string, alreadySentSince?: Date): Promise<void>;
    /** Employee or other non-order SMS. Same gateway as an order text. */
    sendPlain(organizationId: string, phone: string, message: string, actor?: ActorLabel): Promise<void>;
    private renderAndSendToOrder;
    sendBulkToOrders(organizationId: string, orderIds: string[], message: string, actor?: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    /** Fire-and-forget from order status change when org toggle + map are set. */
    tryAutoSmsOnStatusChange(organizationId: string, orderId: string, statusSlug: string): Promise<void>;
    private ensureDefaultTemplates;
    private resolveSecrets;
    private dispatch;
}
/** BD local 11-digit mobile with leading 0 — e.g. 01722092671 (gateways prefix "88"). */
export declare function normalizeBdLocalMobile(raw: string): string | null;
export declare function renderMessageTemplate(template: string, vars: Record<string, string>): string;
//# sourceMappingURL=sms.service.d.ts.map