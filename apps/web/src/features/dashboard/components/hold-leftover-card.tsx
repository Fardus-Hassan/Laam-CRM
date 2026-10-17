'use client';

import * as React from 'react';
import {
  holdLeftoverChartSchema,
  type HoldLeftoverChart,
} from '@laam/types';

import { Badge } from '@/components/ui/badge';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_HOLD_LEFTOVER } from '@/features/dashboard/data/empty-dashboard-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

const SAMPLE: HoldLeftoverChart = {
  sample: true,
  count: 2,
  rows: [
    {
      orderId: 'h1',
      orderNumber: 'DL-077',
      name: 'Shila',
      phone: '01714000004',
      scheduleDate: '2026-10-15',
      daysOverdue: 2,
      amount: 2100,
    },
  ],
};

function telHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : undefined;
}

export function HoldLeftoverCard() {
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<HoldLeftoverChart>(EMPTY_HOLD_LEFTOVER);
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
      `${crmEndpoints.dashboard}/hold-leftover${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = holdLeftoverChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_HOLD_LEFTOVER);
      });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);
  const queueHref = ordersListHref({
    storeIds,
    path: '/dashboard/orders/queues/followups',
  });

  return (
    <DashboardChartFrame
      title="Hold leftover"
      description="Callback missed 1+ day"
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No leftover holds
        </p>
      ) : (
        <ul className="space-y-2">
          {data.rows.map((row) => {
            const call = telHref(row.phone);
            return (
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
                <div className="shrink-0 text-right">
                  <Badge variant="danger" className="font-normal">
                    {row.daysOverdue}d late
                  </Badge>
                  {call && !showSample ? (
                    <a
                      href={call}
                      className={cn(
                        'mt-1 block text-xs font-medium text-primary hover:underline',
                      )}
                    >
                      {row.phone}
                    </a>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">{row.phone}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardChartFrame>
  );
}
