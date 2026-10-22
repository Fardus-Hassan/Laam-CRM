'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderAgingChartSchema,
  type OrderAgingChart,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGING_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleUnbookedAging } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { formatNumber } from '@/lib/format';

const BUCKET_HOURS: Record<string, string> = {
  d1: '24',
  d2: '48',
  d3: '72',
};

export function OrderUnbookedAging() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderAgingChart>(EMPTY_AGING_CHART);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleUnbookedAging());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-unbooked?${params.toString()}`,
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
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function open(hours?: string) {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        param: 'courier',
        value: 'unbooked',
        extra: hours ? { staleHours: hours } : undefined,
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Unbooked aging"
      description="Open, still no courier"
      compact
      className="h-full"
      showSample={showSample}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {formatNumber(chart.open)} unbooked · {formatNumber(chart.stuck)} idle
          2+ days
        </p>
        <SimpleBarChart
          data={chart.buckets.map((bucket) => ({
            label: bucket.label,
            value: bucket.count,
          }))}
          size="sm"
          color={CHART_COLORS.slate}
          valueFormatter={(value) => formatNumber(value)}
          onBarClick={(point) => {
            const bucket = chart.buckets.find((row) => row.label === point.label);
            open(bucket ? BUCKET_HOURS[bucket.slug] : undefined);
          }}
        />
      </div>
    </DashboardChartFrame>
  );
}
