/**
 * Runtime permission helpers for the API.
 * Value imports from @laam/types break the Nest webpack rootDir — keep helpers local.
 */
import type { Permission, UserRole } from '@laam/types';
export declare function isValidPermission(value: string): value is Permission;
export declare function getPermissionsForRole(role: UserRole): Permission[];
export declare function resolveUserPermissions(user: {
    role: UserRole;
    customRolePermissions?: readonly Permission[];
    permissionGrants?: readonly string[];
    permissionDenies?: readonly string[];
    permissions?: readonly string[];
}): Permission[];
export declare function hasPermission(userPermissions: readonly Permission[], required: Permission | Permission[], match?: 'any' | 'all'): boolean;
//# sourceMappingURL=effective-permissions.d.ts.map