'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import * as React from 'react';

import { cn } from '@/lib/utils';
import {
  courierStatusHref,
  getCourierTabsForParent,
} from '@/features/orders/data/courier-status-nav-store';
import { getNestedTabStatusesForParent } from '@/features/orders/data/mock-status-config';
import { ORDER_STATUS_COUNTS_CHANGED, getCourierStatusCount, getStatusCount } from '@/features/orders/data/order-status-counts-store';
import { ORDER_STATUSES_CHANGED } from '@/features/orders/data/order-status-store';
import { getStatusQueueFolderSlugs } from '@/features/orders/lib/order-status-hierarchy';

type OrderQueueTabsProps = {
  parentSlug: string;
  parentHref: string;
};

function TabCount({ count, active }: { count: number; active: boolean }) {
  if (count <= 0) return null;
  const label = count > 9999 ? '9999+' : String(count);
  return (
    <span
      className={cn(
        'ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none',
        active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-foreground',
      )}
    >
      {label}
    </span>
  );
}

export function OrderQueueTabs({ parentSlug, parentHref }: OrderQueueTabsProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    function refresh() {
      setVersion((current) => current + 1);
    }
    window.addEventListener(ORDER_STATUSES_CHANGED, refresh);
    window.addEventListener(ORDER_STATUS_COUNTS_CHANGED, refresh);
    return () => {
      window.removeEventListener(ORDER_STATUSES_CHANGED, refresh);
      window.removeEventListener(ORDER_STATUS_COUNTS_CHANGED, refresh);
    };
  }, []);

  void version;
  const orderTabs = getNestedTabStatusesForParent(parentSlug);
  const courierTabs = getCourierTabsForParent(parentSlug);
  if (orderTabs.length === 0 && courierTabs.length === 0) return null;

  const activeStatus = searchParams.get('status');
  const activeCourier = searchParams.get('courier');
  const activeCourierSlug = searchParams.get('courierStatusSlug');
  const pathMatches = pathname === parentHref;
  const courierActive = Boolean(activeCourier && activeCourierSlug);
  const folders = getStatusQueueFolderSlugs();

  return (
    <div className="flex flex-wrap gap-1 border-b border-border/70 pb-2">
      {orderTabs.map((config) => {
        const href = `${parentHref}?status=${config.slug}`;
        const isActive =
          pathMatches && !courierActive && (activeStatus ?? orderTabs[0]?.slug) === config.slug;
        const count = getStatusCount(config.slug);
        return (
          <Link
            key={config.slug}
            href={href}
            className={cn(
              'inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {config.label}
            <TabCount count={count} active={isActive} />
          </Link>
        );
      })}
      {courierTabs.map((row) => {
        const href = courierStatusHref(row, folders.has(parentSlug));
        const isActive =
          pathMatches && activeCourier === row.provider && activeCourierSlug === row.slug;
        const count = getCourierStatusCount(row.provider, row.slug);
        return (
          <Link
            key={`${row.provider}:${row.slug}`}
            href={href}
            className={cn(
              'inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {row.label}
            <TabCount count={count} active={isActive} />
          </Link>
        );
      })}
    </div>
  );
}
