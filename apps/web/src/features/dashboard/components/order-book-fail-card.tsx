'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderBookFailChartSchema,
  type OrderBookFailChart,
} from '@laam/types';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_BOOK_FAIL_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleBookFailChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';

export function OrderBookFailCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderBookFailChart>(
    EMPTY_BOOK_FAIL_CHART,
  );
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(sampleBookFailChart());
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-book-fail?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderBookFailChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_BOOK_FAIL_CHART);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);

  function open(courier?: string) {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({
        extra: {
          courierSubmitFailed: 'true',
          ...(courier ? { courier } : {}),
        },
        from,
        to,
        storeIds,
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Book fail"
      description="Courier submit failed — retry"
      compact
      className="h-full"
      showSample={showSample}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {formatNumber(chart.count)} still unbooked ·{' '}
          {formatCurrency(chart.amount, { compact: true })}
        </p>
        {chart.rows.length ? (
          <SimpleBarChart
            data={chart.rows.map((row) => ({
              label: row.label,
              value: row.count,
            }))}
            size="sm"
            color={CHART_COLORS.red}
            valueFormatter={(value) => formatNumber(value)}
            onBarClick={(point) => {
              const row = chart.rows.find((item) => item.label === point.label);
              open(row?.slug);
            }}
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No book failures
          </p>
        )}
        {chart.latestError ? (
          <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
            {chart.latestError}
          </p>
        ) : null}
      </div>
    </DashboardChartFrame>
  );
}
