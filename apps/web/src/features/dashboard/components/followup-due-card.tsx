'use client';

import * as React from 'react';

import { followupsDueChartSchema, type FollowupsDueChart } from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { DashboardWidgetFilters } from '@/features/dashboard/components/dashboard-widget-filters';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

const EMPTY: FollowupsDueChart = { count: 0, overdue: 0, dueToday: 0 };
const SAMPLE: FollowupsDueChart = {
  sample: true,
  count: 11,
  overdue: 4,
  dueToday: 7,
};

export function FollowupDueCard() {
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<FollowupsDueChart>(EMPTY);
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
      `${crmEndpoints.dashboard}/followups-due${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = followupsDueChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const href = ordersListHref({
    storeIds,
    path: '/dashboard/orders/queues/followups',
  });
  const clear = data.count === 0;

  return (
    <DashboardCard
      loading={loading}
      title="Call queue"
      description="Open callbacks · overdue vs due today"
      compact
      className="h-full"
      action={<DashboardWidgetFilters />}
    >
      <PreviewSafeLink href={href}>
        <MetricRowList
          className="space-y-3"
          metrics={
            clear
              ? [{ id: 'clear', label: 'Queue is clear', value: 0 }]
              : [
                  { id: 'overdue', label: 'Overdue', value: data.overdue },
                  { id: 'today', label: 'Due today', value: data.dueToday },
                ]
          }
        />
      </PreviewSafeLink>
    </DashboardCard>
  );
}
