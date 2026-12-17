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
import { Clock3, PencilLine, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import {
  CorrectionRequestDialog,
  MyCorrectionRequestsCard,
} from '@/features/attendance/components/attendance-correction-ui';
import { MyLateConsiderCard } from '@/features/attendance/components/my-late-consider-ui';
import {
  AttendanceDailyTable,
  AttendanceMonthPicker,
  AttendanceMyTodayCard,
  AttendanceSummaryCards,
  ATTENDANCE_TIMEZONE,
  currentYearMonth,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

export function MyAttendancePage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [profile, setProfile] = React.useState<AttendanceEmployee | null>(null);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(
    null,
  );
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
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

  const canApplyLateConsider = React.useMemo(() => {
    const pending = new Set(
      lateConsiders
        .filter(
          (r) => r.status === 'pending' || r.status === 'pending_manager',
        )
        .map((r) => r.date),
    );
    return rows.some(
      (r) => r.isLate && !r.lateConsidered && !pending.has(r.date),
    );
  }, [rows, lateConsiders]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
    try {
      const [meRes, sum, daily, todayDaily, reqs, lateReqs] = await Promise.all([
        attendanceApi.myProfile(),
        attendanceApi.mySummary(from, to),
        attendanceApi.myDaily(from, to),
        attendanceApi.myDaily(today, today),
        attendanceApi.myCorrectionRequests(),
        attendanceApi.myLateConsiderations({ from, to }),
      ]);
      setProfile(meRes.employee);
      setSummary(sum);
      setRows(daily);
      setTodayRow(todayDaily[0] ?? null);
      setCorrections(reqs);
      setLateConsiders(lateReqs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [yearMonth]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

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
            <FormField label="Month" className="w-auto">
              <AttendanceMonthPicker
                value={yearMonth}
                onChange={setYearMonth}
              />
            </FormField>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refresh()}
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
                      : 'No eligible late days this month'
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
            />

            <AttendanceSummaryCards summary={summary} />

            <Card className={ORDER_CARD_CLASS}>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'pt-4')}>
                <div className="mb-3">
                  <h2 className="text-sm font-semibold">Daily log</h2>
                  <p className="text-xs text-muted-foreground">
                    Your punches for {yearMonth} — filter by status or export
                  </p>
                </div>
                <AttendanceDailyTable
                  rows={rows}
                  timezone={ATTENDANCE_TIMEZONE}
                  showEmployee={false}
                  showSearch={false}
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
                lateDays={rows}
                busyId={lateBusyId}
                applyOpen={lateApplyOpen}
                onApplyOpenChange={setLateApplyOpen}
                hideApplyButton
                onChanged={async () => {
                  setLateBusyId('refresh');
                  try {
                    await refresh();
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
        onSaved={refresh}
      />
      {confirmDialog}
    </PageShell>
  );
}
