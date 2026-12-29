import { type OrderStatusConfig, type UpsertOrderStatusConfigPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class OrgOrderStatusesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string): Promise<OrderStatusConfig[]>;
    listAll(organizationId: string): Promise<OrderStatusConfig[]>;
    isValidStatus(organizationId: string, slug: string): Promise<boolean>;
    getStatusMeta(organizationId: string, slug: string): Promise<{
        slug: string;
        group: string;
    } | null>;
    upsert(organizationId: string, input: UpsertOrderStatusConfigPayload): Promise<OrderStatusConfig>;
    /** Delete a status only when no live orders (and no child statuses) use it. */
    remove(organizationId: string, id: string): Promise<{
        ok: true;
    }>;
    /** Bulk upsert used when migrating browser localStorage overrides. */
    replaceMany(organizationId: string, statuses: UpsertOrderStatusConfigPayload[]): Promise<OrderStatusConfig[]>;
    ensureSeeded(organizationId: string): Promise<void>;
    /** Keep COO PDF labels in sync for system-seeded statuses (label only — don't reset displayMode). */
    private syncSystemStatusLabels;
    /** Add any DEFAULT seed slugs missing on older orgs (does not overwrite existing). */
    private ensureMissingDefaultStatuses;
    /**
     * One-time: enable Delete on every status bulk bar for orgs seeded before
     * this action existed. Skip once any status already has `delete` so Settings
     * hide/show stays sticky after admins customize.
     */
    private ensureDeleteBulkAction;
    /** Ensure hold_followup exists on orgs seeded before workflow automation. */
    private ensureHoldFollowupStatus;
    /**
     * Place Courier Hold beside On Hold. Only fills a still-empty parent and the
     * seed sidebar slot so a later settings change is left alone.
     */
    private ensureCourierHoldPlacement;
    /** Pull any whitelist-only form-option statuses into OrgOrderStatus as filter_only. */
    private importMissingFormOptionStatuses;
    private syncFormOption;
    private withOrderCounts;
    /**
     * When a status slug changes, move all org-scoped references so lists,
     * transitions, and form options stay consistent.
     */
    private renameStatusReferences;
    private toDtoListWithBulkCleanup;
    private toDto;
}
//# sourceMappingURL=org-order-statuses.service.d.ts.map