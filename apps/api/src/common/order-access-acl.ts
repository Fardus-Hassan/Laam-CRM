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
  return acl.allowedSlugs.includes(slug);
}
