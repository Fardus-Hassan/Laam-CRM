import type { CreateEmployeeAssetPayload, EmployeeAsset, UpdateEmployeeAssetPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class EmployeeAssetService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private map;
    private requireEmployee;
    list(organizationId: string, employeeId: string): Promise<EmployeeAsset[]>;
    create(organizationId: string, employeeId: string, payload: CreateEmployeeAssetPayload): Promise<EmployeeAsset>;
    update(organizationId: string, employeeId: string, assetId: string, payload: UpdateEmployeeAssetPayload): Promise<EmployeeAsset>;
    remove(organizationId: string, employeeId: string, assetId: string): Promise<{
        ok: true;
    }>;
}
//# sourceMappingURL=employee-asset.service.d.ts.map