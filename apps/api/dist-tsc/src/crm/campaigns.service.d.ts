import type { Campaign, CampaignOverview, CreateCampaignPayload, UpdateCampaignPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class CampaignsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    overview(organizationId: string): Promise<CampaignOverview>;
    list(organizationId: string): Promise<Campaign[]>;
    getById(organizationId: string, id: string): Promise<Campaign>;
    create(organizationId: string, input: CreateCampaignPayload): Promise<Campaign>;
    update(organizationId: string, id: string, patch: UpdateCampaignPayload): Promise<Campaign>;
    remove(organizationId: string, id: string): Promise<void>;
    private toCampaign;
    private parseDateOnly;
    private toDateString;
    private todayDateOnly;
}
//# sourceMappingURL=campaigns.service.d.ts.map