import { PrismaService } from '../prisma/prisma.service';
export type DistrictSalesRow = {
    name: string;
    orders: number;
    amount: number;
};
export declare class DistrictSalesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    get(organizationId: string, from: string, to: string, websiteStoreIds?: string[], clock?: {
        timeFrom?: string;
        timeTo?: string;
    }): Promise<{
        from: string;
        to: string;
        totals: {
            orders: number;
            amount: number;
        };
        unassigned: {
            orders: number;
            amount: number;
        };
        districts: DistrictSalesRow[];
    }>;
}
//# sourceMappingURL=district-sales.service.d.ts.map