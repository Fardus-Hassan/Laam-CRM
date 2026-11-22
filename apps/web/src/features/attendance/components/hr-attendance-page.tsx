'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
  AttendancePunch,
  AttendanceTodayAlerts,
  HrOrgOption,
} from '@laam/types';
import { startOfMonth } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';
import type { ReportBrand, TableExportFormat } from '@/lib/export-csv';

import { Can } from '@/components/auth/can';
import { clampCrmPageSize } from '@/components/data-table';
import { DatePicker } from '@/components/date-range/date-picker';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AttendanceDailyTable,
  AttendanceSummaryCards,
  AttendanceTodayAlertsPanel,
  AttendanceTodayBoard,
  ATTENDANCE_TIMEZONE,
  type AttendanceListSortBy,
  type AttendanceStatusFilter,
  todayInTimeZone,
  toApiAttendanceDailyStatus,
  exportAttendanceTable,
} from '@/features/attendance/components/attendance-shared';
import {
  deleteManualPunchSafe,
  HrManualPunchesCard,
} from '@/features/attendance/components/hr-manual-punches-card';
import { HrBulkAttendanceDialog } from '@/features/attendance/components/hr-bulk-attendance-dialog';
import { ManualAttendancePunchDialog } from '@/features/attendance/components/manual-attendance-punch-dialog';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

function defaultRangeIso(): { from: string; to: string } {
  const to = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const fromDate = startOfMonth(new Date(`${to}T12:00:00`));
  const y = fromDate.getFullYear();
  const m = String(fromDate.getMonth() + 1).padStart(2, '0');
  const d = String(fromDate.getDate()).padStart(2, '0');
  return { from: `${y}-${m}-${d}`, to };
}

export function HrAttendancePage() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canCorrect = can('attendance.manage') || can('settings.manage');
  const organizationId = user?.organizationId ?? '';

  const defaults = React.useMemo(() => defaultRangeIso(), []);
  const [rangeFrom, setRangeFrom] = React.useState(
    queryParam(searchParams, 'from', defaults.from),
  );
  const [rangeTo, setRangeTo] = React.useState(
    queryParam(searchParams, 'to', defaults.to),
  );
  const [department, setDepartment] = React.useState(
    queryParam(searchParams, 'dept'),
  );
  const [departments, setDepartments] = React.useState<HrOrgOption[]>([]);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(
    null,
  );
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [rowsTotal, setRowsTotal] = React.useState(0);
  const [monthPage, setMonthPage] = React.useState(
    Number(queryParam(searchParams, 'page', '1')) || 1,
  );
  const [monthPageSize, setMonthPageSize] = React.useState(
    clampCrmPageSize(Number(queryParam(searchParams, 'pageSize', '25')) || 25),
  );
  const [monthSearch, setMonthSearch] = React.useState(queryParam(searchParams, 'q'));
  const [debouncedMonthSearch, setDebouncedMonthSearch] = React.useState(
    queryParam(searchParams, 'q'),
  );
  const [monthStatus, setMonthStatus] = React.useState<AttendanceStatusFilter>(
    queryParam(searchParams, 'status') as AttendanceStatusFilter,
  );
  const [monthSortBy, setMonthSortBy] = React.useState<AttendanceListSortBy>(
    () => {
      const s = searchParams.get('sortBy');
      return s === 'name' || s === 'employeeId' || s === 'date' ? s : 'date';
    },
  );
  const [monthSortDir, setMonthSortDir] = React.useState<'asc' | 'desc'>(
    searchParams.get('sort') === 'asc' ? 'asc' : 'desc',
  );
  const [todaySortBy, setTodaySortBy] = React.useState<AttendanceListSortBy>(
    () => {
      const s = searchParams.get('tsortBy');
      return s === 'employeeId' || s === 'name' ? s : 'name';
    },
  );
  const [todaySortDir, setTodaySortDir] = React.useState<'asc' | 'desc'>(
    searchParams.get('tsort') === 'desc' ? 'desc' : 'asc',
  );
  const [todayRows, setTodayRows] = React.useState<AttendanceDailyRow[]>([]);
  const [todayTotal, setTodayTotal] = React.useState(0);
  const [todayPage, setTodayPage] = React.useState(1);
  const [todayPageSize, setTodayPageSize] = React.useState(25);
  const [todayStatus, setTodayStatus] = React.useState<AttendanceStatusFilter>(
    (queryParam(searchParams, 'ds') as AttendanceStatusFilter) || '',
  );
  const [todaySearch, setTodaySearch] = React.useState(queryParam(searchParams, 'tq'));
  const [debouncedTodaySearch, setDebouncedTodaySearch] = React.useState(
    queryParam(searchParams, 'tq'),
  );
  const [boardDate, setBoardDate] = React.useState(
    () => queryParam(searchParams, 'date', todayInTimeZone(ATTENDANCE_TIMEZONE)),
  );
  /** Pulse cards: single day (default today). */
  const [statsDate, setStatsDate] = React.useState(
    () =>
      queryParam(
        searchParams,
        'stats',
        todayInTimeZone(ATTENDANCE_TIMEZONE),
      ),
  );
  const [daySummary, setDaySummary] =
    React.useState<AttendancePeriodSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [monthLoading, setMonthLoading] = React.useState(false);
  const [todayLoading, setTodayLoading] = React.useState(false);
  const [logView, setLogView] = React.useState<'today' | 'month'>(
    searchParams.get('log') === 'month' ? 'month' : 'today',
  );
  const [manualOpen, setManualOpen] = React.useState(false);
  const [bulkPresentOpen, setBulkPresentOpen] = React.useState(false);
  const [editingPunch, setEditingPunch] = React.useState<AttendancePunch | null>(
    null,
  );
  const [alerts, setAlerts] = React.useState<AttendanceTodayAlerts | null>(
    null,
  );
  const [punchRefreshKey, setPunchRefreshKey] = React.useState(0);
  const [deletingPunchId, setDeletingPunchId] = React.useState<string | null>(
    null,
  );

  const dateRange = React.useMemo(
    () => rangeFromISO(rangeFrom, rangeTo),
    [rangeFrom, rangeTo],
  );

  function applyDateRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setRangeFrom(iso.from);
    setRangeTo(iso.to);
  }

  React.useEffect(() => {
    const t = window.setTimeout(
      () => setDebouncedMonthSearch(monthSearch.trim()),
      300,
    );
    return () => window.clearTimeout(t);
  }, [monthSearch]);

  React.useEffect(() => {
    const t = window.setTimeout(
      () => setDebouncedTodaySearch(todaySearch.trim()),
      300,
    );
    return () => window.clearTimeout(t);
  }, [todaySearch]);

  const monthPageReady = React.useRef(false);
  React.useEffect(() => {
    if (!monthPageReady.current) {
      monthPageReady.current = true;
      return;
    }
    setMonthPage(1);
  }, [
    rangeFrom,
    rangeTo,
    department,
    debouncedMonthSearch,
    monthStatus,
    monthSortBy,
    monthSortDir,
  ]);

  usePersistQuery(
    [
      { key: 'from', value: rangeFrom, omit: defaults.from },
      { key: 'to', value: rangeTo, omit: defaults.to },
      { key: 'dept', value: department },
      { key: 'page', value: String(monthPage), omit: '1' },
      { key: 'pageSize', value: String(monthPageSize), omit: '25' },
      { key: 'q', value: debouncedMonthSearch },
      { key: 'status', value: monthStatus },
      { key: 'sortBy', value: monthSortBy, omit: 'date' },
      { key: 'sort', value: monthSortDir, omit: 'desc' },
      { key: 'tq', value: debouncedTodaySearch },
      { key: 'ds', value: todayStatus },
      { key: 'tsortBy', value: todaySortBy, omit: 'name' },
      { key: 'tsort', value: todaySortDir, omit: 'asc' },
      { key: 'date', value: boardDate, omit: todayInTimeZone(ATTENDANCE_TIMEZONE) },
      {
        key: 'stats',
        value: statsDate,
        omit: todayInTimeZone(ATTENDANCE_TIMEZONE),
      },
      { key: 'log', value: logView, omit: 'today' },
    ],
    (next) => {
      setRangeFrom(next.from || defaults.from);
      setRangeTo(next.to || defaults.to);
      setDepartment(next.dept || '');
      setMonthPage(Number(next.page) || 1);
      setMonthPageSize(clampCrmPageSize(Number(next.pageSize) || 25));
      setMonthSearch(next.q || '');
      setDebouncedMonthSearch(next.q || '');
      setMonthStatus((next.status || '') as AttendanceStatusFilter);
      setMonthSortBy(
        next.sortBy === 'name' || next.sortBy === 'employeeId'
          ? next.sortBy
          : 'date',
      );
      setMonthSortDir(next.sort === 'asc' ? 'asc' : 'desc');
      setTodaySearch(next.tq || '');
      setDebouncedTodaySearch(next.tq || '');
      setTodayStatus((next.ds || '') as AttendanceStatusFilter);
      setTodaySortBy(next.tsortBy === 'employeeId' ? 'employeeId' : 'name');
      setTodaySortDir(next.tsort === 'desc' ? 'desc' : 'asc');
      setBoardDate(next.date || todayInTimeZone(ATTENDANCE_TIMEZONE));
      setStatsDate(next.stats || todayInTimeZone(ATTENDANCE_TIMEZONE));
      setLogView(next.log === 'month' ? 'month' : 'today');
    },
  );

  React.useEffect(() => {
    setTodayPage(1);
  }, [
    department,
    debouncedTodaySearch,
    boardDate,
    todayStatus,
    todaySortBy,
    todaySortDir,
  ]);

  React.useEffect(() => {
    if (!organizationId) return;
    void attendanceApi
      .listHrOptions('department')
      .then((rows) => setDepartments(rows.filter((r) => r.isActive !== false)))
      .catch(() => setDepartments([]));
  }, [organizationId]);

  const scopeFilters = React.useMemo(
    () => ({
      department: department || undefined,
    }),
    [department],
  );

  const todayYmd = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const isBoardToday = boardDate === todayYmd;

  const refreshMonthSummary = React.useCallback(async () => {
    setLoading(true);
    try {
      setSummary(
        await attendanceApi.summary(statsDate, statsDate, scopeFilters),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load summary',
      );
    } finally {
      setLoading(false);
    }
  }, [statsDate, scopeFilters]);

  const refreshSidePanels = React.useCallback(async () => {
    try {
      setAlerts(await attendanceApi.todayAlerts());
    } catch {
      // alerts are best-effort; daily log still works
    }
    if (canCorrect) setPunchRefreshKey((k) => k + 1);
  }, [canCorrect]);

  const refreshMonthRows = React.useCallback(async () => {
    setMonthLoading(true);
    try {
      const paged = await attendanceApi.listDailyPaged({
        from: rangeFrom,
        to: rangeTo,
        ...scopeFilters,
        q: debouncedMonthSearch || undefined,
        status: toApiAttendanceDailyStatus(monthStatus),
        page: monthPage,
        pageSize: monthPageSize,
        sortBy: monthSortBy,
        sortDir: monthSortDir,
      });
      setRows(paged.items);
      setRowsTotal(paged.total);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load range log',
      );
    } finally {
      setMonthLoading(false);
    }
  }, [
    rangeFrom,
    rangeTo,
    scopeFilters,
    debouncedMonthSearch,
    monthStatus,
    monthPage,
    monthPageSize,
    monthSortBy,
    monthSortDir,
  ]);

  const refreshTodayRows = React.useCallback(async () => {
    setTodayLoading(true);
    try {
      const boardIsToday = boardDate === todayInTimeZone(ATTENDANCE_TIMEZONE);
      const [paged, daySum] = await Promise.all([
        attendanceApi.listDailyPaged({
          from: boardDate,
          to: boardDate,
          ...scopeFilters,
          q: debouncedTodaySearch || undefined,
          status: toApiAttendanceDailyStatus(todayStatus),
          page: todayPage,
          pageSize: todayPageSize,
          sortBy: todaySortBy,
          sortDir: todaySortDir,
        }),
        boardIsToday
          ? Promise.resolve(null)
          : attendanceApi.summary(boardDate, boardDate, scopeFilters),
      ]);
      setTodayRows(paged.items);
      setTodayTotal(paged.total);
      setDaySummary(daySum);
    } catch (error) {
      setDaySummary(null);
      toast.error(
        error instanceof Error ? error.message : 'Failed to load day board',
      );
    } finally {
      setTodayLoading(false);
    }
  }, [
    boardDate,
    scopeFilters,
    debouncedTodaySearch,
    todayStatus,
    todayPage,
    todayPageSize,
    todaySortBy,
    todaySortDir,
  ]);

  const refresh = React.useCallback(async () => {
    const jobs: Array<Promise<unknown>> = [
      refreshMonthSummary(),
      refreshSidePanels(),
      refreshTodayRows(),
    ];
    if (logView === 'month') jobs.push(refreshMonthRows());
    await Promise.all(jobs);
  }, [
    logView,
    refreshMonthSummary,
    refreshSidePanels,
    refreshTodayRows,
    refreshMonthRows,
  ]);

  React.useEffect(() => {
    void refreshTodayRows();
  }, [refreshTodayRows]);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void refreshSidePanels();
    }, 0);
    return () => window.clearTimeout(t);
  }, [refreshSidePanels]);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void refreshMonthSummary();
    }, 50);
    return () => window.clearTimeout(t);
  }, [refreshMonthSummary]);

  React.useEffect(() => {
    if (logView !== 'month') return;
    void refreshMonthRows();
  }, [logView, refreshMonthRows]);

  async function fetchAttendanceExportRows(opts: {
    from: string;
    to: string;
    q?: string;
    status: typeof todayStatus;
    sortBy: AttendanceListSortBy;
    sortDir: 'asc' | 'desc';
  }) {
    const pageSize = 500;
    const items: AttendanceDailyRow[] = [];
    let page = 1;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < total) {
      const paged = await attendanceApi.listDailyPaged({
        from: opts.from,
        to: opts.to,
        ...scopeFilters,
        q: opts.q || undefined,
        status: toApiAttendanceDailyStatus(opts.status),
        page,
        pageSize,
        sortBy: opts.sortBy,
        sortDir: opts.sortDir,
      });
      total = paged.total;
      items.push(...paged.items);
      if (!paged.items.length) break;
      page += 1;
    }
    return items;
  }

  async function handleExportToday(
    format: TableExportFormat,
    brand: ReportBrand,
    hiddenColumns: Set<string>,
  ) {
    const toastId = toast.loading('Preparing attendance export…');
    try {
      const items = await fetchAttendanceExportRows({
        from: boardDate,
        to: boardDate,
        q: debouncedTodaySearch,
        status: todayStatus,
        sortBy: todaySortBy,
        sortDir: todaySortDir,
      });
      exportAttendanceTable(
        items,
        `attendance-${boardDate}${todayStatus ? `-${todayStatus}` : ''}`,
        format,
        brand,
        hiddenColumns,
      );
      toast.success(
        format === 'pdf'
          ? `PDF ready · ${items.length} row(s)`
          : `${format.toUpperCase()} · ${items.length} row(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to export attendance',
        { id: toastId },
      );
    }
  }

  async function handleExportRange(
    format: TableExportFormat,
    brand: ReportBrand,
    hiddenColumns: Set<string>,
  ) {
    const toastId = toast.loading('Preparing attendance export…');
    try {
      const items = await fetchAttendanceExportRows({
        from: rangeFrom,
        to: rangeTo,
        q: debouncedMonthSearch,
        status: monthStatus,
        sortBy: monthSortBy,
        sortDir: monthSortDir,
      });
      exportAttendanceTable(
        items,
        `attendance-${rangeFrom}_${rangeTo}${monthStatus ? `-${monthStatus}` : ''}`,
        format,
        brand,
        hiddenColumns,
      );
      toast.success(
        format === 'pdf'
          ? `PDF ready · ${items.length} row(s)`
          : `${format.toUpperCase()} · ${items.length} row(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to export attendance',
        { id: toastId },
      );
    }
  }

  async function handleUndoManualPunch(id: string) {
    setDeletingPunchId(id);
    try {
      const ok = await deleteManualPunchSafe(id);
      if (ok) await refresh();
    } finally {
      setDeletingPunchId(null);
    }
  }

  const daySummaryCounts = React.useMemo(() => {
    if (isBoardToday && alerts) {
      return {
        present: alerts.presentCount ?? alerts.inCount ?? 0,
        late: alerts.lateCount ?? 0,
        absent: alerts.absentCount ?? 0,
        weekend: 0,
      };
    }
    if (!daySummary) return undefined;
    return {
      present: daySummary.totalPresent ?? daySummary.presentDays ?? 0,
      late: daySummary.totalLate ?? daySummary.lateCheckIns ?? 0,
      absent: daySummary.totalAbsent ?? daySummary.absentDays ?? 0,
      weekend: daySummary.weekendDays ?? 0,
    };
  }, [alerts, daySummary, isBoardToday]);

  const departmentField = (
    <FormField label="Department" className="w-[200px]">
      <FormSelect
        value={department}
        onChange={setDepartment}
        placeholder="All employees"
        searchPlaceholder="Search departments…"
        options={[
          { value: '', label: 'All employees' },
          ...departments.map((d) => ({
            value: d.label,
            label: d.label,
          })),
        ]}
        portal
      />
    </FormField>
  );

  const dateRangeField = (
    <FormField label="Date range" className="w-auto min-w-[220px]">
      <DateRangePicker
        value={dateRange}
        onChange={applyDateRange}
        allowAllTime={false}
        disableFuture
        placeholder="Select range"
        align="start"
      />
    </FormField>
  );

  return (
    <PageShell
      title="Attendance"
      description="HR attendance overview — present, absent, late & early from device punches."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Attendance' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          {canCorrect ? (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingPunch(null);
                  setManualOpen(true);
                }}
              >
                Add punch
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setBulkPresentOpen(true)}
              >
                Mark present (device off)
              </Button>
            </>
          ) : null}
          <Can permission={['attendance.manage', 'settings.manage']}>
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings/attendance">Setup</Link>
            </Button>
          </Can>
          <Can permission={['settings.manage']}>
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings/integrations/attendance-devices">
                Devices
              </Link>
            </Button>
          </Can>
          <Button type="button" size="sm" variant="ghost" asChild>
            <Link href="/dashboard/hr/my-attendance">My attendance</Link>
          </Button>
        </div>

        <AttendanceSummaryCards
          summary={summary}
          variant="day"
          headerEnd={
            <DatePicker
              value={new Date(`${statsDate}T12:00:00`)}
              onChange={(date) => {
                if (!date) return;
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, '0');
                const d = String(date.getDate()).padStart(2, '0');
                setStatsDate(`${y}-${m}-${d}`);
              }}
              align="end"
              className="w-[160px]"
              placeholder="Pick date"
            />
          }
        />
        {loading && !summary ? (
          <p className="-mt-2 text-xs text-muted-foreground">
            Updating summary…
          </p>
        ) : null}

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader
            className={cn(
              ORDER_SECTION_HEADER_CLASS,
              'flex-row flex-wrap items-center justify-between gap-3',
            )}
          >
            <CardTitle className="text-sm">
              {logView === 'month'
                ? 'Daily log'
                : isBoardToday
                  ? 'Today'
                  : 'Day view'}
            </CardTitle>
            <div className="inline-flex rounded-md border border-input p-0.5">
              <Button
                type="button"
                size="sm"
                variant={logView === 'today' ? 'secondary' : 'ghost'}
                className="h-7 px-3 text-xs"
                onClick={() => setLogView('today')}
              >
                Day
              </Button>
              <Button
                type="button"
                size="sm"
                variant={logView === 'month' ? 'secondary' : 'ghost'}
                className="h-7 px-3 text-xs"
                onClick={() => setLogView('month')}
              >
                Range log
              </Button>
            </div>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
            {logView === 'today' ? (
              <AttendanceTodayBoard
                mode="server"
                rows={todayRows}
                total={todayTotal}
                page={todayPage}
                pageSize={todayPageSize}
                search={todaySearch}
                onSearchChange={setTodaySearch}
                onPageChange={setTodayPage}
                onPageSizeChange={(size) => {
                  setTodayPageSize(clampCrmPageSize(size, 25));
                  setTodayPage(1);
                }}
                timezone={ATTENDANCE_TIMEZONE}
                showEmployee
                embedded
                isLoading={todayLoading}
                summaryCounts={daySummaryCounts}
                date={boardDate}
                onDateChange={setBoardDate}
                status={todayStatus}
                onStatusChange={setTodayStatus}
                onExport={handleExportToday}
                toolbarStart={departmentField}
                sortBy={todaySortBy}
                sortDir={todaySortDir}
                onSortByChange={setTodaySortBy}
                onSortDirChange={setTodaySortDir}
              />
            ) : (
              <AttendanceDailyTable
                mode="server"
                rows={rows}
                total={rowsTotal}
                page={monthPage}
                pageSize={monthPageSize}
                search={monthSearch}
                status={monthStatus}
                sortBy={monthSortBy}
                sortDir={monthSortDir}
                onSearchChange={setMonthSearch}
                onStatusChange={setMonthStatus}
                onPageChange={setMonthPage}
                onPageSizeChange={(size) => {
                  setMonthPageSize(clampCrmPageSize(size, 25));
                  setMonthPage(1);
                }}
                onSortByChange={setMonthSortBy}
                onSortDirChange={setMonthSortDir}
                onExport={handleExportRange}
                exportFilename={`attendance-${rangeFrom}_${rangeTo}`}
                exportSubtitle={`${rangeFrom} → ${rangeTo}`}
                showEmployee
                timezone={ATTENDANCE_TIMEZONE}
                isLoading={monthLoading}
                toolbarStart={
                  <>
                    {departmentField}
                    {dateRangeField}
                  </>
                }
              />
            )}
          </CardContent>
        </Card>

        <div
          className={cn(
            'grid grid-cols-1 gap-4',
            canCorrect ? 'lg:grid-cols-2' : 'lg:grid-cols-1',
          )}
        >
          <AttendanceTodayAlertsPanel
            alerts={
              alerts ?? {
                date: todayYmd,
                lateCount: 0,
                absentCount: 0,
                earlyLeaveCount: 0,
                total: 0,
                badgeCount: 0,
                alertWindowOpen: false,
                items: [],
                expectedCount: 0,
                inCount: 0,
                presentCount: 0,
                onLeaveCount: 0,
              }
            }
            onOpenToday={() => {
              setBoardDate(todayYmd);
              setLogView('today');
            }}
          />
          {canCorrect ? (
            <HrManualPunchesCard
              selfFetch
              refreshKey={punchRefreshKey}
              deletingId={deletingPunchId}
              onEdit={(punch) => {
                setEditingPunch(punch);
                setManualOpen(true);
              }}
              onDelete={handleUndoManualPunch}
            />
          ) : null}
        </div>
      </div>

      <ManualAttendancePunchDialog
        open={manualOpen}
        onOpenChange={(open) => {
          setManualOpen(open);
          if (!open) setEditingPunch(null);
        }}
        editingPunch={editingPunch}
        onSaved={refresh}
      />
      <HrBulkAttendanceDialog
        open={bulkPresentOpen}
        onOpenChange={setBulkPresentOpen}
        mode="mark-present"
        onDone={refresh}
      />
    </PageShell>
  );
}
