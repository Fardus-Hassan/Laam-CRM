'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  todayOutcomeChartSchema,
  type TodayOutcomeChart,
} from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_TODAY_OUTCOME } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

const SAMPLE: TodayOutcomeChart = {
  sample: true,
  today: '2026-10-17',
  confirmed: 9,
  cancelled: 2,
  hold: 3,
};

export function TodayOutcomeCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<TodayOutcomeChart>(EMPTY_TODAY_OUTCOME);
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams();
    if (storeKey) params.set('websiteStoreIds', storeKey);
    const q = params.toString();
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/today-outcome${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = todayOutcomeChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_TODAY_OUTCOME);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);

  function open(metric: { id: string }) {
    if (preview || showSample || !data.today) return;
    router.push(
      ordersListHref({
        param: 'orderStatus',
        value:
          metric.id === 'confirmed'
            ? 'confirmed'
            : metric.id === 'cancelled'
              ? 'cancelled'
              : 'hold',
        from: data.today,
        to: data.today,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Today outcome"
      description="Confirmed · cancelled · hold"
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        onMetricClick={open}
        metrics={[
          { id: 'confirmed', label: 'Confirmed', value: data.confirmed },
          { id: 'cancelled', label: 'Cancelled', value: data.cancelled },
          { id: 'hold', label: 'On hold', value: data.hold },
        ]}
      />
    </DashboardChartFrame>
  );
}
