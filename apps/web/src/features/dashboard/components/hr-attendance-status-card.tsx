'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  hrAttendanceStatusSchema,
  type HrAttendanceStatus,
} from '@laam/types';
import {
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  ClipboardList,
  Clock3,
  UserRoundCheck,
} from 'lucide-react';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { SAMPLE_HR_ATTENDANCE_STATUS } from '@/features/dashboard/data/sample-hr-dashboard';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { cn } from '@/lib/utils';
import { formatDate, formatNumber } from '@/lib/format';

const EMPTY: HrAttendanceStatus = {
  date: '',
  present: 0,
  absent: 0,
  late: 0,
  earlyLeave: 0,
  onLeave: 0,
  lateConsidered: 0,
  leavePending: 0,
  lateConsiderPending: 0,
  correctionPending: 0,
  expected: 0,
};

type Tile = {
  id: string;
  label: string;
  value: number;
  hint?: string;
  href: string;
  icon: React.ReactNode;
  tone: string;
};

export function HrAttendanceStatusCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange } = useDashboardDate();
  const date = isoRange?.to ?? isoRange?.from ?? '';

  const [data, setData] = React.useState<HrAttendanceStatus>(EMPTY);
  const [showSample, setShowSample] = React.useState(false);
  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (!date) return;
    if (env.dashboardSample || preview) {
      setData(SAMPLE_HR_ATTENDANCE_STATUS);
      setShowSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    attendanceApi
      .hrDashboardStatus(date, { signal: controller.signal, timeoutMs: 30_000 })
      .then((payload) => {
        if (controller.signal.aborted) return;
        const parsed = hrAttendanceStatusSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY);
          setShowSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, preview]);

  function open(href: string) {
    if (preview || showSample) return;
    router.push(href);
  }

  const attendanceHref = data.date
    ? `/dashboard/hr/attendance?date=${encodeURIComponent(data.date)}`
    : '/dashboard/hr/attendance';

  const tiles: Tile[] = [
    {
      id: 'present',
      label: 'Present',
      value: data.present,
      hint: data.expected ? `of ${formatNumber(data.expected)} expected` : undefined,
      href: attendanceHref,
      icon: <UserRoundCheck className="size-4" />,
      tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    },
    {
      id: 'absent',
      label: 'Absent',
      value: data.absent,
      href: attendanceHref,
      icon: <CalendarX2 className="size-4" />,
      tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
    },
    {
      id: 'late-consider',
      label: 'Late considered',
      value: data.lateConsidered,
      hint: data.late ? `${formatNumber(data.late)} still late` : undefined,
      href: attendanceHref,
      icon: <Clock3 className="size-4" />,
      tone: 'bg-amber-500/10 text-amber-800 dark:text-amber-400',
    },
    {
      id: 'on-leave',
      label: 'Approved leave',
      value: data.onLeave,
      href: '/dashboard/hr/leave',
      icon: <CheckCircle2 className="size-4" />,
      tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    },
    {
      id: 'leave-pending',
      label: 'Leave pending',
      value: data.leavePending,
      href: '/dashboard/hr/leave',
      icon: <ClipboardList className="size-4" />,
      tone: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
    },
    {
      id: 'late-pending',
      label: 'Late consider requests',
      value: data.lateConsiderPending,
      href: attendanceHref,
      icon: <CalendarClock className="size-4" />,
      tone: 'bg-orange-500/10 text-orange-800 dark:text-orange-400',
    },
  ];

  return (
    <DashboardChartFrame
      loading={loading}
      title="Attendance status"
      description="Floor totals for the selected date, plus open leave and late-consider requests"
      subtitle={
        data.date
          ? `${formatDate(data.date)}${
              data.expected
                ? ` · ${formatNumber(data.present)} present of ${formatNumber(data.expected)}`
                : ''
            }`
          : 'Pick a date'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={() => open(tile.href)}
            className={cn(
              'group rounded-xl border border-border/70 bg-card/60 p-3 text-left transition',
              'hover:border-primary/30 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-lg',
                  tile.tone,
                )}
              >
                {tile.icon}
              </span>
            </div>
            <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {tile.label}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
              {formatNumber(tile.value)}
            </p>
            {tile.hint ? (
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {tile.hint}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-transparent">.</p>
            )}
          </button>
        ))}
      </div>
    </DashboardChartFrame>
  );
}
