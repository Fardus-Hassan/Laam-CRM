import type { OrderAccessAcl } from '@laam/types';

export const UNRESTRICTED_ORDER_ACCESS: OrderAccessAcl = {
  restricted: false,
  allowedSlugs: [],
  assignedOnly: false,
};

export function normalizeOrderAccess(input?: {
  restricted?: boolean;
  allowedSlugs?: string[] | null;
  assignedOnly?: boolean | null;
} | null): OrderAccessAcl {
  const assignedOnly = Boolean(input?.assignedOnly);
  if (!input || !input.restricted) {
    return { ...UNRESTRICTED_ORDER_ACCESS, assignedOnly };
  }
  const allowedSlugs = [
    ...new Set(
      (input.allowedSlugs ?? [])
        .map((s) => String(s).trim())
        .filter(Boolean),
    ),
  ];
  // Keep Call confirm ↔ Pending in sync when saving ACL
  if (allowedSlugs.includes('pendings') && !allowedSlugs.includes('pending')) {
    allowedSlugs.push('pending');
  }
  if (allowedSlugs.includes('pending') && !allowedSlugs.includes('pendings')) {
    allowedSlugs.push('pendings');
  }
  return { restricted: true, allowedSlugs, assignedOnly };
}

export function orderAccessFromRoleRow(row: {
  restrictOrderAccess?: boolean | null;
  allowedOrderAccessSlugs?: string[] | null;
  orderAssignedOnly?: boolean | null;
} | null | undefined): OrderAccessAcl {
  return normalizeOrderAccess({
    restricted: Boolean(row?.restrictOrderAccess),
    allowedSlugs: row?.allowedOrderAccessSlugs ?? [],
    assignedOnly: Boolean(row?.orderAssignedOnly),
  });
}

export function canAccessOrderSlug(
  acl: OrderAccessAcl | null | undefined,
  slug: string | null | undefined,
): boolean {
  if (!slug) return true;
  if (!acl || !acl.restricted) return true;
  if (acl.allowedSlugs.includes(slug)) return true;
  // Call confirm queue (pendings) ↔ Pending status
  if (slug === 'pending' && acl.allowedSlugs.includes('pendings')) return true;
  if (slug === 'pendings' && acl.allowedSlugs.includes('pending')) return true;
  return false;
}

export function assignedToUserWhere(userId: string): Record<string, unknown> {
  return {
    OR: [{ assignedUserId: userId }, { logisticAssignedUserId: userId }],
  };
}

/** Prisma order filters for a role's ACL (status allow-list + assigned only). */
export function orderAccessWhere(
  acl: OrderAccessAcl,
  userId: string,
): Record<string, unknown>[] {
  const filters: Record<string, unknown>[] = [];
  if (acl.restricted) {
    filters.push({
      status: { in: acl.allowedSlugs.length ? acl.allowedSlugs : ['__none__'] },
    });
  }
  if (acl.assignedOnly) filters.push(assignedToUserWhere(userId));
  return filters;
}

/** Status ACL + "assigned to me only" for one concrete order row. */
export function canAccessOrder(
  acl: OrderAccessAcl | null | undefined,
  userId: string,
  order: {
    status: string;
    assignedUserId?: string | null;
    logisticAssignedUserId?: string | null;
  },
): boolean {
  if (!canAccessOrderSlug(acl, order.status)) return false;
  if (!acl?.assignedOnly) return true;
  return (
    order.assignedUserId === userId || order.logisticAssignedUserId === userId
  );
}
