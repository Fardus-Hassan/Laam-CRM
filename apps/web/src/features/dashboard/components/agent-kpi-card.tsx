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
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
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
  nextSlabLabel: 'Pro',
  nextSlabTarget: 180,
  remainingToNext: 22,
  nextPayoutDate: '2026-11-05',
  slabs: [
    {
      id: 's1',
      label: 'Starter',
      monthlyTarget: 100,
      incentiveBdt: 2_000,
      reached: true,
      isCurrent: true,
      isNext: false,
    },
    {
      id: 's2',
      label: 'Pro',
      monthlyTarget: 180,
      incentiveBdt: 8_500,
      reached: false,
      isCurrent: false,
      isNext: true,
    },
    {
      id: 's3',
      label: 'Elite',
      monthlyTarget: 250,
      incentiveBdt: 15_000,
      reached: false,
      isCurrent: false,
      isNext: false,
    },
  ],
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
  const preview = useIsDashboardPreview();
  const [data, setData] = React.useState<AgentKpiSnapshot>(EMPTY_AGENT_KPI);

  const [loading, setLoading] = React.useState(!env.dashboardSample && !preview);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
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
  }, [preview]);

  const showSample = Boolean(data.sample);
  const payable = data.payableValue ?? data.actualValue;
  const actions = data.actionValue ?? payable;
  const target = data.monthlyTarget ?? data.nextSlabTarget ?? 0;
  const achieved = payable;
  const remaining = Math.max(0, target - achieved);
  const progress = target ? Math.round((achieved / target) * 1000) / 10 : 0;
  const progressLabel =
    progress % 1 === 0 ? `${progress}%` : `${progress.toFixed(1)}%`;
  const slabs = data.slabs ?? [];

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
        <div className="space-y-3">
          <div className="grid items-stretch gap-3 sm:grid-cols-[minmax(0,15.5rem)_minmax(0,1fr)]">
            <div className="flex flex-col justify-center rounded-xl border border-border/60 bg-gradient-to-b from-primary/15 via-muted/25 to-transparent px-4 pb-3 pt-4">
              <SemiGaugeChart
                compact
                prominent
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
              <p className="mt-2 text-center text-xs leading-tight text-muted-foreground">
                Target{' '}
                <span className="font-semibold tabular-nums text-foreground">
                  {formatNumber(target)}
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
                  label="Team rank"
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
            </div>
          </div>

          {slabs.length ? (
            <div className="space-y-1.5">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                All slabs · hit the next milestone
              </p>
              <ol className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {slabs.map((slab) => (
                  <li
                    key={slab.id}
                    className={cn(
                      'rounded-lg border px-2.5 py-2',
                      slab.isCurrent &&
                        'border-[color:var(--brand-primary)] bg-[color:color-mix(in_oklab,var(--brand-primary)_12%,transparent)]',
                      slab.isNext &&
                        !slab.isCurrent &&
                        'border-dashed border-primary/60 bg-primary/5',
                      !slab.isCurrent &&
                        !slab.isNext &&
                        slab.reached &&
                        'border-border/50 bg-muted/30',
                      !slab.isCurrent &&
                        !slab.isNext &&
                        !slab.reached &&
                        'border-border/40 bg-transparent opacity-80',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-semibold">{slab.label}</p>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide',
                          slab.isCurrent && 'bg-primary/20 text-primary',
                          slab.isNext && !slab.isCurrent && 'bg-primary/10 text-primary',
                          slab.reached &&
                            !slab.isCurrent &&
                            !slab.isNext &&
                            'bg-muted text-muted-foreground',
                          !slab.reached &&
                            !slab.isNext &&
                            'bg-muted/40 text-muted-foreground',
                        )}
                      >
                        {slab.isCurrent
                          ? 'Now'
                          : slab.isNext
                            ? 'Next'
                            : slab.reached
                              ? 'Done'
                              : 'Locked'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Target {formatNumber(slab.monthlyTarget)}
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-foreground">
                      {formatCurrency(slab.incentiveBdt)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          ) : data.nextSlabLabel ? (
            <div className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-2.5 py-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Next slab
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-foreground sm:text-sm">
                {data.nextSlabLabel}
                {data.remainingToNext != null
                  ? ` · ${formatNumber(data.remainingToNext)} left`
                  : ''}
              </p>
            </div>
          ) : null}
        </div>
      )}
    </DashboardChartFrame>
  );
}
