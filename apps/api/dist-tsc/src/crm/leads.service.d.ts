import type { CreateLeadPayload, LeadConvertPrefill, LeadDetail, LeadListQuery, LeadListResponse, LeadPipelineQuery, LeadPipelineStats, LeadStatus } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
export declare class LeadsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    ensureDemoLeads(organizationId: string): Promise<void>;
    list(organizationId: string, query: LeadListQuery): Promise<LeadListResponse>;
    getPipelineStats(organizationId: string, query?: LeadPipelineQuery): Promise<LeadPipelineStats>;
    getByIdOrNumber(organizationId: string, idOrNumber: string): Promise<LeadDetail>;
    create(organizationId: string, input: CreateLeadPayload, actor: ActorLabel): Promise<LeadDetail>;
    update(organizationId: string, idOrNumber: string, patch: {
        status?: LeadStatus;
        assignedAgentName?: string;
        notes?: string;
        tags?: string[];
        followUpDue?: string;
        address?: string;
        lineItems?: LeadDetail['lineItems'];
    }, actor: ActorLabel): Promise<LeadDetail>;
    bulkAction(organizationId: string, payload: {
        leadIds: string[];
        status?: LeadStatus;
        assignedAgentName?: string;
        note?: string;
        followUpDue?: string;
    }, actor: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    getConvertPrefill(organizationId: string, idOrNumber: string): Promise<LeadConvertPrefill>;
    markConverted(organizationId: string, leadId: string, orderNumber: string, actor?: ActorLabel): Promise<LeadDetail | null>;
    private nextLeadNumber;
    private parseLineItems;
    private parseActivities;
    private toListItem;
    private toDetail;
}
//# sourceMappingURL=leads.service.d.ts.map