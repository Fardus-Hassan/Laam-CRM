'use client';

import { useRouter } from 'next/navigation';

import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { Can } from '@/components/auth/can';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useLowStockAlert } from '@/features/dashboard/hooks/use-low-stock-alert';
import { formatNumber } from '@/lib/format';

export function LowStockCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { count, items, showSample, loading } = useLowStockAlert();

  function openList() {
    if (preview || showSample) return;
    router.push('/dashboard/inventory/products?filter=low_stock');
  }

  function openProduct(name: string) {
    if (preview || showSample) return;
    const row = items.find((item) => item.name === name);
    if (row) router.push(`/dashboard/inventory/products/${row.id}`);
  }

  return (
    <Can permission="inventory.view">
      <DashboardChartFrame
        loading={loading}
        title="Low stock"
        description={`${formatNumber(count)} SKU at or below reorder`}
        compact
        className="h-full"
        showSample={showSample}
      >
        {!items.length ? (
          <button
            type="button"
            onClick={openList}
            className="w-full py-8 text-center text-sm text-muted-foreground"
          >
            No low-stock SKUs
          </button>
        ) : (
          <SimpleBarChart
            data={items.map((row) => ({
              label: row.name.length > 14 ? `${row.name.slice(0, 12)}…` : row.name,
              value: row.stock,
            }))}
            size="sm"
            color={CHART_COLORS.accent}
            valueFormatter={(value) => formatNumber(value)}
            onBarClick={(point) => {
              const row = items.find(
                (item) =>
                  item.name === point.label ||
                  `${item.name.slice(0, 12)}…` === point.label,
              );
              if (row) openProduct(row.name);
              else openList();
            }}
          />
        )}
      </DashboardChartFrame>
    </Can>
  );
}
