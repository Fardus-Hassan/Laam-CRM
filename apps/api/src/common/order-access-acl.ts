import type { OrderAccessAcl } from '@laam/types';

export const UNRESTRICTED_ORDER_ACCESS: OrderAccessAcl = {
  restricted: false,
  allowedSlugs: [],
};

export function normalizeOrderAccess(input?: {
  restricted?: boolean;
  allowedSlugs?: string[] | null;
} | null): OrderAccessAcl {
  if (!input || !input.restricted) {
    return { ...UNRESTRICTED_ORDER_ACCESS };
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
  return { restricted: true, allowedSlugs };
}

export function orderAccessFromRoleRow(row: {
  restrictOrderAccess?: boolean | null;
  allowedOrderAccessSlugs?: string[] | null;
} | null | undefined): OrderAccessAcl {
  if (!row?.restrictOrderAccess) {
    return { ...UNRESTRICTED_ORDER_ACCESS };
  }
  return normalizeOrderAccess({
    restricted: true,
    allowedSlugs: row.allowedOrderAccessSlugs ?? [],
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
