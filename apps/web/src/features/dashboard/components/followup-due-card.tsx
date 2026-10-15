'use client';

import * as React from 'react';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

export function FollowupDueCard() {
  const [due, setDue] = React.useState(env.isDev ? 11 : 0);

  React.useEffect(() => {
    if (!env.useApi) return;
    const controller = new AbortController();
    apiRequest<{ followupsDue?: number }>(
      `${crmEndpoints.orders}/meta/status-counts`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const count = Number(payload.followupsDue ?? 0);
        setDue(count === 0 && env.isDev ? 11 : count);
      })
      .catch(() => {
        if (!controller.signal.aborted && env.isDev) setDue(11);
      });
    return () => controller.abort();
  }, []);

  return (
    <DashboardCard
      title="Call queue"
      description="Follow-ups due now"
      compact
      className="h-full"
    >
      <PreviewSafeLink href="/dashboard/orders/queues/followups">
        <MetricRowList
          className="space-y-3"
          metrics={[
            {
              id: 'due',
              label: due > 0 ? 'Need a call today' : 'Queue is clear',
              value: due,
            },
          ]}
        />
      </PreviewSafeLink>
    </DashboardCard>
  );
}
