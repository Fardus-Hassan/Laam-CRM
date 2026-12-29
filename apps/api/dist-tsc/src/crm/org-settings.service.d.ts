import type { OrgProfile, OrgSettings, OrgSetupGaps } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { SmsService } from './sms.service';
import { WebsiteIntegrationsService } from './website-integrations.service';
export declare class OrgSettingsService {
    private readonly prisma;
    private readonly couriers;
    private readonly sms;
    private readonly websites;
    constructor(prisma: PrismaService, couriers: CourierIntegrationsService, sms: SmsService, websites: WebsiteIntegrationsService);
    getSetupGaps(organizationId: string): Promise<OrgSetupGaps>;
    getSettings(organizationId: string): Promise<OrgSettings>;
    updateProfile(organizationId: string, input: Partial<OrgProfile>): Promise<OrgProfile>;
    private normalizeOrderPrefix;
    private toProfile;
    private toIntegration;
}
//# sourceMappingURL=org-settings.service.d.ts.map