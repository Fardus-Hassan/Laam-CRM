'use client';

import * as React from 'react';
import {
  employeeProfileChangeQueueSchema,
  type EmployeeProfileChangeQueue,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_PROFILE_QUEUE } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: EmployeeProfileChangeQueue = {
  pendingCount: 2,
  items: [
    {
      id: 's1',
      employeeName: 'Karim Mia',
      fieldCount: 3,
      createdAt: '2026-10-17T04:00:00.000Z',
    },
    {
      id: 's2',
      employeeName: 'Shila Akter',
      fieldCount: 1,
      createdAt: '2026-10-17T08:00:00.000Z',
    },
  ],
};

export function HrProfileQueueCard() {
  const [data, setData] =
    React.useState<EmployeeProfileChangeQueue>(EMPTY_PROFILE_QUEUE);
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
    selfServiceApi
      .profileQueue({ signal: controller.signal })
      .then((payload) => {
        const parsed = employeeProfileChangeQueueSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_PROFILE_QUEUE);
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
      title="Profile requests"
      subtitle={
        data.pendingCount
          ? `${data.pendingCount} waiting review`
          : 'Nothing waiting'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No pending profile changes</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <p className="truncate text-sm font-medium">{row.employeeName}</p>
              <span className="shrink-0 text-xs text-muted-foreground">
                {row.fieldCount} field{row.fieldCount === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/employees?tab=profile-requests"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open employees
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
