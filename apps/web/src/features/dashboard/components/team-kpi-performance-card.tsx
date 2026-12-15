'use client';

import * as React from 'react';
import {
  teamKpiPerformanceSchema,
  type TeamKpiPerformance,
} from '@laam/types';

import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_TEAM_KPI_PERFORMANCE } from '@/features/dashboard/data/empty-dashboard-charts';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const METRIC_LABELS: Record<string, string> = {
  order_count: 'Order confirm',
  cross_sell_count: 'CS / US',
  return_ratio: 'Return ratio',
  recovery_count: 'Recovery',
  survey_count: 'Survey',
  channel_activity: 'Channel',
  manual: 'Manual',
};

const SAMPLE: TeamKpiPerformance = {
  sample: true,
  teamName: 'CS / US',
  selectedTeamId: 'team-cs',
  canPickTeam: true,
  selectableTeams: [
    { id: 'team-cs', name: 'CS / US' },
    { id: 'team-confirm', name: 'Confirmation' },
    { id: 'team-recovery', name: 'Recovery' },
  ],
  yearMonth: '2026-11',
  planName: 'Cross-sell / upsell',
  metricType: 'cross_sell_count',
  agentCount: 8,
  totalActions: 142,
  totalPayable: 128,
  totalIncentiveBdt: 24_500,
  points: [
    { date: '2026-11-01', label: '11-01', actions: 12 },
    { date: '2026-11-02', label: '11-02', actions: 9 },
    { date: '2026-11-03', label: '11-03', actions: 15 },
    { date: '2026-11-04', label: '11-04', actions: 11 },
    { date: '2026-11-05', label: '11-05', actions: 18 },
    { date: '2026-11-06', label: '11-06', actions: 14 },
    { date: '2026-11-07', label: '11-07', actions: 8 },
    { date: '2026-11-08', label: '11-08', actions: 16 },
    { date: '2026-11-09', label: '11-09', actions: 13 },
    { date: '2026-11-10', label: '11-10', actions: 26 },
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
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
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

export function TeamKpiPerformanceCard() {
  const preview = useIsDashboardPreview();
  const [data, setData] = React.useState<TeamKpiPerformance>(
    EMPTY_TEAM_KPI_PERFORMANCE,
  );
  const [teamId, setTeamId] = React.useState<string>('');
  const [loading, setLoading] = React.useState(!env.dashboardSample && !preview);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const qs = new URLSearchParams();
    if (teamId) qs.set('teamId', teamId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/team-kpi-performance${suffix}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = teamKpiPerformanceSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_TEAM_KPI_PERFORMANCE);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [teamId, preview]);

  const showSample = Boolean(data.sample);
  const teams = data.selectableTeams ?? [];
  const showTeamPicker = Boolean(data.canPickTeam) && teams.length > 0;
  const metricLabel = data.metricType
    ? (METRIC_LABELS[data.metricType] ?? data.metricType)
    : 'Actions';
  const chartPoints = data.points.map((point) => ({
    label: point.label,
    value: point.actions,
  }));

  const subtitle = [
    data.teamName ?? 'No team',
    data.yearMonth || null,
    data.planName || metricLabel,
    `${data.agentCount} agents`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <DashboardChartFrame
      loading={loading}
      title="Team performance"
      description="Management view: pick a CRM team to see date-wise KPI Actions for that team's primary plan, plus total incentive employees earn this month."
      subtitle={subtitle}
      compact
      className="h-full min-w-0"
      showSample={showSample}
    >
      <div className="flex flex-col gap-3">
        {showTeamPicker ? (
          <label className="flex max-w-sm flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              Team
            </span>
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={teamId || data.selectedTeamId || ''}
              disabled={loading}
              onChange={(event) => setTeamId(event.target.value)}
              aria-label="Select team for performance"
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {!data.selectedTeamId && !showTeamPicker ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No team available for this view
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MetricTile
                label={`Actions · ${metricLabel}`}
                value={formatNumber(data.totalActions)}
              />
              <MetricTile
                label="Payable"
                value={formatNumber(data.totalPayable)}
              />
              <MetricTile
                label="Incentive"
                value={formatCurrency(data.totalIncentiveBdt)}
                accent
              />
              <MetricTile
                label="Agents"
                value={formatNumber(data.agentCount)}
              />
            </div>

            {!chartPoints.length ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No daily Actions for this team in {data.yearMonth || 'this month'}
              </p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Date-wise Actions
                </p>
                <SimpleBarChart
                  data={chartPoints}
                  size="md"
                  valueFormatter={(value) => formatNumber(value)}
                />
              </div>
            )}
          </>
        )}
      </div>
    </DashboardChartFrame>
  );
}
