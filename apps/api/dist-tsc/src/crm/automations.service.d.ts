import type { AutomationSettings, UpsertAutomationSettingsPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { FollowupsService } from './followups.service';
import { SmsService } from './sms.service';
export declare class AutomationsService {
    private readonly prisma;
    private readonly sms;
    private readonly followups;
    constructor(prisma: PrismaService, sms: SmsService, followups: FollowupsService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    getSettings(organizationId: string): Promise<AutomationSettings>;
    updateSettings(organizationId: string, input: UpsertAutomationSettingsPayload): Promise<AutomationSettings>;
    /** Fire-and-forget from order status change when follow-up map matches. */
    tryAutoFollowupOnStatusChange(organizationId: string, orderId: string, statusSlug: string): Promise<void>;
    private getOrCreateFollowupRow;
    private readFollowupMap;
    private normalizeFollowupMap;
}
//# sourceMappingURL=automations.service.d.ts.map