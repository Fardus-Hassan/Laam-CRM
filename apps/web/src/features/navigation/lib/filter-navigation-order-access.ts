import type { OrderAccessAcl } from '@laam/types';
import { canAccessOrderSlug } from '@laam/types';

import type {
  ResolvedNavChild,
  ResolvedNavGroup,
  ResolvedNavItem,
} from '@/features/navigation/types/universal-nav';

function slugFromOrdersNavId(id: string): string | null {
  if (id.startsWith('orders-status-')) return id.slice('orders-status-'.length);
  if (id.startsWith('orders-')) return id.slice('orders-'.length);
  return null;
}

function filterOrderChild(
  child: ResolvedNavChild,
  orderAccess: OrderAccessAcl,
): ResolvedNavChild | null {
  const nested = child.children
    ?.map((item) => filterOrderChild(item, orderAccess))
    .filter((item): item is ResolvedNavChild => item !== null);

  const slug = slugFromOrdersNavId(child.id);
  const isOrderLeaf = Boolean(slug);
  if (isOrderLeaf && slug && !canAccessOrderSlug(orderAccess, slug)) {
    // Keep parent if nested children remain visible
    if (nested?.length) {
      return { ...child, children: nested };
    }
    return null;
  }

  return {
    ...child,
    children: nested?.length ? nested : undefined,
  };
}

function filterOrderItem(
  item: ResolvedNavItem,
  orderAccess: OrderAccessAcl,
): ResolvedNavItem | null {
  if (!item.children?.length) return item;
  const hasOrderChild = item.children.some(
    (c) => c.id.startsWith('orders-') || c.id.startsWith('orders-status-'),
  );
  if (!hasOrderChild) return item;

  const children = item.children
    .map((c) => filterOrderChild(c, orderAccess))
    .filter((c): c is ResolvedNavChild => c !== null);

  if (!children.length && !item.url) return null;
  return { ...item, children: children.length ? children : undefined };
}

/** Drop order status/queue nav leaves the role cannot access. */
export function filterNavigationByOrderAccess(
  groups: ResolvedNavGroup[],
  orderAccess: OrderAccessAcl | null | undefined,
): ResolvedNavGroup[] {
  if (!orderAccess?.restricted) return groups;

  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .map((item) => filterOrderItem(item, orderAccess))
        .filter((item): item is ResolvedNavItem => item !== null),
    }))
    .filter((group) => group.items.length > 0);
}
