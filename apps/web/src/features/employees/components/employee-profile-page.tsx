'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ATTENDANCE_MAX_RANGE_DAYS } from '@laam/types';
import type {
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
  EmployeeCareerEvent,
  EmployeeCareerTrack,
  EmployeeGender,
  EmploymentType,
  HrOrgOption,
  TenantUser,
  UpdateAttendanceEmployeePayload,
} from '@laam/types';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarClock,
  Camera,
  Check,
  IdCard,
  Mail,
  MapPin,
  Pencil,
  Phone,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  clampCrmPageSize,
  CrmDataTablePagination,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import type { DateRange } from 'react-day-picker';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AttendanceDailyTable,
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
import { fetchAllDailyRows } from '@/features/attendance/lib/attendance-daily-pages';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import {
  DenseField,
  DensePanel,
  DenseRow,
  DenseSection,
  EditableDenseField,
  ProfileTabBar,
  StatStrip,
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
import { formatDate } from '@/lib/format';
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

const EMPLOYMENT_OPTIONS: Array<{ value: EmploymentType | ''; label: string }> =
  [
    { value: '', label: 'Not set' },
    { value: 'full_time', label: 'Full time' },
    { value: 'part_time', label: 'Part time' },
    { value: 'contract', label: 'Contract' },
    { value: 'intern', label: 'Intern' },
    { value: 'trainee', label: 'Trainee' },
  ];

const GENDER_OPTIONS: Array<{ value: EmployeeGender | ''; label: string }> = [
  { value: '', label: 'Not set' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

type ProfileDraft = {
  devicePin: string;
  name: string;
  employeeCode: string;
  phone: string;
  email: string;
  department: string;
  designation: string;
  joiningDate: string;
  lastWorkingDate: string;
  employmentType: EmploymentType | '';
  dateOfBirth: string;
  gender: EmployeeGender | '';
  nid: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  managerUserId: string;
  userId: string;
  isActive: boolean;
};

function toProfileDraft(employee: AttendanceEmployee): ProfileDraft {
  return {
    devicePin: employee.devicePin ?? '',
    name: employee.name ?? '',
    employeeCode: employee.employeeCode ?? '',
    phone: employee.phone ?? '',
    email: employee.email ?? '',
    department: employee.department ?? '',
    designation: employee.designation ?? '',
    joiningDate: employee.joiningDate ?? '',
    lastWorkingDate: employee.lastWorkingDate ?? '',
    employmentType: employee.employmentType ?? '',
    dateOfBirth: employee.dateOfBirth ?? '',
    gender: employee.gender ?? '',
    nid: employee.nid ?? '',
    address: employee.address ?? '',
    emergencyContactName: employee.emergencyContactName ?? '',
    emergencyContactPhone: employee.emergencyContactPhone ?? '',
    managerUserId: employee.managerUserId ?? '',
    userId: employee.userId ?? '',
    isActive: employee.isActive,
  };
}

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
  if (raw && PROFILE_TABS.some((t) => t.value === raw))
    return raw as ProfileTab;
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

function displayYmd(
  ymd: string | null | undefined,
  editing: boolean,
): string | undefined {
  const raw = ymd?.trim();
  if (!raw) return undefined;
  return editing ? raw : formatDate(raw);
}

type Props = { employeeId: string };

export function EmployeeProfilePage({ employeeId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get('tab'));

  const [employee, setEmployee] = React.useState<AttendanceEmployee | null>(
    null,
  );
  const [events, setEvents] = React.useState<EmployeeCareerEvent[]>([]);
  const [eventPage, setEventPage] = React.useState(1);
  const [eventPageSize, setEventPageSize] = React.useState(10);
  const [eventTotal, setEventTotal] = React.useState(0);
  const [eventsLoading, setEventsLoading] = React.useState(false);
  const [careerTick, setCareerTick] = React.useState(0);
  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [departments, setDepartments] = React.useState<HrOrgOption[]>([]);
  const [designations, setDesignations] = React.useState<HrOrgOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<ProfileDraft | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);

  const [track, setTrack] = React.useState<EmployeeCareerTrack>('probation');
  const [trackEndsOn, setTrackEndsOn] = React.useState('');
  const [trackRemind, setTrackRemind] = React.useState('14');
  const [extendTo, setExtendTo] = React.useState('');
  const [promoOn, setPromoOn] = React.useState('');
  const [promoRemind, setPromoRemind] = React.useState('30');
  const [newDesignation, setNewDesignation] = React.useState('');
  const [promoEffective, setPromoEffective] = React.useState(todayYmd());
  const [notes, setNotes] = React.useState('');

  const initialRange = React.useMemo(() => currentMonthDateRange(), []);
  const [attFrom, setAttFrom] = React.useState(initialRange.from);
  const [attTo, setAttTo] = React.useState(initialRange.to);
  const [attSummary, setAttSummary] =
    React.useState<AttendancePeriodSummary | null>(null);
  const [attRows, setAttRows] = React.useState<AttendanceDailyRow[]>([]);
  const [attTotal, setAttTotal] = React.useState(0);
  const [attPage, setAttPage] = React.useState(1);
  const [attPageSize, setAttPageSize] = React.useState(31);
  const [attStatus, setAttStatus] = React.useState<AttendanceStatusFilter>('');
  const [attSortDir, setAttSortDir] = React.useState<'asc' | 'desc'>('desc');
  const [attLoading, setAttLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [emp, u, deps, desigs] = await Promise.all([
        attendanceApi.getEmployee(employeeId),
        rbacApi.listUsers('').catch(() => [] as TenantUser[]),
        attendanceApi
          .listHrOptions('department')
          .catch(() => [] as HrOrgOption[]),
        attendanceApi
          .listHrOptions('designation')
          .catch(() => [] as HrOrgOption[]),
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
    if (tab !== 'career') return;
    let cancelled = false;
    setEventsLoading(true);
    void attendanceApi
      .listCareerEvents(employeeId, {
        page: eventPage,
        pageSize: eventPageSize,
      })
      .then((res) => {
        if (cancelled) return;
        setEvents(res.items);
        setEventTotal(res.total);
        setEventPage(res.page);
      })
      .catch(() => {
        if (!cancelled) {
          setEvents([]);
          setEventTotal(0);
        }
      })
      .finally(() => {
        if (!cancelled) setEventsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, employeeId, eventPage, eventPageSize, careerTick]);

  React.useEffect(() => {
    setAttPage(1);
  }, [attFrom, attTo, attStatus, attSortDir]);

  const loadAttendance = React.useCallback(async () => {
    setAttLoading(true);
    try {
      const [sum, paged] = await Promise.all([
        attendanceApi.summary(attFrom, attTo, { employeeId }),
        attendanceApi.listDailyPaged({
          from: attFrom,
          to: attTo,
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
      toast.error(e instanceof Error ? e.message : 'Failed to load attendance');
    } finally {
      setAttLoading(false);
    }
  }, [employeeId, attFrom, attTo, attStatus, attPage, attPageSize, attSortDir]);

  function applyAttendanceRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    if (attendanceRangeDayCount(iso.from, iso.to) > ATTENDANCE_MAX_RANGE_DAYS) {
      toast.error(`Pick a range of up to ${ATTENDANCE_MAX_RANGE_DAYS} days.`);
      return;
    }
    setAttFrom(iso.from);
    setAttTo(iso.to);
  }

  React.useEffect(() => {
    if (tab !== 'attendance') return;
    void loadAttendance();
  }, [tab, loadAttendance]);

  function setTab(next: ProfileTab) {
    if (editing && next !== 'overview') {
      toast.message('Save or cancel edits first');
      return;
    }
    const q = new URLSearchParams(searchParams.toString());
    q.set('tab', next);
    router.replace(`?${q.toString()}`);
  }

  function patchDraft<K extends keyof ProfileDraft>(
    key: K,
    value: ProfileDraft[K],
  ) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  function startEditing() {
    if (!employee) return;
    setDraft(toProfileDraft(employee));
    setPhotoFile(null);
    setPhotoPreview(employee.imageUrl ?? null);
    setEditing(true);
    setTab('overview');
  }

  function cancelEditing() {
    if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview);
    setEditing(false);
    setDraft(null);
    setPhotoFile(null);
    setPhotoPreview(null);
  }

  function onPickPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Only image files are allowed');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Photo must be 2MB or smaller');
      return;
    }
    if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function saveEditing() {
    if (!employee || !draft) return;
    if (!draft.devicePin.trim()) {
      toast.error('Device PIN is required');
      return;
    }
    if (!draft.name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (
      draft.joiningDate &&
      draft.lastWorkingDate &&
      draft.lastWorkingDate < draft.joiningDate
    ) {
      toast.error('Last working date cannot be before the joining date');
      return;
    }

    const payload: UpdateAttendanceEmployeePayload = {
      devicePin: draft.devicePin.trim(),
      name: draft.name.trim(),
      employeeCode: draft.employeeCode.trim() || null,
      phone: draft.phone.trim() || null,
      email: draft.email.trim() || null,
      department: draft.department.trim() || null,
      designation: draft.designation.trim() || null,
      joiningDate: draft.joiningDate.trim() || null,
      lastWorkingDate: draft.lastWorkingDate.trim() || null,
      employmentType: draft.employmentType || null,
      dateOfBirth: draft.dateOfBirth.trim() || null,
      gender: draft.gender || null,
      nid: draft.nid.trim() || null,
      address: draft.address.trim() || null,
      emergencyContactName: draft.emergencyContactName.trim() || null,
      emergencyContactPhone: draft.emergencyContactPhone.trim() || null,
      managerUserId: draft.managerUserId || null,
      userId: draft.userId || null,
      isActive: draft.isActive,
    };

    setSaving(true);
    try {
      const updated = await attendanceApi.updateEmployee(employee.id, payload);
      if (photoFile) {
        await attendanceApi.uploadEmployeePhoto(employee.id, photoFile);
      }
      const lwd = draft.lastWorkingDate.trim();
      const todayBd = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      if (lwd && todayBd > lwd) {
        toast.success(
          updated.userStatus === 'suspended' || !updated.isActive
            ? 'Saved — past last working day: employee inactive, CRM login suspended'
            : 'Employee updated',
        );
      } else if (lwd && todayBd === lwd) {
        toast.success(
          'Saved — CRM login will auto-suspend after this last working day',
        );
      } else {
        toast.success('Employee updated');
      }
      if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview);
      setEditing(false);
      setDraft(null);
      setPhotoFile(null);
      setPhotoPreview(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const managerOptions = React.useMemo(
    () => [
      { value: '', label: 'No manager' },
      ...users.map((u) => ({
        value: u.id,
        label: `${u.name}${u.email ? ` (${u.email})` : ''}`,
      })),
    ],
    [users],
  );

  const userOptions = React.useMemo(
    () => [
      { value: '', label: 'No CRM login' },
      ...users.map((u) => ({
        value: u.id,
        label: `${u.name}${u.email ? ` (${u.email})` : ''}`,
      })),
    ],
    [users],
  );

  const departmentOptions = React.useMemo(() => {
    const labels = new Set(departments.map((d) => d.label));
    if (draft?.department.trim()) labels.add(draft.department.trim());
    return [
      { value: '', label: 'Not set' },
      ...Array.from(labels)
        .sort((a, b) => a.localeCompare(b))
        .map((label) => ({ value: label, label })),
    ];
  }, [departments, draft?.department]);

  const designationOptions = React.useMemo(() => {
    const labels = new Set(designations.map((d) => d.label));
    if (draft?.designation.trim()) labels.add(draft.designation.trim());
    return [
      { value: '', label: 'Not set' },
      ...Array.from(labels)
        .sort((a, b) => a.localeCompare(b))
        .map((label) => ({ value: label, label })),
    ];
  }, [designations, draft?.designation]);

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
      setEventPage(1);
      setCareerTick((n) => n + 1);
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
      setEventPage(1);
      setCareerTick((n) => n + 1);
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
      setEventPage(1);
      setCareerTick((n) => n + 1);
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
      setEventPage(1);
      setCareerTick((n) => n + 1);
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
      setEventPage(1);
      setCareerTick((n) => n + 1);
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

  const view = editing && draft ? draft : null;
  const displayName = view?.name.trim() || employee.name;
  const displayDesignation = view?.designation || employee.designation;
  const displayDepartment = view?.department || employee.department;
  const displayPhone = view?.phone || employee.phone;
  const displayCode = view?.employeeCode || employee.employeeCode;
  const displayPin = view?.devicePin || employee.devicePin;
  const displayJoined = view?.joiningDate || employee.joiningDate;
  const displayActive = view ? view.isActive : employee.isActive;
  const displayEmployment = view?.employmentType || employee.employmentType;

  const displayEmail = view?.email || employee.email;
  const displayAddress = view?.address || employee.address;
  const displayNid = view?.nid || employee.nid;
  const photoSrc = editing
    ? photoPreview || employee.imageUrl
    : employee.imageUrl;

  return (
    <PageShell
      title={displayName}
      description={
        [displayDesignation, displayDepartment].filter(Boolean).join(' · ') ||
        'Employee profile'
      }
    >
      <div className="space-y-3">
        {/* CV-style identity card */}
        <section
          className={
            editing
              ? 'overflow-hidden rounded-xl border border-primary/30 bg-card shadow-sm ring-1 ring-primary/15'
              : 'overflow-hidden rounded-xl border bg-card shadow-sm'
          }
        >
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:gap-5 sm:p-5">
            {/* Passport photo — 35×45mm ratio (ICAO) */}
            <div className="flex shrink-0 flex-col items-center gap-2 sm:items-start">
              <div className="relative aspect-[35/45] w-[7.25rem] overflow-hidden rounded-sm border border-border bg-muted shadow-sm sm:w-32">
                {photoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoSrc}
                    alt={displayName}
                    className="size-full object-cover object-[center_20%]"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center bg-gradient-to-b from-muted to-muted/50">
                    <span className="text-base font-semibold tracking-tight text-foreground/65">
                      {initials(displayName)}
                    </span>
                  </div>
                )}
                {editing ? (
                  <>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => onPickPhoto(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-1.5 text-[10px] font-medium text-white backdrop-blur-sm"
                    >
                      <Camera className="size-3" />
                      {photoSrc ? 'Change' : 'Add photo'}
                    </button>
                  </>
                ) : null}
              </div>
            </div>

            {/* CV body */}
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  {editing && draft ? (
                    <Input
                      className="h-10 max-w-lg text-lg font-semibold tracking-tight"
                      value={draft.name}
                      onChange={(e) => patchDraft('name', e.target.value)}
                      placeholder="Full name"
                    />
                  ) : (
                    <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                      {displayName}
                    </h2>
                  )}
                  <p className="text-[13px] font-medium text-foreground/90">
                    {displayDesignation || 'Designation not set'}
                    {displayDepartment ? (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        · {displayDepartment}
                      </span>
                    ) : null}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Badge
                      variant={displayActive ? 'default' : 'secondary'}
                      className="h-5 px-1.5 text-[10px]"
                    >
                      {displayActive ? 'Active' : 'Inactive'}
                    </Badge>
                    {displayCode ? (
                      <Badge
                        variant="outline"
                        className="h-5 px-1.5 font-mono text-[10px]"
                      >
                        #{displayCode}
                      </Badge>
                    ) : null}
                    {employee.careerTrack ? (
                      <Badge
                        variant="outline"
                        className="h-5 px-1.5 text-[10px]"
                      >
                        {TRACK_LABEL[employee.careerTrack]}
                      </Badge>
                    ) : null}
                    {displayEmployment ? (
                      <Badge
                        variant="outline"
                        className="h-5 px-1.5 text-[10px]"
                      >
                        {EMPLOYMENT_LABEL[displayEmployment] ??
                          displayEmployment}
                      </Badge>
                    ) : null}
                    {displayPin ? (
                      <Badge
                        variant="outline"
                        className="h-5 px-1.5 font-mono text-[10px]"
                      >
                        PIN {displayPin}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!editing ? (
                    <>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs"
                      >
                        <Link href="/dashboard/hr/employees">
                          <ArrowLeft className="mr-1 size-3.5" />
                          Back
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                      >
                        <Link href="/dashboard/hr/payroll?tab=salaries">
                          Salary
                        </Link>
                      </Button>
                      <Can permission="attendance.manage">
                        <Button
                          size="sm"
                          className="h-8 px-2.5 text-xs"
                          onClick={startEditing}
                        >
                          <Pencil className="mr-1 size-3.5" />
                          Edit
                        </Button>
                      </Can>
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 text-xs"
                        disabled={saving}
                        onClick={cancelEditing}
                      >
                        <X className="mr-1 size-3.5" />
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                        disabled={saving}
                        onClick={() => void saveEditing()}
                      >
                        <Check className="mr-1 size-3.5" />
                        {saving ? 'Saving…' : 'Save'}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Contact grid — CV style */}
              <div className="grid gap-x-4 gap-y-1.5 border-t border-border/70 pt-3 text-[12px] sm:grid-cols-2">
                <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <Phone className="size-3.5 shrink-0" />
                  <span className="truncate text-foreground">
                    {displayPhone || '—'}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" />
                  <span className="truncate text-foreground">
                    {displayEmail || '—'}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <Building2 className="size-3.5 shrink-0" />
                  <span className="truncate text-foreground">
                    {[displayDepartment, displayDesignation]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <IdCard className="size-3.5 shrink-0" />
                  <span className="truncate text-foreground">
                    NID {displayNid || '—'}
                  </span>
                </div>
                <div className="flex min-w-0 items-start gap-2 text-muted-foreground sm:col-span-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" />
                  <span className="text-foreground">
                    {displayAddress || '—'}
                  </span>
                </div>
              </div>

              {editing ? (
                <p className="text-[11px] font-medium text-primary">
                  Editing on this page — update passport photo & fields below,
                  then Save
                </p>
              ) : null}
            </div>
          </div>

          {/* CV meta footer */}
          <div className="border-t bg-muted/25 px-4 py-3 sm:px-5">
            <StatStrip
              items={[
                {
                  label: 'Joined',
                  value: displayJoined ? formatDate(displayJoined) : '—',
                },
                {
                  label: 'Tenure',
                  value: displayJoined ? formatJobDuration(displayJoined) : '—',
                },
                {
                  label: 'Code',
                  value: displayCode || '—',
                },
                {
                  label: 'PIN',
                  value: displayPin || '—',
                },
                {
                  label: 'Track ends',
                  value: employee.careerTrackEndsOn
                    ? formatDate(employee.careerTrackEndsOn)
                    : '—',
                  tone: employee.careerTrackEndsOn ? 'warn' : 'default',
                },
                {
                  label: 'Next review',
                  value: employee.nextPromotionOn
                    ? formatDate(employee.nextPromotionOn)
                    : '—',
                  tone: employee.nextPromotionOn ? 'ok' : 'default',
                },
              ]}
            />
          </div>
        </section>

        <ProfileTabBar value={tab} onChange={setTab} options={PROFILE_TABS} />

        {tab === 'overview' ? (
          <div className="space-y-3">
            <div className="grid gap-3 lg:grid-cols-3">
              <DensePanel title="Contact" className="lg:col-span-1">
                <DenseSection cols="pair">
                  <EditableDenseField
                    label="Phone"
                    editing={editing}
                    value={view?.phone ?? employee.phone}
                    onChange={(v) => patchDraft('phone', v)}
                  />
                  <EditableDenseField
                    label="Email"
                    editing={editing}
                    type="email"
                    value={view?.email ?? employee.email}
                    onChange={(v) => patchDraft('email', v)}
                  />
                  <EditableDenseField
                    label="NID"
                    editing={editing}
                    value={view?.nid ?? employee.nid}
                    onChange={(v) => patchDraft('nid', v)}
                  />
                  <EditableDenseField
                    label="Date of birth"
                    editing={editing}
                    type="date"
                    value={displayYmd(
                      view?.dateOfBirth ?? employee.dateOfBirth,
                      editing,
                    )}
                    onChange={(v) => patchDraft('dateOfBirth', v)}
                  />
                  <EditableDenseField
                    label="Gender"
                    editing={editing}
                    value={view?.gender ?? employee.gender}
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.gender}
                        onChange={(v) =>
                          patchDraft('gender', v as EmployeeGender | '')
                        }
                        options={GENDER_OPTIONS}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="Emergency name"
                    editing={editing}
                    value={
                      view?.emergencyContactName ??
                      employee.emergencyContactName
                    }
                    onChange={(v) => patchDraft('emergencyContactName', v)}
                  />
                  <EditableDenseField
                    label="Emergency phone"
                    editing={editing}
                    value={
                      view?.emergencyContactPhone ??
                      employee.emergencyContactPhone
                    }
                    onChange={(v) => patchDraft('emergencyContactPhone', v)}
                  />
                  <EditableDenseField
                    label="Address"
                    editing={editing}
                    value={view?.address ?? employee.address}
                    onChange={(v) => patchDraft('address', v)}
                    className="sm:col-span-2"
                    wrap
                  />
                </DenseSection>
              </DensePanel>

              <DensePanel title="Work" className="lg:col-span-1">
                <DenseSection cols="pair">
                  <EditableDenseField
                    label="Designation"
                    editing={editing}
                    value={view?.designation ?? employee.designation}
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.designation}
                        onChange={(v) => patchDraft('designation', v)}
                        options={designationOptions}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="Department"
                    editing={editing}
                    value={view?.department ?? employee.department}
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.department}
                        onChange={(v) => patchDraft('department', v)}
                        options={departmentOptions}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="Manager"
                    editing={editing}
                    value={
                      editing
                        ? managerOptions.find(
                            (o) => o.value === (draft?.managerUserId ?? ''),
                          )?.label
                        : employee.managerName
                    }
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.managerUserId}
                        onChange={(v) => patchDraft('managerUserId', v)}
                        options={managerOptions}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="CRM login"
                    editing={editing}
                    value={
                      editing
                        ? userOptions.find(
                            (o) => o.value === (draft?.userId ?? ''),
                          )?.label
                        : employee.userEmail || employee.userName
                    }
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.userId}
                        onChange={(v) => patchDraft('userId', v)}
                        options={userOptions}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="Device PIN"
                    editing={editing}
                    value={view?.devicePin ?? employee.devicePin}
                    onChange={(v) => patchDraft('devicePin', v)}
                  />
                  <EditableDenseField
                    label="Employee code"
                    editing={editing}
                    value={view?.employeeCode ?? employee.employeeCode}
                    onChange={(v) => patchDraft('employeeCode', v)}
                  />
                  <EditableDenseField
                    label="Employment"
                    editing={editing}
                    value={
                      EMPLOYMENT_LABEL[
                        (view?.employmentType ||
                          employee.employmentType ||
                          '') as string
                      ] ??
                      view?.employmentType ??
                      employee.employmentType
                    }
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.employmentType}
                        onChange={(v) =>
                          patchDraft('employmentType', v as EmploymentType | '')
                        }
                        options={EMPLOYMENT_OPTIONS}
                      />
                    ) : null}
                  </EditableDenseField>
                  <EditableDenseField
                    label="Status"
                    editing={editing}
                    value={displayActive ? 'Active' : 'Inactive'}
                  >
                    {editing && draft ? (
                      <FormSelect
                        value={draft.isActive ? 'active' : 'inactive'}
                        onChange={(v) => patchDraft('isActive', v === 'active')}
                        options={[
                          { value: 'active', label: 'Active' },
                          { value: 'inactive', label: 'Inactive' },
                        ]}
                      />
                    ) : null}
                  </EditableDenseField>
                  <DenseField
                    label="Career track"
                    value={
                      employee.careerTrack
                        ? TRACK_LABEL[employee.careerTrack]
                        : null
                    }
                  />
                  <EditableDenseField
                    label="Joined"
                    editing={editing}
                    type="date"
                    value={displayYmd(
                      view?.joiningDate ?? employee.joiningDate,
                      editing,
                    )}
                    onChange={(v) => patchDraft('joiningDate', v)}
                  />
                  <EditableDenseField
                    label="Last working day"
                    editing={editing}
                    type="date"
                    value={displayYmd(
                      view?.lastWorkingDate ?? employee.lastWorkingDate,
                      editing,
                    )}
                    onChange={(v) => patchDraft('lastWorkingDate', v)}
                    hint="Salary stops after this day. Linked CRM login auto-suspends the next calendar day (Asia/Dhaka)."
                  />
                </DenseSection>
              </DensePanel>

              <DensePanel title="Career snapshot" className="lg:col-span-1">
                <DenseSection cols="pair">
                  <DenseField
                    label="Track ends"
                    value={
                      employee.careerTrackEndsOn
                        ? formatDate(employee.careerTrackEndsOn)
                        : null
                    }
                  />
                  <DenseField
                    label="Remind (days)"
                    value={employee.careerRemindDaysBefore}
                  />
                  <DenseField
                    label="Next promotion"
                    value={
                      employee.nextPromotionOn
                        ? formatDate(employee.nextPromotionOn)
                        : null
                    }
                  />
                  <DenseField
                    label="Promo remind"
                    value={employee.promotionRemindDaysBefore}
                  />
                  <DenseField
                    label="Status"
                    value={displayActive ? 'Active' : 'Inactive'}
                  />
                  <DenseField label="Employee code" value={displayCode} />
                </DenseSection>
                {!editing ? (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setTab('career')}
                    >
                      Open Career
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setTab('attendance')}
                    >
                      Attendance
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setTab('leave')}
                    >
                      Leave
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setTab('timeline')}
                    >
                      Timeline
                    </Button>
                  </div>
                ) : (
                  <p className="mt-3 border-t pt-3 text-[11px] text-muted-foreground">
                    Career track / promotion dates are edited in the Career tab
                    after you save.
                  </p>
                )}
              </DensePanel>
            </div>

            {!editing ? (
              <DensePanel title="Quick links">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      tab: 'salary' as const,
                      label: 'Salary profile',
                      hint: 'Payslips & basic',
                    },
                    {
                      tab: 'roster' as const,
                      label: 'Roster',
                      hint: 'Upcoming shifts',
                    },
                    {
                      tab: 'assets' as const,
                      label: 'Assets',
                      hint: 'Laptop / phone',
                    },
                    {
                      tab: 'access' as const,
                      label: 'Access',
                      hint: 'CRM & manager',
                    },
                  ].map((item) => (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => setTab(item.tab)}
                      className="rounded-md border bg-muted/15 px-3 py-2.5 text-left transition-colors hover:bg-muted/30"
                    >
                      <p className="text-[13px] font-medium">{item.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.hint}
                      </p>
                    </button>
                  ))}
                </div>
              </DensePanel>
            ) : null}
          </div>
        ) : null}

        {tab === 'attendance' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <FormField label="Date range" className="min-w-[220px]">
                <DateRangePicker
                  value={rangeFromISO(attFrom, attTo)}
                  onChange={applyAttendanceRange}
                  allowAllTime={false}
                  placeholder="Select range"
                  align="start"
                />
              </FormField>
              <div className="flex flex-wrap items-center gap-2">
                <EmployeeAttendanceExportButtons
                  disabled={attLoading || !employee}
                  employeeName={employee?.name ?? ''}
                  employeeCode={
                    employee?.employeeCode?.trim() || employee?.devicePin || ''
                  }
                  department={employee?.department}
                  designation={employee?.designation}
                  from={attFrom}
                  to={attTo}
                  loadRows={async () => {
                    const rows = await fetchAllDailyRows({
                      from: attFrom,
                      to: attTo,
                      employeeId,
                      status: toApiAttendanceDailyStatus(attStatus),
                      sortDir: attSortDir,
                    });
                    return filterAttendanceRows(rows, {
                      today: todayInTimeZone(ATTENDANCE_TIMEZONE),
                      status: attStatus,
                      search: '',
                      hideFuture: true,
                    });
                  }}
                  summary={attSummary}
                />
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
            </div>
            <AttendanceSummaryCards summary={attSummary} loading={attLoading} />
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
                  setAttPageSize(clampCrmPageSize(size, 31));
                  setAttPage(1);
                }}
                onSortDirChange={setAttSortDir}
                showEmployee={false}
                showSearch={false}
                enableExport={false}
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
        {tab === 'roster' ? (
          <EmployeeRosterTab employeeId={employee.id} />
        ) : null}
        {tab === 'purchases' ? (
          <EmployeePurchasesTab employeeId={employee.id} />
        ) : null}
        {tab === 'kpi' ? <EmployeeKpiTab userId={employee.userId} /> : null}
        {tab === 'assets' ? (
          <EmployeeAssetsTab employeeId={employee.id} />
        ) : null}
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
              {eventsLoading ? (
                <p className="text-[12px] text-muted-foreground">
                  Loading timeline…
                </p>
              ) : events.length === 0 ? (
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
                        `${formatDate(ev.previousDate)} → ${formatDate(ev.nextDate)}`,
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
                        {ev.effectiveDate
                          ? formatDate(ev.effectiveDate)
                          : '—'}
                      </span>
                    }
                  />
                ))
              )}
              {eventTotal > 0 && !eventsLoading ? (
                <CrmDataTablePagination
                  page={eventPage}
                  pageSize={eventPageSize}
                  total={eventTotal}
                  pageSizeOptions={[5, 10, 25]}
                  onPageChange={setEventPage}
                  onPageSizeChange={(size) => {
                    setEventPageSize(size);
                    setEventPage(1);
                  }}
                  className="mt-2 rounded-md border border-border/70 px-2"
                />
              ) : null}
            </DensePanel>
          </div>
        ) : null}
      </div>
    </PageShell>
  );
}
