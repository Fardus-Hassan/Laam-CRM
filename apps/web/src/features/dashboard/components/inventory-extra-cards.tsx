'use client';

import { useRouter } from 'next/navigation';

import { Can } from '@/components/auth/can';
import { MultiLineChart } from '@/components/charts/multi-line-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { InventoryStatGrid } from '@/features/dashboard/components/inventory-stat-grid';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { useInventoryOpsSummary } from '@/features/dashboard/hooks/use-inventory-ops-summary';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { formatCurrency, formatDate } from '@/lib/format';

function useNav() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const summary = useInventoryOpsSummary();
  function open(href: string) {
    if (preview || summary.showSample) return;
    router.push(href);
  }
  return { ...summary, preview, open };
}

export function InventoryFgOnhandCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/fg-store';
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="FG on hand"
        description="Finished goods quantity and stock value in MAIN warehouse."
        subtitle={formatDate(data.date)}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            { id: 'qty', label: 'Units', value: data.fgOnHandQty },
            {
              id: 'value',
              label: 'Value at cost',
              value: formatCurrency(data.fgOnHandValue),
            },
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

export function InventoryRmCriticalCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/store';
  const waiting = data.rmPmCriticalCount > 0;
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="RM/PM critical"
        description="Raw material and packaging SKUs at or below reorder."
        subtitle={waiting ? 'Needs purchase / production plan' : 'Healthy'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            {
              id: 'critical',
              label: waiting ? 'Critical SKUs' : 'No critical SKUs',
              value: data.rmPmCriticalCount,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open RM/PM Store
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryExpiringLotsCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/lots';
  const waiting = data.expiringLotsCount > 0;
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Expiring lots"
        description="Active lots that expire within the next 30 days."
        subtitle={waiting ? 'Review FEFO / clearance' : 'No near expiry'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            {
              id: 'expiring',
              label: waiting ? 'Lots ≤ 30 days' : 'No near-expiry lots',
              value: data.expiringLotsCount,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open lots
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryFlowTrendCard() {
  const { data, loading, showSample } = useNav();
  const points = data.flowTrend.map((row) => ({
    label: formatDate(row.date),
    courierOut: row.courierOut,
    returnIn: row.returnIn,
    productionIn: row.productionIn,
  }));
  const hasMovement = points.some(
    (row) => row.courierOut > 0 || row.returnIn > 0 || row.productionIn > 0,
  );
  const series = [
    {
      id: 'courierOut',
      label: 'Courier out',
      data: points.map((row) => ({ label: row.label, value: row.courierOut })),
    },
    {
      id: 'returnIn',
      label: 'Return in',
      data: points.map((row) => ({ label: row.label, value: row.returnIn })),
    },
    {
      id: 'productionIn',
      label: 'Production in',
      data: points.map((row) => ({ label: row.label, value: row.productionIn })),
    },
  ];

  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="FG flow trend"
        description="Daily courier out vs return in (and production) for the last 14 days."
        subtitle="Last 14 days"
        compact
        className="h-full"
        showSample={showSample}
      >
        {!points.length || !hasMovement ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No movement yet</p>
        ) : (
          <MultiLineChart series={series} />
        )}
        <PreviewSafeLink
          href="/dashboard/inventory/fg-store"
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open FG Store
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryProductionTodayCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/mixer';
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Production in"
        description="Finished goods posted into FG from production today."
        subtitle={formatDate(data.date)}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            {
              id: 'production',
              label: 'Units today',
              value: data.productionInToday,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open production
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryPurchasePipelineCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/purchase';
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Purchase pipeline"
        description="Open purchase work and this month’s received spend."
        subtitle={`Spend ${formatCurrency(data.purchaseSpendThisMonth)}`}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            { id: 'purchases', label: 'Purchases', value: data.pendingPurchases },
            { id: 'returns', label: 'Returns', value: data.pendingPurchaseReturns },
            { id: 'adjust', label: 'Adjust', value: data.pendingAdjustments },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open purchases
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryReconciliationCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/reconciliation';
  const ok = data.reconciliationBalanced;
  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Stock vs GL"
        description="Inventory valuation at cost versus posted inventory GL."
        subtitle={ok ? 'Balanced' : 'Out of balance'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            {
              id: 'diff',
              label: 'Difference',
              value: formatCurrency(data.reconciliationDifference),
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open reconciliation
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}

export function InventoryOverdueApprovalsCard() {
  const { data, loading, showSample, open } = useNav();
  const href = '/dashboard/inventory/purchase-approval';
  const waiting = data.overdueApprovals > 0;
  return (
    <Can permission={['inventory.view', 'inventory.approve', 'inventory.purchase']}>
      <DashboardChartFrame
        loading={loading}
        title="Overdue approvals"
        description="Purchases, returns, or adjustments waiting more than 2 days."
        subtitle={waiting ? 'Follow up today' : 'None overdue'}
        compact
        className="h-full"
        showSample={showSample}
      >
        <InventoryStatGrid
          onClick={() => open(href)}
          items={[
            {
              id: 'overdue',
              label: waiting ? 'Older than 2 days' : 'None overdue',
              value: data.overdueApprovals,
            },
            {
              id: 'pending',
              label: 'Total waiting',
              value: data.pendingApprovals,
            },
          ]}
        />
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open approvals
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}
