'use client';

import * as React from 'react';
import {
  pendingAgingChartSchema,
  type PendingAgingChart,
} from '@laam/types';

import { Badge } from '@/components/ui/badge';
import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_PENDING_AGING } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';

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

  React.useEffect(() => {
    if (!env.useApi) {
      setData(SAMPLE);
      return;
    }
    const controller = new AbortController();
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
      });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);
  const queueHref = ordersListHref({
    storeIds,
    path: '/dashboard/orders/queues/pendings',
  });

  return (
    <DashboardChartFrame
      title="Pending aging"
      description="Confirm queue · 2h+ needs a call"
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        metrics={[
          { id: 'waiting', label: 'Under 2h', value: data.waiting },
          { id: 'stale', label: '2h+', value: data.stale },
          { id: 'old', label: '8h+', value: data.old },
        ]}
      />
      {data.rows.length ? (
        <ul className="mt-4 space-y-2">
          {data.rows.map((row) => (
            <li
              key={row.orderId}
              className="flex items-center gap-3 rounded-lg border border-border/60 p-2.5"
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
        <p className="pt-4 text-center text-sm text-muted-foreground">
          No stale pending orders
        </p>
      )}
      <PreviewSafeLink
        href={queueHref}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open confirm queue
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
