'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderUnassignedChartSchema,
  UNASSIGNED_EMPLOYEE_FILTER,
  type OrderUnassignedChart,
} from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_UNASSIGNED_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleUnassignedChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';

export function OrderUnassignedCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, timeFrom, timeTo, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderUnassignedChart>(
    EMPTY_UNASSIGNED_CHART,
  );
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample) {
      setLoading(false);
      setChart(sampleUnassignedChart());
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
      `${crmEndpoints.dashboard}/order-unassigned?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderUnassignedChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_UNASSIGNED_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey, timeFrom, timeTo]);

  const showSample = Boolean(chart.sample);

  function open() {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        param: 'employee',
        value: UNASSIGNED_EMPLOYEE_FILTER,
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Unassigned"
      description="No agent on the order"
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        onMetricClick={open}
        metrics={[
          { id: 'count', label: 'Orders', value: chart.count },
          {
            id: 'amount',
            label: 'Amount',
            value: formatCurrency(chart.amount, { compact: true }),
          },
          {
            id: 'share',
            label: 'Share of period',
            value: `${chart.sharePercent}%`,
          },
        ]}
      />
    </DashboardChartFrame>
  );
}
