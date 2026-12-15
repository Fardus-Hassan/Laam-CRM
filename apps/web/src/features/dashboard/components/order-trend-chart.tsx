'use client';

import * as React from 'react';
import { orderTrendChartSchema, type OrderTrendChart } from '@laam/types';
import { PackageSearch } from 'lucide-react';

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
import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { useChartTheme } from '@/components/charts/use-chart-theme';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';
import { env } from '@/config/env';
import { EMPTY_TREND_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleOrderTrendChart } from '@/features/dashboard/data/sample-order-trend-chart';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';

export function OrderTrendChart() {
  const preview = useIsDashboardPreview();
  const { isoRange, timeFrom, timeTo, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderTrendChart>(EMPTY_TREND_CHART);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'error'>(
    env.useApi ? 'loading' : 'idle',
  );
  const [error, setError] = React.useState<string | null>(null);

  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample || preview) {
      setChart(sampleOrderTrendChart(storeIds));
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    if (timeFrom && timeTo) {
      params.set('timeFrom', timeFrom);
      params.set('timeTo', timeTo);
    }
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/order-trend?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderTrendChartSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error('Could not read order trend');
        }
        setChart(parsed.data);
        setStatus('idle');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setChart(EMPTY_TREND_CHART);
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Could not load order trend',
        );
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, storeKey, timeFrom, timeTo, preview]);

  const showSample = Boolean(chart.sample);
  const grainLabel =
    chart.grain === 'hour' ? 'by hour, each day' : chart.grain === 'week' ? 'by week' : 'by day';

  return (
    <DashboardCard
      loading={status === 'loading'}
      title="Order trend"
      compact
      subtitle={
        from && to
          ? `Created ${from} → ${to} · ${grainLabel}`
          : `Created in the selected dates · ${grainLabel}`
      }
      action={
        <WidgetFilterAction
          extra={
            showSample ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Sample
              </Badge>
            ) : null
          }
        />
      }
      className="min-w-0"
    >
      {status === 'error' ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : !chart.points.length ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <PackageSearch className="size-8 text-muted-foreground/70" />
          <p className="text-sm font-medium">No orders in this range</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatNumber(chart.total)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              orders over time · {formatCurrency(chart.amount, { compact: true })}
              {' · '}
              courier submitted {formatNumber(chart.submitted)}
            </p>
          </div>
          {chart.grain === 'hour' ? (
            <HourlyDayBars points={chart.points} />
          ) : (
          <DualAxisComboChart
            data={chart.points.map((point) => ({
              label: point.label,
              bar: point.orders,
              bar2: point.submitted,
              line: point.amount,
            }))}
            barLabel="Orders"
            bar2Label="Courier submitted"
            lineLabel="Amount"
            barFormatter={(value) => formatNumber(value)}
            lineFormatter={(value) =>
              formatCurrency(value, { compact: true })
            }
            heightClassName="h-[200px] w-full sm:h-[220px]"
          />
          )}
        </div>
      )}
    </DashboardCard>
  );
}

const HOUR_DAY_COLORS = [
  '#34d399',
  '#60a5fa',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#fb923c',
  '#818cf8',
  '#4ade80',
  '#e879f9',
  '#38bdf8',
] as const;

function HourlyDayBars({
  points,
}: {
  points: OrderTrendChart['points'];
}) {
  const theme = useChartTheme();
  const days = points[0]?.days ?? [];
  const data = points.map((point) => {
    const row: Record<string, string | number> = { label: point.label };
    for (const day of point.days ?? []) row[day.date] = day.orders;
    return row;
  });
  const plotWidth = Math.max(640, points.length * Math.max(days.length, 1) * 14);

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
        {days.map((day, index) => (
          <li key={day.date} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: HOUR_DAY_COLORS[index % HOUR_DAY_COLORS.length] }}
            />
            {day.label}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <div className="h-[220px]" style={{ minWidth: plotWidth }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={theme.grid} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: theme.tick }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                width={36}
                tick={{ fontSize: 11, fill: theme.tick }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: theme.cursor }}
                content={({ active, payload, label }) => (
                  <ChartTooltipContent
                    active={active}
                    label={label}
                    payload={(payload ?? [])
                      .map((entry) => ({
                        name: String(entry.name ?? ''),
                        value: Number(entry.value ?? 0),
                        color: String(entry.color ?? ''),
                        dataKey:
                          typeof entry.dataKey === 'function' ? undefined : entry.dataKey,
                      }))
                      .filter((entry) => entry.value > 0)
                      .sort((a, b) => b.value - a.value)}
                    valueFormatter={(value) => formatNumber(value)}
                  />
                )}
              />
              {days.map((day, index) => (
                <Bar
                  key={day.date}
                  dataKey={day.date}
                  name={day.label}
                  fill={HOUR_DAY_COLORS[index % HOUR_DAY_COLORS.length]}
                  maxBarSize={14}
                  radius={[3, 3, 0, 0]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
