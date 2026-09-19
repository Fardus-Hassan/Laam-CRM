'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
  AttendancePolicy,
} from '@laam/types';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';

import {
  CrmDataTable,
  type CrmColumnDef,
  useClientPagedRows,
} from '@/components/data-table';
import { DataTableEmptyValue } from '@/components/data-table/cells';
import { ExportMenu } from '@/components/export-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { downloadCsvAndExcel, type ReportBrand } from '@/lib/export-csv';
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

/** Date + time in Bangladesh AM/PM (devices, audits). */
export function formatAttendanceDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', {
      timeZone: ATTENDANCE_TIMEZONE,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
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

function statusBadge(row: AttendanceDailyRow) {
  if (row.status === 'present' && row.isLate) {
    return (
      <Badge variant="secondary" className="bg-amber-500/15 text-[10px] text-amber-700">
        Late
      </Badge>
    );
  }
  if (row.status === 'present') {
    return (
      <Badge variant="success" className="text-[10px]">
        Present
      </Badge>
    );
  }
  if (row.status === 'absent') {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Absent
      </Badge>
    );
  }
  if (row.status === 'weekend') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        Weekend
      </Badge>
    );
  }
  if (row.status === 'holiday') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        Holiday
      </Badge>
    );
  }
  if (row.status === 'leave') {
    return (
      <Badge variant="secondary" className="bg-sky-500/15 text-[10px] text-sky-700">
        Leave
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="text-[10px]">
      {row.status}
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

export function matchesAttendanceStatusFilter(
  row: AttendanceDailyRow,
  status: AttendanceStatusFilter,
): boolean {
  if (!status) return true;
  if (status === 'late') return row.isLate;
  if (status === 'early') return row.isEarlyLeave;
  if (status === 'present') return row.status === 'present' && !row.isLate;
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

export function exportAttendanceRows(
  rows: AttendanceDailyRow[],
  filename: string,
  brand?: ReportBrand,
) {
  downloadCsvAndExcel(
    filename,
    [
      'Date',
      'Employee',
      'PIN',
      'Status',
      'Schedule',
      'Check-in',
      'Check-out',
      'Worked (min)',
      'Late (min)',
      'Early (min)',
    ],
    rows.map((row) => [
      row.date,
      row.employeeName,
      row.devicePin,
      row.isLate
        ? 'late'
        : row.isEarlyLeave && row.status === 'present'
          ? 'early_leave'
          : row.status,
      formatScheduleLabel(row.scheduleLabel),
      row.checkInAt ? formatClock(row.checkInAt) : '',
      row.checkOutAt ? formatClock(row.checkOutAt) : '',
      row.workedMinutes,
      row.lateMinutes,
      row.earlyLeaveMinutes,
    ]),
    brand,
  );
}

export function AttendanceSummaryCards({
  summary,
}: {
  summary: AttendancePeriodSummary | null;
}) {
  const present = summary?.presentDays ?? 0;
  const absent = summary?.absentDays ?? 0;
  const weekends = summary?.weekendDays ?? 0;
  const late = summary?.lateCheckIns ?? 0;
  const early = summary?.earlyCheckOuts ?? 0;
  const worked = formatMinutes(summary?.totalWorkedMinutes ?? 0);
  const onTime = Math.max(0, present - late);
  const rangeLabel =
    summary?.from && summary?.to
      ? summary.from === summary.to
        ? summary.from
        : `${summary.from} → ${summary.to}`
      : null;

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <div
        className={cn(
          'flex min-h-[148px] flex-col justify-between rounded-xl p-4',
          'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_14%,white)]',
          'text-[var(--brand-primary-dark,#0b4d2a)]',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium opacity-80">Present</p>
          {rangeLabel ? (
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-medium tabular-nums">
              Period
            </span>
          ) : null}
        </div>
        <div>
          <p className="text-4xl font-semibold tracking-tight tabular-nums">
            {present}
          </p>
          <p className="text-xs opacity-70">Employee-days</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-black/10 pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[var(--brand-primary,#127a3b)]" />
            {onTime} On-time
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[var(--brand-accent,#ffd700)]" />
            {late} Late
          </span>
        </div>
      </div>

      <div
        className={cn(
          'flex min-h-[148px] flex-col justify-between rounded-xl p-4 text-white',
          'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_72%,var(--brand-primary-dark,#0b4d2a))]',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-white/85">Weekends</p>
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium">
            Off days
          </span>
        </div>
        <div>
          <p className="text-4xl font-semibold tracking-tight tabular-nums">
            {weekends}
          </p>
          <p className="text-xs text-white/70">Employee-days</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/15 pt-3 text-xs text-white/90">
          <span>{early} Early leave</span>
          <span>{worked} worked</span>
        </div>
      </div>

      <div
        className={cn(
          'flex min-h-[148px] flex-col justify-between rounded-xl p-4 text-white',
          'bg-[var(--brand-primary-dark,#0b4d2a)]',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-white/85">Absent</p>
          {absent > 0 ? (
            <span className="rounded-full bg-[color-mix(in_oklab,var(--destructive)_35%,white)] px-2 py-0.5 text-[10px] font-medium text-[var(--brand-primary-dark,#0b4d2a)]">
              Needs review
            </span>
          ) : (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium">
              Clear
            </span>
          )}
        </div>
        <div>
          <p className="text-4xl font-semibold tracking-tight tabular-nums">
            {absent}
          </p>
          <p className="text-xs text-white/70">Employee-days</p>
        </div>
        <div className="border-t border-white/15 pt-3 text-xs text-white/80">
          Working days without punch
        </div>
      </div>

      <div
        className={cn(
          ORDER_CARD_CLASS,
          'flex min-h-[148px] flex-col justify-between rounded-xl p-4',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-foreground">Overview</p>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
            Hours
          </span>
        </div>
        <div>
          <p className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
            {worked}
          </p>
          <p className="text-xs text-muted-foreground">Total worked</p>
        </div>
        <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-center text-[11px]">
          <div>
            <p className="font-semibold tabular-nums text-foreground">{present}</p>
            <p className="text-muted-foreground">Present</p>
          </div>
          <div>
            <p className="font-semibold tabular-nums text-foreground">{late}</p>
            <p className="text-muted-foreground">Late</p>
          </div>
          <div>
            <p className="font-semibold tabular-nums text-foreground">{absent}</p>
            <p className="text-muted-foreground">Absent</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AttendanceDailyTable({
  rows,
  showEmployee,
  timezone = 'Asia/Dhaka',
  enableFilters = true,
  enableExport = true,
}: {
  rows: AttendanceDailyRow[];
  showEmployee?: boolean;
  /** Policy timezone — used to hide dates that have not arrived yet. */
  timezone?: string;
  enableFilters?: boolean;
  enableExport?: boolean;
}) {
  const [sortDir, setSortDir] = React.useState<'desc' | 'asc'>('desc');
  const [status, setStatus] = React.useState<AttendanceStatusFilter>('');
  const [search, setSearch] = React.useState('');
  const today = todayInTimeZone(timezone);

  const visible = filterAttendanceRows(rows, {
    today,
    status,
    search,
    hideFuture: true,
  })
    .slice()
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return sortDir === 'asc' ? dateCmp : -dateCmp;
      return a.employeeName.localeCompare(b.employeeName, undefined, {
        sensitivity: 'base',
      });
    });

  const filterKey = `${status}|${search}|${sortDir}|${showEmployee ? 1 : 0}`;
  const paged = useClientPagedRows(visible, {
    initialPageSize: 25,
    resetKey: filterKey,
  });

  const columns = React.useMemo((): CrmColumnDef<AttendanceDailyRow>[] => {
    const cols: CrmColumnDef<AttendanceDailyRow>[] = [
      {
        id: 'date',
        accessorKey: 'date',
        header: 'Date',
        meta: { priority: 'primary', label: 'Date' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-medium">{row.original.date}</span>
        ),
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
            <div className="font-medium">{row.original.employeeName}</div>
            <div className="text-[11px] text-muted-foreground">
              PIN {row.original.devicePin}
            </div>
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
        cell: ({ row }) => (
          <div>
            <span className={cn(row.original.isLate && 'text-amber-600')}>
              {formatClock(row.original.checkInAt)}
            </span>
            {row.original.isLate ? (
              <div className="text-[10px] text-amber-600">
                {formatMinutes(row.original.lateMinutes)} late
              </div>
            ) : null}
          </div>
        ),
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
            formatMinutes(row.original.lateMinutes)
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
    return cols;
  }, [showEmployee]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        {enableFilters ? (
          <>
            <FormField label="Status" className="w-[170px]">
              <FormSelect
                value={status}
                onChange={(v) => setStatus(v as AttendanceStatusFilter)}
                placeholder="All statuses"
                searchable={false}
                options={ATTENDANCE_STATUS_FILTER_OPTIONS}
                portal
              />
            </FormField>
            <FormField label="Search" className="min-w-[200px] flex-1">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <FormInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or PIN…"
                  className="pl-8"
                />
              </div>
            </FormField>
          </>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">
            {visible.length
              ? `${visible.length} row${visible.length === 1 ? '' : 's'}`
              : 'No rows'}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            aria-label={
              sortDir === 'desc'
                ? 'Sort oldest dates first'
                : 'Sort newest dates first'
            }
          >
            <ArrowUpDown className="size-3.5" />
            {sortDir === 'desc' ? 'Newest first' : 'Oldest first'}
          </Button>
          {enableExport ? (
            <ExportMenu
              filename={`attendance-${today}`}
              title="Attendance export"
              disabled={!visible.length}
              headers={[
                'Date',
                'Employee',
                'PIN',
                'Status',
                'Schedule',
                'Check-in',
                'Check-out',
                'Worked (min)',
                'Late (min)',
                'Early (min)',
              ]}
              rows={visible.map((row) => [
                row.date,
                row.employeeName,
                row.devicePin,
                row.isLate
                  ? 'late'
                  : row.isEarlyLeave && row.status === 'present'
                    ? 'early_leave'
                    : row.status,
                formatScheduleLabel(row.scheduleLabel),
                row.checkInAt ? formatClock(row.checkInAt) : '',
                row.checkOutAt ? formatClock(row.checkOutAt) : '',
                row.workedMinutes,
                row.lateMinutes,
                row.earlyLeaveMinutes,
              ])}
            />
          ) : null}
        </div>
      </div>

      {!visible.length ? (
        <p className="text-sm text-muted-foreground">
          No attendance rows match these filters.
        </p>
      ) : (
        <CrmDataTable
          columns={columns}
          data={paged.pageRows}
          getRowId={(row) => `${row.employeeId}-${row.date}`}
          density="compact"
          entityLabel="rows"
          enableRowSelection={false}
          showToolbar={false}
          minTableWidth={960}
          page={paged.page}
          pageSize={paged.pageSize}
          total={paged.total}
          pageSizeOptions={paged.pageSizeOptions}
          onPageChange={paged.setPage}
          onPageSizeChange={paged.setPageSize}
          showPagination={paged.showPagination}
        />
      )}
    </div>
  );
}

export function AttendanceTodayBoard({
  rows,
  timezone = 'Asia/Dhaka',
  showEmployee = true,
  embedded = false,
}: {
  rows: AttendanceDailyRow[];
  timezone?: string;
  showEmployee?: boolean;
  /** When true, render table only (parent supplies the card/tabs). */
  embedded?: boolean;
}) {
  const [search, setSearch] = React.useState('');
  const today = todayInTimeZone(timezone);
  const todayRows = filterAttendanceRows(rows, {
    today,
    onlyDate: today,
    search,
    hideFuture: true,
  }).sort((a, b) =>
    a.employeeName.localeCompare(b.employeeName, undefined, {
      sensitivity: 'base',
    }),
  );

  const paged = useClientPagedRows(todayRows, {
    initialPageSize: 25,
    resetKey: `${search}|${today}|${showEmployee ? 1 : 0}`,
  });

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
            <div className="font-medium">{row.original.employeeName}</div>
            <div className="text-[11px] text-muted-foreground">
              PIN {row.original.devicePin}
            </div>
          </div>
        ),
      });
    }
    cols.push(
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
        cell: ({ row }) => formatClock(row.original.checkInAt),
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
    );
    return cols;
  }, [showEmployee]);

  const allToday = filterAttendanceRows(rows, {
    today,
    onlyDate: today,
    hideFuture: true,
  });
  const present = allToday.filter((r) => r.status === 'present').length;
  const late = allToday.filter((r) => r.isLate).length;
  const absent = allToday.filter((r) => r.status === 'absent').length;
  const weekend = allToday.filter((r) => r.status === 'weekend').length;

  const chips = (
    <div className="flex flex-wrap gap-2 text-[11px]">
      <span className="rounded-full bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_14%,white)] px-2 py-0.5 text-[var(--brand-primary-dark,#0b4d2a)]">
        {present} present
      </span>
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700">
        {late} late
      </span>
      <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
        {absent} absent
      </span>
      {weekend > 0 ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
          {weekend} weekend
        </span>
      ) : null}
    </div>
  );

  const searchField = (
    <FormField label="Search" className="min-w-[200px] max-w-sm flex-1">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <FormInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or PIN…"
          className="pl-8"
        />
      </div>
    </FormField>
  );

  const body = !todayRows.length ? (
    <p className="text-sm text-muted-foreground">
      {search.trim()
        ? 'No employees match this search for today.'
        : 'No employees in this filter for today.'}
    </p>
  ) : (
    <CrmDataTable
      columns={todayColumns}
      data={paged.pageRows}
      getRowId={(row) => `${row.employeeId}-${row.date}`}
      density="compact"
      entityLabel="people"
      enableRowSelection={false}
      showToolbar={false}
      minTableWidth={640}
      page={paged.page}
      pageSize={paged.pageSize}
      total={paged.total}
      pageSizeOptions={paged.pageSizeOptions}
      onPageChange={paged.setPage}
      onPageSizeChange={paged.setPageSize}
      showPagination={paged.showPagination}
    />
  );

  if (embedded) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{today}</p>
            {chips}
          </div>
          {searchField}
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
          <p className="text-xs text-muted-foreground">{today}</p>
        </div>
        {chips}
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        {searchField}
        {body}
      </CardContent>
    </Card>
  );
}

export function AttendanceMyTodayCard({
  row,
  timezone = 'Asia/Dhaka',
}: {
  row: AttendanceDailyRow | null;
  timezone?: string;
}) {
  const today = todayInTimeZone(timezone);

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Today · {today}</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        {!row ? (
          <p className="text-sm text-muted-foreground">
            No attendance row for today yet.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {statusBadge(row)}
              <span className="text-xs text-muted-foreground">
                {formatScheduleLabel(row.scheduleLabel)}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Check-in</p>
                <p className="text-sm font-medium">{formatClock(row.checkInAt)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Check-out</p>
                <p className="text-sm font-medium">
                  {formatClock(row.checkOutAt)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Worked</p>
                <p className="text-sm font-medium">
                  {formatMinutes(row.workedMinutes)}
                </p>
              </div>
            </div>
            {(row.isLate || row.isEarlyLeave) && (
              <p className="text-xs text-amber-700">
                {row.isLate ? `${formatMinutes(row.lateMinutes)} late` : null}
                {row.isLate && row.isEarlyLeave ? ' · ' : null}
                {row.isEarlyLeave
                  ? `${formatMinutes(row.earlyLeaveMinutes)} early leave`
                  : null}
              </p>
            )}
          </>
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
  const [viewYear, setViewYear] = React.useState(() =>
    Number(value.slice(0, 4)) || new Date().getFullYear(),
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
