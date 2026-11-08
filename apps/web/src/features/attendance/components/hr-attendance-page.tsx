'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendancePeriodSummary,
  AttendancePunch,
  AttendanceTodayAlerts,
  CustomRole,
  OrgTeam,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { ReportBrand, TableExportFormat } from '@/lib/export-csv';

import { Can } from '@/components/auth/can';
import { clampCrmPageSize } from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { HrCorrectionRequestsCard } from '@/features/attendance/components/attendance-correction-ui';
import {
  AttendanceDailyTable,
  AttendanceMonthPicker,
  AttendanceSummaryCards,
  AttendanceTodayAlertsPanel,
  AttendanceTodayBoard,
  ATTENDANCE_TIMEZONE,
  type AttendanceStatusFilter,
  currentYearMonth,
  monthRange,
  todayInTimeZone,
  toApiAttendanceDailyStatus,
  exportAttendanceTable,
} from '@/features/attendance/components/attendance-shared';
import {
  deleteManualPunchSafe,
  HrManualPunchesCard,
} from '@/features/attendance/components/hr-manual-punches-card';
import { ManualAttendancePunchDialog } from '@/features/attendance/components/manual-attendance-punch-dialog';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

export function HrAttendancePage() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canCorrect = can('attendance.manage') || can('settings.manage');
  const organizationId = user?.organizationId ?? '';

  const [yearMonth, setYearMonth] = React.useState(
    queryParam(searchParams, 'month', currentYearMonth()),
  );
  const [employeeId, setEmployeeId] = React.useState(
    () => searchParams.get('employeeId')?.trim() || '',
  );
  const [teamId, setTeamId] = React.useState(queryParam(searchParams, 'team'));
  const [customRoleId, setCustomRoleId] = React.useState(queryParam(searchParams, 'role'));
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);
  const [roles, setRoles] = React.useState<CustomRole[]>([]);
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
  const [monthSortDir, setMonthSortDir] = React.useState<'asc' | 'desc'>(
    searchParams.get('sort') === 'asc' ? 'asc' : 'desc',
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
  const [daySummary, setDaySummary] =
    React.useState<AttendancePeriodSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [monthLoading, setMonthLoading] = React.useState(false);
  const [todayLoading, setTodayLoading] = React.useState(false);
  const [logView, setLogView] = React.useState<'today' | 'month'>(
    searchParams.get('log') === 'month' ? 'month' : 'today',
  );
  const [manualOpen, setManualOpen] = React.useState(false);
  const [editingPunch, setEditingPunch] = React.useState<AttendancePunch | null>(
    null,
  );
  const [corrections, setCorrections] = React.useState<
    AttendanceCorrectionRequest[]
  >([]);
  const [alerts, setAlerts] = React.useState<AttendanceTodayAlerts | null>(
    null,
  );
  const [manualPunches, setManualPunches] = React.useState<AttendancePunch[]>(
    [],
  );
  const [reviewingId, setReviewingId] = React.useState<string | null>(null);
  const [deletingPunchId, setDeletingPunchId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    const fromUrl = searchParams.get('employeeId')?.trim() || '';
    setEmployeeId((prev) => (prev === fromUrl ? prev : fromUrl));
  }, [searchParams]);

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
    yearMonth,
    employeeId,
    teamId,
    customRoleId,
    debouncedMonthSearch,
    monthStatus,
    monthSortDir,
  ]);

  usePersistQuery(
    [
      { key: 'month', value: yearMonth, omit: currentYearMonth() },
      { key: 'employeeId', value: employeeId },
      { key: 'team', value: teamId },
      { key: 'role', value: customRoleId },
      { key: 'page', value: String(monthPage), omit: '1' },
      { key: 'pageSize', value: String(monthPageSize), omit: '25' },
      { key: 'q', value: debouncedMonthSearch },
      { key: 'status', value: monthStatus },
      { key: 'sort', value: monthSortDir, omit: 'desc' },
      { key: 'tq', value: debouncedTodaySearch },
      { key: 'ds', value: todayStatus },
      { key: 'date', value: boardDate, omit: todayInTimeZone(ATTENDANCE_TIMEZONE) },
      { key: 'log', value: logView, omit: 'today' },
    ],
    (next) => {
      setYearMonth(next.month || currentYearMonth());
      setEmployeeId(next.employeeId || '');
      setTeamId(next.team || '');
      setCustomRoleId(next.role || '');
      setMonthPage(Number(next.page) || 1);
      setMonthPageSize(clampCrmPageSize(Number(next.pageSize) || 25));
      setMonthSearch(next.q || '');
      setDebouncedMonthSearch(next.q || '');
      setMonthStatus((next.status || '') as AttendanceStatusFilter);
      setMonthSortDir(next.sort === 'asc' ? 'asc' : 'desc');
      setTodaySearch(next.tq || '');
      setDebouncedTodaySearch(next.tq || '');
      setTodayStatus((next.ds || '') as AttendanceStatusFilter);
      setBoardDate(next.date || todayInTimeZone(ATTENDANCE_TIMEZONE));
      setLogView(next.log === 'month' ? 'month' : 'today');
    },
  );

  React.useEffect(() => {
    setTodayPage(1);
  }, [employeeId, teamId, customRoleId, debouncedTodaySearch, boardDate, todayStatus]);

  React.useEffect(() => {
    if (!organizationId) return;
    void Promise.all([
      rbacApi.listTeams(organizationId),
      rbacApi.listRoles(organizationId),
    ])
      .then(([teamRows, roleRows]) => {
        setTeams(teamRows);
        setRoles(roleRows.filter((role) => !role.isSystem));
      })
      .catch(() => {
        setTeams([]);
        setRoles([]);
      });
  }, [organizationId]);

  const scopeFilters = React.useMemo(
    () => ({
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
    }),
    [employeeId, teamId, customRoleId],
  );

  const todayYmd = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const isBoardToday = boardDate === todayYmd;

  /** Month cards — heavy; does not block the day board. */
  const refreshMonthSummary = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      setSummary(await attendanceApi.summary(from, to, scopeFilters));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load summary',
      );
    } finally {
      setLoading(false);
    }
  }, [yearMonth, scopeFilters]);

  /** Side panels — after first paint so Day view can show first. */
  const refreshSidePanels = React.useCallback(async () => {
    const results = await Promise.allSettled([
      attendanceApi.listCorrectionRequests(),
      attendanceApi.todayAlerts(),
      canCorrect
        ? attendanceApi.listPunches({ limit: 30, manualOnly: true })
        : Promise.resolve([] as AttendancePunch[]),
    ]);
    const [corrR, alertsR, manualR] = results;
    if (corrR.status === 'fulfilled') setCorrections(corrR.value);
    if (alertsR.status === 'fulfilled') setAlerts(alertsR.value);
    if (manualR.status === 'fulfilled') setManualPunches(manualR.value);
  }, [canCorrect]);

  const refreshMonthRows = React.useCallback(async () => {
    setMonthLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const paged = await attendanceApi.listDailyPaged({
        from,
        to,
        ...scopeFilters,
        q: debouncedMonthSearch || undefined,
        status: toApiAttendanceDailyStatus(monthStatus),
        page: monthPage,
        pageSize: monthPageSize,
        sortDir: monthSortDir,
      });
      setRows(paged.items);
      setRowsTotal(paged.total);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load month log',
      );
    } finally {
      setMonthLoading(false);
    }
  }, [
    yearMonth,
    scopeFilters,
    debouncedMonthSearch,
    monthStatus,
    monthPage,
    monthPageSize,
    monthSortDir,
  ]);

  const refreshTodayRows = React.useCallback(async () => {
    setTodayLoading(true);
    try {
      const boardIsToday = boardDate === todayInTimeZone(ATTENDANCE_TIMEZONE);
      // Today: day counts come from alerts (same compute). Other dates: one summary call.
      const [paged, daySum] = await Promise.all([
        attendanceApi.listDailyPaged({
          from: boardDate,
          to: boardDate,
          ...scopeFilters,
          q: debouncedTodaySearch || undefined,
          status: toApiAttendanceDailyStatus(todayStatus),
          page: todayPage,
          pageSize: todayPageSize,
          sortDir: 'asc',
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

  // Fast path first: day board, then side panels, then month summary.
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

  // Month log only when that tab is open (employees × days is expensive).
  React.useEffect(() => {
    if (logView !== 'month') return;
    void refreshMonthRows();
  }, [logView, refreshMonthRows]);

  async function handleExportToday(
    format: TableExportFormat,
    brand: ReportBrand,
  ) {
    try {
      const pageSize = 500;
      const items: AttendanceDailyRow[] = [];
      let page = 1;
      let total = Number.POSITIVE_INFINITY;
      while (items.length < total) {
        const paged = await attendanceApi.listDailyPaged({
          from: boardDate,
          to: boardDate,
          ...scopeFilters,
          q: debouncedTodaySearch || undefined,
          status: toApiAttendanceDailyStatus(todayStatus),
          page,
          pageSize,
          sortDir: 'asc',
        });
        total = paged.total;
        items.push(...paged.items);
        if (!paged.items.length) break;
        page += 1;
      }
      exportAttendanceTable(
        items,
        `attendance-${boardDate}${todayStatus ? `-${todayStatus}` : ''}`,
        format,
        brand,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to export attendance',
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

  async function handleApprove(id: string) {
    setReviewingId(id);
    try {
      await attendanceApi.approveCorrectionRequest(id);
      toast.success('Correction approved — punches added');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Approve failed');
    } finally {
      setReviewingId(null);
    }
  }

  async function handleReject(id: string) {
    const note =
      window.prompt('Optional note for the employee (reject reason):') ??
      undefined;
    setReviewingId(id);
    try {
      await attendanceApi.rejectCorrectionRequest(id, {
        reviewNote: note?.trim() || null,
      });
      toast.success('Correction rejected');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reject failed');
    } finally {
      setReviewingId(null);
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
        <Card className={ORDER_CARD_CLASS}>
          <CardContent
            className={cn(
              ORDER_SECTION_BODY_CLASS,
              'flex flex-col gap-3 py-3 sm:flex-row sm:flex-wrap sm:items-end',
            )}
          >
            <FormField label="Month" className="w-auto">
              <AttendanceMonthPicker
                value={yearMonth}
                onChange={setYearMonth}
              />
            </FormField>
            <FormField label="Team" className="w-[180px]">
              <FormSelect
                value={teamId}
                onChange={setTeamId}
                placeholder="All teams"
                searchPlaceholder="Search teams…"
                options={[
                  { value: '', label: 'All teams' },
                  ...teams.map((team) => ({
                    value: team.id,
                    label: team.name,
                  })),
                ]}
                portal
              />
            </FormField>
            <FormField label="Role" className="w-[180px]">
              <FormSelect
                value={customRoleId}
                onChange={setCustomRoleId}
                placeholder="All roles"
                searchPlaceholder="Search roles…"
                options={[
                  { value: '', label: 'All roles' },
                  ...roles.map((role) => ({
                    value: role.id,
                    label: role.name,
                  })),
                ]}
                portal
              />
            </FormField>
            <FormField label="Employee" className="min-w-[220px] flex-1">
              <EmployeePicker
                value={employeeId}
                onChange={setEmployeeId}
                allowEmpty
                emptyLabel="All employees"
                placeholder="All employees"
                searchPlaceholder="Search employee…"
                portal
              />
            </FormField>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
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
          </CardContent>
        </Card>

        {(teamId || customRoleId) && (
          <p className="text-xs text-muted-foreground">
            Team/Role filters only include employees linked to a CRM user.
          </p>
        )}

        <AttendanceSummaryCards summary={summary} />
        {loading && !summary ? (
          <p className="-mt-2 text-xs text-muted-foreground">Updating month summary…</p>
        ) : null}

        <div
          className={cn(
            'grid grid-cols-1 gap-4',
            canCorrect ? 'lg:grid-cols-2 xl:grid-cols-3' : 'lg:grid-cols-2',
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
          <HrCorrectionRequestsCard
            requests={corrections}
            reviewingId={reviewingId}
            canReview={canCorrect}
            onApprove={handleApprove}
            onReject={handleReject}
          />
          {canCorrect ? (
            <HrManualPunchesCard
              punches={manualPunches}
              deletingId={deletingPunchId}
              onEdit={(punch) => {
                setEditingPunch(punch);
                setManualOpen(true);
              }}
              onDelete={handleUndoManualPunch}
              className="lg:col-span-2 xl:col-span-1"
            />
          ) : null}
        </div>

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
                Month log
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
                showEmployee={!employeeId}
                embedded
                isLoading={todayLoading}
                summaryCounts={daySummaryCounts}
                date={boardDate}
                onDateChange={setBoardDate}
                status={todayStatus}
                onStatusChange={setTodayStatus}
                onExport={handleExportToday}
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
                sortDir={monthSortDir}
                onSearchChange={setMonthSearch}
                onStatusChange={setMonthStatus}
                onPageChange={setMonthPage}
                onPageSizeChange={(size) => {
                  setMonthPageSize(clampCrmPageSize(size, 25));
                  setMonthPage(1);
                }}
                onSortDirChange={setMonthSortDir}
                showEmployee={!employeeId}
                timezone={ATTENDANCE_TIMEZONE}
                isLoading={monthLoading}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <ManualAttendancePunchDialog
        open={manualOpen}
        onOpenChange={(open) => {
          setManualOpen(open);
          if (!open) setEditingPunch(null);
        }}
        defaultEmployeeId={employeeId || undefined}
        editingPunch={editingPunch}
        onSaved={refresh}
      />
    </PageShell>
  );
}
