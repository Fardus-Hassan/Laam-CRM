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
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ChartTooltipContent } from '@/components/charts/chart-tooltip';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { useChartTheme } from '@/components/charts/use-chart-theme';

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

  function open(courier: string, outcome: 'success' | 'returned' | 'cancelled') {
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

  const theme = useChartTheme();
  const bars = chart.rows.map((row) => ({
    slug: row.slug,
    label: row.label,
    Success: row.successPercent,
    Return: row.returnPercent,
    Cancel: row.cancelPercent,
  }));

  return (
    <DashboardChartFrame
      loading={loading}
      title="Courier success"
      description="Delivered, returned, and cancelled after book"
      compact
      className="h-full"
      showSample={showSample}
    >
      {!chart.rows.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No booked parcels
        </p>
      ) : (
        <div className="space-y-2">
          <div className="h-[150px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bars} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: theme.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={36}
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: theme.tick }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${value}%`}
                />
                <Tooltip
                  cursor={{ fill: theme.cursor }}
                  content={
                    <ChartTooltipContent
                      valueFormatter={(value) => `${value}%`}
                    />
                  }
                />
                <Bar
                  dataKey="Success"
                  fill={CHART_COLORS.primary}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const slug = (entry as { payload?: { slug?: string } }).payload?.slug;
                    if (slug) open(slug, 'success');
                  }}
                />
                <Bar
                  dataKey="Return"
                  fill={CHART_COLORS.accent}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const slug = (entry as { payload?: { slug?: string } }).payload?.slug;
                    if (slug) open(slug, 'returned');
                  }}
                />
                <Bar
                  dataKey="Cancel"
                  fill={CHART_COLORS.red}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const slug = (entry as { payload?: { slug?: string } }).payload?.slug;
                    if (slug) open(slug, 'cancelled');
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <li className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: CHART_COLORS.primary }} />
              Success
            </li>
            <li className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: CHART_COLORS.accent }} />
              Return
            </li>
            <li className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: CHART_COLORS.red }} />
              Cancel
            </li>
          </ul>
        </div>
      )}
    </DashboardChartFrame>
  );
}
