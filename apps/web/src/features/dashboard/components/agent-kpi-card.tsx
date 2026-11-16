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
import { cn } from '@/lib/utils';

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

function MetricTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-muted/20 px-2.5 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-0.5 truncate text-sm font-semibold tabular-nums',
          accent && 'text-primary',
        )}
      >
        {value}
      </p>
    </div>
  );
}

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
  const progressLabel =
    progress % 1 === 0 ? `${progress}%` : `${progress.toFixed(1)}%`;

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
        <div className="grid items-stretch gap-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
          <div className="flex flex-col justify-center rounded-xl border border-border/60 bg-gradient-to-b from-primary/10 via-muted/20 to-transparent px-3 pb-2.5 pt-3">
            <SemiGaugeChart
              compact
              hideLegend
              summary={{
                target,
                achieved,
                remaining,
                achievementPercent: progress,
              }}
              centerValue={progressLabel}
              centerLabel="Progress"
            />
            <p className="mt-1 text-center text-[10px] leading-tight text-muted-foreground">
              Target{' '}
              <span className="font-medium text-foreground">
                {formatCurrency(target, { compact: true })}
              </span>
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <MetricTile label="Actions" value={formatNumber(actions)} />
              <MetricTile
                label="Payable"
                value={
                  data.monthlyTarget != null
                    ? `${formatNumber(payable)} / ${formatNumber(data.monthlyTarget)}`
                    : formatNumber(payable)
                }
              />
              <MetricTile
                label="Rank"
                value={
                  data.rank != null && data.teamSize
                    ? `${data.rank} of ${data.teamSize}`
                    : '—'
                }
              />
              <MetricTile
                label="Incentive"
                value={formatCurrency(data.incentiveBdt)}
                accent
              />
            </div>
            <div className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Next slab
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-foreground sm:text-sm">
                {data.nextSlabLabel
                  ? `${data.nextSlabLabel}${
                      data.remainingToNext != null
                        ? ` · ${formatNumber(data.remainingToNext)} left`
                        : ''
                    }`
                  : 'Top slab reached'}
              </p>
            </div>
          </div>
        </div>
      )}
    </DashboardChartFrame>
  );
}
