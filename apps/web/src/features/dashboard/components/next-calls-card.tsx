'use client';

import * as React from 'react';
import { nextCallsListSchema, type NextCallsList } from '@laam/types';

import { Badge } from '@/components/ui/badge';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_NEXT_CALLS } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  dashboardMoreLabel,
  previewRows,
} from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: NextCallsList = {
  sample: true,
  overdue: 2,
  dueToday: 3,
  rows: [
    {
      orderId: 's1',
      orderNumber: 'DL-104',
      name: 'Rina Akter',
      phone: '01711000001',
      scheduleDate: '2026-10-16',
      bucket: 'overdue',
      amount: 1850,
    },
    {
      orderId: 's2',
      orderNumber: 'DL-118',
      name: 'Karim Mia',
      phone: '01812000002',
      scheduleDate: '2026-10-16',
      bucket: 'overdue',
      amount: 2400,
    },
    {
      orderId: 's3',
      orderNumber: 'DL-131',
      name: 'Nusrat Jahan',
      phone: '01913000003',
      scheduleDate: '2026-10-17',
      bucket: 'today',
      amount: 990,
    },
  ],
};

function telHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : undefined;
}

function dueLabel(iso: string, bucket: 'overdue' | 'today') {
  if (bucket === 'today') return 'Today';
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return 'Overdue';
  const date = new Date(Date.UTC(year, month - 1, day));
  return `Overdue · ${date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  })}`;
}

export function NextCallsCard() {
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<NextCallsList>(EMPTY_NEXT_CALLS);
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
      `${crmEndpoints.dashboard}/next-calls${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = nextCallsListSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_NEXT_CALLS);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);
  const total = data.overdue + data.dueToday;
  const queueHref = ordersListHref({
    storeIds,
    path: '/dashboard/orders/queues/followups',
  });

  return (
    <DashboardChartFrame
      loading={loading}
      title="Next calls"
      subtitle={
        total
          ? `${data.overdue} overdue · ${data.dueToday} today`
          : 'No callbacks waiting'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length ? (
        <p className="text-xs text-muted-foreground">Queue is clear</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.rows).map((row) => {
            const call = telHref(row.phone);
            const orderHref = showSample
              ? queueHref
              : `/dashboard/orders/${encodeURIComponent(row.orderNumber)}`;
            return (
              <li
                key={row.orderId}
                className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
              >
                <PreviewSafeLink href={orderHref} className="min-w-0 flex-1 hover:underline">
                  <p className="truncate text-sm font-medium">{row.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.orderNumber} · {formatCurrency(row.amount, { compact: true })}
                  </p>
                </PreviewSafeLink>
                <div className="shrink-0 text-right">
                  <Badge
                    variant={row.bucket === 'overdue' ? 'danger' : 'secondary'}
                    className="font-normal"
                  >
                    {dueLabel(row.scheduleDate, row.bucket)}
                  </Badge>
                  {call && !showSample ? (
                    <a
                      href={call}
                      className={cn(
                        'mt-0.5 block text-[11px] font-medium text-primary hover:underline',
                      )}
                    >
                      {row.phone}
                    </a>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{row.phone}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {total > 0 ? (
        <PreviewSafeLink
          href={queueHref}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          {dashboardMoreLabel(total, previewRows(data.rows).length, 'Open Follow-ups')}
        </PreviewSafeLink>
      ) : null}
    </DashboardChartFrame>
  );
}
