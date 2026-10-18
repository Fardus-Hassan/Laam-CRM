'use client';

import type { ReactNode } from 'react';

import { LowStockBanner } from '@/features/dashboard/components/low-stock-banner';
import { DashboardFilterBar } from '@/features/dashboard/components/dashboard-filter-bar';
import { DashboardLiveStrip } from '@/features/dashboard/components/dashboard-live-strip';

export function DashboardPageShell({
  title,
  subtitle,
  showLowStock = true,
}: {
  title: string;
  subtitle?: ReactNode;
  showLowStock?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="sticky top-12 z-30 border-b border-border/70 bg-background/95 px-3 py-2 backdrop-blur-md pointer-events-auto sm:top-14 sm:px-4 md:top-16">
        <div className="flex flex-col gap-2">
          {showLowStock ? <LowStockBanner /> : null}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-medium text-muted-foreground">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-0.5 truncate text-xs text-muted-foreground/80">
                  {subtitle}
                </p>
              ) : null}
            </div>
            <DashboardFilterBar />
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
        <DashboardLiveStrip />
      </div>
    </div>
  );
}
