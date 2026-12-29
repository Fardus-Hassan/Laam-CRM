import type { InventoryOpsSummary, InventoryReportsQuery, InventoryReportsResponse, StoreLedgerQuery, StoreLedgerResponse } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryCatalogService } from './inventory-catalog.service';
export declare class InventoryReportsService {
    private readonly prisma;
    private readonly catalog;
    constructor(prisma: PrismaService, catalog: InventoryCatalogService);
    /** Compact figures for main CRM dashboard inventory widgets. */
    getOpsSummary(organizationId: string): Promise<InventoryOpsSummary>;
    getDashboard(organizationId: string, query?: InventoryReportsQuery): Promise<InventoryReportsResponse>;
    /**
     * Daily Store / FG Store ledger for the org default warehouse view.
     * Opening = closing − today's net; buckets by movement reason.
     */
    getStoreLedger(organizationId: string, query?: StoreLedgerQuery): Promise<StoreLedgerResponse>;
    private parsePeriod;
    private parseDayStart;
    private parseDayEnd;
}
//# sourceMappingURL=inventory-reports.service.d.ts.map