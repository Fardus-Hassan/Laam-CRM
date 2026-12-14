'use client';

import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { Can } from '@/components/auth/can';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { useLowStockAlert } from '@/features/dashboard/hooks/use-low-stock-alert';
import { formatNumber } from '@/lib/format';

export function LowStockCard() {
  const { count, items, showSample, loading } = useLowStockAlert();
  const href = '/dashboard/inventory/products?filter=low_stock';

  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Low stock"
        description="SKUs at or below reorder level in FG / catalog."
        subtitle={`${formatNumber(count)} SKU at or below reorder`}
        compact
        className="h-full"
        showSample={showSample}
      >
        {!items.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No low-stock SKUs
          </p>
        ) : (
          <SimpleBarChart
            data={items.map((row) => ({
              label: row.name.length > 14 ? `${row.name.slice(0, 12)}…` : row.name,
              value: row.stock,
            }))}
            size="sm"
            color={CHART_COLORS.accent}
            valueFormatter={(value) => formatNumber(value)}
          />
        )}
        <PreviewSafeLink
          href={href}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          Open low stock products
        </PreviewSafeLink>
      </DashboardChartFrame>
    </Can>
  );
}
