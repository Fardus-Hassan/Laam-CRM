'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendanceTodayAlerts,
} from '@laam/types';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  Timer,
  UserX,
  Umbrella,
} from 'lucide-react';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { Skeleton } from '@/components/ui/skeleton';

import {
  buildVisibleExport,
  clampCrmPageSize,
  CrmDataTable,
  CrmDataTablePagination,
  ReportColumnsMenu,
  type CrmColumnDef,
  type ExportColumnDef,
  useClientPagedRows,
} from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import { DataTableEmptyValue } from '@/components/data-table/cells';
import { ExportMenu } from '@/components/export-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { FORM_CONTROL_HEIGHT_CLASS } from '@/components/form/form-control';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import {
  downloadCsvAndExcel,
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

/** YYYY-MM-DD in an IANA timezone (matches API attendance policy). */
export const ATTENDANCE_TIMEZONE = 'Asia/Dhaka';

export function todayInTimeZone(
  timeZone: string = ATTENDANCE_TIMEZONE,
  now: Date = new Date(),
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

/** Shift a YYYY-MM-DD calendar date by whole days. */
export function shiftYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** HH:mm (24h storage) → 12-hour AM/PM for display. */
export function formatHmAmPm(hm: string): string {
  const [hRaw, mRaw] = hm.split(':');
  const hour = Number(hRaw);
  const minute = Number(mRaw);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return hm;
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  return `${h12}:${pad2(minute)} ${period}`;
}

/** Normalize schedule text like `10:00 – 19:00` → `10:00 AM – 7:00 PM`. */
export function formatScheduleLabel(label: string): string {
  if (/AM|PM/i.test(label)) return label;
  const match = label.match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
  if (!match?.[1] || !match[2]) return label;
  return `${formatHmAmPm(match[1])} – ${formatHmAmPm(match[2])}`;
}

function formatClock(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      timeZone: ATTENDANCE_TIMEZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

/** Bangladesh local YYYY-MM-DD + HH:mm from a punch ISO timestamp. */
export function punchedAtToBdDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: ATTENDANCE_TIMEZONE,
  }).format(d);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ATTENDANCE_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const hour = String(hourRaw === 24 ? 0 : hourRaw).padStart(2, '0');
  return { date, time: `${hour}:${minute}` };
}

/** Date + time in Bangladesh AM/PM (devices, audits). */
export function formatAttendanceDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-GB', {
      timeZone: ATTENDANCE_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function formatMinutes(mins: number) {
  if (!mins) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Tick next to date / status when HR approved late consider (hover = reason). */
function LateConsiderTick({
  row,
  className,
}: {
  row: AttendanceDailyRow;
  className?: string;
}) {
  if (!row.isLate || !row.lateConsidered) return null;
  const reason =
    row.lateConsiderationRemark?.trim() ||
    'Late considered — no salary cut for this day';
  return (
    <span
      className={cn(
        'inline-flex items-center text-emerald-600 dark:text-emerald-400',
        className,
      )}
      title={reason}
      aria-label={reason}
    >
      <CheckCircle2 className="size-3.5 shrink-0" />
    </span>
  );
}

function statusBadge(row: AttendanceDailyRow) {
  if (row.status === 'present' && row.isLate && row.lateConsidered) {
    const reason =
      row.lateConsiderationRemark?.trim() ||
      'Late considered — no salary cut for this day';
    return (
      <Badge
        variant="secondary"
        className="gap-1 bg-emerald-500/15 text-[10px] text-emerald-800 dark:text-emerald-300"
        title={reason}
      >
        <CheckCircle2 className="size-3" />
        Late · considered
      </Badge>
    );
  }
  if (row.status === 'present' && row.isLate) {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-300"
      >
        Late
      </Badge>
    );
  }

  const label =
    row.displayStatus?.trim() ||
    (row.status === 'present'
      ? 'Present'
      : row.status === 'absent'
        ? 'Out · Absent'
        : row.status === 'leave'
          ? row.leaveTypeName
            ? `Out · ${row.leaveTypeName} · Approved`
            : 'Leave'
          : row.status === 'weekend'
            ? 'Weekend'
            : row.status === 'holiday'
              ? 'Holiday'
              : row.status === 'upcoming'
                ? '—'
                : row.status === 'not_employed'
                  ? 'Not employed'
                  : row.status);

  const isOutLeave =
    row.status === 'leave' ||
    (row.status === 'absent' &&
      (row.leaveRequestStatus === 'pending' ||
        row.leaveRequestStatus === 'approved'));
  const isApplied =
    row.status === 'absent' && row.leaveRequestStatus === 'pending';
  const isUnauthorizedAbsent =
    row.status === 'absent' && !row.leaveRequestStatus;

  if (row.status === 'present') {
    return (
      <Badge variant="success" className="text-[10px]">
        {label}
      </Badge>
    );
  }
  if (isUnauthorizedAbsent || row.halfDayAbsent) {
    return (
      <Badge
        variant="destructive"
        className="max-w-[14rem] truncate text-[10px]"
      >
        {label}
      </Badge>
    );
  }
  if (isOutLeave) {
    return (
      <Badge
        variant="secondary"
        title={label}
        className={
          isApplied
            ? 'max-w-[14rem] truncate bg-amber-500/15 text-[10px] text-amber-800 dark:text-amber-200'
            : 'max-w-[14rem] truncate bg-sky-500/15 text-[10px] text-sky-800 dark:text-sky-200'
        }
      >
        {label}
      </Badge>
    );
  }
  if (row.status === 'weekend' || row.status === 'holiday') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        {label}
      </Badge>
    );
  }
  if (row.status === 'upcoming') {
    return (
      <Badge
        variant="outline"
        className="text-[10px] font-normal text-muted-foreground"
      >
        —
      </Badge>
    );
  }
  if (row.status === 'not_employed') {
    return (
      <Badge
        variant="outline"
        className="text-[10px] font-normal text-muted-foreground"
      >
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="max-w-[14rem] truncate text-[10px]">
      {label}
    </Badge>
  );
}

export type AttendanceStatusFilter =
  | ''
  | 'present'
  | 'absent'
  | 'weekend'
  | 'holiday'
  | 'leave'
  | 'late'
  | 'early';

export const ATTENDANCE_STATUS_FILTER_OPTIONS: Array<{
  value: AttendanceStatusFilter;
  label: string;
}> = [
  { value: '', label: 'All statuses' },
  { value: 'present', label: 'Present (on-time)' },
  { value: 'late', label: 'Late' },
  { value: 'early', label: 'Early leave' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'On leave' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'weekend', label: 'Weekend' },
];

/** Map table filter values to API `status` query param. */
export function toApiAttendanceDailyStatus(
  status: AttendanceStatusFilter,
): import('@laam/types').AttendanceDailyStatusFilter | undefined {
  if (!status) return undefined;
  if (status === 'early') return 'early_leave';
  return status;
}

export function matchesAttendanceStatusFilter(
  row: AttendanceDailyRow,
  status: AttendanceStatusFilter,
): boolean {
  if (!status) return true;
  if (status === 'late') return row.isLate;
  if (status === 'early') return row.isEarlyLeave;
  if (status === 'present') return row.status === 'present' && !row.isLate;
  if (status === 'absent')
    return row.status === 'absent' || !!row.halfDayAbsent;
  return row.status === status;
}

export function filterAttendanceRows(
  rows: AttendanceDailyRow[],
  options: {
    today: string;
    status?: AttendanceStatusFilter;
    search?: string;
    onlyDate?: string;
    hideFuture?: boolean;
  },
): AttendanceDailyRow[] {
  const q = options.search?.trim().toLowerCase() ?? '';
  return rows.filter((row) => {
    if (options.hideFuture !== false && row.date > options.today) return false;
    if (options.onlyDate && row.date !== options.onlyDate) return false;
    if (!matchesAttendanceStatusFilter(row, options.status ?? '')) return false;
    if (!q) return true;
    return (
      row.employeeName.toLowerCase().includes(q) ||
      row.devicePin.toLowerCase().includes(q)
    );
  });
}

export const ATTENDANCE_EXPORT_COLUMNS: ExportColumnDef<AttendanceDailyRow>[] =
  [
    {
      id: 'date',
      label: 'Date',
      locked: true,
      value: (row) => formatDate(row.date),
    },
    {
      id: 'employee',
      label: 'Employee',
      locked: true,
      value: (row) => row.employeeName,
    },
    { id: 'pin', label: 'PIN', value: (row) => row.devicePin },
    {
      id: 'status',
      label: 'Status',
      locked: true,
      value: (row) =>
        row.isLate && row.lateConsidered
          ? 'Late · considered'
          : row.isLate
            ? 'late'
            : row.isEarlyLeave && row.status === 'present'
              ? 'early_leave'
              : row.displayStatus || row.status,
    },
    {
      id: 'schedule',
      label: 'Schedule',
      value: (row) => formatScheduleLabel(row.scheduleLabel),
    },
    {
      id: 'checkIn',
      label: 'Check-in',
      value: (row) => (row.checkInAt ? formatClock(row.checkInAt) : ''),
    },
    {
      id: 'checkOut',
      label: 'Check-out',
      value: (row) => (row.checkOutAt ? formatClock(row.checkOutAt) : ''),
    },
    {
      id: 'worked',
      label: 'Worked (min)',
      value: (row) => row.workedMinutes,
    },
    { id: 'late', label: 'Late (min)', value: (row) => row.lateMinutes },
    {
      id: 'early',
      label: 'Early (min)',
      value: (row) => row.earlyLeaveMinutes,
    },
  ];

/** @deprecated Prefer ATTENDANCE_EXPORT_COLUMNS + buildVisibleExport */
export const ATTENDANCE_EXPORT_HEADERS = ATTENDANCE_EXPORT_COLUMNS.map(
  (c) => c.label,
);

export function mapAttendanceExportRows(
  rows: AttendanceDailyRow[],
  hiddenColumns?: Set<string>,
) {
  return buildVisibleExport(
    ATTENDANCE_EXPORT_COLUMNS,
    hiddenColumns ?? new Set(),
    rows,
  ).rows;
}

export function exportAttendanceRows(
  rows: AttendanceDailyRow[],
  filename: string,
  brand?: ReportBrand,
  hiddenColumns?: Set<string>,
) {
  const bundle = buildVisibleExport(
    ATTENDANCE_EXPORT_COLUMNS,
    hiddenColumns ?? new Set(),
    rows,
  );
  downloadCsvAndExcel(filename, bundle.headers, bundle.rows, brand);
}

export function exportAttendanceTable(
  rows: AttendanceDailyRow[],
  filename: string,
  format: TableExportFormat,
  brand?: ReportBrand,
  hiddenColumns?: Set<string>,
) {
  const bundle = buildVisibleExport(
    ATTENDANCE_EXPORT_COLUMNS,
    hiddenColumns ?? new Set(),
    rows,
  );
  downloadTable(filename, bundle.headers, bundle.rows, format, brand);
}

export function AttendanceSummaryCards({
  summary,
  /** HR attendance: Present / Absent / Leave / Late only. */
  variant = 'period',
  title,
  description,
  headerEnd,
  loading = false,
}: {
  summary: AttendancePeriodSummary | null;
  variant?: 'period' | 'day';
  title?: string;
  description?: string;
  headerEnd?: React.ReactNode;
  loading?: boolean;
}) {
  const present = summary?.totalPresent ?? summary?.presentDays ?? 0;
  const absent = summary?.totalAbsent ?? summary?.absentDays ?? 0;
  const late = summary?.totalLate ?? summary?.lateCheckIns ?? 0;
  const early =
    summary?.totalEarlyLeave ??
    summary?.earlyLeaveDays ??
    summary?.earlyCheckOuts ??
    0;
  const onTime = Math.max(0, present - late);
  const twd = summary?.totalWorkingDays ?? present + absent;
  const tal = summary?.totalApprovedLeave ?? 0;
  const tul = summary?.totalUnpaidLeave ?? 0;
  const thd = summary?.totalHalfDayLeave ?? 0;
  const leaveDays = tal + tul;
  const rangeLabel =
    summary?.from && summary?.to
      ? summary.from === summary.to
        ? formatDate(summary.from)
        : `${formatDate(summary.from)} → ${formatDate(summary.to)}`
      : null;
  const dayMode = variant === 'day';

  const dutyDenom = Math.max(1, twd);
  const presentPct = Math.min(100, Math.round((present / dutyDenom) * 100));
  const absentPct = Math.min(100, Math.round((absent / dutyDenom) * 100));
  const leavePct = Math.min(
    100 - presentPct,
    Math.round((leaveDays / dutyDenom) * 100),
  );

  const metrics: Array<{
    key: string;
    label: string;
    short: string;
    value: string | number;
    hint: string;
    tone: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'present',
      label: 'Present',
      short: 'TP',
      value: present,
      hint: `${onTime} on-time · ${late} late`,
      tone: 'text-emerald-700 dark:text-emerald-300',
      icon: CheckCircle2,
    },
    {
      key: 'absent',
      label: 'Absent',
      short: 'TA',
      value: absent,
      hint: absent > 0 ? 'Needs review' : 'Clear',
      tone: 'text-rose-700 dark:text-rose-300',
      icon: UserX,
    },
    {
      key: 'leave',
      label: 'Leave',
      short: 'TAL',
      value: leaveDays,
      hint: `Paid ${tal} · Unpaid ${tul}${thd ? ` · Half ${thd}` : ''}`,
      tone: 'text-sky-700 dark:text-sky-300',
      icon: Umbrella,
    },
    {
      key: 'late',
      label: 'Late',
      short: 'TL',
      value: late,
      hint: late > 0 ? 'After shift start' : 'On time',
      tone: 'text-amber-700 dark:text-amber-300',
      icon: Clock3,
    },
    {
      key: 'early',
      label: 'Early leave',
      short: 'EL',
      value: early,
      hint: early > 0 ? 'Before shift end' : 'None',
      tone: 'text-orange-700 dark:text-orange-300',
      icon: Timer,
    },
  ];

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-2',
        )}
      >
        <div>
          <CardTitle className="text-sm">
            {title ?? (dayMode ? 'Day pulse' : 'Period pulse')}
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {description ??
              (dayMode
                ? 'Present, absent, leave, late, and early leave for the selected day'
                : 'Present, absent, leave, late, and early leave for this period')}
            {rangeLabel ? ` · ${rangeLabel}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerEnd}
          {loading ? (
            <Skeleton className="h-5 w-28" />
          ) : absent > 0 ? (
            <Badge
              variant="secondary"
              className="bg-rose-500/15 text-rose-800 dark:text-rose-300"
            >
              {absent} absent to review
            </Badge>
          ) : (
            <Badge
              variant="secondary"
              className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
            >
              Attendance healthy
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        <div
          className={cn(
            'grid gap-2',
            dayMode
              ? 'grid-cols-5'
              : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5',
          )}
        >
          {metrics.map((m) => (
            <div
              key={m.key}
              title={`${m.label} (${m.short})`}
              className="rounded-xl border border-border/80 bg-muted/20 px-3 py-3 transition-colors hover:bg-muted/35"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {m.label}
                </p>
                <m.icon className={cn('size-3.5 opacity-70', m.tone)} />
              </div>
              {loading ? (
                <>
                  <Skeleton className="mt-2 h-7 w-12" />
                  <Skeleton className="mt-2 h-3 w-20" />
                </>
              ) : (
                <>
                  <p
                    className={cn(
                      'mt-1.5 text-2xl font-semibold tracking-tight tabular-nums',
                      m.tone,
                    )}
                  >
                    {m.value}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-muted-foreground">
                    {m.hint}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {loading ? 'Duty mix' : `Duty mix (of ${twd} working days)`}
            </span>
            {loading ? (
              <Skeleton className="h-3 w-40" />
            ) : (
              <span className="tabular-nums">
                {presentPct}% present · {absentPct}% absent · {leavePct}% leave
              </span>
            )}
          </div>
          <div
            className="flex h-2.5 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={
              loading
                ? 'Loading attendance mix'
                : `Present ${presentPct} percent, absent ${absentPct} percent, leave ${leavePct} percent`
            }
            aria-busy={loading || undefined}
          >
            {loading ? (
              <Skeleton className="h-full w-full rounded-full" />
            ) : (
              <>
                <span
                  className="bg-emerald-500/80"
                  style={{ width: `${presentPct}%` }}
                />
                <span
                  className="bg-rose-500/70"
                  style={{ width: `${absentPct}%` }}
                />
                <span className="bg-sky-500/70" style={{ width: `${leavePct}%` }} />
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-emerald-500/80" />
              Present
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-rose-500/70" />
              Absent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-sky-500/70" />
              Leave
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

type AttendanceDailyTableBaseProps = {
  rows: AttendanceDailyRow[];
  showEmployee?: boolean;
  /** Policy timezone — used to hide dates that have not arrived yet. */
  timezone?: string;
  enableFilters?: boolean;
  /** When filters are on, hide the name/PIN search (e.g. personal log). */
  showSearch?: boolean;
  enableExport?: boolean;
  isLoading?: boolean;
  /** Extra controls rendered at the start of the toolbar (e.g. department). */
  toolbarStart?: React.ReactNode;
  /** My attendance: click Schedule to change that day's shift. */
  onScheduleClick?: (row: AttendanceDailyRow) => void;
};

type AttendanceDailyTableClientProps = AttendanceDailyTableBaseProps & {
  mode?: 'client';
};

export type AttendanceListSortBy = 'date' | 'name' | 'employeeId';

const ATTENDANCE_SORT_OPTIONS: Array<{
  value: string;
  label: string;
  sortBy: AttendanceListSortBy;
  sortDir: 'asc' | 'desc';
}> = [
  { value: 'date:desc', label: 'Date · newest', sortBy: 'date', sortDir: 'desc' },
  { value: 'date:asc', label: 'Date · oldest', sortBy: 'date', sortDir: 'asc' },
  { value: 'name:asc', label: 'Name · A–Z', sortBy: 'name', sortDir: 'asc' },
  { value: 'name:desc', label: 'Name · Z–A', sortBy: 'name', sortDir: 'desc' },
  {
    value: 'employeeId:asc',
    label: 'ID · A–Z',
    sortBy: 'employeeId',
    sortDir: 'asc',
  },
  {
    value: 'employeeId:desc',
    label: 'ID · Z–A',
    sortBy: 'employeeId',
    sortDir: 'desc',
  },
];

function attendanceSortValue(
  sortBy: AttendanceListSortBy,
  sortDir: 'asc' | 'desc',
) {
  return `${sortBy}:${sortDir}`;
}

type AttendanceDailyTableServerProps = AttendanceDailyTableBaseProps & {
  mode: 'server';
  total: number;
  page: number;
  pageSize: number;
  search: string;
  status: AttendanceStatusFilter;
  sortBy?: AttendanceListSortBy;
  sortDir: 'asc' | 'desc';
  onSearchChange: (value: string) => void;
  onStatusChange: (status: AttendanceStatusFilter) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSortByChange?: (sortBy: AttendanceListSortBy) => void;
  onSortDirChange: (sortDir: 'asc' | 'desc') => void;
  /** Full-range export (respects current column visibility). */
  onExport?: (
    format: import('@/lib/export-csv').TableExportFormat,
    brand: import('@/lib/export-csv').ReportBrand,
    hiddenColumns: Set<string>,
  ) => void | Promise<void>;
  exportFilename?: string;
  exportSubtitle?: string;
};

export function AttendanceDailyTable(
  props: AttendanceDailyTableClientProps | AttendanceDailyTableServerProps,
) {
  const {
    rows,
    showEmployee,
    timezone = 'Asia/Dhaka',
    enableFilters = true,
    showSearch = true,
    enableExport = true,
    isLoading = false,
    toolbarStart,
    onScheduleClick,
  } = props;
  const isServer = props.mode === 'server';

  const [clientSortBy, setClientSortBy] =
    React.useState<AttendanceListSortBy>('date');
  const [clientSortDir, setClientSortDir] = React.useState<'desc' | 'asc'>(
    'desc',
  );
  const [clientStatus, setClientStatus] =
    React.useState<AttendanceStatusFilter>('');
  const [clientSearch, setClientSearch] = React.useState('');
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    showEmployee
      ? 'hr.attendance.dailyLog.hiddenColumns'
      : 'hr.attendance.dailyLog.personal.hiddenColumns',
  );
  const today = todayInTimeZone(timezone);

  const sortBy = isServer ? (props.sortBy ?? 'date') : clientSortBy;
  const sortDir = isServer ? props.sortDir : clientSortDir;
  const status = isServer ? props.status : clientStatus;
  const search = isServer ? props.search : clientSearch;

  const visible = isServer
    ? rows
    : filterAttendanceRows(rows, {
        today,
        status,
        search,
        hideFuture: true,
      })
        .slice()
        .sort((a, b) => {
          const nameCmp = a.employeeName.localeCompare(b.employeeName, undefined, {
            sensitivity: 'base',
            numeric: true,
          });
          const idCmp = a.devicePin.localeCompare(b.devicePin, undefined, {
            numeric: true,
          });
          const dateCmp = a.date.localeCompare(b.date);
          const dir = sortDir === 'asc' ? 1 : -1;
          if (sortBy === 'name') {
            return nameCmp !== 0 ? dir * nameCmp : dateCmp;
          }
          if (sortBy === 'employeeId') {
            return idCmp !== 0 ? dir * idCmp : nameCmp || dateCmp;
          }
          return dateCmp !== 0 ? dir * dateCmp : nameCmp;
        });

  const filterKey = `${status}|${search}|${sortBy}|${sortDir}|${showEmployee ? 1 : 0}`;
  const clientPaged = useClientPagedRows(isServer ? [] : visible, {
    initialPageSize: 31,
    resetKey: filterKey,
  });

  const tableRows = isServer ? rows : clientPaged.pageRows;
  const tablePage = isServer ? props.page : clientPaged.page;
  const tablePageSize = isServer ? props.pageSize : clientPaged.pageSize;
  const tableTotal = isServer ? props.total : clientPaged.total;
  const showPagination = isServer
    ? props.total > 0
    : clientPaged.showPagination;

  const columnChoices = React.useMemo(() => {
    const choices: Array<{ id: string; label: string; locked?: boolean }> = [
      { id: 'date', label: 'Date', locked: true },
    ];
    if (showEmployee) {
      choices.push(
        { id: 'employee', label: 'Employee', locked: true },
        { id: 'pin', label: 'PIN' },
      );
    }
    choices.push(
      { id: 'schedule', label: 'Schedule' },
      { id: 'status', label: 'Status', locked: true },
      { id: 'checkIn', label: 'Check-in' },
      { id: 'checkOut', label: 'Check-out' },
      { id: 'worked', label: 'Worked' },
      { id: 'late', label: 'Late' },
      { id: 'early', label: 'Early' },
    );
    return choices;
  }, [showEmployee]);

  const exportHide = React.useMemo(() => {
    const hide = new Set(hiddenColumns);
    if (!showEmployee) {
      hide.add('employee');
      hide.add('pin');
    }
    return hide;
  }, [hiddenColumns, showEmployee]);

  const exportBundle = React.useMemo(
    () => buildVisibleExport(ATTENDANCE_EXPORT_COLUMNS, exportHide, visible),
    [exportHide, visible],
  );

  const serverExport = isServer ? props.onExport : undefined;
  const exportFilename =
    (isServer ? props.exportFilename : undefined) ?? `attendance-${today}`;
  const exportSubtitle = isServer ? props.exportSubtitle : undefined;

  const columns = React.useMemo((): CrmColumnDef<AttendanceDailyRow>[] => {
    const cols: CrmColumnDef<AttendanceDailyRow>[] = [
      {
        id: 'date',
        accessorKey: 'date',
        header: 'Date',
        meta: { priority: 'primary', label: 'Date' },
        cell: ({ row }) => {
          const ymd = row.original.date;
          let dayLabel = '';
          try {
            const [y, m, d] = ymd.split('-').map(Number);
            if (y && m && d) {
              dayLabel = new Intl.DateTimeFormat('en-US', {
                weekday: 'short',
                timeZone: 'UTC',
              }).format(new Date(Date.UTC(y, m - 1, d)));
            }
          } catch {
            dayLabel = '';
          }
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
              {dayLabel ? (
                <span className="font-normal text-muted-foreground">
                  {dayLabel}
                </span>
              ) : null}
              {formatDate(ymd)}
              <LateConsiderTick row={row.original} />
            </span>
          );
        },
      },
    ];
    if (showEmployee) {
      cols.push({
        id: 'employee',
        accessorKey: 'employeeName',
        header: 'Employee',
        meta: { priority: 'primary', label: 'Employee' },
        cell: ({ row }) => (
          <div>
            <EmployeeNameLink
              employeeId={row.original.employeeId}
              name={row.original.employeeName}
              className="text-sm"
            />
            {!hiddenColumns.has('pin') ? (
              <div className="text-[11px] text-muted-foreground">
                PIN {row.original.devicePin}
              </div>
            ) : null}
          </div>
        ),
      });
    }
    cols.push(
      {
        id: 'schedule',
        header: 'Schedule',
        meta: { priority: 'secondary', label: 'Schedule' },
        cell: ({ row }) => (
          <ScheduleCell
            row={row.original}
            onScheduleClick={onScheduleClick}
          />
        ),
      },
      {
        id: 'status',
        header: 'Status',
        meta: { priority: 'primary', label: 'Status' },
        cell: ({ row }) => statusBadge(row.original),
      },
      {
        id: 'checkIn',
        header: 'Check-in',
        meta: { priority: 'secondary', label: 'Check-in' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div>
              <span
                className={cn(
                  'inline-flex items-center gap-1',
                  r.isLate && !r.lateConsidered && 'text-amber-600',
                )}
              >
                {formatClock(r.checkInAt)}
                <LateConsiderTick row={r} />
              </span>
              {r.isLate ? (
                <div
                  className={cn(
                    'text-[10px]',
                    r.lateConsidered
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-amber-600',
                  )}
                  title={
                    r.lateConsidered
                      ? r.lateConsiderationRemark?.trim() ||
                        'Late considered — no salary cut'
                      : undefined
                  }
                >
                  {formatMinutes(r.lateMinutes)} late
                  {r.lateConsidered ? ' · no salary cut' : ''}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'checkOut',
        header: 'Check-out',
        meta: { priority: 'secondary', label: 'Check-out' },
        cell: ({ row }) => (
          <div>
            <span className={cn(row.original.isEarlyLeave && 'text-amber-600')}>
              {formatClock(row.original.checkOutAt)}
            </span>
            {row.original.isEarlyLeave ? (
              <div className="text-[10px] text-amber-600">
                {formatMinutes(row.original.earlyLeaveMinutes)} early
              </div>
            ) : null}
          </div>
        ),
      },
      {
        id: 'worked',
        header: 'Worked',
        meta: { priority: 'hidden-mobile', label: 'Worked' },
        cell: ({ row }) => formatMinutes(row.original.workedMinutes),
      },
      {
        id: 'late',
        header: 'Late',
        meta: { priority: 'hidden-mobile', label: 'Late' },
        cell: ({ row }) =>
          row.original.isLate ? (
            <span
              title={
                row.original.lateConsidered
                  ? row.original.lateConsiderationRemark?.trim() ||
                    'Late considered — no salary cut'
                  : undefined
              }
              className={cn(
                'inline-flex items-center gap-1',
                row.original.lateConsidered
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : undefined,
              )}
            >
              {formatMinutes(row.original.lateMinutes)}
              <LateConsiderTick row={row.original} />
            </span>
          ) : (
            <DataTableEmptyValue />
          ),
      },
      {
        id: 'early',
        header: 'Early',
        meta: { priority: 'hidden-mobile', label: 'Early' },
        cell: ({ row }) =>
          row.original.isEarlyLeave ? (
            formatMinutes(row.original.earlyLeaveMinutes)
          ) : (
            <DataTableEmptyValue />
          ),
      },
    );
    return cols.filter((col) => !col.id || !hiddenColumns.has(col.id));
  }, [showEmployee, hiddenColumns, onScheduleClick]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        {toolbarStart}
        {enableFilters ? (
          <>
            <FormField label="Status" className="w-[170px]">
              <FormSelect
                value={status}
                onChange={(v) => {
                  const next = v as AttendanceStatusFilter;
                  if (isServer) props.onStatusChange(next);
                  else setClientStatus(next);
                }}
                placeholder="All statuses"
                searchable={false}
                options={ATTENDANCE_STATUS_FILTER_OPTIONS}
                portal
              />
            </FormField>
            {showSearch ? (
              <FormField label="Search" className="min-w-[200px] flex-1">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <FormInput
                    value={search}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (isServer) props.onSearchChange(next);
                      else setClientSearch(next);
                    }}
                    placeholder="Name or PIN…"
                    className="pl-8"
                  />
                </div>
              </FormField>
            ) : null}
          </>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">
            {tableTotal
              ? `${tableTotal} row${tableTotal === 1 ? '' : 's'}`
              : 'No rows'}
          </p>
          <ReportColumnsMenu
            columns={columnChoices}
            hidden={hiddenColumns}
            onHiddenChange={setHiddenColumns}
          />
          <FormField label="Sort" className="w-[160px]">
            <FormSelect
              value={attendanceSortValue(sortBy, sortDir)}
              onChange={(v) => {
                const opt =
                  ATTENDANCE_SORT_OPTIONS.find((o) => o.value === v) ??
                  ATTENDANCE_SORT_OPTIONS[0]!;
                if (isServer) {
                  props.onSortByChange?.(opt.sortBy);
                  props.onSortDirChange(opt.sortDir);
                } else {
                  setClientSortBy(opt.sortBy);
                  setClientSortDir(opt.sortDir);
                }
              }}
              searchable={false}
              options={ATTENDANCE_SORT_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              portal
            />
          </FormField>
          {enableExport ? (
            <ExportMenu
              filename={exportFilename}
              title="Attendance export"
              subtitle={exportSubtitle}
              disabled={isServer ? tableTotal === 0 : !visible.length}
              headers={exportBundle.headers}
              rows={exportBundle.rows}
              onExport={
                serverExport
                  ? (format, brand) =>
                      void serverExport(format, brand, exportHide)
                  : undefined
              }
            />
          ) : null}
        </div>
      </div>

      {!tableTotal && !isLoading ? (
        <p className="text-sm text-muted-foreground">
          No attendance rows match these filters.
        </p>
      ) : (
        <CrmDataTable
          columns={columns}
          data={tableRows}
          getRowId={(row) => `${row.employeeId}-${row.date}`}
          density="compact"
          entityLabel="rows"
          enableRowSelection={false}
          showToolbar={false}
          minTableWidth={960}
          isLoading={isLoading}
          page={tablePage}
          pageSize={tablePageSize}
          total={tableTotal}
          pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
          onPageChange={isServer ? props.onPageChange : clientPaged.setPage}
          onPageSizeChange={
            isServer
              ? (size) => props.onPageSizeChange(clampCrmPageSize(size, 31))
              : clientPaged.setPageSize
          }
          showPagination={showPagination}
        />
      )}
    </div>
  );
}

type AttendanceTodayBoardBaseProps = {
  rows: AttendanceDailyRow[];
  timezone?: string;
  showEmployee?: boolean;
  /** When true, render table only (parent supplies the card/tabs). */
  embedded?: boolean;
  isLoading?: boolean;
  /** Server mode: day being shown (YYYY-MM-DD); defaults to today. */
  date?: string;
  onDateChange?: (date: string) => void;
  /** Chip / table status filter. Click a chip again to clear. */
  status?: AttendanceStatusFilter;
  onStatusChange?: (status: AttendanceStatusFilter) => void;
  /** Summary chips when server mode (full-day counts, not just current page). */
  summaryCounts?: {
    present: number;
    late: number;
    absent: number;
    weekend: number;
  };
  /** Extra controls at the start of the toolbar (e.g. department). */
  toolbarStart?: React.ReactNode;
  sortBy?: AttendanceListSortBy;
  sortDir?: 'asc' | 'desc';
  onSortByChange?: (sortBy: AttendanceListSortBy) => void;
  onSortDirChange?: (sortDir: 'asc' | 'desc') => void;
};

type AttendanceTodayBoardClientProps = AttendanceTodayBoardBaseProps & {
  mode?: 'client';
};

type AttendanceTodayBoardServerProps = AttendanceTodayBoardBaseProps & {
  mode: 'server';
  total: number;
  page: number;
  pageSize: number;
  search: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onExport?: (
    format: import('@/lib/export-csv').TableExportFormat,
    brand: import('@/lib/export-csv').ReportBrand,
    hiddenColumns: Set<string>,
  ) => void | Promise<void>;
};

export function AttendanceTodayBoard(
  props: AttendanceTodayBoardClientProps | AttendanceTodayBoardServerProps,
) {
  const {
    rows,
    timezone = 'Asia/Dhaka',
    showEmployee = true,
    embedded = false,
    isLoading = false,
    summaryCounts,
    onDateChange,
    toolbarStart,
    sortBy = 'name',
    sortDir = 'asc',
    onSortByChange,
    onSortDirChange,
  } = props;
  const isServer = props.mode === 'server';

  const [clientSearch, setClientSearch] = React.useState('');
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    showEmployee
      ? 'hr.attendance.dayBoard.hiddenColumns'
      : 'hr.attendance.dayBoard.personal.hiddenColumns',
  );
  const today = todayInTimeZone(timezone);
  const day = props.date ?? today;
  const dayLabel = day === today ? 'today' : 'this day';
  const search = isServer ? props.search : clientSearch;
  const todaySortOptions = ATTENDANCE_SORT_OPTIONS.filter(
    (o) => o.sortBy !== 'date',
  );

  const status: AttendanceStatusFilter = props.status ?? '';
  const todayRows = isServer
    ? rows
    : filterAttendanceRows(rows, {
        today,
        onlyDate: today,
        search,
        status,
        hideFuture: true,
      }).sort((a, b) =>
        a.employeeName.localeCompare(b.employeeName, undefined, {
          sensitivity: 'base',
        }),
      );

  const clientPaged = useClientPagedRows(isServer ? [] : todayRows, {
    initialPageSize: 31,
    resetKey: `${search}|${status}|${today}|${showEmployee ? 1 : 0}`,
  });

  const tableRows = isServer ? rows : clientPaged.pageRows;
  const tablePage = isServer ? props.page : clientPaged.page;
  const tablePageSize = isServer ? props.pageSize : clientPaged.pageSize;
  const tableTotal = isServer ? props.total : clientPaged.total;
  const showPagination = isServer
    ? props.total > 0
    : clientPaged.showPagination;

  const todayColumnChoices = React.useMemo(() => {
    const choices: Array<{ id: string; label: string; locked?: boolean }> = [];
    if (showEmployee) {
      choices.push(
        { id: 'employee', label: 'Employee', locked: true },
        { id: 'pin', label: 'PIN' },
      );
    }
    choices.push(
      { id: 'schedule', label: 'Schedule' },
      { id: 'status', label: 'Status', locked: true },
      { id: 'checkIn', label: 'Check-in' },
      { id: 'checkOut', label: 'Check-out' },
      { id: 'worked', label: 'Worked' },
      { id: 'late', label: 'Late' },
      { id: 'early', label: 'Early' },
    );
    return choices;
  }, [showEmployee]);

  const todayExportHide = React.useMemo(() => {
    const hide = new Set(hiddenColumns);
    hide.add('date');
    if (!showEmployee) {
      hide.add('employee');
      hide.add('pin');
    }
    return hide;
  }, [hiddenColumns, showEmployee]);

  const todayExportBundle = React.useMemo(
    () =>
      buildVisibleExport(
        ATTENDANCE_EXPORT_COLUMNS,
        todayExportHide,
        isServer ? [] : todayRows,
      ),
    [todayExportHide, isServer, todayRows],
  );

  const todayColumns = React.useMemo((): CrmColumnDef<AttendanceDailyRow>[] => {
    const cols: CrmColumnDef<AttendanceDailyRow>[] = [];
    if (showEmployee) {
      cols.push({
        id: 'employee',
        accessorKey: 'employeeName',
        header: 'Employee',
        meta: { priority: 'primary', label: 'Employee' },
        cell: ({ row }) => (
          <div>
            <EmployeeNameLink
              employeeId={row.original.employeeId}
              name={row.original.employeeName}
              className="text-sm"
            />
            {!hiddenColumns.has('pin') ? (
              <div className="text-[11px] text-muted-foreground">
                PIN {row.original.devicePin}
                {row.original.department
                  ? ` · ${row.original.department}`
                  : ''}
              </div>
            ) : row.original.department ? (
              <div className="text-[11px] text-muted-foreground">
                {row.original.department}
              </div>
            ) : null}
          </div>
        ),
      });
    }
    cols.push(
      {
        id: 'schedule',
        header: 'Schedule',
        meta: { priority: 'secondary', label: 'Schedule' },
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatScheduleLabel(row.original.scheduleLabel)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        meta: { priority: 'primary', label: 'Status' },
        cell: ({ row }) => statusBadge(row.original),
      },
      {
        id: 'checkIn',
        header: 'Check-in',
        meta: { priority: 'secondary', label: 'Check-in' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="inline-flex items-center gap-1">
              {formatClock(r.checkInAt)}
              <LateConsiderTick row={r} />
            </span>
          );
        },
      },
      {
        id: 'checkOut',
        header: 'Check-out',
        meta: { priority: 'secondary', label: 'Check-out' },
        cell: ({ row }) => formatClock(row.original.checkOutAt),
      },
      {
        id: 'worked',
        header: 'Worked',
        meta: { priority: 'hidden-mobile', label: 'Worked' },
        cell: ({ row }) => formatMinutes(row.original.workedMinutes),
      },
      {
        id: 'late',
        header: 'Late',
        meta: { priority: 'hidden-mobile', label: 'Late' },
        cell: ({ row }) =>
          row.original.isLate ? (
            <span
              title={
                row.original.lateConsidered
                  ? row.original.lateConsiderationRemark?.trim() ||
                    'Late considered — no salary cut'
                  : undefined
              }
              className={cn(
                'inline-flex items-center gap-1',
                row.original.lateConsidered
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : undefined,
              )}
            >
              {formatMinutes(row.original.lateMinutes)}
              <LateConsiderTick row={row.original} />
            </span>
          ) : (
            <DataTableEmptyValue />
          ),
      },
      {
        id: 'early',
        header: 'Early',
        meta: { priority: 'hidden-mobile', label: 'Early' },
        cell: ({ row }) =>
          row.original.isEarlyLeave ? (
            formatMinutes(row.original.earlyLeaveMinutes)
          ) : (
            <DataTableEmptyValue />
          ),
      },
    );
    return cols.filter((col) => !col.id || !hiddenColumns.has(col.id));
  }, [showEmployee, hiddenColumns]);

  const allToday = isServer
    ? []
    : filterAttendanceRows(rows, {
        today,
        onlyDate: today,
        hideFuture: true,
      });
  const present =
    summaryCounts?.present ??
    allToday.filter((r) => r.status === 'present').length;
  const late = summaryCounts?.late ?? allToday.filter((r) => r.isLate).length;
  const absent =
    summaryCounts?.absent ??
    allToday.filter((r) => r.status === 'absent').length;
  const weekend =
    summaryCounts?.weekend ??
    allToday.filter((r) => r.status === 'weekend').length;

  function toggleStatus(next: AttendanceStatusFilter) {
    const value = status === next ? '' : next;
    props.onStatusChange?.(value);
  }

  const chipClass = (active: boolean, tone: string) =>
    cn(
      'rounded-full px-2 py-0.5 text-[11px] font-medium transition-shadow',
      tone,
      props.onStatusChange && 'cursor-pointer hover:opacity-90',
      active && 'ring-2 ring-offset-1 ring-foreground/40',
    );

  const chips = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={chipClass(
          status === 'present',
          'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_14%,white)] text-[var(--brand-primary-dark,#0b4d2a)]',
        )}
        aria-pressed={status === 'present'}
        disabled={!props.onStatusChange}
        onClick={() => toggleStatus('present')}
      >
        {present} present
      </button>
      <button
        type="button"
        className={chipClass(status === 'late', 'bg-amber-500/15 text-amber-700')}
        aria-pressed={status === 'late'}
        disabled={!props.onStatusChange}
        onClick={() => toggleStatus('late')}
      >
        {late} late
      </button>
      <button
        type="button"
        className={chipClass(
          status === 'absent',
          'bg-destructive/10 text-destructive',
        )}
        aria-pressed={status === 'absent'}
        disabled={!props.onStatusChange}
        onClick={() => toggleStatus('absent')}
      >
        {absent} absent
      </button>
      {weekend > 0 ? (
        <button
          type="button"
          className={chipClass(
            status === 'weekend',
            'bg-muted text-muted-foreground',
          )}
          aria-pressed={status === 'weekend'}
          disabled={!props.onStatusChange}
          onClick={() => toggleStatus('weekend')}
        >
          {weekend} weekend
        </button>
      ) : null}
    </div>
  );

  const exportControl = (
    <ExportMenu
      filename={`attendance-${day}${status ? `-${status}` : ''}`}
      title="Attendance"
      subtitle={
        status ? `${formatDate(day)} · ${status}` : formatDate(day)
      }
      disabled={isServer ? tableTotal === 0 : todayRows.length === 0}
      headers={todayExportBundle.headers}
      rows={todayExportBundle.rows}
      onExport={
        isServer && props.onExport
          ? (format, brand) =>
              void props.onExport?.(format, brand, todayExportHide)
          : isServer
            ? undefined
            : (format, brand) => {
                exportAttendanceTable(
                  todayRows,
                  `attendance-${day}${status ? `-${status}` : ''}`,
                  format,
                  brand,
                  todayExportHide,
                );
              }
      }
    />
  );

  const searchField = (
    <FormField label="Search" className="min-w-[200px] max-w-sm flex-1">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <FormInput
          value={search}
          onChange={(e) => {
            const next = e.target.value;
            if (isServer) props.onSearchChange(next);
            else setClientSearch(next);
          }}
          placeholder="Name or PIN…"
          className="pl-8"
        />
      </div>
    </FormField>
  );

  const body =
    !tableTotal && !isLoading ? (
      <p className="text-sm text-muted-foreground">
        {search.trim() || status
          ? `No employees match this filter for ${dayLabel}.`
          : `No employees in this filter for ${dayLabel}.`}
      </p>
    ) : (
      <CrmDataTable
        columns={todayColumns}
        data={tableRows}
        getRowId={(row) => `${row.employeeId}-${row.date}`}
        density="compact"
        entityLabel="people"
        enableRowSelection={false}
        showToolbar={false}
        minTableWidth={640}
        isLoading={isLoading}
        page={tablePage}
        pageSize={tablePageSize}
        total={tableTotal}
        pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
        onPageChange={isServer ? props.onPageChange : clientPaged.setPage}
        onPageSizeChange={
          isServer
            ? (size) => props.onPageSizeChange(clampCrmPageSize(size, 31))
            : clientPaged.setPageSize
        }
        showPagination={showPagination}
      />
    );

  const dayNav = onDateChange ? (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8"
        aria-label="Previous day"
        onClick={() => onDateChange(shiftYmd(day, -1))}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <FormInput
        type="date"
        aria-label="Attendance date"
        value={day}
        max={today}
        onChange={(e) => {
          const next = e.target.value;
          if (next) onDateChange(next > today ? today : next);
        }}
        className="h-8 w-[150px]"
      />
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8"
        aria-label="Next day"
        disabled={day >= today}
        onClick={() => onDateChange(shiftYmd(day, 1))}
      >
        <ChevronRight className="size-4" />
      </Button>
      {day !== today ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-xs"
          onClick={() => onDateChange(today)}
        >
          Today
        </Button>
      ) : null}
    </div>
  ) : (
    <p className="text-xs text-muted-foreground">{formatDate(day)}</p>
  );

  if (embedded) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          {toolbarStart}
          <div className="space-y-2">
            {dayNav}
            {chips}
          </div>
          <div className="ml-auto flex flex-wrap items-end gap-2">
            {searchField}
            {onSortByChange && onSortDirChange ? (
              <FormField label="Sort" className="w-[150px]">
                <FormSelect
                  value={attendanceSortValue(sortBy, sortDir)}
                  onChange={(v) => {
                    const opt =
                      todaySortOptions.find((o) => o.value === v) ??
                      todaySortOptions[0]!;
                    onSortByChange(opt.sortBy);
                    onSortDirChange(opt.sortDir);
                  }}
                  searchable={false}
                  options={todaySortOptions.map((o) => ({
                    value: o.value,
                    label: o.label,
                  }))}
                  portal
                />
              </FormField>
            ) : null}
            <ReportColumnsMenu
              columns={todayColumnChoices}
              hidden={hiddenColumns}
              onHiddenChange={setHiddenColumns}
            />
            {exportControl}
          </div>
        </div>
        {body}
      </div>
    );
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-3',
        )}
      >
        <div>
          <CardTitle className="text-sm">Today</CardTitle>
          <p className="text-xs text-muted-foreground">{formatDate(today)}</p>
        </div>
        {chips}
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          {searchField}
          {exportControl}
        </div>
        {body}
      </CardContent>
    </Card>
  );
}

export function AttendanceTodayAlertsPanel({
  alerts,
  onOpenToday,
  className,
}: {
  alerts: AttendanceTodayAlerts;
  onOpenToday?: () => void;
  className?: string;
}) {
  const {
    page,
    pageSize,
    pageRows,
    total,
    pageSizeOptions,
    setPage,
    setPageSize,
    showPagination,
  } = useClientPagedRows(alerts.items, {
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 25],
    resetKey: alerts.date,
  });

  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'flex min-h-0 min-w-0 flex-col',
        className,
      )}
    >
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-2',
        )}
      >
        <div className="min-w-0">
          <CardTitle className="text-sm">Today&apos;s alerts</CardTitle>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
            {!alerts.alertWindowOpen &&
            alerts.lateCount + alerts.absentCount > 0
              ? 'Preview before grace ends · '
              : ''}
            {alerts.badgeCount > 0
              ? `${alerts.badgeCount} confirmed for nav + inbox`
              : 'Waiting for start + grace before late/absent notify'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="secondary"
            className="bg-rose-500/15 text-rose-800 dark:text-rose-300"
          >
            {alerts.absentCount} absent
          </Badge>
          <Badge
            variant="secondary"
            className="bg-amber-500/15 text-amber-800 dark:text-amber-300"
          >
            {alerts.lateCount} late
          </Badge>
          <Badge
            variant="secondary"
            className="bg-sky-500/15 text-sky-800 dark:text-sky-300"
          >
            {alerts.earlyLeaveCount} early
          </Badge>
          {onOpenToday ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenToday}
            >
              Today board
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent
        className={cn(
          ORDER_SECTION_BODY_CLASS,
          'flex min-h-0 flex-1 flex-col gap-2',
        )}
      >
        {!alerts.items.length ? (
          <p className="text-sm text-muted-foreground">No alerts for today.</p>
        ) : (
          <>
            <div className="min-h-0 flex-1 divide-y overflow-auto rounded-xl border border-border/80">
              {pageRows.map((item) => (
                <div
                  key={`${item.employeeId}-${item.kind}`}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      <EmployeeNameLink
                        employeeId={item.employeeId}
                        name={item.employeeName}
                      />
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      PIN {item.devicePin}
                      {item.kind === 'late' && item.lateMinutes
                        ? ` · ${item.lateMinutes} min late`
                        : ''}
                      {item.kind === 'early_leave' && item.earlyLeaveMinutes
                        ? ` · ${item.earlyLeaveMinutes} min early`
                        : ''}
                    </p>
                  </div>
                  {item.kind === 'absent' ? (
                    <Badge
                      variant="destructive"
                      className="shrink-0 text-[10px]"
                    >
                      Absent
                    </Badge>
                  ) : item.kind === 'early_leave' ? (
                    <Badge
                      variant="secondary"
                      className="shrink-0 bg-sky-500/15 text-[10px] text-sky-700 dark:text-sky-300"
                    >
                      Early
                    </Badge>
                  ) : (
                    <Badge
                      variant="secondary"
                      className="shrink-0 bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-300"
                    >
                      Late
                    </Badge>
                  )}
                </div>
              ))}
            </div>
            {showPagination ? (
              <CrmDataTablePagination
                page={page}
                pageSize={pageSize}
                total={total}
                pageSizeOptions={pageSizeOptions}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                className="rounded-md border border-border/70 px-2"
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ScheduleCell({
  row,
  onScheduleClick,
}: {
  row: AttendanceDailyRow;
  onScheduleClick?: (row: AttendanceDailyRow) => void;
}) {
  const label = formatScheduleLabel(row.scheduleLabel);
  if (!onScheduleClick) {
    return <span className="text-xs text-muted-foreground">{label}</span>;
  }
  return (
    <button
      type="button"
      className="text-left text-xs font-medium text-foreground underline-offset-2 hover:underline"
      onClick={() => onScheduleClick(row)}
    >
      {label}
    </button>
  );
}

export function AttendanceMyTodayCard({
  row,
  timezone = 'Asia/Dhaka',
  employeeName,
  devicePin,
  onShiftClick,
}: {
  row: AttendanceDailyRow | null;
  timezone?: string;
  employeeName?: string;
  devicePin?: string;
  onShiftClick?: (row: AttendanceDailyRow) => void;
}) {
  const today = todayInTimeZone(timezone);
  const isProblem =
    row && (row.status === 'absent' || row.isLate || row.isEarlyLeave);

  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden',
        isProblem && 'ring-1 ring-rose-500/25',
      )}
    >
      <div
        className={cn(
          'border-b px-4 py-3 sm:px-5',
          isProblem
            ? 'bg-rose-500/10'
            : 'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_10%,transparent)]',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Today · {formatDate(today)}
              {row ? <LateConsiderTick row={row} /> : null}
            </p>
            {employeeName ? (
              <p className="mt-1 text-base font-semibold tracking-tight">
                {employeeName}
              </p>
            ) : (
              <CardTitle className="mt-1 text-base">Your day</CardTitle>
            )}
            {devicePin ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                PIN {devicePin}
              </p>
            ) : null}
          </div>
          {row ? statusBadge(row) : null}
        </div>
      </div>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-4')}>
        {!row ? (
          <p className="text-sm text-muted-foreground">
            No attendance row for today yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
              <p className="text-[11px] text-muted-foreground">Shift</p>
              {onShiftClick ? (
                <button
                  type="button"
                  className="mt-1 text-left text-sm font-medium underline-offset-2 hover:underline"
                  onClick={() => onShiftClick(row)}
                >
                  {formatScheduleLabel(row.scheduleLabel)}
                </button>
              ) : (
                <p className="mt-1 text-sm font-medium">
                  {formatScheduleLabel(row.scheduleLabel)}
                </p>
              )}
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
              <p className="text-[11px] text-muted-foreground">Check-in</p>
              <p className="mt-1 text-sm font-semibold tabular-nums">
                {formatClock(row.checkInAt)}
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
              <p className="text-[11px] text-muted-foreground">Check-out</p>
              <p className="mt-1 text-sm font-semibold tabular-nums">
                {formatClock(row.checkOutAt)}
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
              <p className="text-[11px] text-muted-foreground">Worked</p>
              <p className="mt-1 text-sm font-semibold tabular-nums">
                {formatMinutes(row.workedMinutes)}
              </p>
            </div>
            {(row.isLate || row.isEarlyLeave) && (
              <p className="sm:col-span-4 text-xs text-amber-700 dark:text-amber-300">
                {row.isLate ? `${formatMinutes(row.lateMinutes)} late` : null}
                {row.isLate && row.isEarlyLeave ? ' · ' : null}
                {row.isEarlyLeave
                  ? `${formatMinutes(row.earlyLeaveMinutes)} early leave`
                  : null}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AttendancePolicyCard({
  policy,
  canEdit,
  saving,
  onSave,
}: {
  policy: AttendancePolicy | null;
  canEdit: boolean;
  saving?: boolean;
  onSave: (next: AttendancePolicy) => void | Promise<void>;
}) {
  const [draft, setDraft] = React.useState<AttendancePolicy | null>(policy);

  React.useEffect(() => {
    setDraft(policy);
  }, [policy]);

  if (!draft) return null;

  const weekendLabels = [
    { day: 0, label: 'Sun' },
    { day: 1, label: 'Mon' },
    { day: 2, label: 'Tue' },
    { day: 3, label: 'Wed' },
    { day: 4, label: 'Thu' },
    { day: 5, label: 'Fri' },
    { day: 6, label: 'Sat' },
  ];

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Office shift policy</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Start">
            <FormInput
              type="time"
              value={draft.workStartTime}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({ ...draft, workStartTime: e.target.value })
              }
            />
            <p className="text-[11px] text-muted-foreground">
              Shows as {formatHmAmPm(draft.workStartTime)} (Bangladesh time)
            </p>
          </FormField>
          <FormField label="End">
            <FormInput
              type="time"
              value={draft.workEndTime}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({ ...draft, workEndTime: e.target.value })
              }
            />
            <p className="text-[11px] text-muted-foreground">
              Shows as {formatHmAmPm(draft.workEndTime)} (Bangladesh time)
            </p>
          </FormField>
          <FormField label="Late grace (min)">
            <FormInput
              type="number"
              min={0}
              value={draft.lateGraceMinutes}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  lateGraceMinutes: Number(e.target.value) || 0,
                })
              }
            />
          </FormField>
          <FormField label="Early grace (min)">
            <FormInput
              type="number"
              min={0}
              value={draft.earlyLeaveGraceMinutes}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  earlyLeaveGraceMinutes: Number(e.target.value) || 0,
                })
              }
            />
          </FormField>
        </div>
        <p className="text-xs text-muted-foreground">
          All attendance times use Bangladesh local time (Asia/Dhaka) in AM/PM.
          No timezone selection needed.
        </p>
        <FormField label="Weekend days">
          <div className="flex flex-wrap gap-2">
            {weekendLabels.map((w) => {
              const on = draft.weekendDays.includes(w.day);
              return (
                <Button
                  key={w.day}
                  type="button"
                  size="sm"
                  variant={on ? 'secondary' : 'outline'}
                  disabled={!canEdit}
                  className={cn(
                    'h-8 px-2 text-xs',
                    on && 'border-primary bg-primary/10 text-primary',
                  )}
                  onClick={() => {
                    const set = new Set(draft.weekendDays);
                    if (set.has(w.day)) set.delete(w.day);
                    else set.add(w.day);
                    setDraft({ ...draft, weekendDays: [...set].sort() });
                  }}
                >
                  {w.label}
                </Button>
              );
            })}
          </div>
        </FormField>
        {canEdit ? (
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() =>
              void onSave({ ...draft, timezone: ATTENDANCE_TIMEZONE })
            }
          >
            {saving ? 'Saving…' : 'Save policy'}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function monthRange(yearMonth: string): { from: string; to: string } {
  const [y, m] = yearMonth.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return {
    from: `${yearMonth}-01`,
    to: `${yearMonth}-${String(last).padStart(2, '0')}`,
  };
}

/** Current calendar month in Asia/Dhaka, first day through last day. */
export function currentMonthDateRange(): { from: string; to: string } {
  return monthRange(todayInTimeZone(ATTENDANCE_TIMEZONE).slice(0, 7));
}

export { ATTENDANCE_MAX_RANGE_DAYS } from '@laam/types';

export function attendanceRangeDayCount(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round((end - start) / 86_400_000) + 1;
}

/** Inclusive recent window ending today (Asia/Dhaka). Prefer for fast list loads. */
export function recentDateRange(
  daysInclusive: number,
  timeZone = ATTENDANCE_TIMEZONE,
): { from: string; to: string } {
  const to = todayInTimeZone(timeZone);
  const span = Math.max(1, Math.floor(daysInclusive));
  const end = new Date(`${to}T12:00:00.000+06:00`);
  const start = new Date(end);
  start.setDate(start.getDate() - (span - 1));
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return { from: `${y}-${m}-${d}`, to };
}

export function currentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y!, (m ?? 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatYearMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Attendance month control: ← / → steppers + clickable month grid.
 * Caps at the current month (no future months).
 */
export function AttendanceMonthPicker({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
}) {
  const todayYm = currentYearMonth();
  const [open, setOpen] = React.useState(false);
  const [viewYear, setViewYear] = React.useState(
    () => Number(value.slice(0, 4)) || new Date().getFullYear(),
  );

  React.useEffect(() => {
    if (open) {
      setViewYear(Number(value.slice(0, 4)) || new Date().getFullYear());
    }
  }, [open, value]);

  const canGoNext = value < todayYm;
  const earliestYear = new Date().getFullYear() - 5;
  const canGoPrevYear = viewYear > earliestYear;
  const canGoNextYear = viewYear < Number(todayYm.slice(0, 4));

  function selectMonth(monthIndex: number) {
    const next = `${viewYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    if (next > todayYm) return;
    onChange(next);
    setOpen(false);
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-md border border-input bg-background shadow-xs',
        className,
      )}
    >
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn(FORM_CONTROL_HEIGHT_CLASS, 'w-8 shrink-0 rounded-r-none')}
        disabled={shiftYearMonth(value, -1) < `${earliestYear}-01`}
        onClick={() => onChange(shiftYearMonth(value, -1))}
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Button>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              FORM_CONTROL_HEIGHT_CLASS,
              'min-w-[9.75rem] rounded-none px-2 font-medium tabular-nums',
              open && 'bg-muted',
            )}
            aria-label="Choose month"
          >
            {formatYearMonthLabel(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[220px] p-3" portal>
          <div className="mb-3 flex items-center justify-between gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7"
              disabled={!canGoPrevYear}
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Previous year"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <p className="text-sm font-semibold tabular-nums">{viewYear}</p>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7"
              disabled={!canGoNextYear}
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Next year"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_SHORT_LABELS.map((label, index) => {
              const candidate = `${viewYear}-${String(index + 1).padStart(2, '0')}`;
              const isFuture = candidate > todayYm;
              const isSelected = candidate === value;
              const isCurrent = candidate === todayYm;
              return (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant={isSelected ? 'default' : 'ghost'}
                  disabled={isFuture}
                  className={cn(
                    'h-8 text-xs',
                    !isSelected && isCurrent && 'text-primary',
                  )}
                  onClick={() => selectMonth(index)}
                >
                  {label}
                </Button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn(FORM_CONTROL_HEIGHT_CLASS, 'w-8 shrink-0 rounded-l-none')}
        disabled={!canGoNext}
        onClick={() => onChange(shiftYearMonth(value, 1))}
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}
