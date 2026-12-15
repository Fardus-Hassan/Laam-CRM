'use client';

import * as React from 'react';
import {
  employeeCareerDueQueueSchema,
  type EmployeeCareerDueQueue,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_CAREER_DUE } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: EmployeeCareerDueQueue = {
  count: 2,
  items: [
    {
      employeeId: 's1',
      employeeName: 'Imran Agent',
      kind: 'track_end',
      dueOn: '2026-10-25',
      daysRemaining: 7,
      track: 'probation',
      designation: 'Sales',
    },
    {
      employeeId: 's2',
      employeeName: 'Mitu Agent',
      kind: 'promotion_review',
      dueOn: '2026-11-02',
      daysRemaining: 15,
      track: 'permanent',
      designation: 'Sales',
    },
  ],
};

export function HrCareerDueCard() {
  const [data, setData] = React.useState<EmployeeCareerDueQueue>(EMPTY_CAREER_DUE);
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
    attendanceApi
      .careerDueQueue({ signal: controller.signal })
      .then((payload) => {
        const parsed = employeeCareerDueQueueSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_CAREER_DUE);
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
      title="Career due"
      subtitle={
        data.count ? `${data.count} review${data.count === 1 ? '' : 's'} in window` : 'Nothing due'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No probation or promotion due</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={`${row.employeeId}-${row.kind}-${row.dueOn}`}
              className="border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <PreviewSafeLink
                href={`/dashboard/hr/employees/${row.employeeId}?tab=career`}
                className="flex items-start justify-between gap-2 hover:underline"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{row.employeeName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.dueOn} · {row.daysRemaining}d
                  </p>
                </div>
                <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {row.kind === 'track_end' ? 'Track end' : 'Promotion'}
                </span>
              </PreviewSafeLink>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/employees"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open employees
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
