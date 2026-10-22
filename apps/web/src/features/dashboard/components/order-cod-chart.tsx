'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { orderCodChartSchema, type OrderCodChart } from '@laam/types';
import { SemiGaugeChart } from '@/components/charts/semi-gauge-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_COD_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleCodChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatNumber } from '@/lib/format';

export function OrderCodChartWidget() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderCodChart>(EMPTY_COD_CHART);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleCodChart());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-cod?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderCodChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_COD_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function open() {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        param: 'paymentStatus',
        value: 'cod',
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="COD still out"
      description="Not marked paid yet"
      compact
      className="h-full"
      showSample={showSample}
    >
      <SemiGaugeChart
        summary={{
          target: Math.max(chart.periodAmount, chart.amount, 1),
          achieved: chart.amount,
          remaining: Math.max(0, chart.periodAmount - chart.amount),
          achievementPercent: chart.sharePercent,
        }}
        height={140}
        totalLabel={`${formatNumber(chart.count)} COD orders`}
        achievedLabel="Still out"
        remainingLabel="Rest of period"
        usedLabel="Share"
        onClick={open}
      />
    </DashboardChartFrame>
  );
}
