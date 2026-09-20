'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
  EmployeeCareerEvent,
  EmployeeCareerTrack,
  HrOrgOption,
  TenantUser,
} from '@laam/types';
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { clampCrmPageSize } from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AttendanceDailyTable,
  AttendanceMonthPicker,
  AttendanceSummaryCards,
  ATTENDANCE_TIMEZONE,
  type AttendanceStatusFilter,
  currentYearMonth,
  monthRange,
  toApiAttendanceDailyStatus,
} from '@/features/attendance/components/attendance-shared';
import { EmployeeFormDialog } from '@/features/employees/components/employee-form-dialog';
import {
  DenseField,
  DensePanel,
  DenseRow,
  DenseSection,
  FactChip,
  ProfileTabBar,
} from '@/features/employees/components/employee-profile-chrome';
import {
  EmployeeAccessTab,
  EmployeeAssetsTab,
  EmployeeKpiTab,
  EmployeeLeaveTab,
  EmployeePurchasesTab,
  EmployeeRosterTab,
  EmployeeSalaryTab,
  EmployeeTimelineTab,
} from '@/features/employees/components/employee-profile-extra-tabs';
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';

const TRACK_LABEL: Record<EmployeeCareerTrack, string> = {
  probation: 'Probation',
  intern: 'Intern',
  trainee: 'Trainee',
  permanent: 'Permanent',
  contract: 'Contract',
};

const EVENT_LABEL: Record<EmployeeCareerEvent['kind'], string> = {
  track_set: 'Track set',
  track_extended: 'Track extended',
  made_permanent: 'Made permanent',
  promotion_scheduled: 'Promotion scheduled',
  promotion_completed: 'Promotion completed',
  designation_changed: 'Designation changed',
  note: 'Note',
};

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
  trainee: 'Trainee',
};

type ProfileTab =
  | 'overview'
  | 'attendance'
  | 'leave'
  | 'salary'
  | 'roster'
  | 'purchases'
  | 'kpi'
  | 'assets'
  | 'access'
  | 'career'
  | 'timeline';

const PROFILE_TABS: Array<{ value: ProfileTab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'leave', label: 'Leave' },
  { value: 'salary', label: 'Salary' },
  { value: 'roster', label: 'Roster' },
  { value: 'purchases', label: 'Purchases' },
  { value: 'kpi', label: 'KPI' },
  { value: 'assets', label: 'Assets' },
  { value: 'access', label: 'Access' },
  { value: 'career', label: 'Career' },
  { value: 'timeline', label: 'Timeline' },
];

function parseTab(raw: string | null): ProfileTab {
  if (raw && PROFILE_TABS.some((t) => t.value === raw)) return raw as ProfileTab;
  return 'overview';
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function todayYmd() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

type Props = { employeeId: string };

export function EmployeeProfilePage({ employeeId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get('tab'));

  const [employee, setEmployee] = React.useState<AttendanceEmployee | null>(null);
  const [events, setEvents] = React.useState<EmployeeCareerEvent[]>([]);
  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [departments, setDepartments] = React.useState<HrOrgOption[]>([]);
  const [designations, setDesignations] = React.useState<HrOrgOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editOpen, setEditOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [track, setTrack] = React.useState<EmployeeCareerTrack>('probation');
  const [trackEndsOn, setTrackEndsOn] = React.useState('');
  const [trackRemind, setTrackRemind] = React.useState('14');
  const [extendTo, setExtendTo] = React.useState('');
  const [promoOn, setPromoOn] = React.useState('');
  const [promoRemind, setPromoRemind] = React.useState('30');
  const [newDesignation, setNewDesignation] = React.useState('');
  const [promoEffective, setPromoEffective] = React.useState(todayYmd());
  const [notes, setNotes] = React.useState('');

  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [attSummary, setAttSummary] =
    React.useState<AttendancePeriodSummary | null>(null);
  const [attRows, setAttRows] = React.useState<AttendanceDailyRow[]>([]);
  const [attTotal, setAttTotal] = React.useState(0);
  const [attPage, setAttPage] = React.useState(1);
  const [attPageSize, setAttPageSize] = React.useState(25);
  const [attStatus, setAttStatus] = React.useState<AttendanceStatusFilter>('');
  const [attSortDir, setAttSortDir] = React.useState<'asc' | 'desc'>('desc');
  const [attLoading, setAttLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [emp, u, deps, desigs] = await Promise.all([
        attendanceApi.getEmployee(employeeId),
        rbacApi.listUsers('').catch(() => [] as TenantUser[]),
        attendanceApi.listHrOptions('department').catch(() => [] as HrOrgOption[]),
        attendanceApi.listHrOptions('designation').catch(() => [] as HrOrgOption[]),
      ]);
      setEmployee(emp);
      setUsers(u);
      setDepartments(deps);
      setDesignations(desigs);
      setTrack(emp.careerTrack ?? 'probation');
      setTrackEndsOn(emp.careerTrackEndsOn ?? '');
      setTrackRemind(String(emp.careerRemindDaysBefore ?? 14));
      setPromoOn(emp.nextPromotionOn ?? '');
      setPromoRemind(String(emp.promotionRemindDaysBefore ?? 30));
      setNewDesignation(emp.designation ?? '');
      try {
        const ev = await attendanceApi.listCareerEvents(employeeId);
        setEvents(ev);
      } catch {
        setEvents([]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load employee');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    setAttPage(1);
  }, [yearMonth, attStatus, attSortDir]);

  const loadAttendance = React.useCallback(async () => {
    setAttLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const [sum, paged] = await Promise.all([
        attendanceApi.summary(from, to, { employeeId }),
        attendanceApi.listDailyPaged({
          from,
          to,
          employeeId,
          status: toApiAttendanceDailyStatus(attStatus),
          page: attPage,
          pageSize: attPageSize,
          sortDir: attSortDir,
        }),
      ]);
      setAttSummary(sum);
      setAttRows(paged.items);
      setAttTotal(paged.total);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : 'Failed to load attendance',
      );
    } finally {
      setAttLoading(false);
    }
  }, [employeeId, yearMonth, attStatus, attPage, attPageSize, attSortDir]);

  React.useEffect(() => {
    if (tab !== 'attendance') return;
    void loadAttendance();
  }, [tab, loadAttendance]);

  function setTab(next: ProfileTab) {
    const q = new URLSearchParams(searchParams.toString());
    q.set('tab', next);
    router.replace(`?${q.toString()}`);
  }

  async function handleSetTrack() {
    setSaving(true);
    try {
      await attendanceApi.setCareerTrack(employeeId, {
        track,
        endsOn: track === 'permanent' ? null : trackEndsOn || null,
        remindDaysBefore: Number(trackRemind) || 14,
        notes: notes || null,
      });
      toast.success('Career track saved');
      setNotes('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save track');
    } finally {
      setSaving(false);
    }
  }

  async function handleExtend() {
    if (!extendTo) {
      toast.error('Pick a new end date');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.extendCareerTrack(employeeId, {
        endsOn: extendTo,
        remindDaysBefore: Number(trackRemind) || 14,
        notes: notes || null,
      });
      toast.success('Track extended');
      setExtendTo('');
      setNotes('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not extend');
    } finally {
      setSaving(false);
    }
  }

  async function handleMakePermanent() {
    setSaving(true);
    try {
      await attendanceApi.makePermanent(employeeId, { notes: notes || null });
      toast.success('Marked permanent');
      setNotes('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update');
    } finally {
      setSaving(false);
    }
  }

  async function handlePromoSchedule() {
    setSaving(true);
    try {
      await attendanceApi.setPromotionReview(employeeId, {
        nextPromotionOn: promoOn || null,
        remindDaysBefore: Number(promoRemind) || 30,
        notes: notes || null,
      });
      toast.success('Promotion review saved');
      setNotes('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function handlePromoComplete() {
    if (!newDesignation.trim()) {
      toast.error('Enter new designation');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.completePromotion(employeeId, {
        effectiveDate: promoEffective || todayYmd(),
        newDesignation: newDesignation.trim(),
        nextPromotionOn: promoOn || null,
        remindDaysBefore: Number(promoRemind) || 30,
        notes: notes || null,
      });
      toast.success('Promotion recorded');
      setNotes('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not complete');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !employee) {
    return (
      <PageShell title="Employee" description="Loading profile…">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </PageShell>
    );
  }

  if (!employee) {
    return (
      <PageShell title="Employee" description="Not found">
        <Button asChild variant="outline">
          <Link href="/dashboard/hr/employees">Back to employees</Link>
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell
      title={employee.name}
      description={[employee.designation, employee.department]
        .filter(Boolean)
        .join(' · ') || 'Employee profile'}
    >
      <div className="space-y-3">
        {/* Compact identity strip */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <Avatar className="size-11 shrink-0 ring-1 ring-border">
              {employee.imageUrl ? (
                <AvatarImage src={employee.imageUrl} alt={employee.name} />
              ) : null}
              <AvatarFallback className="text-xs font-semibold">
                {initials(employee.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-[15px] font-semibold leading-none tracking-tight">
                  {employee.name}
                </h2>
                {employee.employeeCode ? (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    #{employee.employeeCode}
                  </span>
                ) : null}
                <Badge
                  variant={employee.isActive ? 'default' : 'secondary'}
                  className="h-5 px-1.5 text-[10px]"
                >
                  {employee.isActive ? 'Active' : 'Inactive'}
                </Badge>
                {employee.careerTrack ? (
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                    {TRACK_LABEL[employee.careerTrack]}
                  </Badge>
                ) : null}
                {employee.employmentType ? (
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                    {EMPLOYMENT_LABEL[employee.employmentType] ??
                      employee.employmentType}
                  </Badge>
                ) : null}
              </div>
              <p className="text-[12px] leading-snug text-muted-foreground">
                {[employee.designation, employee.department, employee.phone]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <FactChip
                  label="Joined"
                  value={
                    employee.joiningDate
                      ? `${employee.joiningDate}`
                      : '—'
                  }
                />
                {employee.joiningDate ? (
                  <FactChip
                    label="Tenure"
                    value={formatJobDuration(employee.joiningDate)}
                  />
                ) : null}
                {employee.careerTrackEndsOn ? (
                  <FactChip
                    label="Track ends"
                    value={employee.careerTrackEndsOn}
                    tone="warn"
                  />
                ) : null}
                {employee.nextPromotionOn ? (
                  <FactChip
                    label="Next review"
                    value={employee.nextPromotionOn}
                    tone="ok"
                  />
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button asChild variant="ghost" size="sm" className="h-8 px-2 text-xs">
              <Link href="/dashboard/hr/employees">
                <ArrowLeft className="mr-1 size-3.5" />
                Back
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-8 px-2.5 text-xs">
              <Link href="/dashboard/hr/payroll?tab=salaries">Salary</Link>
            </Button>
            <Can permission="attendance.manage">
              <Button
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="mr-1 size-3.5" />
                Edit
              </Button>
            </Can>
          </div>
        </div>

        <ProfileTabBar
          value={tab}
          onChange={setTab}
          options={PROFILE_TABS}
        />

        {tab === 'overview' ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <DensePanel title="Contact">
              <DenseSection cols="tight">
                <DenseField label="Phone" value={employee.phone} />
                <DenseField label="Email" value={employee.email} />
                <DenseField label="NID" value={employee.nid} />
                <DenseField
                  label="Address"
                  value={employee.address}
                  className="sm:col-span-2"
                  wrap
                />
                <DenseField
                  label="Emergency"
                  value={[
                    employee.emergencyContactName,
                    employee.emergencyContactPhone,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  className="sm:col-span-2"
                  wrap
                />
              </DenseSection>
            </DensePanel>
            <DensePanel title="Work">
              <DenseSection cols="tight">
                <DenseField label="Designation" value={employee.designation} />
                <DenseField label="Department" value={employee.department} />
                <DenseField label="Manager" value={employee.managerName} />
                <DenseField
                  label="CRM login"
                  value={employee.userEmail || employee.userName}
                />
                <DenseField label="Device PIN" value={employee.devicePin} />
                <DenseField
                  label="Shift"
                  value={
                    employee.workStartTime && employee.workEndTime
                      ? `${employee.workStartTime}–${employee.workEndTime}`
                      : 'Org default'
                  }
                />
              </DenseSection>
            </DensePanel>
          </div>
        ) : null}

        {tab === 'attendance' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={attLoading}
                onClick={() => void loadAttendance()}
              >
                Refresh
              </Button>
            </div>
            <AttendanceSummaryCards summary={attSummary} />
            <DensePanel title="Daily log">
              <AttendanceDailyTable
                mode="server"
                rows={attRows}
                total={attTotal}
                page={attPage}
                pageSize={attPageSize}
                search=""
                status={attStatus}
                sortDir={attSortDir}
                onSearchChange={() => undefined}
                onStatusChange={setAttStatus}
                onPageChange={setAttPage}
                onPageSizeChange={(size) => {
                  setAttPageSize(clampCrmPageSize(size, 25));
                  setAttPage(1);
                }}
                onSortDirChange={setAttSortDir}
                showEmployee={false}
                showSearch={false}
                timezone={ATTENDANCE_TIMEZONE}
                isLoading={attLoading}
              />
            </DensePanel>
          </div>
        ) : null}

        {tab === 'leave' ? <EmployeeLeaveTab employeeId={employee.id} /> : null}
        {tab === 'salary' ? (
          <EmployeeSalaryTab
            employeeId={employee.id}
            employeeName={employee.name}
          />
        ) : null}
        {tab === 'roster' ? <EmployeeRosterTab employeeId={employee.id} /> : null}
        {tab === 'purchases' ? (
          <EmployeePurchasesTab employeeId={employee.id} />
        ) : null}
        {tab === 'kpi' ? <EmployeeKpiTab userId={employee.userId} /> : null}
        {tab === 'assets' ? <EmployeeAssetsTab employeeId={employee.id} /> : null}
        {tab === 'access' ? <EmployeeAccessTab employee={employee} /> : null}
        {tab === 'timeline' ? (
          <EmployeeTimelineTab
            employeeId={employee.id}
            employeeName={employee.name}
          />
        ) : null}

        {tab === 'career' ? (
          <div className="space-y-3">
            <div className="grid gap-3 lg:grid-cols-2">
              <DensePanel
                title="Track"
                action={
                  <Briefcase className="size-3.5 text-muted-foreground" />
                }
              >
                <div className="space-y-2.5">
                  <FormField label="Current track">
                    <FormSelect
                      value={track}
                      onChange={(v) => setTrack(v as EmployeeCareerTrack)}
                      options={(
                        Object.keys(TRACK_LABEL) as EmployeeCareerTrack[]
                      ).map((k) => ({ value: k, label: TRACK_LABEL[k] }))}
                    />
                  </FormField>
                  {track !== 'permanent' ? (
                    <FormField label="Ends on">
                      <Input
                        type="date"
                        className="h-8"
                        value={trackEndsOn}
                        onChange={(e) => setTrackEndsOn(e.target.value)}
                      />
                    </FormField>
                  ) : null}
                  <FormField label="Remind HR (days before)">
                    <Input
                      type="number"
                      className="h-8"
                      min={1}
                      max={180}
                      value={trackRemind}
                      onChange={(e) => setTrackRemind(e.target.value)}
                    />
                  </FormField>
                  <div className="flex flex-wrap gap-1">
                    {[3, 6, 12].map((m) => (
                      <Button
                        key={m}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() =>
                          setTrackEndsOn(addMonthsYmd(todayYmd(), m))
                        }
                      >
                        +{m} mo
                      </Button>
                    ))}
                  </div>
                  <Can permission="attendance.manage">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        disabled={saving}
                        onClick={() => void handleSetTrack()}
                      >
                        Save track
                      </Button>
                      {employee.careerTrack &&
                      employee.careerTrack !== 'permanent' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs"
                          disabled={saving}
                          onClick={() => void handleMakePermanent()}
                        >
                          Make permanent
                        </Button>
                      ) : null}
                    </div>
                  </Can>
                  {employee.careerTrack &&
                  employee.careerTrack !== 'permanent' ? (
                    <div className="space-y-2 border-t pt-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Extend end date
                      </p>
                      <Input
                        type="date"
                        className="h-8"
                        value={extendTo}
                        onChange={(e) => setExtendTo(e.target.value)}
                      />
                      <Can permission="attendance.manage">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          disabled={saving}
                          onClick={() => void handleExtend()}
                        >
                          Extend
                        </Button>
                      </Can>
                    </div>
                  ) : null}
                </div>
              </DensePanel>

              <DensePanel
                title="Promotion review"
                action={
                  <CalendarClock className="size-3.5 text-muted-foreground" />
                }
              >
                <div className="space-y-2.5">
                  <FormField label="Next promotion / review date">
                    <Input
                      type="date"
                      className="h-8"
                      value={promoOn}
                      onChange={(e) => setPromoOn(e.target.value)}
                    />
                  </FormField>
                  <div className="flex flex-wrap gap-1">
                    {[6, 12, 24].map((m) => (
                      <Button
                        key={m}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setPromoOn(addMonthsYmd(todayYmd(), m))}
                      >
                        +{m} mo
                      </Button>
                    ))}
                  </div>
                  <FormField label="Remind HR (days before)">
                    <Input
                      type="number"
                      className="h-8"
                      min={1}
                      max={180}
                      value={promoRemind}
                      onChange={(e) => setPromoRemind(e.target.value)}
                    />
                  </FormField>
                  <Can permission="attendance.manage">
                    <Button
                      size="sm"
                      className="h-8 text-xs"
                      disabled={saving}
                      onClick={() => void handlePromoSchedule()}
                    >
                      Save review date
                    </Button>
                  </Can>
                  <div className="space-y-2 border-t pt-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Record promotion
                    </p>
                    <FormField label="Effective date">
                      <Input
                        type="date"
                        className="h-8"
                        value={promoEffective}
                        onChange={(e) => setPromoEffective(e.target.value)}
                      />
                    </FormField>
                    <FormField label="New designation">
                      <Input
                        className="h-8"
                        value={newDesignation}
                        onChange={(e) => setNewDesignation(e.target.value)}
                        placeholder="e.g. Senior Agent"
                      />
                    </FormField>
                    <Can permission="attendance.manage">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 text-xs"
                        disabled={saving}
                        onClick={() => void handlePromoComplete()}
                      >
                        Complete promotion
                      </Button>
                    </Can>
                  </div>
                </div>
              </DensePanel>
            </div>

            <FormField label="Notes (optional)">
              <Input
                className="h-8"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason / comment for next action"
              />
            </FormField>

            <DensePanel title="Career timeline">
              {events.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">
                  No career events yet.
                </p>
              ) : (
                events.map((ev) => (
                  <DenseRow
                    key={ev.id}
                    title={EVENT_LABEL[ev.kind] ?? ev.kind}
                    meta={[
                      ev.previousTrack &&
                        ev.nextTrack &&
                        `${TRACK_LABEL[ev.previousTrack] ?? ev.previousTrack} → ${TRACK_LABEL[ev.nextTrack] ?? ev.nextTrack}`,
                      ev.previousDate &&
                        ev.nextDate &&
                        `${ev.previousDate} → ${ev.nextDate}`,
                      ev.previousDesignation &&
                        ev.nextDesignation &&
                        `${ev.previousDesignation} → ${ev.nextDesignation}`,
                      ev.notes,
                      ev.createdByName && `by ${ev.createdByName}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    trailing={
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {ev.effectiveDate}
                      </span>
                    }
                  />
                ))
              )}
            </DensePanel>
          </div>
        ) : null}
      </div>

      <EmployeeFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void load();
        }}
        initial={employee}
        users={users}
        departments={departments}
        designations={designations}
      />
    </PageShell>
  );
}
