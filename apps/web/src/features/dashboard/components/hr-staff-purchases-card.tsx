'use client';

import * as React from 'react';
import {
  staffPurchaseQueueSchema,
  type StaffPurchaseQueue,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_STAFF_PURCHASES } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { staffPurchasesApi } from '@/features/payroll/api/staff-purchases-api';
import { formatCurrency } from '@/lib/format';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: StaffPurchaseQueue = {
  pendingCount: 2,
  items: [
    {
      id: 's1',
      employeeName: 'Karim Mia',
      yearMonth: '2026-10',
      totalBdt: 1850,
      createdAt: '2026-10-16T04:00:00.000Z',
    },
    {
      id: 's2',
      employeeName: 'Shila Akter',
      yearMonth: '2026-10',
      totalBdt: 420,
      createdAt: '2026-10-17T09:00:00.000Z',
    },
  ],
};

export function HrStaffPurchasesCard() {
  const [data, setData] =
    React.useState<StaffPurchaseQueue>(EMPTY_STAFF_PURCHASES);
  const [showSample, setShowSample] = React.useState(false);

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample) {
      setLoading(false);
      setData(SAMPLE);
      setShowSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    staffPurchasesApi
      .queue({ signal: controller.signal })
      .then((payload) => {
        const parsed = staffPurchaseQueueSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_STAFF_PURCHASES);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  return (
    <DashboardChartFrame
      loading={loading}
      title="Staff purchases"
      subtitle={
        data.pendingCount
          ? `${data.pendingCount} draft${data.pendingCount === 1 ? '' : 's'} to approve`
          : 'Nothing waiting'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No draft purchases</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="truncate text-xs text-muted-foreground">{row.yearMonth}</p>
              </div>
              <span className="shrink-0 text-xs font-medium">
                {formatCurrency(row.totalBdt)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/staff-purchases"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open staff purchases
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
