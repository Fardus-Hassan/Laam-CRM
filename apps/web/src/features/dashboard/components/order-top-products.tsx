'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderTopProductsSchema,
  type OrderTopProducts,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_TOP_PRODUCTS } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleTopProducts } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { formatNumber } from '@/lib/format';

export function OrderTopProductsCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderTopProducts>(EMPTY_TOP_PRODUCTS);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleTopProducts());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-products?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderTopProductsSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_TOP_PRODUCTS);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function open(row: OrderTopProducts['rows'][number]) {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        extra: row.productId
          ? { productId: row.productId }
          : { product: row.name },
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Top products"
      description="Units sold in this period"
      compact
      className="h-full"
      showSample={showSample}
    >
      {!chart.rows.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No products</p>
      ) : (
        <SimpleBarChart
          data={chart.rows.slice(0, 5).map((row) => ({
            label: row.name.length > 14 ? `${row.name.slice(0, 12)}…` : row.name,
            value: row.quantity,
          }))}
          size="md"
          color={CHART_COLORS.primary}
          valueFormatter={(value) => formatNumber(value)}
          onBarClick={(point) => {
            const row = chart.rows.find(
              (item) =>
                item.name === point.label ||
                `${item.name.slice(0, 12)}…` === point.label,
            );
            if (row) open(row);
          }}
        />
      )}
    </DashboardChartFrame>
  );
}
