'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceEmployee,
  EmployeeGender,
  EmployeeProfileChangeRequest,
  EmployeeSelfServiceSettings,
  SalaryPaymentMethod,
  SelfServiceMeOptions,
  SelfServiceProfileField,
  UpdateMyProfilePayload,
} from '@laam/types';
import {
  NID_FORMAT_HINT,
  PHONE_FORMAT_HINT,
  SALARY_PAYMENT_METHOD_LABEL,
  SELF_SERVICE_BANK_FIELDS,
  SELF_SERVICE_FIELD_LABELS,
  SELF_SERVICE_JOB_FIELDS,
  selfServiceFieldError,
} from '@laam/types';
import {
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  Hash,
  History,
  LifeBuoy,
  Lock,
  type LucideIcon,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Shield,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { CrmDataTablePagination } from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { PageShell } from '@/components/layout/page-shell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { MyRosterCard } from '@/features/self-service/components/my-roster-card';
import {
  formatRequestTime,
  GENDER_LABELS,
  ProfileChangeList,
  ProfileRequestStatusBadge,
} from '@/features/self-service/components/profile-change-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type TextField =
  | 'phone'
  | 'address'
  | 'emergencyContactName'
  | 'emergencyContactPhone'
  | 'dateOfBirth'
  | 'gender'
  | 'nid';

const TEXT_FIELDS: TextField[] = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'dateOfBirth',
  'gender',
  'nid',
];

const PERSONAL_GROUPS: Array<{
  title: string;
  icon: LucideIcon;
  fields: TextField[];
}> = [
  { title: 'Contact', icon: Phone, fields: ['phone', 'address'] },
  {
    title: 'Personal',
    icon: UserRound,
    fields: ['dateOfBirth', 'gender', 'nid'],
  },
  {
    title: 'Emergency contact',
    icon: LifeBuoy,
    fields: ['emergencyContactName', 'emergencyContactPhone'],
  },
];

const GENDER_OPTIONS: Array<{ value: EmployeeGender | ''; label: string }> = [
  { value: '', label: 'Not set' },
  ...(Object.entries(GENDER_LABELS) as Array<[EmployeeGender, string]>).map(
    ([value, label]) => ({ value, label }),
  ),
];

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
  trainee: 'Trainee',
};

type Draft = Record<TextField, string>;
type FieldErrors = Partial<Record<TextField, string>>;

type JobDraft = {
  name: string;
  employeeCode: string;
  email: string;
  department: string;
  designation: string;
  employmentType: string;
  joiningDate: string;
  lastWorkingDate: string;
  devicePin: string;
  managerUserId: string;
  grossSalary: string;
};
type JobErrors = Partial<Record<keyof JobDraft, string>>;

type BankDraft = {
  paymentMethod: string;
  bankName: string;
  bankBranch: string;
  bankRoutingNumber: string;
  bankAccount: string;
};
type BankField = keyof BankDraft;
type BankErrors = Partial<Record<BankField, string>>;

const PAYMENT_OPTIONS: Array<{ value: SalaryPaymentMethod | ''; label: string }> = [
  { value: '', label: 'Not set' },
  ...(Object.entries(SALARY_PAYMENT_METHOD_LABEL) as Array<
    [SalaryPaymentMethod, string]
  >).map(([value, label]) => ({ value, label })),
];

function toBankDraft(employee: AttendanceEmployee | null): BankDraft {
  return {
    paymentMethod: employee?.paymentMethod ?? '',
    bankName: employee?.bankName ?? '',
    bankBranch: employee?.bankBranch ?? '',
    bankRoutingNumber: employee?.bankRoutingNumber ?? '',
    bankAccount: employee?.bankAccount ?? '',
  };
}

function toJobDraft(
  employee: AttendanceEmployee | null,
  options: SelfServiceMeOptions | null,
): JobDraft {
  return {
    name: employee?.name ?? '',
    employeeCode: employee?.employeeCode ?? '',
    email: employee?.email ?? '',
    department: employee?.department ?? '',
    designation: employee?.designation ?? '',
    employmentType: employee?.employmentType ?? '',
    joiningDate: employee?.joiningDate ?? '',
    lastWorkingDate: employee?.lastWorkingDate ?? '',
    devicePin: employee?.devicePin ?? '',
    managerUserId: employee?.managerUserId ?? '',
    grossSalary:
      options?.salary?.grossBdt != null
        ? String(Math.round(options.salary.grossBdt))
        : '',
  };
}

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(n);
}

const FIELD_HINTS: Partial<Record<TextField, string>> = {
  phone: PHONE_FORMAT_HINT,
  emergencyContactPhone: PHONE_FORMAT_HINT,
  nid: NID_FORMAT_HINT,
};

function fieldError(field: TextField, value: string): string | null {
  return field === 'gender' ? null : selfServiceFieldError(field, value);
}

function toDraft(employee: AttendanceEmployee | null): Draft {
  return {
    phone: employee?.phone ?? '',
    address: employee?.address ?? '',
    emergencyContactName: employee?.emergencyContactName ?? '',
    emergencyContactPhone: employee?.emergencyContactPhone ?? '',
    dateOfBirth: employee?.dateOfBirth ?? '',
    gender: employee?.gender ?? '',
    nid: employee?.nid ?? '',
  };
}

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function windowNotice(
  settings: EmployeeSelfServiceSettings | null,
  today: string,
) {
  if (!settings?.enabled) {
    return 'Profile editing is closed. Contact HR to update your details.';
  }
  if (settings.openFrom && today < settings.openFrom) {
    return `Profile editing opens on ${formatDate(settings.openFrom)}.`;
  }
  if (settings.openUntil && today > settings.openUntil) {
    return `Profile editing closed on ${formatDate(settings.openUntil)}. Contact HR for changes.`;
  }
  return null;
}

function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="break-words text-sm font-medium">
        {value || <span className="font-normal text-muted-foreground">—</span>}
      </p>
    </div>
  );
}

function CvSection({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 border-b pb-2">
        <Icon className="size-4 text-primary" aria-hidden />
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em]">
          {title}
        </h2>
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

function LockedMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Lock
      className="mt-4 size-3 shrink-0 text-muted-foreground"
      aria-label="Only HR can change this"
    />
  );
}

export function MyProfilePage() {
  const { user, roleLabel } = useAuth();
  const { can } = usePermissions();
  const hasHrAccess = can('attendance.self');
  const { confirm, confirmDialog } = useConfirmDialog();

  const [employee, setEmployee] = React.useState<AttendanceEmployee | null>(
    null,
  );
  const [settings, setSettings] =
    React.useState<EmployeeSelfServiceSettings | null>(null);
  const [requests, setRequests] = React.useState<
    EmployeeProfileChangeRequest[]
  >([]);
  const [pending, setPending] = React.useState<EmployeeProfileChangeRequest | null>(
    null,
  );
  const [historyPage, setHistoryPage] = React.useState(1);
  const [historyPageSize, setHistoryPageSize] = React.useState(10);
  const [historyTotal, setHistoryTotal] = React.useState(0);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyReload, setHistoryReload] = React.useState(0);
  const [options, setOptions] = React.useState<SelfServiceMeOptions | null>(
    null,
  );
  const [job, setJob] = React.useState<JobDraft>(() => toJobDraft(null, null));
  const [jobErrors, setJobErrors] = React.useState<JobErrors>({});
  const [bank, setBank] = React.useState<BankDraft>(() => toBankDraft(null));
  const [bankErrors, setBankErrors] = React.useState<BankErrors>({});
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft>(() => toDraft(null));
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [uploading, setUploading] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const today = React.useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
        new Date(),
      ),
    [],
  );

  const refresh = React.useCallback(async () => {
    if (!hasHrAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [profileRes, meRes] = await Promise.all([
        attendanceApi.myProfile(),
        selfServiceApi.me(),
      ]);
      setEmployee(profileRes.employee);
      setDraft(toDraft(profileRes.employee));
      setBank(toBankDraft(profileRes.employee));
      setSettings(meRes.settings);
      setPending(meRes.pending);
      setOptions(meRes.options);
      setJob(toJobDraft(profileRes.employee, meRes.options));
      setJobErrors({});
      setHistoryPage(1);
      setHistoryReload((n) => n + 1);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load profile',
      );
    } finally {
      setLoading(false);
    }
  }, [hasHrAccess]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (!hasHrAccess || historyReload === 0) return;
    let cancelled = false;
    setHistoryLoading(true);
    void selfServiceApi
      .myRequests({ page: historyPage, pageSize: historyPageSize })
      .then((res) => {
        if (cancelled) return;
        setRequests(res.items);
        setHistoryTotal(res.total);
        setHistoryPage(res.page);
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(
            error instanceof Error ? error.message : 'Failed to load history',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasHrAccess, historyPage, historyPageSize, historyReload]);
  const isOpen = Boolean(settings?.isOpenNow);
  const modeOf = (field: SelfServiceProfileField) =>
    settings?.fieldModes[field] ?? 'locked';
  const canEditField = (field: SelfServiceProfileField) =>
    isOpen && modeOf(field) !== 'locked';
  const salaryEditable =
    canEditField('salary') &&
    options?.salary != null &&
    !options.salary.blockedReason;
  const anyJobEditable = SELF_SERVICE_JOB_FIELDS.some((f) =>
    f === 'salary' ? salaryEditable : canEditField(f),
  );
  const anyBankEditable = SELF_SERVICE_BANK_FIELDS.some((f) => canEditField(f));
  const anyEditable =
    TEXT_FIELDS.some(canEditField) || anyJobEditable || anyBankEditable;
  const notice = windowNotice(settings, today);
  const needsBankFields =
    bank.paymentMethod === 'bank' ||
    bank.paymentMethod === '' ||
    !bank.paymentMethod;
  const needsWalletField =
    bank.paymentMethod === 'bkash' ||
    bank.paymentMethod === 'nagad' ||
    bank.paymentMethod === 'rocket';

  function patchJob(key: keyof JobDraft, value: string) {
    setJob((j) => ({ ...j, [key]: value }));
    if (jobErrors[key]) setJobErrors((e) => ({ ...e, [key]: undefined }));
  }

  function patchBank(key: BankField, value: string) {
    setBank((b) => ({ ...b, [key]: value }));
    if (bankErrors[key]) setBankErrors((e) => ({ ...e, [key]: undefined }));
  }

  function buildBankPayload(): {
    payload: UpdateMyProfilePayload;
    errors: BankErrors;
  } {
    const original = toBankDraft(employee);
    const payload: UpdateMyProfilePayload = {};
    const errs: BankErrors = {};
    const changed = (k: BankField) => bank[k].trim() !== original[k].trim();

    if (canEditField('paymentMethod') && changed('paymentMethod')) {
      payload.paymentMethod = (bank.paymentMethod ||
        null) as UpdateMyProfilePayload['paymentMethod'];
    }
    for (const field of [
      'bankName',
      'bankBranch',
      'bankRoutingNumber',
      'bankAccount',
    ] as const) {
      if (!canEditField(field) || !changed(field)) continue;
      const v = bank[field].trim();
      const err = v ? selfServiceFieldError(field, v) : null;
      if (err) errs[field] = err;
      else payload[field] = v || null;
    }
    return { payload, errors: errs };
  }

  /** Changed, unlocked job fields → payload, or errors keyed by input. */
  function buildJobPayload(): {
    payload: UpdateMyProfilePayload;
    errors: JobErrors;
  } {
    const original = toJobDraft(employee, options);
    const payload: UpdateMyProfilePayload = {};
    const errs: JobErrors = {};
    const changed = (k: keyof JobDraft) => job[k].trim() !== original[k].trim();
    const text = [
      ['name', 'name'],
      ['employeeCode', 'employeeCode'],
      ['email', 'email'],
      ['department', 'department'],
      ['designation', 'designation'],
      ['joiningDate', 'joiningDate'],
      ['lastWorkingDate', 'lastWorkingDate'],
      ['devicePin', 'devicePin'],
    ] as const;
    for (const [key, field] of text) {
      if (!canEditField(field) || !changed(key)) continue;
      const v = job[key].trim();
      const err =
        (key === 'name' || key === 'devicePin') && !v
          ? `${SELF_SERVICE_FIELD_LABELS[field]} is required`
          : v
            ? selfServiceFieldError(field, v)
            : null;
      if (err) errs[key] = err;
      else if (key === 'name' || key === 'devicePin') payload[key] = v;
      else payload[key] = v || null;
    }
    if (canEditField('employmentType') && changed('employmentType')) {
      payload.employmentType = (job.employmentType ||
        null) as UpdateMyProfilePayload['employmentType'];
    }
    if (canEditField('manager') && changed('managerUserId')) {
      payload.managerUserId = job.managerUserId || null;
    }
    if (salaryEditable && changed('grossSalary')) {
      const n = Number(job.grossSalary);
      if (!Number.isInteger(n) || n <= 0)
        errs.grossSalary = 'Enter gross salary in whole taka';
      else payload.grossSalaryBdt = n;
    }
    return { payload, errors: errs };
  }

  function patch(field: TextField, value: string) {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) {
      setErrors((e) => ({
        ...e,
        [field]: fieldError(field, value) ?? undefined,
      }));
    }
  }

  function validateOnBlur(field: TextField) {
    const original = toDraft(employee)[field].trim();
    const value = draft[field];
    const err = value.trim() === original ? null : fieldError(field, value);
    setErrors((e) => ({ ...e, [field]: err ?? undefined }));
  }

  async function handleSave() {
    if (!employee) return;
    const original = toDraft(employee);
    const payload: UpdateMyProfilePayload = {};
    const nextErrors: FieldErrors = {};
    for (const field of TEXT_FIELDS) {
      if (!canEditField(field)) continue;
      const next = draft[field].trim();
      if (next === original[field].trim()) continue;
      const err = fieldError(field, next);
      if (err) {
        nextErrors[field] = err;
        continue;
      }
      if (field === 'gender') {
        payload.gender = (next || null) as EmployeeGender | null;
      } else {
        payload[field] = next || null;
      }
    }
    const jobResult = buildJobPayload();
    const bankResult = buildBankPayload();
    Object.assign(payload, jobResult.payload, bankResult.payload);
    setErrors(nextErrors);
    setJobErrors(jobResult.errors);
    setBankErrors(bankResult.errors);
    if (
      Object.keys(nextErrors).length ||
      Object.keys(jobResult.errors).length ||
      Object.keys(bankResult.errors).length
    ) {
      toast.error('Fix the highlighted fields and save again');
      return;
    }
    if (
      payload.grossSalaryBdt !== undefined &&
      !window.confirm(
        `Change your gross salary to ৳${money(payload.grossSalaryBdt)}? HR can see this change in your history.`,
      )
    ) {
      return;
    }
    if (!Object.keys(payload).length) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const res = await selfServiceApi.updateMyProfile(payload);
      if (res.applied.length) {
        toast.success(
          `Saved: ${res.applied.map((f) => SELF_SERVICE_FIELD_LABELS[f]).join(', ')}`,
        );
      }
      setEditing(false);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      await selfServiceApi.uploadMyPhoto(file);
      toast.success('Photo updated');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleCancel(id: string) {
    const ok = await confirm({
      title: 'Cancel this profile request?',
      description:
        'The pending change request will be withdrawn. You can submit again later.',
      confirmLabel: 'Cancel request',
      destructive: true,
    });
    if (!ok) return;
    setCancellingId(id);
    try {
      await selfServiceApi.cancelMyRequest(id);
      toast.success('Request cancelled');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Cancel failed');
    } finally {
      setCancellingId(null);
    }
  }

  if (!user) return null;

  const displayName = employee?.name || user.name;
  const photoUrl = employee?.imageUrl || user.avatarUrl || null;
  const subtitle =
    [employee?.designation, employee?.department].filter(Boolean).join(' · ') ||
    roleLabel;

  function renderFieldInput(field: TextField) {
    const value = draft[field];
    if (field === 'address') {
      return (
        <FormTextarea
          rows={2}
          maxLength={500}
          value={value}
          aria-invalid={Boolean(errors[field])}
          onChange={(e) => patch(field, e.target.value)}
          onBlur={() => validateOnBlur(field)}
        />
      );
    }
    if (field === 'gender') {
      return (
        <FormSelect
          value={value}
          onChange={(v) => patch(field, v)}
          options={GENDER_OPTIONS}
          placeholder="Select"
        />
      );
    }
    const isPhone = field === 'phone' || field === 'emergencyContactPhone';
    return (
      <Input
        type={field === 'dateOfBirth' ? 'date' : isPhone ? 'tel' : 'text'}
        inputMode={field === 'nid' ? 'numeric' : isPhone ? 'tel' : undefined}
        autoComplete={field === 'phone' ? 'tel' : undefined}
        placeholder={isPhone ? '01XXXXXXXXX' : undefined}
        maxLength={
          field === 'emergencyContactName'
            ? 120
            : field === 'nid'
              ? 25
              : isPhone
                ? 20
                : undefined
        }
        value={value}
        max={field === 'dateOfBirth' ? today : undefined}
        aria-invalid={Boolean(errors[field])}
        onChange={(e) => patch(field, e.target.value)}
        onBlur={() => validateOnBlur(field)}
      />
    );
  }

  function renderFieldValue(field: TextField) {
    const raw = employee?.[field] ?? null;
    if (field === 'gender' && raw)
      return GENDER_LABELS[raw as EmployeeGender] ?? raw;
    if (field === 'dateOfBirth') return raw ? formatDate(raw) : null;
    return raw;
  }

  function personalField(field: TextField) {
    const editable = canEditField(field);
    const label = SELF_SERVICE_FIELD_LABELS[field];
    if (editing && editable) {
      return (
        <FormField
          key={field}
          label={label}
          error={errors[field]}
          hint={FIELD_HINTS[field]}
        >
          {renderFieldInput(field)}
        </FormField>
      );
    }
    return (
      <div key={field} className="flex items-start gap-1.5">
        <InfoRow label={label} value={renderFieldValue(field)} />
        <LockedMark show={editing && !editable} />
      </div>
    );
  }

  /** Job field: input when HR opened it and we're editing, otherwise read-only. */
  function jobField(
    field: SelfServiceProfileField,
    label: string,
    value: React.ReactNode,
    input: () => React.ReactNode,
    errorKey: keyof JobDraft = field as keyof JobDraft,
    hint?: string,
  ) {
    const editable = canEditField(field);
    if (editing && editable) {
      return (
        <FormField
          key={field}
          label={label}
          error={jobErrors[errorKey]}
          hint={hint}
        >
          {input()}
        </FormField>
      );
    }
    return (
      <div key={field} className="flex items-start gap-1.5">
        <InfoRow label={label} value={value} />
        <LockedMark show={editing && !editable} />
      </div>
    );
  }

  function bankField(
    field: Extract<SelfServiceProfileField, BankField>,
    label: string,
    value: React.ReactNode,
    input: () => React.ReactNode,
    hint?: string,
  ) {
    const editable = canEditField(field);
    if (editing && editable) {
      return (
        <FormField
          key={field}
          label={label}
          error={bankErrors[field]}
          hint={hint}
        >
          {input()}
        </FormField>
      );
    }
    return (
      <div key={field} className="flex items-start gap-1.5">
        <InfoRow label={label} value={value} />
        <LockedMark show={editing && !editable} />
      </div>
    );
  }

  /** HR options plus the current value (so an old label still shows selected). */
  function optionList(list: string[] | undefined, current: string) {
    const labels = [...(list ?? [])];
    if (
      current &&
      !labels.some((l) => l.toLowerCase() === current.toLowerCase())
    ) {
      labels.unshift(current);
    }
    return [
      { value: '', label: 'Not set' },
      ...labels.map((l) => ({ value: l, label: l })),
    ];
  }

  const editActions = !employee ? null : editing ? (
    <div className="flex gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={saving}
        onClick={() => {
          setDraft(toDraft(employee));
          setErrors({});
          setJob(toJobDraft(employee, options));
          setJobErrors({});
          setBank(toBankDraft(employee));
          setBankErrors({});
          setEditing(false);
        }}
      >
        Cancel
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={saving}
        onClick={() => void handleSave()}
      >
        {saving ? 'Saving…' : 'Save changes'}
      </Button>
    </div>
  ) : anyEditable ? (
    <Button type="button" size="sm" onClick={() => setEditing(true)}>
      <Pencil className="size-3.5" />
      Edit profile
    </Button>
  ) : null;

  const contactLine: Array<{ icon: LucideIcon; text: string }> = [
    { icon: Mail, text: employee?.email || user.email },
    employee?.phone ? { icon: Phone, text: employee.phone } : null,
    employee?.address ? { icon: MapPin, text: employee.address } : null,
  ].filter((x): x is { icon: LucideIcon; text: string } => Boolean(x?.text));

  const metaChips: Array<{ icon: LucideIcon; text: string }> = [
    employee?.employeeCode
      ? { icon: Hash, text: `ID ${employee.employeeCode}` }
      : null,
    employee?.employmentType
      ? {
          icon: Briefcase,
          text:
            EMPLOYMENT_LABEL[employee.employmentType] ??
            employee.employmentType,
        }
      : null,
    employee?.joiningDate
      ? {
          icon: CalendarDays,
          text: `Joined ${formatDate(employee.joiningDate)}`,
        }
      : null,
  ].filter((x): x is { icon: LucideIcon; text: string } => Boolean(x));

  const statusMessage = !hasHrAccess
    ? 'Your role does not include an employee profile. Account details are shown above.'
    : loading
      ? 'Loading…'
      : !employee
        ? 'Your login is not linked to an employee profile yet. Ask HR to link it.'
        : null;

  return (
    <PageShell
      title="My profile"
      description="Your employee details. Some fields you can update yourself, others only HR can change."
      breadcrumbs={[{ label: 'My profile' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        {employee && notice ? (
          <div className="flex items-start gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            {notice}
          </div>
        ) : employee && isOpen && settings?.openUntil ? (
          <p className="text-xs text-muted-foreground">
            Profile editing is open until {formatDate(settings.openUntil)}.
          </p>
        ) : null}

        {pending ? (
          <Card className={cn(ORDER_CARD_CLASS, 'border-amber-500/40')}>
            <CardContent
              className={cn(
                ORDER_SECTION_BODY_CLASS,
                'flex flex-wrap items-start justify-between gap-3 py-3',
              )}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">Waiting for HR approval</p>
                  <ProfileRequestStatusBadge status="pending" />
                </div>
                <ProfileChangeList changes={pending.changes} />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={cancellingId === pending.id}
                onClick={() => void handleCancel(pending.id)}
              >
                Cancel request
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <article className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <header className="relative border-b bg-gradient-to-br from-primary/10 via-primary/[0.04] to-transparent px-5 py-6 sm:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="relative mx-auto shrink-0 sm:mx-0">
                <Avatar className="size-28 rounded-xl border-4 border-background shadow-md">
                  {photoUrl ? (
                    <AvatarImage
                      src={photoUrl}
                      alt={displayName}
                      className="object-cover"
                    />
                  ) : null}
                  <AvatarFallback className="rounded-xl bg-primary/10 text-2xl font-semibold text-primary">
                    {initials(displayName)}
                  </AvatarFallback>
                </Avatar>
                {employee && canEditField('photo') ? (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => void handlePhoto(e.target.files?.[0])}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="absolute -bottom-2 -right-2 size-8 rounded-full border shadow"
                      disabled={uploading}
                      title="Change photo"
                      onClick={() => fileRef.current?.click()}
                    >
                      <Camera className="size-4" />
                    </Button>
                  </>
                ) : null}
              </div>

              <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
                <div className="space-y-1">
                  <h1 className="text-2xl font-semibold tracking-tight">
                    {displayName}
                  </h1>
                  <p className="text-sm font-medium text-primary">{subtitle}</p>
                </div>
                <div className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground sm:justify-start">
                  {contactLine.map(({ icon: Icon, text }) => (
                    <span
                      key={text}
                      className="inline-flex min-w-0 items-center gap-1.5"
                    >
                      <Icon className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{text}</span>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Badge variant="secondary" className="font-normal">
                    {roleLabel}
                  </Badge>
                  {metaChips.map(({ icon: Icon, text }) => (
                    <Badge
                      key={text}
                      variant="outline"
                      className="gap-1 font-normal"
                    >
                      <Icon className="size-3" aria-hidden />
                      {text}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap justify-center gap-2 sm:flex-col sm:items-end">
                {editActions}
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href="/dashboard/settings/security">
                    <Shield className="size-3.5" />
                    Security & password
                  </Link>
                </Button>
              </div>
            </div>
          </header>

          {statusMessage ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground sm:px-8">
              {statusMessage}
            </p>
          ) : employee ? (
            <div className="grid lg:grid-cols-[300px_1fr]">
              <aside className="space-y-7 border-b bg-muted/20 px-5 py-6 sm:px-8 lg:border-b-0 lg:border-r lg:px-6">
                {PERSONAL_GROUPS.map((group) => (
                  <CvSection
                    key={group.title}
                    title={group.title}
                    icon={group.icon}
                  >
                    <div className="space-y-3.5">
                      {group.fields.map(personalField)}
                    </div>
                  </CvSection>
                ))}
              </aside>

              <div className="space-y-7 px-5 py-6 sm:px-8">
                <CvSection
                  title="Employment"
                  icon={Briefcase}
                  action={
                    anyJobEditable ? null : (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-normal"
                      >
                        <Lock className="mr-1 size-3" />
                        HR only
                      </Badge>
                    )
                  }
                >
                  <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                    {editing
                      ? jobField('name', 'Name', employee.name, () => (
                          <Input
                            maxLength={120}
                            value={job.name}
                            onChange={(e) => patchJob('name', e.target.value)}
                          />
                        ))
                      : null}
                    {editing
                      ? jobField('email', 'Work email', employee.email, () => (
                          <Input
                            type="email"
                            maxLength={160}
                            value={job.email}
                            onChange={(e) => patchJob('email', e.target.value)}
                          />
                        ))
                      : null}
                    {jobField(
                      'designation',
                      'Designation',
                      employee.designation,
                      () => (
                        <FormSelect
                          value={job.designation}
                          onChange={(v) => patchJob('designation', v)}
                          options={optionList(
                            options?.designations,
                            job.designation,
                          )}
                          placeholder="Select designation"
                        />
                      ),
                    )}
                    {jobField(
                      'department',
                      'Department',
                      employee.department,
                      () => (
                        <FormSelect
                          value={job.department}
                          onChange={(v) => patchJob('department', v)}
                          options={optionList(
                            options?.departments,
                            job.department,
                          )}
                          placeholder="Select department"
                        />
                      ),
                    )}
                    {jobField(
                      'manager',
                      'Line manager',
                      employee.managerName,
                      () => (
                        <FormSelect
                          value={job.managerUserId}
                          onChange={(v) => patchJob('managerUserId', v)}
                          options={[
                            { value: '', label: 'No line manager' },
                            ...(options?.managers ?? []).map((m) => ({
                              value: m.id,
                              label: m.name,
                            })),
                          ]}
                          placeholder="Select manager"
                        />
                      ),
                    )}
                    {jobField(
                      'employmentType',
                      'Employment type',
                      employee.employmentType
                        ? EMPLOYMENT_LABEL[employee.employmentType]
                        : null,
                      () => (
                        <FormSelect
                          value={job.employmentType}
                          onChange={(v) => patchJob('employmentType', v)}
                          options={[
                            { value: '', label: 'Not set' },
                            ...Object.entries(EMPLOYMENT_LABEL).map(
                              ([value, label]) => ({
                                value,
                                label,
                              }),
                            ),
                          ]}
                          placeholder="Select type"
                        />
                      ),
                    )}
                    {jobField(
                      'employeeCode',
                      'Employee ID',
                      employee.employeeCode,
                      () => (
                        <Input
                          maxLength={60}
                          value={job.employeeCode}
                          onChange={(e) =>
                            patchJob('employeeCode', e.target.value)
                          }
                        />
                      ),
                    )}
                    {jobField(
                      'devicePin',
                      'Device PIN',
                      employee.devicePin,
                      () => (
                        <Input
                          maxLength={40}
                          value={job.devicePin}
                          onChange={(e) =>
                            patchJob('devicePin', e.target.value)
                          }
                        />
                      ),
                    )}
                    {jobField(
                      'joiningDate',
                      'Joining date',
                      employee.joiningDate
                        ? formatDate(employee.joiningDate)
                        : null,
                      () => (
                        <Input
                          type="date"
                          value={job.joiningDate}
                          onChange={(e) =>
                            patchJob('joiningDate', e.target.value)
                          }
                        />
                      ),
                    )}
                    {jobField(
                      'lastWorkingDate',
                      'Last working date',
                      employee.lastWorkingDate
                        ? formatDate(employee.lastWorkingDate)
                        : null,
                      () => (
                        <Input
                          type="date"
                          value={job.lastWorkingDate}
                          min={job.joiningDate || undefined}
                          onChange={(e) =>
                            patchJob('lastWorkingDate', e.target.value)
                          }
                        />
                      ),
                    )}
                    {options?.salary ? (
                      <div className="min-w-0 space-y-1">
                        {editing && salaryEditable ? (
                          <FormField
                            label="Gross salary (৳)"
                            error={jobErrors.grossSalary}
                            hint="Basic and allowances follow the company salary structure"
                          >
                            <Input
                              type="number"
                              min={1}
                              step={1}
                              value={job.grossSalary}
                              onChange={(e) =>
                                patchJob('grossSalary', e.target.value)
                              }
                            />
                          </FormField>
                        ) : (
                          <div className="flex items-start gap-1.5">
                            <InfoRow
                              label="Gross salary"
                              value={
                                options.salary.grossBdt != null
                                  ? `৳${money(options.salary.grossBdt)}`
                                  : null
                              }
                            />
                            <LockedMark show={editing && !salaryEditable} />
                          </div>
                        )}
                        {editing && options.salary.blockedReason ? (
                          <p className="text-[11px] text-muted-foreground">
                            {options.salary.blockedReason}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </CvSection>
              </div>
            </div>
          ) : null}
        </article>

        {employee ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader
                className={cn(
                  ORDER_SECTION_HEADER_CLASS,
                  'flex-row flex-wrap items-center justify-between gap-2',
                )}
              >
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Building2 className="size-4 text-primary" aria-hidden />
                    Bank / payment details
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Full details stay on your profile. Salary sheet uses only
                    the account / wallet number.
                  </p>
                </div>
                {!anyBankEditable ? (
                  <Badge variant="outline" className="text-[10px] font-normal">
                    <Lock className="mr-1 size-3" />
                    HR only
                  </Badge>
                ) : null}
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  {bankField(
                    'paymentMethod',
                    'Payment method',
                    bank.paymentMethod
                      ? SALARY_PAYMENT_METHOD_LABEL[
                          bank.paymentMethod as SalaryPaymentMethod
                        ] ?? bank.paymentMethod
                      : null,
                    () => (
                      <FormSelect
                        value={bank.paymentMethod}
                        onChange={(v) => patchBank('paymentMethod', v)}
                        options={PAYMENT_OPTIONS}
                        placeholder="Select method"
                      />
                    ),
                  )}
                  {needsBankFields || bank.paymentMethod === 'bank'
                    ? bankField(
                        'bankName',
                        'Bank name',
                        employee.bankName,
                        () => (
                          <Input
                            maxLength={80}
                            value={bank.bankName}
                            onChange={(e) =>
                              patchBank('bankName', e.target.value)
                            }
                            placeholder="e.g. Dutch-Bangla Bank"
                          />
                        ),
                      )
                    : null}
                  {bank.paymentMethod === 'bank' || needsBankFields
                    ? bankField(
                        'bankBranch',
                        'Branch',
                        employee.bankBranch,
                        () => (
                          <Input
                            maxLength={80}
                            value={bank.bankBranch}
                            onChange={(e) =>
                              patchBank('bankBranch', e.target.value)
                            }
                            placeholder="Branch name"
                          />
                        ),
                      )
                    : null}
                  {bank.paymentMethod === 'bank'
                    ? bankField(
                        'bankRoutingNumber',
                        'Routing number',
                        employee.bankRoutingNumber,
                        () => (
                          <Input
                            inputMode="numeric"
                            maxLength={9}
                            value={bank.bankRoutingNumber}
                            onChange={(e) =>
                              patchBank('bankRoutingNumber', e.target.value)
                            }
                            placeholder="9 digits"
                          />
                        ),
                        'BEFTN 9-digit routing number',
                      )
                    : null}
                  {bank.paymentMethod !== 'cash'
                    ? bankField(
                        'bankAccount',
                        needsWalletField
                          ? 'Wallet number'
                          : 'Account number',
                        employee.bankAccount,
                        () => (
                          <Input
                            maxLength={40}
                            value={bank.bankAccount}
                            onChange={(e) =>
                              patchBank('bankAccount', e.target.value)
                            }
                            placeholder={
                              needsWalletField
                                ? '01XXXXXXXXX'
                                : 'Account number'
                            }
                          />
                        ),
                        'This number appears on the salary sheet',
                      )
                    : null}
                </div>
              </CardContent>
            </Card>

            <MyRosterCard
              canEditShift={canEditField('rosterShift')}
              canEditOffDays={canEditField('offDays')}
              canEditBoard={canEditField('rosterBoard')}
              onSaved={() => void refresh()}
            />

            <Card className={cn(ORDER_CARD_CLASS, 'xl:col-span-2')}>
              <CardHeader
                className={cn(
                  ORDER_SECTION_HEADER_CLASS,
                  'flex-row items-center justify-between gap-2',
                )}
              >
                <CardTitle className="flex items-center gap-2 text-sm">
                  <History className="size-4 text-primary" aria-hidden />
                  Change history
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void refresh()}
                >
                  <RefreshCw className="size-3.5" />
                  Refresh
                </Button>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                {historyLoading ? (
                  <p className="text-sm text-muted-foreground">
                    Loading history…
                  </p>
                ) : !requests.length ? (
                  <p className="text-sm text-muted-foreground">
                    No changes yet.
                  </p>
                ) : (
                  <ol className="relative space-y-4 border-l pl-5">
                    {requests.map((req) => (
                      <li key={req.id} className="relative space-y-1.5">
                        <span
                          className="absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-background bg-primary"
                          aria-hidden
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <ProfileRequestStatusBadge status={req.status} />
                          <span className="text-[11px] text-muted-foreground">
                            {formatRequestTime(req.createdAt)}
                          </span>
                          {req.status === 'hr_updated' &&
                          req.requestedByName ? (
                            <span className="text-[11px] text-muted-foreground">
                              by {req.requestedByName}
                            </span>
                          ) : (req.status === 'approved' ||
                              req.status === 'rejected') &&
                            req.reviewedByName ? (
                            <span className="text-[11px] text-muted-foreground">
                              by {req.reviewedByName}
                            </span>
                          ) : null}
                        </div>
                        <ProfileChangeList changes={req.changes} />
                        {req.reviewNote ? (
                          <p className="text-[11px] text-muted-foreground">
                            HR: {req.reviewNote}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
                {historyTotal > 0 && !historyLoading ? (
                  <CrmDataTablePagination
                    page={historyPage}
                    pageSize={historyPageSize}
                    total={historyTotal}
                    pageSizeOptions={[5, 10, 25]}
                    onPageChange={setHistoryPage}
                    onPageSizeChange={(size) => {
                      setHistoryPageSize(size);
                      setHistoryPage(1);
                    }}
                    className="mt-4 rounded-md border border-border/70 px-2"
                  />
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
      {confirmDialog}
    </PageShell>
  );
}
