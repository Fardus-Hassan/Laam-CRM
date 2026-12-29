import type { CustomerAccessAcl } from '@laam/types';
export declare function normalizeCustomerAccess(input?: {
    assignedOnly?: boolean | null;
} | null): CustomerAccessAcl;
export declare function customerAccessFromRoleRow(row: {
    customerAssignedOnly?: boolean | null;
} | null | undefined): CustomerAccessAcl;
/**
 * Prisma filter: customers assigned to this member (user id and/or display name).
 * Name match covers legacy rows before assignedUserId was stored.
 */
export declare function assignedCustomersWhere(userId: string, userName?: string | null): Record<string, unknown>;
//# sourceMappingURL=customer-access-acl.d.ts.map