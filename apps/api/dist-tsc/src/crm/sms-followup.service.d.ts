import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { SmsFollowupSettings, UpsertSmsFollowupPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { SmsService } from './sms.service';
/**
 * Sends one SMS per rule when an order has been in a chosen status for N days.
 * The gateway path is the same as a manual send. A unique send row stops a retry
 * or a second API process from texting the customer twice.
 */
export declare class SmsFollowupService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly sms;
    private readonly logger;
    private timer;
    private running;
    constructor(prisma: PrismaService, sms: SmsService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    getSettings(organizationId: string): Promise<SmsFollowupSettings>;
    saveSettings(organizationId: string, input: UpsertSmsFollowupPayload): Promise<SmsFollowupSettings>;
    tick(now?: Date): Promise<void>;
    private runOrg;
    private dueOrders;
    private sendOne;
    /** Returns the send row when this process owns the send. */
    private claim;
}
export declare function statusLabel(statusSlug: string): string;
//# sourceMappingURL=sms-followup.service.d.ts.map