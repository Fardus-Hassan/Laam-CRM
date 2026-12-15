'use client';

import * as React from 'react';
import {
  agentTeamRankSchema,
  type AgentTeamRank,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_TEAM } from '@/features/dashboard/data/empty-dashboard-charts';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { DASHBOARD_PREVIEW_ROWS } from '@/features/dashboard/lib/dashboard-preview';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const SAMPLE: AgentTeamRank = {
  sample: true,
  teamName: 'Telesales A',
  teamSize: 5,
  myRank: 2,
  teamAveragePayable: 9.4,
  planName: 'Telesales confirmation',
  metricType: 'order_count',
  yearMonth: '2026-10',
  selectedTeamId: 'team-a',
  canPickTeam: true,
  selectableTeams: [
    { id: 'team-a', name: 'Telesales A' },
    { id: 'team-b', name: 'Telesales B' },
    { id: 'team-c', name: 'Support' },
  ],
  rows: [
    {
      id: 'a1',
      rank: 1,
      name: 'Nusrat',
      actionValue: 14,
      payableValue: 14,
      incentiveBdt: 1_200,
      matchedSlabLabel: 'Starter',
      isMe: false,
    },
    {
      id: 'me',
      rank: 2,
      name: 'You',
      actionValue: 11,
      payableValue: 11,
      incentiveBdt: 800,
      matchedSlabLabel: 'Starter',
      isMe: true,
    },
    {
      id: 'a3',
      rank: 3,
      name: 'Imran',
      actionValue: 9,
      payableValue: 9,
      incentiveBdt: 500,
      matchedSlabLabel: null,
      isMe: false,
    },
    {
      id: 'a4',
      rank: 4,
      name: 'Mitu',
      actionValue: 7,
      payableValue: 7,
      incentiveBdt: 0,
      matchedSlabLabel: null,
      isMe: false,
    },
    {
      id: 'a5',
      rank: 5,
      name: 'Sakib',
      actionValue: 6,
      payableValue: 6,
      incentiveBdt: 0,
      matchedSlabLabel: null,
      isMe: false,
    },
  ],
};

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function AgentTeamRankCard() {
  const preview = useIsDashboardPreview();
  const { user } = useAuth();
  const [data, setData] = React.useState<AgentTeamRank>(EMPTY_AGENT_TEAM);
  const [teamId, setTeamId] = React.useState<string>('');
  const [expanded, setExpanded] = React.useState(false);
  const [loading, setLoading] = React.useState(!env.dashboardSample && !preview);
  const listRef = React.useRef<HTMLUListElement | null>(null);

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
    apiRequest<unknown>(`${crmEndpoints.dashboard}/agent-team-rank${suffix}`, {
      signal: controller.signal,
    })
      .then((payload) => {
        const parsed = agentTeamRankSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_AGENT_TEAM);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [teamId, preview]);

  const showSample = Boolean(data.sample);
  const meRow = data.rows.find((row) => row.isMe);
  const meId = meRow?.id ?? user?.id;
  const hasMore = data.rows.length > DASHBOARD_PREVIEW_ROWS;
  const teams = data.selectableTeams ?? [];
  const showTeamPicker = Boolean(data.canPickTeam) && teams.length > 0;
  const shown = expanded
    ? data.rows
    : (() => {
        const top = data.rows.slice(0, DASHBOARD_PREVIEW_ROWS);
        if (meRow && !top.some((row) => row.id === meRow.id)) {
          return [
            ...top.slice(0, Math.max(0, DASHBOARD_PREVIEW_ROWS - 1)),
            meRow,
          ];
        }
        return top;
      })();

  const meDetached =
    !expanded &&
    Boolean(meRow) &&
    shown.length > 1 &&
    shown[shown.length - 1]?.id === meRow?.id &&
    !shown.slice(0, -1).some((row) => row.id === meRow?.id) &&
    (meRow?.rank ?? 0) > (shown[shown.length - 2]?.rank ?? 0) + 1;

  React.useEffect(() => {
    if (!expanded || !listRef.current) return;
    listRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  }, [expanded]);

  const subtitle = [
    data.teamName ?? 'No team assigned',
    data.myRank != null && data.teamSize
      ? `You #${data.myRank} of ${data.teamSize}`
      : data.teamSize
        ? `${data.teamSize} agents`
        : null,
    data.yearMonth ? data.yearMonth : null,
    `avg payable ${formatNumber(data.teamAveragePayable)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <DashboardChartFrame
      loading={loading}
      title="Team rank"
      description="Your CRM team for this incentive month, ranked by KPI payable then incentive — same peer set as My KPI rank. Managers can switch teams above the list. Green row is you. View all scrolls inside this card."
      subtitle={subtitle}
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length && !showTeamPicker ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No teammates on a KPI plan this month
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {showTeamPicker ? (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Team
              </span>
              <select
                className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={teamId || data.selectedTeamId || ''}
                disabled={loading}
                onChange={(event) => {
                  const next = event.target.value;
                  setExpanded(false);
                  setTeamId(next);
                }}
                aria-label="Select team for rank"
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {!data.rows.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No teammates on a KPI plan this month
            </p>
          ) : (
            <>
              <ul
                ref={listRef}
                className={cn(
                  'space-y-2',
                  expanded && 'max-h-[22rem] overflow-y-auto pr-1',
                )}
              >
                {shown.map((row) => (
                  <li key={row.id} className="list-none">
                    {meDetached && row.id === meRow?.id ? (
                      <p
                        className="mb-2 px-1 text-center text-[10px] font-medium tracking-[0.2em] text-muted-foreground"
                        aria-hidden
                      >
                        · · ·
                      </p>
                    ) : null}
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-lg border border-border/60 p-2.5 sm:gap-3 sm:p-3',
                        row.id === meId &&
                          'border-[color:var(--brand-primary)] bg-[color:color-mix(in_oklab,var(--brand-primary)_8%,transparent)]',
                      )}
                    >
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {row.rank}
                      </span>
                      <Avatar className="size-9">
                        <AvatarFallback className="bg-muted text-xs">
                          {initials(row.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {row.isMe ? `${row.name} (you)` : row.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          Actions {formatNumber(row.actionValue)} · Payable{' '}
                          {formatNumber(row.payableValue)}
                          {row.matchedSlabLabel
                            ? ` · ${row.matchedSlabLabel}`
                            : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-primary">
                          {formatCurrency(row.incentiveBdt)}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          incentive
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {hasMore ? (
                <button
                  type="button"
                  className="block w-full text-center text-xs font-medium text-primary hover:underline"
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded
                    ? 'Show less'
                    : `View all ${data.teamSize || data.rows.length}`}
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </DashboardChartFrame>
  );
}
