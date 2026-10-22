'use client';

import * as React from 'react';
import {
  agentKpiSnapshotSchema,
  type AgentKpiSnapshot,
} from '@laam/types';

import { SemiGaugeChart } from '@/components/charts/semi-gauge-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_KPI } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';

const SAMPLE: AgentKpiSnapshot = {
  sample: true,
  hasPlan: true,
  yearMonth: '2026-10',
  planName: 'Telesales confirmation',
  metricType: 'order_count',
  actualValue: 158,
  monthlyTarget: 180,
  incentiveBdt: 8_500,
  nextSlabLabel: '180 confirms',
  nextSlabTarget: 180,
  remainingToNext: 22,
  nextPayoutDate: '2026-11-05',
};

const METRIC_LABEL: Record<string, string> = {
  order_count: 'Orders',
  cross_sell_count: 'Cross-sell',
  return_ratio: 'Return %',
  recovery_count: 'Recoveries',
  survey_count: 'Surveys',
  channel_activity: 'Channel activity',
  manual: 'Manual KPI',
};

export function AgentKpiCard() {
  const [data, setData] = React.useState<AgentKpiSnapshot>(EMPTY_AGENT_KPI);

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!env.useApi) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    apiRequest<unknown>(`${crmEndpoints.dashboard}/agent-kpi`, {
      signal: controller.signal,
    })
      .then((payload) => {
        const parsed = agentKpiSnapshotSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_AGENT_KPI);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const showSample = Boolean(data.sample);
  const target = data.monthlyTarget ?? data.nextSlabTarget ?? 0;
  const achieved = data.actualValue;
  const remaining = Math.max(0, target - achieved);

  return (
    <DashboardChartFrame
      loading={loading}
      title="My KPI"
      description={data.planName ?? 'No incentive plan assigned'}
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.hasPlan ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No incentive plan on your user. Ask admin to assign one.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] lg:items-center">
          <SemiGaugeChart
            summary={{
              target,
              achieved,
              remaining,
              achievementPercent: target
                ? Math.round((achieved / target) * 1000) / 10
                : 0,
            }}
            totalLabel="Monthly target"
            achievedLabel={METRIC_LABEL[data.metricType ?? ''] ?? 'Actual'}
            remainingLabel="To next slab"
            usedLabel="Progress"
            height={140}
          />
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">This month </span>
              <span className="font-semibold tabular-nums">
                {formatNumber(data.actualValue)}
              </span>
              {data.monthlyTarget != null ? (
                <span className="text-muted-foreground">
                  {' '}
                  / {formatNumber(data.monthlyTarget)}
                </span>
              ) : null}
            </p>
            <p>
              <span className="text-muted-foreground">Qualifying pay </span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(data.incentiveBdt)}
              </span>
            </p>
            {data.nextSlabLabel ? (
              <p className="text-muted-foreground">
                Next slab {data.nextSlabLabel}
                {data.remainingToNext != null
                  ? ` · ${formatNumber(data.remainingToNext)} remaining`
                  : ''}
              </p>
            ) : (
              <p className="text-muted-foreground">Top slab reached for this plan</p>
            )}
            {data.nextPayoutDate ? (
              <p className="text-xs text-muted-foreground">
                Next payout date {data.nextPayoutDate}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </DashboardChartFrame>
  );
}
