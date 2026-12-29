import type { ContactDetail, ContactListQuery, ContactListResponse, CreateContactPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class ContactsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string, query: ContactListQuery): Promise<ContactListResponse>;
    get(organizationId: string, id: string): Promise<ContactDetail>;
    create(organizationId: string, input: CreateContactPayload): Promise<ContactDetail>;
    update(organizationId: string, id: string, patch: Partial<CreateContactPayload> & {
        notes?: string;
        tags?: string[];
        syncInventorySupplier?: boolean;
    }): Promise<ContactDetail>;
    remove(organizationId: string, id: string): Promise<void>;
    bulkAction(organizationId: string, payload: {
        contactIds: string[];
        note?: string;
        assignedAgentName?: string;
        followUpDue?: string;
    }): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    private ensureInventorySupplier;
    private toListItem;
}
//# sourceMappingURL=contacts.service.d.ts.map