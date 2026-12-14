'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { INVENTORY_SUB_NAV } from '@/features/inventory/config/inventory-nav';
import {
  getNavBadgeCounts,
  type NavBadges,
} from '@/features/navigation/api/nav-badges-api';
import { NAV_BADGES_CHANGED } from '@/features/navigation/data/nav-badges-store';
import { cn } from '@/lib/utils';

function badgeForHref(href: string, badges: NavBadges): number {
  if (href === '/dashboard/inventory/purchase-approval') return badges.purchaseApprovals ?? 0;
  if (href === '/dashboard/inventory/products') return badges.lowStock ?? 0;
  return 0;
}

export function InventorySubNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const { can } = usePermissions();
  const [badges, setBadges] = React.useState<NavBadges>(() => getNavBadgeCounts());

  React.useEffect(() => {
    const sync = () => setBadges(getNavBadgeCounts());
    sync();
    window.addEventListener(NAV_BADGES_CHANGED, sync);
    return () => window.removeEventListener(NAV_BADGES_CHANGED, sync);
  }, []);

  const items = INVENTORY_SUB_NAV.filter((item) =>
    can(item.permissions ?? ['inventory.view'], 'any'),
  );

  return (
    <nav
      className={cn(
        'custom-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1',
        className,
      )}
      aria-label="Inventory sections"
    >
      {items.map((item) => {
        const isProducts =
          item.href === '/dashboard/inventory/products' &&
          (pathname === item.href ||
            pathname.startsWith('/dashboard/inventory/products/'));
        const isActive =
          item.href === '/dashboard/inventory/products'
            ? isProducts
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const count = badgeForHref(item.href, badges);

        return (
          <Link
            key={item.id}
            href={item.href}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
              isActive
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <item.icon className="size-3.5 shrink-0" />
            <span className="whitespace-nowrap">{item.title}</span>
            {count > 0 ? (
              <span
                title={
                  item.href === '/dashboard/inventory/products'
                    ? 'Low stock products'
                    : item.href === '/dashboard/inventory/purchase-approval'
                      ? 'Waiting for approval'
                      : undefined
                }
                className={cn(
                  'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                  isActive
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-primary/15 text-primary',
                )}
              >
                {count > 99 ? '99+' : count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
