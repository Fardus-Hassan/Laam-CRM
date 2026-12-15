'use client';

import * as React from 'react';
import type {
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendanceLateConsideration,
  AttendancePeriodSummary,
  LeaveBalance,
  LeaveRequest,
  PayrollLine,
  RosterAssignment,
} from '@laam/types';
import { CheckCircle2, UserRound, Wallet } from 'lucide-react';

import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { Badge } from '@/components/ui/badge';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import {
  SAMPLE_ME_LATE,
  SAMPLE_ME_LEAVE_BALANCES,
  SAMPLE_ME_LEAVE_REQUESTS,
  SAMPLE_ME_PAYSLIP,
  SAMPLE_ME_PROFILE,
  SAMPLE_ME_SUMMARY,
  SAMPLE_ME_TODAY,
  sampleMeDailyTrend,
} from '@/features/dashboard/data/sample-me-hr-dashboard';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { formatLeaveDaysAgo } from '@/features/leave/components/leave-ui';
import { leaveApi } from '@/features/leave/api/leave-api';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { rosterApi } from '@/features/roster/api/roster-api';
import {
  ATTENDANCE_TIMEZONE,
  AttendanceMyTodayCard,
  currentYearMonth,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { env } from '@/config/env';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function todayYmd() {
  return todayInTimeZone(ATTENDANCE_TIMEZONE);
}

function axisLabel(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const weekday =
    WEEKDAYS[new Date(`${ymd}T12:00:00+06:00`).getDay()] ?? '';
  return `${formatDate(ymd)}\n${weekday}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00+06:00`);
  d.setDate(d.getDate() + days);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);
}

function PulseTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-xl font-semibold tabular-nums', tone)}>
        {value}
      </p>
    </div>
  );
}

export function MeAttendanceTodayCard() {
  const preview = useIsDashboardPreview();
  const [row, setRow] = React.useState<AttendanceDailyRow | null>(null);
  const [name, setName] = React.useState('You');
  const [pin, setPin] = React.useState('');
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setRow(SAMPLE_ME_TODAY);
      setName('You');
      setPin('1001');
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const today = todayYmd();
    setLoading(true);
    void Promise.all([
      attendanceApi.myProfile(),
      attendanceApi.myDaily(today, today),
    ])
      .then(([me, daily]) => {
        if (controller.signal.aborted) return;
        setName(me.employee?.name ?? 'You');
        setPin(me.employee?.devicePin ?? '');
        setRow(daily[0] ?? null);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRow(null);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [preview]);

  return (
    <DashboardChartFrame
      title="My today"
      description="Your shift and punches for today"
      subtitle={todayYmd()}
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {row ? (
        <div className="[&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none">
          <AttendanceMyTodayCard
            row={row}
            timezone={ATTENDANCE_TIMEZONE}
            employeeName={name}
            devicePin={pin}
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No attendance row for today yet.
        </p>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/my-attendance"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my attendance
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}

export function MeMonthPulseCard() {
  const preview = useIsDashboardPreview();
  const { isoRange } = useDashboardDate();
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(
    null,
  );
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);

  const from =
    isoRange?.from ?? monthRange(currentYearMonth()).from;
  const to = isoRange?.to ?? monthRange(currentYearMonth()).to;

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setSummary(SAMPLE_ME_SUMMARY);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    attendanceApi
      .mySummary(from, to)
      .then((sum) => {
        if (controller.signal.aborted) return;
        setSummary(sum);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSummary(null);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [from, to, preview]);

  const present = summary?.totalPresent ?? summary?.presentDays ?? 0;
  const absent = summary?.totalAbsent ?? summary?.absentDays ?? 0;
  const leave =
    (summary?.totalApprovedLeave ?? 0) + (summary?.totalUnpaidLeave ?? 0);
  const late = summary?.totalLate ?? summary?.lateCheckIns ?? 0;
  const early = summary?.totalEarlyLeave ?? summary?.earlyCheckOuts ?? 0;

  return (
    <DashboardChartFrame
      title="My month pulse"
      description="Your attendance mix for the selected period"
      subtitle={`${formatDate(from)} → ${formatDate(to)}`}
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        <PulseTile
          label="Present"
          value={present}
          tone="text-emerald-700 dark:text-emerald-300"
        />
        <PulseTile
          label="Absent"
          value={absent}
          tone="text-rose-700 dark:text-rose-300"
        />
        <PulseTile
          label="Leave"
          value={leave}
          tone="text-sky-700 dark:text-sky-300"
        />
        <PulseTile
          label="Late"
          value={late}
          tone="text-amber-700 dark:text-amber-300"
        />
        <PulseTile
          label="Early leave"
          value={early}
          tone="text-orange-700 dark:text-orange-300"
        />
      </div>
      <PreviewSafeLink
        href="/dashboard/hr/my-attendance"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my attendance
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}

export function MeAttendanceTrendChart() {
  const preview = useIsDashboardPreview();
  const { isoRange } = useDashboardDate();
  const from =
    isoRange?.from ?? monthRange(currentYearMonth()).from;
  const to = isoRange?.to ?? monthRange(currentYearMonth()).to;
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setRows(sampleMeDailyTrend(from, to));
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    attendanceApi
      .myDaily(from, to)
      .then((daily) => {
        if (controller.signal.aborted) return;
        setRows(daily);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [from, to, preview]);

  const duty = rows.filter(
    (r) =>
      r.status !== 'weekend' &&
      r.status !== 'holiday' &&
      r.status !== 'no_shift' &&
      r.status !== 'upcoming' &&
      r.status !== 'not_employed',
  );
  const presentTotal = duty.filter((r) => r.status === 'present').length;
  const leaveTotal = duty.filter((r) => r.status === 'leave').length;
  const lateTotal = duty.filter(
    (r) => r.isLate && !r.lateConsidered,
  ).length;

  return (
    <DashboardChartFrame
      title="My attendance trend"
      description="Daily present / leave / late for you"
      subtitle={`${formatDate(from)} → ${formatDate(to)} · ${presentTotal} present`}
      loading={loading}
      showSample={sample}
      className="h-full"
    >
      {duty.length ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {presentTotal} present · {leaveTotal} leave · {lateTotal} late
          </p>
          <DualAxisComboChart
            data={duty.map((r) => ({
              label: axisLabel(r.date),
              bar: r.status === 'present' ? 1 : 0,
              bar2: r.status === 'leave' ? 1 : 0,
              line: r.isLate && !r.lateConsidered ? 1 : 0,
            }))}
            barLabel="Present"
            bar2Label="Leave"
            lineLabel="Late"
            heightClassName="h-[200px] w-full sm:h-[220px]"
            xAxisInterval={duty.length > 20 ? 'preserveStartEnd' : 0}
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No duty days in range.</p>
      )}
    </DashboardChartFrame>
  );
}

export function MeLeaveBalanceCard() {
  const preview = useIsDashboardPreview();
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setBalances(SAMPLE_ME_LEAVE_BALANCES);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    leaveApi
      .myBalances()
      .then((rows) => {
        if (controller.signal.aborted) return;
        setBalances(rows);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBalances([]);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [preview]);

  return (
    <DashboardChartFrame
      title="My leave balance"
      description="Remaining days by leave type"
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {balances.length === 0 ? (
        <p className="text-xs text-muted-foreground">No leave balances yet.</p>
      ) : (
        <ul className="space-y-2">
          {balances.slice(0, 5).map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{b.leaveTypeName}</p>
                <p className="text-[11px] text-muted-foreground">
                  Used {b.usedDays}
                  {b.pendingDays > 0 ? ` · pending ${b.pendingDays}` : ''}
                </p>
              </div>
              <p className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {b.remainingDays}
              </p>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/my-leave"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my leave
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}

type RequestRow = {
  id: string;
  kind: string;
  title: string;
  status: string;
  when: string;
};

export function MeRequestsCard() {
  const preview = useIsDashboardPreview();
  const [rows, setRows] = React.useState<RequestRow[]>([]);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);
  const today = todayYmd();

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setRows([
        {
          id: 's1',
          kind: 'Leave',
          title: SAMPLE_ME_LEAVE_REQUESTS[0]!.leaveTypeName,
          status: SAMPLE_ME_LEAVE_REQUESTS[0]!.status,
          when: SAMPLE_ME_LEAVE_REQUESTS[0]!.createdAt,
        },
        {
          id: 's2',
          kind: 'Late consider',
          title: formatDate(SAMPLE_ME_LATE[0]!.date),
          status: SAMPLE_ME_LATE[0]!.status,
          when: SAMPLE_ME_LATE[0]!.createdAt,
        },
      ]);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { from, to } = monthRange(currentYearMonth());
    setLoading(true);
    void Promise.all([
      leaveApi.myRequestsPaged({ page: 1, pageSize: 10 }).catch(() => ({
        items: [] as LeaveRequest[],
      })),
      attendanceApi.myLateConsiderations({ from, to }).catch(
        () => [] as AttendanceLateConsideration[],
      ),
      attendanceApi.myCorrectionRequests().catch(
        () => [] as AttendanceCorrectionRequest[],
      ),
    ])
      .then(([leave, late, corr]) => {
        if (controller.signal.aborted) return;
        const next: RequestRow[] = [
          ...leave.items.slice(0, 5).map((r) => ({
            id: `l-${r.id}`,
            kind: 'Leave',
            title: `${r.leaveTypeName} · ${formatDate(r.fromDate)}`,
            status: r.status,
            when: r.createdAt,
          })),
          ...late.slice(0, 5).map((r) => ({
            id: `c-${r.id}`,
            kind: 'Late consider',
            title: formatDate(r.date),
            status: r.status,
            when: r.createdAt,
          })),
          ...corr.slice(0, 5).map((r) => ({
            id: `x-${r.id}`,
            kind: 'Correction',
            title: formatDate(r.date),
            status: r.status,
            when: r.createdAt,
          })),
        ].sort((a, b) => b.when.localeCompare(a.when));
        setRows(next.slice(0, 8));
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [preview]);

  function statusTone(status: string) {
    if (status === 'approved') return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300';
    if (status === 'rejected' || status === 'cancelled')
      return 'bg-rose-500/15 text-rose-800 dark:text-rose-300';
    if (status === 'pending_manager')
      return 'bg-sky-500/15 text-sky-800 dark:text-sky-300';
    return 'bg-amber-500/15 text-amber-900 dark:text-amber-300';
  }

  return (
    <DashboardChartFrame
      title="My HR requests"
      description="Leave, late consider, and punch corrections"
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No recent requests.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {r.kind}: {r.title}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Applied {formatLeaveDaysAgo(r.when, today) ?? '—'}
                </p>
              </div>
              <Badge
                variant="secondary"
                className={cn('shrink-0 text-[10px]', statusTone(r.status))}
              >
                {r.status === 'pending_manager'
                  ? 'Manager'
                  : r.status === 'pending'
                    ? 'Pending'
                    : r.status}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs font-medium text-primary">
        <PreviewSafeLink
          href="/dashboard/hr/my-leave"
          className="hover:underline"
        >
          Leave
        </PreviewSafeLink>
        <PreviewSafeLink
          href="/dashboard/hr/my-attendance"
          className="hover:underline"
        >
          Attendance
        </PreviewSafeLink>
      </div>
    </DashboardChartFrame>
  );
}

export function MeRosterWeekCard() {
  const preview = useIsDashboardPreview();
  const [rows, setRows] = React.useState<RosterAssignment[]>([]);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);
  const from = todayYmd();
  const to = addDaysYmd(from, 6);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setRows([
        {
          id: 'ra1',
          employeeId: 'me',
          employeeName: 'You',
          devicePin: '1001',
          date: from,
          shiftTemplateId: 's1',
          shiftTemplateName: 'Office hours',
          shiftTemplateCode: 'office',
          isOff: false,
          startTime: '10:00',
          endTime: '19:00',
          effectiveStartTime: '10:00',
          effectiveEndTime: '19:00',
          note: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    rosterApi
      .myAssignments(from, to)
      .then((items) => {
        if (controller.signal.aborted) return;
        setRows(
          [...items].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7),
        );
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [from, to, preview]);

  return (
    <DashboardChartFrame
      title="My roster week"
      description="Shifts for the next 7 days"
      subtitle={`${formatDate(from)} → ${formatDate(to)}`}
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No roster assignments this week.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li
              key={`${r.id}-${r.date}`}
              className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5 text-sm"
            >
              <span className="tabular-nums text-muted-foreground">
                {formatDate(r.date)} ·{' '}
                {WEEKDAYS[new Date(`${r.date}T12:00:00+06:00`).getDay()] ?? ''}
              </span>
              <span className="truncate font-medium">
                {r.isOff
                  ? 'Off'
                  : r.shiftTemplateName ||
                    (r.effectiveStartTime && r.effectiveEndTime
                      ? `${r.effectiveStartTime}–${r.effectiveEndTime}`
                      : '—')}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/my-roster"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my roster
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}

export function MePayslipCard() {
  const preview = useIsDashboardPreview();
  const [line, setLine] = React.useState<PayrollLine | null>(null);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setLine(SAMPLE_ME_PAYSLIP);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    payrollApi
      .myPayslips()
      .then((rows) => {
        if (controller.signal.aborted) return;
        setLine(rows[0] ?? null);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLine(null);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [preview]);

  return (
    <DashboardChartFrame
      title="My payslip"
      description="Latest net pay and attendance cuts"
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {!line ? (
        <p className="text-xs text-muted-foreground">No payslip yet.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-primary" />
            <p className="text-sm text-muted-foreground">
              {(line as { yearMonth?: string }).yearMonth ?? 'Latest'}
            </p>
          </div>
          <p className="text-3xl font-semibold tabular-nums">
            ৳{Math.round(line.netBdt).toLocaleString('en-BD')}
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            <p>
              Late:{' '}
              <span className="font-medium text-foreground">
                {line.lateCount}
              </span>
              {line.latePenaltyBdt > 0
                ? ` · ৳${Math.round(line.latePenaltyBdt).toLocaleString('en-BD')}`
                : null}
            </p>
            <p>
              Absent:{' '}
              <span className="font-medium text-foreground">
                {line.absentDays}
              </span>
              {line.absentDeductionBdt > 0
                ? ` · ৳${Math.round(line.absentDeductionBdt).toLocaleString('en-BD')}`
                : null}
            </p>
          </div>
        </div>
      )}
      <PreviewSafeLink
        href="/dashboard/hr/my-payslip"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my payslips
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}

export function MeProfileCard() {
  const preview = useIsDashboardPreview();
  const [profile, setProfile] = React.useState<AttendanceEmployee | null>(null);
  const [loading, setLoading] = React.useState(!env.dashboardSample);
  const [sample, setSample] = React.useState(false);
  const today = todayYmd();

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setProfile(SAMPLE_ME_PROFILE);
      setSample(true);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    attendanceApi
      .myProfile()
      .then((me) => {
        if (controller.signal.aborted) return;
        setProfile(me.employee);
        setSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProfile(null);
          setSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [preview]);

  const gaps: string[] = [];
  if (profile && !profile.imageUrl) gaps.push('Photo');
  if (profile && !profile.emergencyContactName)
    gaps.push('Emergency contact');
  if (profile && !profile.emergencyContactPhone)
    gaps.push('Emergency phone');

  const careerDue = profile?.careerTrackEndsOn
    ? formatLeaveDaysAgo(profile.careerTrackEndsOn, today)
    : null;

  return (
    <DashboardChartFrame
      title="My profile & career"
      description="Gaps to fix and career track timing"
      loading={loading}
      showSample={sample}
      compact
      className="h-full"
    >
      {!profile ? (
        <p className="text-xs text-muted-foreground">
          Your login is not linked to an employee profile.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-start gap-2">
            <UserRound className="mt-0.5 size-4 text-primary" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{profile.name}</p>
              <p className="text-[11px] text-muted-foreground">
                {[profile.department, profile.designation]
                  .filter(Boolean)
                  .join(' · ') || 'No department yet'}
              </p>
            </div>
          </div>
          {profile.careerTrack ? (
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs">
              <p className="font-medium capitalize">{profile.careerTrack}</p>
              {profile.careerTrackEndsOn ? (
                <p className="mt-0.5 text-muted-foreground">
                  Ends {profile.careerTrackEndsOn}
                  {careerDue ? ` · ${careerDue}` : ''}
                </p>
              ) : null}
            </div>
          ) : null}
          {gaps.length ? (
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                Complete your profile
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {gaps.map((g) => (
                  <Badge
                    key={g}
                    variant="secondary"
                    className="bg-amber-500/15 text-[10px] text-amber-900 dark:text-amber-300"
                  >
                    {g}
                  </Badge>
                ))}
              </ul>
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" />
              Profile looks complete
            </p>
          )}
        </div>
      )}
      <PreviewSafeLink
        href="/dashboard/profile"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open my profile
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
