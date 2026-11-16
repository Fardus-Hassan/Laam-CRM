'use client';

import * as React from 'react';
import {
  agentTeamRankSchema,
  type AgentTeamRank,
} from '@laam/types';

import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_TEAM } from '@/features/dashboard/data/empty-dashboard-charts';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import {
  DASHBOARD_PREVIEW_ROWS,
  dashboardMoreLabel,
  previewRows,
} from '@/features/dashboard/lib/dashboard-preview';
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

/** Top N by KPI; keep you visible if outside the window. */
function previewRankRows(rows: AgentTeamRank['rows']) {
  const top = previewRows(rows, DASHBOARD_PREVIEW_ROWS);
  const me = rows.find((row) => row.isMe);
  if (me && !top.some((row) => row.id === me.id)) {
    return [...top.slice(0, Math.max(0, DASHBOARD_PREVIEW_ROWS - 1)), me];
  }
  return top;
}

export function AgentTeamRankCard() {
  const { user } = useAuth();
  const { isoRange } = useDashboardDate();
  const [data, setData] = React.useState<AgentTeamRank>(EMPTY_AGENT_TEAM);
  const from = isoRange?.from;
  const to = isoRange?.to;

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!env.useApi) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    if (!from || !to) return;
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/agent-team-rank?${params.toString()}`,
      { signal: controller.signal },
    )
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
  }, [from, to]);

  const showSample = Boolean(data.sample);
  const meRow = data.rows.find((row) => row.isMe);
  const meId = meRow?.id ?? user?.id;
  const shown = previewRankRows(data.rows);
  const incentiveHref = '/dashboard/incentive?tab=performance';
  const meDetached =
    Boolean(meRow) &&
    shown.length > 1 &&
    shown[shown.length - 1]?.id === meRow?.id &&
    !shown.slice(0, -1).some((row) => row.id === meRow?.id) &&
    (meRow?.rank ?? 0) > (shown[shown.length - 2]?.rank ?? 0) + 1;

  const subtitle = data.teamName
    ? [
        data.teamName,
        data.myRank != null && data.teamSize
          ? `You #${data.myRank} of ${data.teamSize}`
          : null,
        `avg payable ${formatNumber(data.teamAveragePayable)}`,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'No team assigned — only you';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Team rank"
      description="Your CRM team, ranked by KPI payable then incentive — same rule for every team. Green row is you. Open View all for the full Incentive performance list."
      subtitle={subtitle}
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No teammates on a KPI plan this month
        </p>
      ) : (
        <>
          <ul className="space-y-2">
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
                    <p className="text-[10px] text-muted-foreground">incentive</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {data.rows.length > shown.length || data.teamSize > shown.length ? (
            <PreviewSafeLink
              href={incentiveHref}
              className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
            >
              {dashboardMoreLabel(
                data.teamSize || data.rows.length,
                shown.length,
                'Open Incentive',
              )}
            </PreviewSafeLink>
          ) : null}
        </>
      )}
    </DashboardChartFrame>
  );
}
