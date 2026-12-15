'use client';

import * as React from 'react';
import {
  orderAgingChartSchema,
  type OrderAgingChart,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGING_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleOrderAgingChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { formatNumber } from '@/lib/format';

export function OrderAgingChart() {
  const { isoRange, timeFrom, timeTo, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderAgingChart>(EMPTY_AGING_CHART);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample) {
      setLoading(false);
      setChart(sampleOrderAgingChart());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    if (timeFrom && timeTo) {
      params.set('timeFrom', timeFrom);
      params.set('timeTo', timeTo);
    }
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-aging?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderAgingChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_AGING_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey, timeFrom, timeTo]);

  const showSample = Boolean(chart.sample);

  return (
    <DashboardChartFrame
      loading={loading}
      title="Stuck in pipeline"
      description="No update on the order"
      compact
      className="h-full"
      showSample={showSample}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {formatNumber(chart.stuck)} idle 2+ days · {formatNumber(chart.open)}{' '}
          still open
        </p>
        <SimpleBarChart
          data={chart.buckets.map((bucket) => ({
            label: bucket.label,
            value: bucket.count,
          }))}
          size="sm"
          color={CHART_COLORS.primary}
          valueFormatter={(value) => formatNumber(value)}
        />
      </div>
    </DashboardChartFrame>
  );
}
