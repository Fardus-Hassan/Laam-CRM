'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  orderStatusChartSchema,
  type DonutSegment,
  type OrderStatusChart,
} from '@laam/types';

import { env } from '@/config/env';
import { EMPTY_STATUS_CHART } from '@/features/dashboard/data/empty-dashboard-charts';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

export type BreakdownRow = {
  slug: string;
  label: string;
  color: string;
  count: number;
  amount: number;
  percent: number;
};

export function breakdownToDonut(rows: BreakdownRow[]): DonutSegment[] {
  return rows.map((row) => ({
    id: row.slug,
    label: row.label,
    value: row.count,
    percent: row.percent,
    color: row.color,
  }));
}

export function ordersListHref(opts: {
  param?: string;
  value?: string;
  extra?: Record<string, string>;
  from?: string;
  to?: string;
  storeIds: string[];
  path?: string;
}) {
  const params = new URLSearchParams();
  if (opts.param && opts.value) params.set(opts.param, opts.value);
  if (opts.extra) {
    for (const [key, value] of Object.entries(opts.extra)) {
      if (value) params.set(key, value);
    }
  }
  if (opts.from && opts.to) {
    params.set('dateRange', 'custom');
    params.set('dateFrom', opts.from);
    params.set('dateTo', opts.to);
  }
  if (opts.storeIds.length) params.set('websiteStoreIds', opts.storeIds.join(','));
  const q = params.toString();
  return `${opts.path ?? '/dashboard/orders'}${q ? `?${q}` : ''}`;
}

export function useDashboardBreakdown({
  endpoint,
  sampleFor,
  colorFor,
}: {
  endpoint: string;
  sampleFor: (storeIds: string[]) => OrderStatusChart;
  colorFor: (slug: string, index: number) => string;
}) {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [chart, setChart] = React.useState<OrderStatusChart>(EMPTY_STATUS_CHART);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'error'>(
    env.useApi ? 'loading' : 'idle',
  );

  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  React.useEffect(() => {
    if (!from || !to) return;
    // Layout editor preview must not flood the API (Save was getting starved).
    if (!env.useApi || preview) {
      setChart(sampleFor(storeIds));
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(
      `${crmEndpoints.dashboard}/${endpoint}?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = orderStatusChartSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setChart(parsed.data);
        setStatus('idle');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setChart(EMPTY_STATUS_CHART);
        setStatus('error');
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, storeKey, endpoint, preview]);

  const rows = React.useMemo<BreakdownRow[]>(
    () =>
      chart.rows.map((row, index) => ({
        ...row,
        color: colorFor(row.slug, index),
        percent: chart.total
          ? Math.round((row.count / chart.total) * 1000) / 10
          : 0,
      })),
    [chart, colorFor],
  );

  const showSample = Boolean(chart.sample);

  function open(param: string, value: string) {
    if (preview || showSample || !from || !to) return;
    router.push(
      ordersListHref({ param, value, from, to, storeIds }),
    );
  }

  return {
    rows,
    chart,
    storeIds,
    showSample,
    from,
    to,
    status,
    preview,
    open,
  };
}
