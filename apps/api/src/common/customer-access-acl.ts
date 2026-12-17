import type { CustomerAccessAcl } from '@laam/types';
import { UNRESTRICTED_CUSTOMER_ACCESS } from '@laam/types';

export function normalizeCustomerAccess(input?: {
  assignedOnly?: boolean | null;
} | null): CustomerAccessAcl {
  return {
    assignedOnly: Boolean(input?.assignedOnly),
  };
}

export function customerAccessFromRoleRow(row: {
  customerAssignedOnly?: boolean | null;
} | null | undefined): CustomerAccessAcl {
  if (!row) return { ...UNRESTRICTED_CUSTOMER_ACCESS };
  return normalizeCustomerAccess({
    assignedOnly: Boolean(row.customerAssignedOnly),
  });
}

/**
 * Prisma filter: customers assigned to this member (user id and/or display name).
 * Name match covers legacy rows before assignedUserId was stored.
 */
export function assignedCustomersWhere(
  userId: string,
  userName?: string | null,
): Record<string, unknown> {
  const name = userName?.trim();
  if (name) {
    return {
      OR: [
        { assignedUserId: userId },
        { assignedAgentName: { equals: name, mode: 'insensitive' } },
      ],
    };
  }
  return { assignedUserId: userId };
}
