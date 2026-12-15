'use client';

import * as React from 'react';
import {
  leaveInboxQueueSchema,
  type LeaveInboxQueue,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_LEAVE_QUEUE } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { leaveApi } from '@/features/leave/api/leave-api';
import { formatLeaveDaysAgo } from '@/features/leave/components/leave-ui';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: LeaveInboxQueue = {
  pendingManagerCount: 2,
  pendingHrCount: 1,
  total: 3,
  items: [
    {
      id: 's1',
      employeeName: 'Rafi Hasan',
      leaveTypeName: 'Casual',
      fromDate: '2026-10-19',
      toDate: '2026-10-19',
      days: 1,
      status: 'pending_manager',
      createdAt: '2026-10-17T04:00:00.000Z',
    },
    {
      id: 's2',
      employeeName: 'Nusrat Jahan',
      leaveTypeName: 'Sick',
      fromDate: '2026-10-20',
      toDate: '2026-10-21',
      days: 2,
      status: 'pending',
      createdAt: '2026-10-17T08:00:00.000Z',
    },
  ],
};

function rangeLabel(fromDate: string, toDate: string, days: number) {
  if (fromDate === toDate) {
    return `${formatDate(fromDate)} · ${days}d`;
  }
  return `${formatDate(fromDate)}–${formatDate(toDate)} · ${days}d`;
}

function todayYmdDhaka() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
    new Date(),
  );
}

export function HrLeaveQueueCard() {
  const [data, setData] = React.useState<LeaveInboxQueue>(EMPTY_LEAVE_QUEUE);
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
      .inboxQueue({ signal: controller.signal })
      .then((payload) => {
        const parsed = leaveInboxQueueSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_LEAVE_QUEUE);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const href = '/dashboard/hr/leave';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Leave queue"
      subtitle={
        data.total
          ? `${data.pendingManagerCount} manager · ${data.pendingHrCount} HR`
          : 'Nothing waiting'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No pending requests</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.leaveTypeName} · {rangeLabel(row.fromDate, row.toDate, row.days)}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {formatLeaveDaysAgo(row.createdAt, todayYmdDhaka())
                    ? `Applied ${formatLeaveDaysAgo(row.createdAt, todayYmdDhaka())}`
                    : null}
                  {row.lastLeaveTakenDate
                    ? ` · Last leave ${formatLeaveDaysAgo(row.lastLeaveTakenDate, todayYmdDhaka()) ?? formatDate(row.lastLeaveTakenDate)}`
                    : null}
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground',
                )}
              >
                {row.status === 'pending_manager' ? 'Manager' : 'HR'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href={href}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open leave inbox
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
