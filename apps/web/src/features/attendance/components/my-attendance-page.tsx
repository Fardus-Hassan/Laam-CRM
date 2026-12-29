'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendanceLateConsideration,
  AttendancePeriodSummary,
} from '@laam/types';
import { ATTENDANCE_MAX_RANGE_DAYS } from '@laam/types';
import { Clock3, PencilLine, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import type { DateRange } from 'react-day-picker';
import {
  CorrectionRequestDialog,
  MyCorrectionRequestsCard,
} from '@/features/attendance/components/attendance-correction-ui';
import { MyLateConsiderCard } from '@/features/attendance/components/my-late-consider-ui';
import { MyAttendanceShiftDialog } from '@/features/attendance/components/my-attendance-shift-dialog';
import {
  AttendanceDailyTable,
  AttendanceMyTodayCard,
  AttendanceSummaryCards,
  ATTENDANCE_TIMEZONE,
  attendanceRangeDayCount,
  currentMonthDateRange,
  filterAttendanceRows,
  todayInTimeZone,
  type AttendanceStatusFilter,
  toApiAttendanceDailyStatus,
} from '@/features/attendance/components/attendance-shared';
import { EmployeeAttendanceExportButtons } from '@/features/attendance/components/employee-attendance-export-buttons';
import { fetchAllMyDailyRows } from '@/features/attendance/lib/attendance-daily-pages';
import { clampCrmPageSize } from '@/components/data-table';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

export function MyAttendancePage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const initialRange = React.useMemo(() => currentMonthDateRange(), []);
  const [from, setFrom] = React.useState(initialRange.from);
  const [to, setTo] = React.useState(initialRange.to);
  const [profile, setProfile] = React.useState<AttendanceEmployee | null>(null);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(
    null,
  );
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(31);
  const [status, setStatus] = React.useState<AttendanceStatusFilter>('');
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('desc');
  const [lateDays, setLateDays] = React.useState<AttendanceDailyRow[]>([]);
  const [tableLoading, setTableLoading] = React.useState(true);
  const [todayRow, setTodayRow] = React.useState<AttendanceDailyRow | null>(
    null,
  );
  const [corrections, setCorrections] = React.useState<
    AttendanceCorrectionRequest[]
  >([]);
  const [lateConsiders, setLateConsiders] = React.useState<
    AttendanceLateConsideration[]
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [requestOpen, setRequestOpen] = React.useState(false);
  const [lateApplyOpen, setLateApplyOpen] = React.useState(false);
  const [editingCorrection, setEditingCorrection] =
    React.useState<AttendanceCorrectionRequest | null>(null);
  const [correctionBusyId, setCorrectionBusyId] = React.useState<string | null>(
    null,
  );
  const [lateBusyId, setLateBusyId] = React.useState<string | null>(null);
  const [shiftRow, setShiftRow] = React.useState<AttendanceDailyRow | null>(
    null,
  );

  const canApplyLateConsider = React.useMemo(() => {
    const pending = new Set(
      lateConsiders
        .filter(
          (r) => r.status === 'pending' || r.status === 'pending_manager',
        )
        .map((r) => r.date),
    );
    return lateDays.some(
      (r) => r.isLate && !r.lateConsidered && !pending.has(r.date),
    );
  }, [lateDays, lateConsiders]);

  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const tableTo = to > today ? today : to;

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, sum, todayDaily, reqs, lateReqs, lateRows] = await Promise.all([
        attendanceApi.myProfile(),
        attendanceApi.mySummary(from, to),
        attendanceApi.myDaily(today, today),
        attendanceApi.myCorrectionRequests(),
        attendanceApi.myLateConsiderations({ from, to }),
        tableTo < from
          ? Promise.resolve([] as AttendanceDailyRow[])
          : fetchAllMyDailyRows({
              from,
              to: tableTo,
              status: 'late',
              sortDir: 'desc',
            }),
      ]);
      setProfile(meRes.employee);
      setSummary(sum);
      setTodayRow(todayDaily[0] ?? null);
      setCorrections(reqs);
      setLateConsiders(lateReqs);
      setLateDays(lateRows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [from, to, tableTo, today]);

  const loadTable = React.useCallback(async () => {
    setTableLoading(true);
    try {
      if (tableTo < from) {
        setRows([]);
        setTotal(0);
        return;
      }
      const daily = await attendanceApi.myDailyPaged({
        from,
        to: tableTo,
        status: toApiAttendanceDailyStatus(status),
        page,
        pageSize,
        sortDir,
      });
      setRows(daily.items);
      setTotal(daily.total);
    } catch (error) {
      setRows([]);
      setTotal(0);
      toast.error(error instanceof Error ? error.message : 'Failed to load');
    } finally {
      setTableLoading(false);
    }
  }, [from, tableTo, status, page, pageSize, sortDir]);

  const reloadAfterShiftChange = React.useCallback(async () => {
    await refresh();
    await loadTable();
  }, [refresh, loadTable]);

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    if (attendanceRangeDayCount(iso.from, iso.to) > ATTENDANCE_MAX_RANGE_DAYS) {
      toast.error(`Pick a range of up to ${ATTENDANCE_MAX_RANGE_DAYS} days.`);
      return;
    }
    setFrom(iso.from);
    setTo(iso.to);
    setPage(1);
  }

  async function loadExportRows() {
    if (tableTo < from) return [];
    const daily = await fetchAllMyDailyRows({
      from,
      to: tableTo,
      status: toApiAttendanceDailyStatus(status),
      sortDir,
    });
    return filterAttendanceRows(daily, {
      today,
      status,
      search: '',
      hideFuture: true,
    });
  }

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    void loadTable();
  }, [loadTable]);

  React.useEffect(() => {
    setPage(1);
  }, [from, to, status, sortDir]);

  return (
    <PageShell
      title="My attendance"
      description="Your check-in / check-out summary from office devices."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/my-attendance' },
        { label: 'My attendance' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <Card className={ORDER_CARD_CLASS}>
          <CardContent
            className={cn(
              ORDER_SECTION_BODY_CLASS,
              'flex flex-wrap items-end gap-2 py-3',
            )}
          >
            <FormField label="Date range" className="w-auto min-w-[220px]">
              <DateRangePicker
                value={rangeFromISO(from, to)}
                onChange={applyRange}
                allowAllTime={false}
                placeholder="Select range"
                align="start"
              />
            </FormField>
            {profile ? (
              <EmployeeAttendanceExportButtons
                disabled={loading}
                employeeName={profile.name}
                employeeCode={profile.employeeCode?.trim() || profile.devicePin}
                department={profile.department}
                designation={profile.designation}
                from={from}
                to={to}
                loadRows={loadExportRows}
                summary={summary}
              />
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void refresh();
                void loadTable();
              }}
            >
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Can
              permission={[
                'attendance.view',
                'attendance.manage',
                'settings.manage',
              ]}
            >
              <Button type="button" size="sm" variant="ghost" asChild>
                <Link href="/dashboard/hr/attendance">HR attendance</Link>
              </Button>
            </Can>
            {profile ? (
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loading}
                  onClick={() => {
                    setEditingCorrection(null);
                    setRequestOpen(true);
                  }}
                >
                  <PencilLine className="size-3.5" />
                  Correction
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={loading || !canApplyLateConsider}
                  title={
                    canApplyLateConsider
                      ? 'Request late consider'
                      : 'No eligible late days in this range'
                  }
                  onClick={() => setLateApplyOpen(true)}
                >
                  <Clock3 className="size-3.5" />
                  Late consider
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !profile ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-6')}>
              <p className="text-sm text-muted-foreground">
                Your CRM login is not linked to an attendance employee yet. Ask
                HR to map your Device PIN and link your user in Attendance
                devices.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <AttendanceMyTodayCard
              row={todayRow}
              timezone={ATTENDANCE_TIMEZONE}
              employeeName={profile.name}
              devicePin={profile.devicePin}
              onShiftClick={setShiftRow}
            />

            <AttendanceSummaryCards summary={summary} />

            <Card className={ORDER_CARD_CLASS}>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'pt-4')}>
                <div className="mb-3">
                  <h2 className="text-sm font-semibold">Daily log</h2>
                  <p className="text-xs text-muted-foreground">
                    Your punches for {from} – {to} — click a schedule to change
                    that day’s shift
                  </p>
                </div>
                <AttendanceDailyTable
                  mode="server"
                  rows={rows}
                  total={total}
                  page={page}
                  pageSize={pageSize}
                  search=""
                  status={status}
                  sortDir={sortDir}
                  onSearchChange={() => undefined}
                  onStatusChange={setStatus}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(clampCrmPageSize(size, 31));
                    setPage(1);
                  }}
                  onSortDirChange={setSortDir}
                  timezone={ATTENDANCE_TIMEZONE}
                  showEmployee={false}
                  showSearch={false}
                  enableExport={false}
                  isLoading={tableLoading}
                  onScheduleClick={setShiftRow}
                />
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <MyCorrectionRequestsCard
                className="min-w-0"
                requests={corrections}
                busyId={correctionBusyId}
                onRequest={() => {
                  setEditingCorrection(null);
                  setRequestOpen(true);
                }}
                onEdit={(req) => {
                  setEditingCorrection(req);
                  setRequestOpen(true);
                }}
                onCancel={async (id) => {
                  const ok = await confirm({
                    title: 'Withdraw correction request?',
                    description:
                      'This request will be cancelled. You can submit a new one later.',
                    confirmLabel: 'Withdraw',
                    destructive: true,
                  });
                  if (!ok) return;
                  setCorrectionBusyId(id);
                  try {
                    await attendanceApi.cancelCorrectionRequest(id);
                    toast.success('Correction request withdrawn');
                    await refresh();
                    await loadTable();
                  } catch (error) {
                    toast.error(
                      error instanceof Error ? error.message : 'Withdraw failed',
                    );
                  } finally {
                    setCorrectionBusyId(null);
                  }
                }}
              />

              <MyLateConsiderCard
                className="min-w-0"
                requests={lateConsiders}
                lateDays={lateDays}
                busyId={lateBusyId}
                applyOpen={lateApplyOpen}
                onApplyOpenChange={setLateApplyOpen}
                hideApplyButton
                onChanged={async () => {
                  setLateBusyId('refresh');
                  try {
                    await refresh();
                    await loadTable();
                  } finally {
                    setLateBusyId(null);
                  }
                }}
              />
            </div>
          </>
        )}
      </div>

      <CorrectionRequestDialog
        open={requestOpen}
        editing={editingCorrection}
        onOpenChange={(open) => {
          setRequestOpen(open);
          if (!open) setEditingCorrection(null);
        }}
        onSaved={async () => {
          await refresh();
          await loadTable();
        }}
      />
      {profile ? (
        <MyAttendanceShiftDialog
          row={shiftRow}
          employeeId={profile.id}
          open={shiftRow != null}
          onOpenChange={(open) => {
            if (!open) setShiftRow(null);
          }}
          onSaved={reloadAfterShiftChange}
        />
      ) : null}
      {confirmDialog}
    </PageShell>
  );
}
