'use client';

import { useRouter } from 'next/navigation';

import { Can } from '@/components/auth/can';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { InventoryStatGrid } from '@/features/dashboard/components/inventory-stat-grid';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { useInventoryOpsSummary } from '@/features/dashboard/hooks/use-inventory-ops-summary';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';

export function InventoryPendingReturnedCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { data, loading, showSample } = useInventoryOpsSummary();
  const href = '/dashboard/orders?status=pending_return';
  const waiting = data.pendingReturnedOrders > 0;

  function open() {
    if (preview || showSample) return;
    router.push(href);
  }

  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Pending returned"
        description="Scan these into Returned at day end — that restocks FG."
        subtitle={waiting ? 'Waiting for return scan' : 'Queue clear'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={open}
          items={[
            {
              id: 'queue',
              label: waiting ? 'Orders in queue' : 'Queue clear',
              value: data.pendingReturnedOrders,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open pending returned
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}
