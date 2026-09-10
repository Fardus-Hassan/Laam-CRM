'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendancePunch,
  AttendanceTodayAlerts,
  CustomRole,
  OrgTeam,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { HrCorrectionRequestsCard } from '@/features/attendance/components/attendance-correction-ui';
import {
  AttendanceDailyTable,
  AttendanceMonthPicker,
  AttendanceSummaryCards,
  AttendanceTodayBoard,
  ATTENDANCE_TIMEZONE,
  currentYearMonth,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import {
  deleteManualPunchSafe,
  HrManualPunchesCard,
} from '@/features/attendance/components/hr-manual-punches-card';
import { ManualAttendancePunchDialog } from '@/features/attendance/components/manual-attendance-punch-dialog';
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
import { cn } from '@/lib/utils';

export function HrAttendancePage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const canCorrect = can('attendance.manage') || can('settings.manage');
  const organizationId = user?.organizationId ?? '';

  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [employeeId, setEmployeeId] = React.useState('');
  const [teamId, setTeamId] = React.useState('');
  const [customRoleId, setCustomRoleId] = React.useState('');
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);
  const [roles, setRoles] = React.useState<CustomRole[]>([]);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(null);
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [todayRows, setTodayRows] = React.useState<AttendanceDailyRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [logView, setLogView] = React.useState<'today' | 'month'>('today');
  const [manualOpen, setManualOpen] = React.useState(false);
  const [corrections, setCorrections] = React.useState<
    AttendanceCorrectionRequest[]
  >([]);
  const [alerts, setAlerts] = React.useState<AttendanceTodayAlerts | null>(null);
  const [manualPunches, setManualPunches] = React.useState<AttendancePunch[]>([]);
  const [reviewingId, setReviewingId] = React.useState<string | null>(null);
  const [deletingPunchId, setDeletingPunchId] = React.useState<string | null>(
    null,
  );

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

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    const query = {
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
    };
    const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
    try {
      const results = await Promise.allSettled([
        attendanceApi.listEmployees(),
        attendanceApi.summary(from, to, query),
        attendanceApi.listDaily(from, to, query),
        attendanceApi.listDaily(today, today, query),
        attendanceApi.listCorrectionRequests(),
        attendanceApi.todayAlerts(),
        canCorrect
          ? attendanceApi.listPunches({ limit: 30, manualOnly: true })
          : Promise.resolve([] as AttendancePunch[]),
      ]);
      const [empsR, sumR, dailyR, todayR, corrR, alertsR, manualR] = results;
      if (empsR.status === 'fulfilled') {
        setEmployees(empsR.value.filter((e) => e.isActive));
      }
      if (sumR.status === 'fulfilled') setSummary(sumR.value);
      if (dailyR.status === 'fulfilled') setRows(dailyR.value);
      if (todayR.status === 'fulfilled') setTodayRows(todayR.value);
      if (corrR.status === 'fulfilled') setCorrections(corrR.value);
      if (alertsR.status === 'fulfilled') setAlerts(alertsR.value);
      if (manualR.status === 'fulfilled') setManualPunches(manualR.value);

      const firstError = results.find((r) => r.status === 'rejected');
      if (firstError && firstError.status === 'rejected') {
        toast.error(
          firstError.reason instanceof Error
            ? firstError.reason.message
            : 'Failed to load attendance',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [yearMonth, employeeId, teamId, customRoleId, canCorrect]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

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
    const note = window.prompt('Optional note for the employee (reject reason):') ?? undefined;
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
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Month" className="w-auto">
            <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
          </FormField>
          <FormField label="Team" className="w-[180px]">
            <FormSelect
              value={teamId}
              onChange={setTeamId}
              placeholder="All teams"
              searchPlaceholder="Search teams…"
              options={[
                { value: '', label: 'All teams' },
                ...teams.map((team) => ({ value: team.id, label: team.name })),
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
                ...roles.map((role) => ({ value: role.id, label: role.name })),
              ]}
              portal
            />
          </FormField>
          <FormField label="Employee" className="min-w-[220px] flex-1">
            <FormSelect
              value={employeeId}
              onChange={setEmployeeId}
              placeholder="All employees"
              searchPlaceholder="Search employee…"
              options={[
                { value: '', label: 'All employees' },
                ...employees.map((e) => ({
                  value: e.id,
                  label: e.name,
                  description: `PIN ${e.devicePin}`,
                })),
              ]}
              portal
            />
          </FormField>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          {canCorrect ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setManualOpen(true)}>
              Add punch
            </Button>
          ) : null}
          <Can permission={['attendance.manage', 'settings.manage']}>
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings/attendance">Attendance setup</Link>
            </Button>
          </Can>
          <Can permission={['settings.manage']}>
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings/integrations/attendance-devices">
                Devices & PIN map
              </Link>
            </Button>
          </Can>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/hr/my-attendance">My attendance</Link>
          </Button>
        </div>

        {(teamId || customRoleId) && (
          <p className="text-xs text-muted-foreground">
            Team/Role filters only include employees linked to a CRM user.
          </p>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <AttendanceSummaryCards summary={summary} />

            {alerts && alerts.total > 0 ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">
                    Today&apos;s alerts
                    {!alerts.alertWindowOpen &&
                    alerts.lateCount + alerts.absentCount > 0
                      ? ' (late/absent preview before grace)'
                      : ''}
                  </CardTitle>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                  <p className="text-xs text-muted-foreground">
                    {alerts.absentCount} absent · {alerts.lateCount} late ·{' '}
                    {alerts.earlyLeaveCount} early leave
                    {alerts.badgeCount > 0
                      ? ` · ${alerts.badgeCount} confirmed (nav + inbox)`
                      : ' · waiting for start + grace before late/absent notify'}
                  </p>
                  <div className="space-y-2">
                    {alerts.items.map((item) => (
                      <div
                        key={`${item.employeeId}-${item.kind}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
                      >
                        <div>
                          <p className="text-sm font-medium">{item.employeeName}</p>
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
                          <Badge variant="destructive" className="text-[10px]">
                            Absent
                          </Badge>
                        ) : item.kind === 'early_leave' ? (
                          <Badge
                            variant="secondary"
                            className="bg-sky-500/15 text-[10px] text-sky-700"
                          >
                            Early leave
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="bg-amber-500/15 text-[10px] text-amber-700"
                          >
                            Late
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}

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
                onDelete={handleUndoManualPunch}
              />
            ) : null}

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader
                className={cn(
                  ORDER_SECTION_HEADER_CLASS,
                  'flex-row flex-wrap items-center justify-between gap-3',
                )}
              >
                <CardTitle className="text-sm">
                  {logView === 'today' ? 'Today' : 'Daily log'}
                </CardTitle>
                <div className="inline-flex rounded-md border border-input p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={logView === 'today' ? 'secondary' : 'ghost'}
                    className="h-7 px-3 text-xs"
                    onClick={() => setLogView('today')}
                  >
                    Today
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
                    rows={todayRows}
                    timezone={ATTENDANCE_TIMEZONE}
                    showEmployee={!employeeId}
                    embedded
                  />
                ) : (
                  <AttendanceDailyTable
                    rows={rows}
                    showEmployee={!employeeId}
                    timezone={ATTENDANCE_TIMEZONE}
                  />
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ManualAttendancePunchDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        employees={employees}
        defaultEmployeeId={employeeId || undefined}
        onSaved={refresh}
      />
    </PageShell>
  );
}
