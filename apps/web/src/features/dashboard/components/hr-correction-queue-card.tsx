'use client';

import * as React from 'react';
import {
  attendanceCorrectionQueueSchema,
  type AttendanceCorrectionQueue,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_CORRECTION_QUEUE } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';
import { formatDate } from '@/lib/format';

const SAMPLE: AttendanceCorrectionQueue = {
  pendingCount: 2,
  items: [
    {
      id: 's1',
      employeeName: 'Karim Mia',
      date: '2026-10-16',
      checkInTime: '10:22',
      checkOutTime: null,
      createdAt: '2026-10-17T04:00:00.000Z',
    },
    {
      id: 's2',
      employeeName: 'Shila Akter',
      date: '2026-10-17',
      checkInTime: '09:58',
      checkOutTime: '18:40',
      createdAt: '2026-10-17T09:00:00.000Z',
    },
  ],
};

function punchLabel(checkIn: string | null, checkOut: string | null) {
  if (checkIn && checkOut) return `${checkIn}–${checkOut}`;
  if (checkIn) return `In ${checkIn}`;
  if (checkOut) return `Out ${checkOut}`;
  return 'Time missing';
}

export function HrCorrectionQueueCard() {
  const [data, setData] =
    React.useState<AttendanceCorrectionQueue>(EMPTY_CORRECTION_QUEUE);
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
      .correctionQueue({ signal: controller.signal })
      .then((payload) => {
        const parsed = attendanceCorrectionQueueSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_CORRECTION_QUEUE);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const href = '/dashboard/hr/corrections';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Correction queue"
      subtitle={
        data.pendingCount
          ? `${data.pendingCount} punch fix${data.pendingCount === 1 ? '' : 'es'} waiting`
          : 'Nothing waiting'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No pending corrections</p>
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
                  {formatDate(row.date)} · {punchLabel(row.checkInTime, row.checkOutTime)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href={href}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open corrections
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
