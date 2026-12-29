import type { DashboardLayoutResponse } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class DashboardLayoutService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    getLayout(organizationId: string, query: {
        roleId?: string;
        role?: string;
        template?: string;
    }): Promise<DashboardLayoutResponse>;
    updateLayout(organizationId: string, body: unknown): Promise<DashboardLayoutResponse>;
    resetLayout(organizationId: string, query: {
        roleId?: string;
        role?: string;
        template?: string;
    }): Promise<DashboardLayoutResponse>;
    private readSaved;
    private resolveScope;
}
//# sourceMappingURL=dashboard-layout.service.d.ts.map