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
  const progress = target ? Math.round((achieved / target) * 1000) / 10 : 0;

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
        <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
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
        <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)]">
          <SemiGaugeChart
            compact
            hideLegend
            summary={{
              target,
              achieved,
              remaining,
              achievementPercent: progress,
            }}
            totalLabel="Payable target"
            height={112}
          />
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:text-sm">
            <div>
              <dt className="text-muted-foreground">Actions</dt>
              <dd className="font-semibold tabular-nums">{formatNumber(actions)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Payable</dt>
              <dd className="font-semibold tabular-nums">
                {formatNumber(payable)}
                {data.monthlyTarget != null
                  ? ` / ${formatNumber(data.monthlyTarget)}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rank</dt>
              <dd className="font-semibold tabular-nums">
                {data.rank != null && data.teamSize
                  ? `${data.rank} of ${data.teamSize}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Incentive</dt>
              <dd className="font-semibold tabular-nums">
                {formatCurrency(data.incentiveBdt)}
              </dd>
            </div>
            <div className="col-span-2 border-t border-border/60 pt-2">
              <dt className="text-muted-foreground">Next slab</dt>
              <dd className="font-medium text-foreground">
                {data.nextSlabLabel
                  ? `${data.nextSlabLabel}${
                      data.remainingToNext != null
                        ? ` · ${formatNumber(data.remainingToNext)} left`
                        : ''
                    }`
                  : 'Top slab reached'}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </DashboardChartFrame>
  );
}
