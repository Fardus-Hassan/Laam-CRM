'use client';

import Link from 'next/link';
import { Package } from 'lucide-react';

import { Can } from '@/components/auth/can';
import { Button } from '@/components/ui/button';
import { env } from '@/config/env';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useLowStockAlert } from '@/features/dashboard/hooks/use-low-stock-alert';

export function LowStockBanner() {
  const isPreview = useIsDashboardPreview();
  const { count, showSample } = useLowStockAlert();
  const liveCount =
    env.dashboardSample || !(env.useApi && showSample) ? count : 0;
  if (liveCount <= 0) return null;

  return (
    <Can permission="inventory.view">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5">
        <div className="flex items-center gap-2 text-sm">
          <Package className="size-4 text-amber-700 dark:text-amber-400" />
          <span>
            <strong className="tabular-nums">{liveCount}</strong> sellable product
            {liveCount === 1 ? '' : 's'} low or out of stock
          </span>
        </div>
        {isPreview ? (
          <Button type="button" size="sm" variant="outline" disabled>
            View products
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" asChild>
            <Link
              href="/dashboard/inventory/products?filter=low_stock"
              prefetch={false}
            >
              View products
            </Link>
          </Button>
        )}
      </div>
    </Can>
  );
}
