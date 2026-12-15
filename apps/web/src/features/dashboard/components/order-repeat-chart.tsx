'use client';

import * as React from 'react';
import {
  orderRepeatChartSchema,
  type OrderRepeatChart,
} from '@laam/types';

import { DonutChart } from '@/components/charts/donut-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_REPEAT_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleRepeatChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatNumber } from '@/lib/format';

export function OrderRepeatChartWidget() {
  const { isoRange, timeFrom, timeTo, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderRepeatChart>(EMPTY_REPEAT_CHART);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample) {
      setLoading(false);
      setChart(sampleRepeatChart());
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
      `${crmEndpoints.dashboard}/order-repeat?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderRepeatChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_REPEAT_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey, timeFrom, timeTo]);

  const showSample = Boolean(chart.sample);
  const total = chart.newCount + chart.repeatCount;
  const repeatShare = total
    ? Math.round((chart.repeatCount / total) * 1000) / 10
    : 0;
  const newShare = total
    ? Math.round((chart.newCount / total) * 1000) / 10
    : 0;

  return (
    <DashboardChartFrame
      loading={loading}
      title="New vs repeat"
      description="By phone, before this range"
      compact
      className="h-full"
      showSample={showSample}
    >
      <DonutChart
        segments={[
          {
            id: 'new',
            label: 'New',
            value: chart.newCount,
            percent: newShare,
            color: CHART_COLORS.slate,
          },
          {
            id: 'repeat',
            label: 'Repeat',
            value: chart.repeatCount,
            percent: repeatShare,
            color: CHART_COLORS.primary,
          },
        ].filter((row) => row.value > 0)}
        centerValue={formatNumber(total)}
        centerLabel="Orders"
        height={148}
        legendPosition="responsive"
        legendVariant="value-percent"
      />
    </DashboardChartFrame>
  );
}
