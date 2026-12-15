'use client';

import * as React from 'react';
import { leaveOffTodaySchema, type LeaveOffToday } from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_OFF_TODAY } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { leaveApi } from '@/features/leave/api/leave-api';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: LeaveOffToday = {
  date: '2026-10-18',
  holidayName: null,
  count: 2,
  items: [
    {
      employeeId: 's1',
      employeeName: 'Rafi Hasan',
      label: 'Casual',
      leaveRequestId: 'l1',
    },
    {
      employeeId: 's2',
      employeeName: 'Nusrat Jahan',
      label: 'Sick (AM)',
      leaveRequestId: 'l2',
    },
  ],
};

export function HrOffTodayCard() {
  const [data, setData] = React.useState<LeaveOffToday>(EMPTY_OFF_TODAY);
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
    leaveApi
      .offToday({ signal: controller.signal })
      .then((payload) => {
        const parsed = leaveOffTodaySchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_OFF_TODAY);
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
      title="Off today"
      subtitle={
        data.holidayName
          ? data.holidayName
          : data.count
            ? `${data.count} on approved leave`
            : 'Nobody on leave'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No approved leave today</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={row.leaveRequestId ?? row.employeeId}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <p className="truncate text-sm font-medium">{row.employeeName}</p>
              <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {row.label}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/leave?tab=calendar"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open leave calendar
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
