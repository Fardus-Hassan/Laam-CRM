'use client';

import type { OrderAccessAcl, Permission } from '@laam/types';
import { canAccessOrderSlug, hasPermission, UNRESTRICTED_ORDER_ACCESS } from '@laam/types';
import { useAuth } from '@/features/auth/hooks/use-auth';

export function usePermissions() {
  const { permissions, user } = useAuth();
  const orderAccess: OrderAccessAcl = user?.orderAccess ?? UNRESTRICTED_ORDER_ACCESS;

  return {
    permissions,
    orderAccess,
    can: (
      required: Permission | Permission[],
      match: 'any' | 'all' = 'any',
    ) => hasPermission(permissions, required, match),
    canAccessOrderStatus: (slug: string | null | undefined) =>
      canAccessOrderSlug(orderAccess, slug),
  };
}
