'use client';

import { useRouter } from 'next/navigation';

import { Can } from '@/components/auth/can';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { InventoryStatGrid } from '@/features/dashboard/components/inventory-stat-grid';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { useInventoryOpsSummary } from '@/features/dashboard/hooks/use-inventory-ops-summary';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';

export function InventoryApprovalsCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { data, loading, showSample } = useInventoryOpsSummary();
  const href = '/dashboard/inventory/purchase-approval';
  const waiting = data.pendingApprovals > 0;

  function open() {
    if (preview || showSample) return;
    router.push(href);
  }

  return (
    <Can permission={['inventory.view', 'inventory.approve', 'inventory.purchase']}>
      <DashboardChartFrame
        loading={loading}
        title="Inventory approvals"
        description="Purchases, purchase returns, and stock adjustments waiting for approve."
        subtitle={waiting ? 'Action needed' : 'Nothing waiting'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={open}
          items={[
            {
              id: 'pending',
              label: waiting ? 'Pending items' : 'Nothing waiting',
              value: data.pendingApprovals,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open purchase approval
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}
