import type { OrderQueuePage, UpsertOrderQueuePagePayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class OrgOrderQueuesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string): Promise<OrderQueuePage[]>;
    /** Settings UI — includes hidden/inactive custom folders. */
    listForSettings(organizationId: string): Promise<OrderQueuePage[]>;
    setNavVisibility(organizationId: string, id: string, showInNav: boolean): Promise<OrderQueuePage>;
    rename(organizationId: string, id: string, label: string): Promise<OrderQueuePage>;
    deactivate(organizationId: string, id: string): Promise<{
        ok: true;
    }>;
    listFolderSlugs(organizationId: string): Promise<Set<string>>;
    upsert(organizationId: string, input: UpsertOrderQueuePagePayload): Promise<OrderQueuePage>;
    ensureSeeded(organizationId: string): Promise<void>;
    private syncSystemQueueLabels;
    private toDto;
}
//# sourceMappingURL=org-order-queues.service.d.ts.map