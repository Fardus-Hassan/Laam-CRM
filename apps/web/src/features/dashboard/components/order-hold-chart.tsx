'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { orderHoldChartSchema, type OrderHoldChart } from '@laam/types';

import { DonutChart } from '@/components/charts/donut-chart';
import { dashboardStatusColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_HOLD_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleOrderHoldChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';

export function OrderHoldChartWidget() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderHoldChart>(EMPTY_HOLD_CHART);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleOrderHoldChart());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-hold?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderHoldChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_HOLD_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function openStatus(slug: string) {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({ param: 'orderStatus', value: slug, from, to, storeIds }),
    );
  }

  const segments = chart.rows.map((row, index) => ({
    id: row.slug,
    label: row.label,
    value: row.count,
    percent: chart.total
      ? Math.round((row.count / chart.total) * 1000) / 10
      : 0,
    color: dashboardStatusColor(row.slug, index),
  }));

  return (
    <DashboardChartFrame
      loading={loading}
      title="On hold"
      description={`${formatNumber(chart.due)} due · ${formatCurrency(chart.amount, { compact: true })}`}
      compact
      className="h-full"
      showSample={showSample}
    >
      {!chart.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No holds</p>
      ) : (
        <DonutChart
          segments={segments}
          centerValue={formatNumber(chart.total)}
          centerLabel="On hold"
          height={148}
          legendPosition="responsive"
          legendVariant="value-percent"
          onSegmentClick={(segment) => openStatus(segment.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
