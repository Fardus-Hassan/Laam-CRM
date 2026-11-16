'use client';

import * as React from 'react';
import {
  agentKpiSnapshotSchema,
  type AgentKpiSnapshot,
} from '@laam/types';

import { SemiGaugeChart } from '@/components/charts/semi-gauge-chart';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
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
  actionValue: 172,
  payableValue: 158,
  rank: 3,
  teamSize: 12,
  monthlyTarget: 180,
  incentiveBdt: 8_500,
  nextSlabLabel: '180 confirms',
  nextSlabTarget: 180,
  remainingToNext: 22,
  nextPayoutDate: '2026-11-05',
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
  const payable = data.payableValue ?? data.actualValue;
  const actions = data.actionValue ?? payable;
  const target = data.monthlyTarget ?? data.nextSlabTarget ?? 0;
  const achieved = payable;
  const remaining = Math.max(0, target - achieved);

  return (
    <DashboardChartFrame
      loading={loading}
      title="My KPI"
      subtitle={data.planName ?? 'No incentive plan assigned'}
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.hasPlan ? (
        <div className="space-y-2 px-2 py-8 text-center text-sm text-muted-foreground">
          <p>
            No personal KPI assignment. Assign this user on an Incentive structure,
            or open Incentive hub for team performance.
          </p>
          <p>
            <PreviewSafeLink
              href="/dashboard/incentive"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Open Incentive hub
            </PreviewSafeLink>
          </p>
        </div>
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
            totalLabel="Payable target"
            achievedLabel="Payable"
            remainingLabel="To next slab"
            usedLabel="Progress"
            height={140}
          />
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Actions </span>
              <span className="font-semibold tabular-nums">{formatNumber(actions)}</span>
              <span className="text-muted-foreground"> · work credited now</span>
            </p>
            <p>
              <span className="text-muted-foreground">Payable </span>
              <span className="font-semibold tabular-nums">
                {formatNumber(payable)}
              </span>
              {data.monthlyTarget != null ? (
                <span className="text-muted-foreground">
                  {' '}
                  / {formatNumber(data.monthlyTarget)} slab
                </span>
              ) : null}
            </p>
            {data.rank != null && data.teamSize != null && data.teamSize > 0 ? (
              <p className="text-muted-foreground">
                Rank {data.rank} of {data.teamSize} on this plan (by payable)
              </p>
            ) : null}
            <p>
              <span className="text-muted-foreground">Incentive </span>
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
