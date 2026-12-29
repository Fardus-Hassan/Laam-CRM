import type { BlockedEntry, BlockedListQuery, BlockedListResponse, BlockType, CreateBlockedEntryPayload } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
export declare function normalizeBlockPhone(value: string): string;
export declare function normalizeBlockIp(value: string): string;
export declare function normalizeBlockValue(type: BlockType, value: string): string;
export declare class SecurityBlocksService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private activeWhere;
    activeCount(organizationId: string): Promise<number>;
    /**
     * Returns true when phone and/or IP is currently blocked.
     * Checks primary phone, alternate phone (same type mobile), and IP.
     */
    isBlocked(organizationId: string, opts: {
        phone?: string | null;
        altMobile?: string | null;
        /** Extra mobiles (e.g. edit form) */
        phones?: Array<string | null | undefined>;
        ip?: string | null;
    }): Promise<{
        blocked: boolean;
        type?: BlockType;
        value?: string;
        reason?: string;
    }>;
    assertNotBlocked(organizationId: string, opts: {
        phone?: string | null;
        altMobile?: string | null;
        phones?: Array<string | null | undefined>;
        ip?: string | null;
    }): Promise<void>;
    /** Prefer for order create/ingest: drop junk proxy values like "unknown". */
    sanitizeClientIp(raw?: string | null): string | undefined;
    list(organizationId: string, query: Partial<BlockedListQuery> & {
        page?: number;
        pageSize?: number;
    }): Promise<BlockedListResponse>;
    create(organizationId: string, input: CreateBlockedEntryPayload, actor: ActorLabel, meta?: {
        lastOrderId?: string;
        orderCount?: number;
    }): Promise<BlockedEntry>;
    remove(organizationId: string, id: string): Promise<void>;
    private toEntry;
}
//# sourceMappingURL=security-blocks.service.d.ts.map