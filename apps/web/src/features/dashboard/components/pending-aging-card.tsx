'use client';

import * as React from 'react';
import {
  pendingAgingChartSchema,
  type PendingAgingChart,
} from '@laam/types';

import { Badge } from '@/components/ui/badge';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_PENDING_AGING } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';
import {
  dashboardMoreLabel,
  previewRows,
} from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: PendingAgingChart = {
  sample: true,
  waiting: 4,
  stale: 3,
  old: 1,
  rows: [
    {
      orderId: 'p1',
      orderNumber: 'DL-201',
      name: 'Farhana',
      idleHours: 11,
      amount: 1450,
    },
    {
      orderId: 'p2',
      orderNumber: 'DL-208',
      name: 'Jamal',
      idleHours: 3.5,
      amount: 890,
    },
  ],
};

function idleLabel(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours % 24);
  return rest ? `${days}d ${rest}h` : `${days}d`;
}

export function PendingAgingCard() {
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<PendingAgingChart>(EMPTY_PENDING_AGING);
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
      `${crmEndpoints.dashboard}/pending-aging${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = pendingAgingChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_PENDING_AGING);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);
  const queueHref = ordersListHref({
    storeIds,
    path: '/dashboard/orders/queues/pendings',
  });
  const shown = previewRows(data.rows);
  const totalWaiting = data.waiting + data.stale + data.old;

  return (
    <DashboardChartFrame
      loading={loading}
      title="Pending aging"
      subtitle={`${data.stale + data.old} need a call · 2h+`}
      compact
      className="h-full"
      showSample={showSample}
    >
      <div className="mb-3 grid grid-cols-3 gap-2 border-b border-border/60 pb-3">
        {[
          { id: 'waiting', label: 'Under 2h', value: data.waiting },
          { id: 'stale', label: '2h+', value: data.stale },
          { id: 'old', label: '8h+', value: data.old },
        ].map((stat) => (
          <div key={stat.id} className="min-w-0">
            <p className="truncate text-[11px] text-muted-foreground">{stat.label}</p>
            <p className="text-sm font-semibold tabular-nums">
              {stat.value.toLocaleString('en-BD')}
            </p>
          </div>
        ))}
      </div>
      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((row) => (
            <li
              key={row.orderId}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <PreviewSafeLink
                href={
                  showSample
                    ? queueHref
                    : `/dashboard/orders/${encodeURIComponent(row.orderNumber)}`
                }
                className="min-w-0 flex-1 hover:underline"
              >
                <p className="truncate text-sm font-medium">{row.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.orderNumber} · {formatCurrency(row.amount, { compact: true })}
                </p>
              </PreviewSafeLink>
              <Badge
                variant={row.idleHours >= 8 ? 'danger' : 'secondary'}
                className="font-normal"
              >
                {idleLabel(row.idleHours)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">No stale pending orders</p>
      )}
      <PreviewSafeLink
        href={queueHref}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        {dashboardMoreLabel(totalWaiting, shown.length, 'Open confirm queue')}
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
