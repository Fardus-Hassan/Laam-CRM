'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderCourierOutcomeSchema,
  type OrderCourierOutcome,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_COURIER_OUTCOME } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleCourierOutcome } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';

export function OrderCourierOutcomeCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderCourierOutcome>(
    EMPTY_COURIER_OUTCOME,
  );
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleCourierOutcome());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-courier-outcome?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderCourierOutcomeSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_COURIER_OUTCOME);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function open(courier: string, outcome: 'success' | 'returned') {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        param: 'courier',
        value: courier,
        extra: { outcome },
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Courier success"
      description="Delivered vs returned after book"
      compact
      className="h-full"
      showSample={showSample}
    >
      {!chart.rows.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No booked parcels
        </p>
      ) : (
        <SimpleBarChart
          data={chart.rows.map((row) => ({
            label: row.label,
            value: row.successPercent,
          }))}
          size="sm"
          color={CHART_COLORS.primary}
          valueFormatter={(value) => `${value}%`}
          onBarClick={(point) => {
            const row = chart.rows.find((item) => item.label === point.label);
            if (row) open(row.slug, 'success');
          }}
        />
      )}
    </DashboardChartFrame>
  );
}
