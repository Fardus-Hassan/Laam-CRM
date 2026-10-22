'use client';

import type { ReactNode } from 'react';

import { LowStockBanner } from '@/features/dashboard/components/low-stock-banner';
import { DashboardLiveStrip } from '@/features/dashboard/components/dashboard-live-strip';

export function DashboardPageShell({
  showLowStock = true,
}: {
  title: string;
  subtitle?: ReactNode;
  showLowStock?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
        {showLowStock ? <LowStockBanner /> : null}
        <DashboardLiveStrip />
      </div>
    </div>
  );
}
