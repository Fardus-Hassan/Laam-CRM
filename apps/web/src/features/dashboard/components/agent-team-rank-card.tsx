'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  agentTeamRankSchema,
  type AgentTeamRank,
} from '@laam/types';

import { AgentRankList } from '@/components/dashboard/agent-rank-list';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_TEAM } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import {
  DASHBOARD_PREVIEW_ROWS,
  dashboardMoreLabel,
  previewRows,
} from '@/features/dashboard/lib/dashboard-preview';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatNumber } from '@/lib/format';

const SAMPLE: AgentTeamRank = {
  sample: true,
  teamName: 'Telesales A',
  teamSize: 5,
  myRank: 2,
  teamAverageOrders: 9.4,
  rows: [
    { id: 'a1', rank: 1, name: 'Nusrat', orders: 14, amount: 61_000, isMe: false },
    { id: 'me', rank: 2, name: 'You', orders: 11, amount: 48_000, isMe: true },
    { id: 'a3', rank: 3, name: 'Imran', orders: 9, amount: 39_000, isMe: false },
    { id: 'a4', rank: 4, name: 'Mitu', orders: 7, amount: 28_000, isMe: false },
    { id: 'a5', rank: 5, name: 'Sakib', orders: 6, amount: 22_000, isMe: false },
  ],
};

/** Same preview depth as Agent Leader Board (5) — keep you visible if outside top. */
function previewRankRows(rows: AgentTeamRank['rows']) {
  const top = previewRows(rows, DASHBOARD_PREVIEW_ROWS);
  const me = rows.find((row) => row.isMe);
  if (me && !top.some((row) => row.id === me.id)) {
    return [...top.slice(0, Math.max(0, DASHBOARD_PREVIEW_ROWS - 1)), me];
  }
  return top;
}

export function AgentTeamRankCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { user } = useAuth();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<AgentTeamRank>(EMPTY_AGENT_TEAM);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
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
  }, [from, to, storeKey]);

  const showSample = Boolean(data.sample);
  const meId = data.rows.find((row) => row.isMe)?.id ?? user?.id;
  const shown = previewRankRows(data.rows);
  const incentiveHref = '/dashboard/incentive?tab=performance';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Team rank"
      description={
        data.teamName
          ? `${data.teamName} · avg ${formatNumber(data.teamAverageOrders)} orders`
          : 'No team assigned — only you'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No teammates in this range</p>
      ) : (
        <>
          <AgentRankList
            className="space-y-2"
            highlightId={meId}
            showScore={false}
            rows={shown.map((row) => ({
              id: row.id,
              rank: row.rank,
              name: row.isMe ? `${row.name} (you)` : row.name,
              orders: row.orders,
              revenue: row.amount,
              score: 0,
            }))}
            onRowClick={(row) => {
              if (preview || showSample || !from || !to) return;
              const match = data.rows.find((item) => item.id === row.id);
              if (!match?.isMe) return;
              router.push(ordersListHref({ from, to, storeIds }));
            }}
          />
          {data.rows.length > shown.length || data.teamSize > shown.length ? (
            <PreviewSafeLink
              href={incentiveHref}
              className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
            >
              {dashboardMoreLabel(data.teamSize || data.rows.length, shown.length, 'Open Incentive')}
            </PreviewSafeLink>
          ) : null}
        </>
      )}
    </DashboardChartFrame>
  );
}
