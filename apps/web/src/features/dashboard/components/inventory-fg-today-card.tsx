'use client';

import { useRouter } from 'next/navigation';

import { Can } from '@/components/auth/can';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { InventoryStatGrid } from '@/features/dashboard/components/inventory-stat-grid';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { useInventoryOpsSummary } from '@/features/dashboard/hooks/use-inventory-ops-summary';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { formatDate } from '@/lib/format';

export function InventoryFgTodayCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { data, loading, showSample } = useInventoryOpsSummary();
  const href = '/dashboard/inventory/fg-store';

  function open() {
    if (preview || showSample) return;
    router.push(href);
  }

  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="FG today"
        description="Units cut for courier and restocked from Returned today (MAIN warehouse)."
        subtitle={formatDate(data.date)}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={open}
          items={[
            { id: 'courier-out', label: 'Courier out', value: data.courierOutToday },
            { id: 'return-in', label: 'Return in', value: data.returnInToday },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open FG Store
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}
