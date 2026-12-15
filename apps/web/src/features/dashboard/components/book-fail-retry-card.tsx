'use client';

import * as React from 'react';
import {
  bookFailRetryChartSchema,
  type BookFailRetryChart,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_BOOK_FAIL_RETRY } from '@/features/dashboard/data/empty-dashboard-charts';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';
import {
  dashboardMoreLabel,
  previewRows,
} from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: BookFailRetryChart = {
  sample: true,
  count: 2,
  rows: [
    {
      orderId: 'f1',
      orderNumber: 'DL-055',
      name: 'Rafiq',
      courier: 'pathao',
      error: 'Pathao: invalid city',
      amount: 1200,
    },
  ],
};

export function BookFailRetryCard() {
  const { websiteStoreIds: storeIds } = useDashboardDate();
  const [data, setData] = React.useState<BookFailRetryChart>(
    EMPTY_BOOK_FAIL_RETRY,
  );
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
      `${crmEndpoints.dashboard}/book-fail-retry${q ? `?${q}` : ''}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = bookFailRetryChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(EMPTY_BOOK_FAIL_RETRY);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [storeKey]);

  const showSample = Boolean(data.sample);
  const failedHref = storeIds.length
    ? `/dashboard/orders/failed?websiteStoreIds=${encodeURIComponent(storeIds.join(','))}`
    : '/dashboard/orders/failed';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Retry book"
      subtitle={
        data.count ? `${data.count} still unbooked` : 'No book failures'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {!data.rows.length ? (
        <p className="text-xs text-muted-foreground">Queue is clear</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.rows).map((row) => (
            <li
              key={row.orderId}
              className="border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <PreviewSafeLink
                href={
                  showSample
                    ? failedHref
                    : `/dashboard/orders/${encodeURIComponent(row.orderNumber)}`
                }
                className="block hover:underline"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium">{row.name}</p>
                  <p className="shrink-0 text-xs text-muted-foreground">
                    {formatCurrency(row.amount, { compact: true })}
                  </p>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {row.orderNumber} · {row.courier}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-destructive">
                  {row.error}
                </p>
              </PreviewSafeLink>
            </li>
          ))}
        </ul>
      )}
      {data.count > 0 ? (
        <PreviewSafeLink
          href={failedHref}
          className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
        >
          {dashboardMoreLabel(
            data.count,
            previewRows(data.rows).length,
            'Open failed orders',
          )}
        </PreviewSafeLink>
      ) : null}
    </DashboardChartFrame>
  );
}
