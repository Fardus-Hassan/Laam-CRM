'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  agentMeSnapshotSchema,
  type AgentMeSnapshot,
} from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_AGENT_ME } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';

const SAMPLE: AgentMeSnapshot = {
  sample: true,
  today: '2026-10-17',
  yesterday: '2026-10-16',
  metrics: [
    { id: 'orders', label: 'Orders', value: 14, previous: 11, changePercent: 27.3, trend: 'up' },
    { id: 'amount', label: 'Amount', value: 62_000, previous: 48_000, changePercent: 29.2, trend: 'up' },
    { id: 'hold', label: 'On hold', value: 2, previous: 3, changePercent: -33.3, trend: 'down' },
    { id: 'followups', label: 'Calls due', value: 5, previous: 4, changePercent: 25, trend: 'up' },
  ],
};

export function AgentMeCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<AgentMeSnapshot>(EMPTY_AGENT_ME);
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample) {
      setLoading(false);
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams();
    if (storeKey) params.set('websiteStoreIds', storeKey);
    const q = params.toString();
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/agent-me${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = agentMeSnapshotSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_AGENT_ME);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);

  function open(id: string) {
    if (preview || showSample || !data.today) return;
    router.push(
      id === 'followups'
        ? ordersListHref({
            storeIds,
            path: '/dashboard/orders/queues/followups',
          })
        : ordersListHref({
            param: id === 'hold' ? 'orderStatus' : undefined,
            value: id === 'hold' ? 'hold' : undefined,
            from: data.today,
            to: data.today,
            storeIds,
          }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="My today"
      description="Orders vs yesterday · Calls due is overdue + due today"
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.metrics.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No assigned orders today
        </p>
      ) : (
        <MetricRowList
          className="grid gap-0 sm:grid-cols-2 sm:gap-x-6"
          onMetricClick={(metric) => open(metric.id)}
          metrics={data.metrics.map((row) => ({
            id: row.id,
            label: row.label,
            value:
              row.id === 'amount'
                ? formatCurrency(row.value, { compact: true })
                : row.value,
            changePercent:
              row.id === 'followups' ? undefined : row.changePercent,
            trend: row.id === 'followups' ? undefined : row.trend,
          }))}
        />
      )}
    </DashboardChartFrame>
  );
}
