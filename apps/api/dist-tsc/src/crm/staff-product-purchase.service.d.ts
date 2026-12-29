import type { CreateStaffProductPurchasePayload, ListStaffProductPurchasesQuery, StaffProductPurchase, StaffPurchaseQueue, UpdateStaffProductPurchasePayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { PayrollService } from './payroll.service';
export declare class StaffProductPurchaseService {
    private readonly prisma;
    private readonly catalog;
    private readonly payroll;
    constructor(prisma: PrismaService, catalog: InventoryCatalogService, payroll: PayrollService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private mapRow;
    private requireEmployee;
    list(organizationId: string, query: ListStaffProductPurchasesQuery): Promise<StaffProductPurchase[] | {
        items: StaffProductPurchase[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    getDraftQueue(organizationId: string): Promise<StaffPurchaseQueue>;
    get(organizationId: string, id: string): Promise<StaffProductPurchase>;
    create(organizationId: string, payload: CreateStaffProductPurchasePayload, actor: {
        userId: string;
    }): Promise<StaffProductPurchase>;
    update(organizationId: string, id: string, payload: UpdateStaffProductPurchasePayload): Promise<StaffProductPurchase>;
    approve(organizationId: string, id: string, actor: {
        userId: string;
    }): Promise<StaffProductPurchase>;
    cancel(organizationId: string, id: string): Promise<StaffProductPurchase>;
}
//# sourceMappingURL=staff-product-purchase.service.d.ts.map