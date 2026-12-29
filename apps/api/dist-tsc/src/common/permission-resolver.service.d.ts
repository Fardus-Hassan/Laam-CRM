import type { CustomerAccessAcl, OrderAccessAcl, Permission } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class PermissionResolverService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    resolveForUserId(userId: string): Promise<Permission[]>;
    resolveFromUserRow(user: {
        systemRole: string;
        permissionGrants: string[];
        permissionDenies: string[];
        customRoleId: string | null;
        customRole?: {
            permissions: string[];
        } | null;
    }): Promise<Permission[]>;
    resolveOrderAccessForUserId(userId: string): Promise<OrderAccessAcl>;
    resolveCustomerAccessForUserId(userId: string): Promise<CustomerAccessAcl>;
    userHasPermission(userId: string, required: Permission | Permission[], match?: 'any' | 'all'): Promise<boolean>;
}
//# sourceMappingURL=permission-resolver.service.d.ts.map