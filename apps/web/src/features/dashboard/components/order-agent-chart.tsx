'use client';

import { AgentRankList } from '@/components/dashboard/agent-rank-list';
import { CHART_COLORS, getSeriesColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { sampleOrderAgentChart } from '@/features/dashboard/data/sample-order-extra-charts';
import { useDashboardBreakdown } from '@/features/dashboard/hooks/use-dashboard-breakdown';

function agentColor(slug: string, index: number) {
  if (slug === '__unassigned__') return CHART_COLORS.slate;
  return getSeriesColor(index);
}

export function OrderAgentChart() {
  const data = useDashboardBreakdown({
    endpoint: 'order-agent',
    sampleFor: sampleOrderAgentChart,
    colorFor: agentColor,
  });
  const rows = data.rows.slice(0, 5).map((row, index) => ({
    id: row.slug,
    rank: index + 1,
    name: row.label,
    orders: row.count,
    revenue: row.amount,
    score: row.percent,
  }));

  return (
    <DashboardChartFrame
      loading={data.status === 'loading'}
      title="Agent Leader Board"
      description="Who booked the most"
      compact
      className="h-full"
      showSample={data.showSample}
    >
      {!rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No agents</p>
      ) : (
        <AgentRankList
          rows={rows}
          className="space-y-2"
          onRowClick={(row) => data.open('employee', row.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
