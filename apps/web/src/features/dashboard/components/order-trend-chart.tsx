'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { orderTrendChartSchema, type OrderTrendChart } from '@laam/types';
import { PackageSearch } from 'lucide-react';

import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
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

function dayHref(
  from: string,
  to: string,
  storeIds: string[],
) {
  const params = new URLSearchParams();
  params.set('dateRange', 'custom');
  params.set('dateFrom', from);
  params.set('dateTo', to);
  if (storeIds.length) params.set('websiteStoreIds', storeIds.join(','));
  return `/dashboard/orders?${params.toString()}`;
}

export function OrderTrendChart() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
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
    if (!env.useApi || preview) {
      setChart(sampleOrderTrendChart(storeIds));
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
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
  }, [from, to, storeKey, preview]);

  const showSample = Boolean(chart.sample);
  const grainLabel = chart.grain === 'week' ? 'by week' : 'by day';

  function openPoint(fromDay: string, toDay: string) {
    if (preview || showSample) return;
    router.push(dayHref(fromDay, toDay, storeIds));
  }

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
            onPointClick={(point) => {
              const match = chart.points.find((row) => row.label === point.label);
              if (match) openPoint(match.from, match.to);
            }}
          />
        </div>
      )}
    </DashboardCard>
  );
}
