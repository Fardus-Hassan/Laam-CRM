'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  agentCompareChartSchema,
  type AgentCompareChart,
} from '@laam/types';

import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_COMPARE } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatNumber } from '@/lib/format';

const SAMPLE: AgentCompareChart = {
  sample: true,
  grain: 'day',
  currentFrom: '2026-10-11',
  currentTo: '2026-10-17',
  previousFrom: '2026-10-04',
  previousTo: '2026-10-10',
  currentTotal: 48,
  previousTotal: 41,
  currentAmount: 210_000,
  previousAmount: 188_000,
  changePercent: 17.1,
  trend: 'up',
  points: [
    { label: '11 Oct', from: '2026-10-11', to: '2026-10-11', currentOrders: 6, previousOrders: 5, currentAmount: 1, previousAmount: 1 },
    { label: '12 Oct', from: '2026-10-12', to: '2026-10-12', currentOrders: 8, previousOrders: 6, currentAmount: 1, previousAmount: 1 },
    { label: '13 Oct', from: '2026-10-13', to: '2026-10-13', currentOrders: 7, previousOrders: 7, currentAmount: 1, previousAmount: 1 },
    { label: '14 Oct', from: '2026-10-14', to: '2026-10-14', currentOrders: 5, previousOrders: 4, currentAmount: 1, previousAmount: 1 },
    { label: '15 Oct', from: '2026-10-15', to: '2026-10-15', currentOrders: 9, previousOrders: 8, currentAmount: 1, previousAmount: 1 },
    { label: '16 Oct', from: '2026-10-16', to: '2026-10-16', currentOrders: 7, previousOrders: 6, currentAmount: 1, previousAmount: 1 },
    { label: '17 Oct', from: '2026-10-17', to: '2026-10-17', currentOrders: 6, previousOrders: 5, currentAmount: 1, previousAmount: 1 },
  ],
};

export function AgentCompareChartWidget() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<AgentCompareChart>(EMPTY_AGENT_COMPARE);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setChart(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/agent-compare?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = agentCompareChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChart(EMPTY_AGENT_COMPARE);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const showSample = Boolean(chart.sample);
  const sign = chart.changePercent > 0 ? '+' : '';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Vs last period"
      description={
        chart.previousFrom
          ? `${chart.previousFrom} → ${chart.previousTo}`
          : 'Same number of days before this range'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {!chart.points.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No assigned orders in this range
        </p>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {formatNumber(chart.currentTotal)}
              <span className="ml-2 text-sm font-medium text-muted-foreground">
                {sign}
                {chart.changePercent}% vs last
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              Your orders · last period {formatNumber(chart.previousTotal)}
            </p>
          </div>
          <DualAxisComboChart
            data={chart.points.map((point) => ({
              label: point.label,
              bar: point.currentOrders,
              line: point.previousOrders,
            }))}
            barLabel="This range"
            lineLabel="Last period"
            barFormatter={(value) => formatNumber(value)}
            lineFormatter={(value) => formatNumber(value)}
            heightClassName="h-[180px] w-full sm:h-[200px]"
            onPointClick={(point) => {
              if (preview || showSample) return;
              const match = chart.points.find((row) => row.label === point.label);
              if (!match) return;
              router.push(
                ordersListHref({
                  from: match.from,
                  to: match.to,
                  storeIds,
                }),
              );
            }}
          />
        </div>
      )}
    </DashboardChartFrame>
  );
}
