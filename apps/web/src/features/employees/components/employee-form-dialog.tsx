'use client';

import * as React from 'react';
import type {
  AttendanceEmployee,
  CreateAttendanceEmployeePayload,
  CustomRole,
  EmployeeGender,
  EmploymentType,
  HrOrgOption,
  SalaryPaymentMethod,
  TenantUser,
  UpdateAttendanceEmployeePayload,
} from '@laam/types';
import {
  SALARY_PAYMENT_METHOD_LABEL,
  salaryPaymentMethodSchema,
} from '@laam/types';
import { Camera, IdCard, Plus, UserRound } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { cn } from '@/lib/utils';

type LoginMode = 'none' | 'link' | 'invite';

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

const PAYMENT_METHOD_OPTIONS: Array<{ value: SalaryPaymentMethod | ''; label: string }> = [
  { value: '', label: 'Not set' },
  ...salaryPaymentMethodSchema.options.map((value) => ({
    value,
    label: SALARY_PAYMENT_METHOD_LABEL[value],
  })),
];

const WALLET_NUMBER = /^01[3-9]\d{8}\d?$/;

/** Salary-account problems the server would reject or the payment file would flag. */
function salaryAccountError(draft: Draft): string | null {
  const account = draft.bankAccount.trim();
  if (draft.paymentMethod === 'bank') {
    if (
      draft.bankRoutingNumber.trim() &&
      !/^\d{9}$/.test(draft.bankRoutingNumber.trim())
    ) {
      return 'Routing number must be exactly 9 digits.';
    }
    if (account && !/^[0-9A-Za-z\- ]+$/.test(account)) {
      return 'Account number can only have digits, letters, spaces and dashes.';
    }
  }
  if (
    (draft.paymentMethod === 'bkash' ||
      draft.paymentMethod === 'nagad' ||
      draft.paymentMethod === 'rocket') &&
    account
  ) {
    const digits = account.replace(/[\s-]/g, '');
    const ok =
      draft.paymentMethod === 'rocket'
        ? WALLET_NUMBER.test(digits)
        : WALLET_NUMBER.test(digits) && digits.length === 11;
    if (!ok) {
      return `${SALARY_PAYMENT_METHOD_LABEL[draft.paymentMethod]} number should look like 01XXXXXXXXX${
        draft.paymentMethod === 'rocket' ? ' (11–12 digits)' : ''
      }.`;
    }
  }
  return null;
}

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
  trainee: 'Trainee',
};

type Draft = {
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
  paymentMethod: SalaryPaymentMethod | '';
  bankName: string;
  bankBranch: string;
  bankRoutingNumber: string;
  bankAccount: string;
  userId: string;
  managerUserId: string;
  isActive: boolean;
};

function emptyDraft(): Draft {
  return {
    devicePin: '',
    name: '',
    employeeCode: '',
    phone: '',
    email: '',
    department: '',
    designation: '',
    joiningDate: '',
    lastWorkingDate: '',
    employmentType: 'full_time',
    dateOfBirth: '',
    gender: '',
    nid: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    paymentMethod: '',
    bankName: '',
    bankBranch: '',
    bankRoutingNumber: '',
    bankAccount: '',
    userId: '',
    managerUserId: '',
    isActive: true,
  };
}

function toDraft(employee?: AttendanceEmployee | null): Draft {
  if (!employee) return emptyDraft();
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
    paymentMethod: employee.paymentMethod ?? '',
    bankName: employee.bankName ?? '',
    bankBranch: employee.bankBranch ?? '',
    bankRoutingNumber: employee.bankRoutingNumber ?? '',
    bankAccount: employee.bankAccount ?? '',
    userId: employee.userId ?? '',
    managerUserId: employee.managerUserId ?? '',
    isActive: employee.isActive,
  };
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

function SectionHeading({
  children,
  id,
}: {
  children: React.ReactNode;
  id: string;
}) {
  return (
    <h3
      id={id}
      className="col-span-full mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
    >
      <span className="h-px flex-1 bg-border" aria-hidden />
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" aria-hidden />
    </h3>
  );
}

type EmployeeFormDialogProps = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initial?: AttendanceEmployee | null;
  users: TenantUser[];
  departments?: HrOrgOption[];
  designations?: HrOrgOption[];
  onOptionsChanged?: () => void;
};

export function EmployeeFormDialog({
  open,
  onClose,
  onSaved,
  initial,
  users,
  departments = [],
  designations = [],
  onOptionsChanged,
}: EmployeeFormDialogProps) {
  const editing = Boolean(initial);
  const { can } = usePermissions();
  const canEditAccount =
    !initial?.bankAccountMasked &&
    (can('payroll.view') || can('payroll.manage') || can('attendance.manage'));
  const [draft, setDraft] = React.useState<Draft>(() => toDraft(initial));
  const [saving, setSaving] = React.useState(false);
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [optionKind, setOptionKind] = React.useState<
    'department' | 'designation' | null
  >(null);
  const [optionLabel, setOptionLabel] = React.useState('');
  const [optionSaving, setOptionSaving] = React.useState(false);
  const [loginMode, setLoginMode] = React.useState<LoginMode>('none');
  const [inviteRoleId, setInviteRoleId] = React.useState('');
  const [roles, setRoles] = React.useState<CustomRole[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(initial));
    setPhotoFile(null);
    setPhotoPreview(initial?.imageUrl ?? null);
    setFormError(null);
    setLoginMode(initial?.userId ? 'link' : 'none');
    setInviteRoleId('');
    void rbacApi
      .listRoles('')
      .then((list) => {
        const custom = list.filter((r) => !r.isSystem);
        setRoles(custom);
        setInviteRoleId((prev) => prev || custom[0]?.id || '');
      })
      .catch(() => setRoles([]));
  }, [open, initial]);

  React.useEffect(() => {
    return () => {
      if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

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

  function patch<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => {
      const next = { ...d, [key]: value };
      if (
        key === 'userId' &&
        typeof value === 'string' &&
        value &&
        !d.email.trim()
      ) {
        const linked = users.find((u) => u.id === value);
        if (linked?.email) next.email = linked.email;
      }
      return next;
    });
    if (formError) setFormError(null);
  }

  async function handleCreateOption() {
    if (!optionKind || !optionLabel.trim()) {
      toast.error('Enter a name');
      return;
    }
    setOptionSaving(true);
    try {
      const created = await attendanceApi.createHrOption({
        kind: optionKind,
        label: optionLabel.trim(),
      });
      if (optionKind === 'department') {
        patch('department', created.label);
      } else {
        patch('designation', created.label);
      }
      toast.success(
        optionKind === 'department' ? 'Department added' : 'Designation added',
      );
      setOptionKind(null);
      setOptionLabel('');
      onOptionsChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add option');
    } finally {
      setOptionSaving(false);
    }
  }

  const departmentOptions = React.useMemo(() => {
    const labels = new Set(departments.map((d) => d.label));
    if (draft.department.trim() && !labels.has(draft.department.trim())) {
      labels.add(draft.department.trim());
    }
    return [
      { value: '', label: 'Not set' },
      ...Array.from(labels)
        .sort((a, b) => a.localeCompare(b))
        .map((label) => ({ value: label, label })),
    ];
  }, [departments, draft.department]);

  const designationOptions = React.useMemo(() => {
    const labels = new Set(designations.map((d) => d.label));
    if (draft.designation.trim() && !labels.has(draft.designation.trim())) {
      labels.add(draft.designation.trim());
    }
    return [
      { value: '', label: 'Not set' },
      ...Array.from(labels)
        .sort((a, b) => a.localeCompare(b))
        .map((label) => ({ value: label, label })),
    ];
  }, [designations, draft.designation]);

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

  async function handleSave() {
    if (!editing && !draft.devicePin.trim()) {
      // Auto-allocate on server when blank
    } else if (editing && !draft.devicePin.trim()) {
      setFormError('Device PIN is required.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (loginMode === 'none' && !draft.userId && !draft.name.trim()) {
      setFormError('Enter a full name, or set up CRM login.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (loginMode === 'invite') {
      if (
        !draft.email.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)
      ) {
        setFormError('A valid email is required to invite CRM login.');
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      if (!inviteRoleId) {
        setFormError('Select a role for the CRM invite.');
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
    }
    if (loginMode === 'link' && !draft.userId) {
      setFormError(
        'Select a CRM user to link, or choose another login option.',
      );
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (
      draft.joiningDate &&
      draft.lastWorkingDate &&
      draft.lastWorkingDate < draft.joiningDate
    ) {
      setFormError('Last working date cannot be before the joining date.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const accountError = canEditAccount ? salaryAccountError(draft) : null;
    if (accountError) {
      setFormError(accountError);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const isBank = draft.paymentMethod === 'bank';
    const salaryAccount = canEditAccount
      ? {
          paymentMethod: draft.paymentMethod || null,
          bankName: (isBank && draft.bankName.trim()) || null,
          bankBranch: (isBank && draft.bankBranch.trim()) || null,
          bankRoutingNumber: (isBank && draft.bankRoutingNumber.trim()) || null,
          bankAccount:
            (draft.paymentMethod &&
              draft.paymentMethod !== 'cash' &&
              draft.bankAccount.trim()) ||
            null,
        }
      : {};

    const base = {
      name: draft.name.trim() || null,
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
      ...salaryAccount,
      managerUserId: draft.managerUserId || null,
      isActive: draft.isActive,
    };

    setSaving(true);
    setFormError(null);
    try {
      let employeeId = initial?.id;
      const invitePayload =
        loginMode === 'invite'
          ? {
              email: draft.email.trim(),
              customRoleId: inviteRoleId,
            }
          : null;

      if (editing && initial) {
        const payload: UpdateAttendanceEmployeePayload = {
          devicePin: draft.devicePin.trim(),
          ...base,
          ...(loginMode === 'invite'
            ? { inviteCrmLogin: invitePayload }
            : { userId: draft.userId || null }),
        };
        await attendanceApi.updateEmployee(initial.id, payload);
      } else {
        const payload: CreateAttendanceEmployeePayload = {
          devicePin: draft.devicePin.trim() || null,
          ...base,
          userId: loginMode === 'link' ? draft.userId || null : null,
          inviteCrmLogin: invitePayload,
        };
        const created = await attendanceApi.createEmployee(payload);
        employeeId = created.id;
      }

      if (photoFile && employeeId) {
        await attendanceApi.uploadEmployeePhoto(employeeId, photoFile);
      }

      toast.success(
        loginMode === 'invite'
          ? editing
            ? 'CRM invite sent'
            : 'Employee added and CRM invite sent'
          : editing
            ? 'Employee updated'
            : 'Employee added',
      );
      onSaved();
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Save failed';
      setFormError(message);
      toast.error(message);
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setSaving(false);
    }
  }

  const displayName = draft.name.trim() || 'Full name';
  const displayRole = draft.designation.trim() || 'Designation';
  const tenure = draft.joiningDate
    ? formatJobDuration(draft.joiningDate)
    : null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => !next && !saving && onClose()}
      >
        <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
          <DialogHeader className="shrink-0 border-b px-5 py-4 sm:px-6">
            <DialogTitle className="flex items-center gap-2 text-base">
              <IdCard className="size-4 text-muted-foreground" aria-hidden />
              {editing ? 'Edit employee profile' : 'Add employee profile'}
            </DialogTitle>
            <DialogDescription>
              CV-style staff record used across attendance, leave, roster, and
              payroll.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid lg:grid-cols-[220px_minmax(0,1fr)]">
              {/* CV identity rail */}
              <aside className="border-b bg-muted/25 px-5 py-5 lg:border-b-0 lg:border-r lg:px-5">
                <div className="flex flex-col items-center text-center lg:sticky lg:top-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      'group relative overflow-hidden rounded-lg border bg-background',
                      'size-[132px] shadow-sm transition-colors hover:border-primary/40',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    )}
                    aria-label="Upload passport-size photo"
                  >
                    <Avatar className="size-full rounded-lg">
                      {photoPreview ? (
                        <AvatarImage
                          src={photoPreview}
                          alt=""
                          className="rounded-lg object-cover"
                        />
                      ) : null}
                      <AvatarFallback className="rounded-lg bg-muted text-muted-foreground">
                        {draft.name.trim() ? (
                          <span className="text-3xl font-semibold tracking-tight">
                            {initials(draft.name)}
                          </span>
                        ) : (
                          <UserRound
                            className="size-12 opacity-40"
                            aria-hidden
                          />
                        )}
                      </AvatarFallback>
                    </Avatar>
                    <span className="absolute inset-x-0 bottom-0 flex min-h-9 items-center justify-center gap-1.5 bg-foreground/70 text-xs font-medium text-background opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
                      <Camera className="size-3.5" aria-hidden />
                      {photoPreview ? 'Change' : 'Add photo'}
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => onPickPhoto(e.target.files?.[0])}
                  />
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Passport photo · PNG/JPG · max 2MB
                  </p>

                  <div className="mt-4 w-full space-y-1.5">
                    <p className="truncate text-lg font-semibold leading-tight tracking-tight">
                      {displayName}
                    </p>
                    <p className="truncate text-sm font-medium text-primary">
                      {displayRole}
                    </p>
                    {draft.department.trim() ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {draft.department.trim()}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      <Badge
                        variant="secondary"
                        className={cn(
                          'capitalize',
                          draft.isActive
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                            : 'text-muted-foreground',
                        )}
                      >
                        {draft.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                      {draft.employmentType ? (
                        <Badge variant="outline" className="font-normal">
                          {EMPLOYMENT_LABEL[draft.employmentType] ??
                            draft.employmentType}
                        </Badge>
                      ) : null}
                    </div>
                    {draft.employeeCode.trim() || tenure ? (
                      <p className="pt-1 text-[11px] tabular-nums text-muted-foreground">
                        {[
                          draft.employeeCode.trim()
                            ? `ID ${draft.employeeCode.trim()}`
                            : null,
                          tenure ? `Tenure ${tenure}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    ) : null}
                  </div>
                </div>
              </aside>

              {/* Form body */}
              <div className="space-y-5 px-5 py-5 sm:px-6">
                {formError ? (
                  <div
                    ref={errorRef}
                    role="alert"
                    tabIndex={-1}
                    className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive outline-none"
                  >
                    <p className="font-medium">Couldn’t save yet</p>
                    <p className="mt-0.5 text-destructive/90">{formError}</p>
                  </div>
                ) : null}

                <section
                  aria-labelledby="emp-identity"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-identity">Identity</SectionHeading>
                  <FormField
                    label="Full name"
                    required={!draft.userId}
                    className="sm:col-span-2"
                  >
                    <Input
                      value={draft.name}
                      onChange={(e) => patch('name', e.target.value)}
                      placeholder="As on NID / offer letter"
                      autoComplete="name"
                    />
                  </FormField>
                  <FormField
                    label="Designation / job title"
                    labelAction={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-xs"
                        onClick={() => {
                          setOptionLabel('');
                          setOptionKind('designation');
                        }}
                      >
                        <Plus className="size-3" />
                        Add
                      </Button>
                    }
                  >
                    <FormSelect
                      value={draft.designation}
                      onChange={(v) => patch('designation', v)}
                      options={designationOptions}
                      placeholder="Select designation"
                    />
                  </FormField>
                  <FormField label="Employee ID">
                    <Input
                      value={draft.employeeCode}
                      onChange={(e) => patch('employeeCode', e.target.value)}
                      placeholder="EMP-001"
                    />
                  </FormField>
                  <FormField
                    label="Department"
                    labelAction={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-xs"
                        onClick={() => {
                          setOptionLabel('');
                          setOptionKind('department');
                        }}
                      >
                        <Plus className="size-3" />
                        Add
                      </Button>
                    }
                  >
                    <FormSelect
                      value={draft.department}
                      onChange={(v) => patch('department', v)}
                      options={departmentOptions}
                      placeholder="Select department"
                    />
                  </FormField>
                  <FormField label="Status">
                    <FormSelect
                      value={draft.isActive ? 'active' : 'inactive'}
                      onChange={(v) => patch('isActive', v === 'active')}
                      options={[
                        { value: 'active', label: 'Active' },
                        { value: 'inactive', label: 'Inactive' },
                      ]}
                      placeholder="Status"
                    />
                  </FormField>
                </section>

                <section
                  aria-labelledby="emp-personal"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-personal">Personal</SectionHeading>
                  <FormField label="Phone">
                    <Input
                      value={draft.phone}
                      onChange={(e) => patch('phone', e.target.value)}
                      placeholder="01XXXXXXXXX"
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </FormField>
                  <FormField label="Email">
                    <Input
                      type="email"
                      value={draft.email}
                      onChange={(e) => patch('email', e.target.value)}
                      placeholder="name@company.com"
                      autoComplete="email"
                    />
                  </FormField>
                  <FormField label="Date of birth">
                    <Input
                      type="date"
                      value={draft.dateOfBirth}
                      onChange={(e) => patch('dateOfBirth', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Gender">
                    <FormSelect
                      value={draft.gender}
                      onChange={(v) =>
                        patch('gender', v as EmployeeGender | '')
                      }
                      options={GENDER_OPTIONS}
                      placeholder="Select"
                    />
                  </FormField>
                  <FormField label="NID / national ID">
                    <Input
                      value={draft.nid}
                      onChange={(e) => patch('nid', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Address" className="sm:col-span-2">
                    <FormTextarea
                      value={draft.address}
                      onChange={(e) => patch('address', e.target.value)}
                      rows={2}
                    />
                  </FormField>
                </section>

                <section
                  aria-labelledby="emp-job"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-job">Employment</SectionHeading>
                  <FormField label="Employment type">
                    <FormSelect
                      value={draft.employmentType}
                      onChange={(v) =>
                        patch('employmentType', v as EmploymentType | '')
                      }
                      options={EMPLOYMENT_OPTIONS}
                      placeholder="Select"
                    />
                  </FormField>
                  <FormField
                    label="Joining date"
                    hint={tenure ? `Tenure: ${tenure}` : undefined}
                  >
                    <Input
                      type="date"
                      value={draft.joiningDate}
                      onChange={(e) => patch('joiningDate', e.target.value)}
                    />
                  </FormField>
                  {editing ? (
                    <FormField
                      label="Last working date"
                      hint="Salary stops after this day. CRM login auto-suspends the next day."
                    >
                      <Input
                        type="date"
                        value={draft.lastWorkingDate}
                        min={draft.joiningDate || undefined}
                        onChange={(e) =>
                          patch('lastWorkingDate', e.target.value)
                        }
                      />
                    </FormField>
                  ) : null}
                  <FormField
                    label="Device PIN"
                    hint={
                      editing
                        ? 'Biometric / punch device PIN'
                        : 'Leave blank to auto-assign the next free PIN'
                    }
                  >
                    <Input
                      value={draft.devicePin}
                      onChange={(e) => patch('devicePin', e.target.value)}
                      placeholder={editing ? 'Device PIN' : 'Auto'}
                      inputMode="numeric"
                    />
                  </FormField>
                  <FormField label="Line manager">
                    <FormSelect
                      value={draft.managerUserId}
                      onChange={(v) => patch('managerUserId', v)}
                      options={managerOptions}
                      placeholder="Select manager"
                    />
                  </FormField>
                </section>

                <section
                  aria-labelledby="emp-emergency"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-emergency">
                    Emergency contact
                  </SectionHeading>
                  <FormField label="Contact name">
                    <Input
                      value={draft.emergencyContactName}
                      onChange={(e) =>
                        patch('emergencyContactName', e.target.value)
                      }
                    />
                  </FormField>
                  <FormField label="Contact phone">
                    <Input
                      value={draft.emergencyContactPhone}
                      onChange={(e) =>
                        patch('emergencyContactPhone', e.target.value)
                      }
                      inputMode="tel"
                    />
                  </FormField>
                </section>

                <section
                  aria-labelledby="emp-salary-account"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-salary-account">
                    Salary payment
                  </SectionHeading>
                  {!canEditAccount ? (
                    <p className="col-span-full rounded-md border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      {draft.paymentMethod
                        ? `${SALARY_PAYMENT_METHOD_LABEL[draft.paymentMethod]}${
                            draft.bankAccount ? ` · ${draft.bankAccount}` : ''
                          }. `
                        : 'Not set. '}
                      Only payroll staff can see the full number or change it.
                    </p>
                  ) : (
                    <>
                      <FormField
                        label="Paid by"
                        hint="Used for the bank / mobile wallet payment file"
                      >
                        <FormSelect
                          value={draft.paymentMethod}
                          onChange={(v) =>
                            patch('paymentMethod', v as SalaryPaymentMethod | '')
                          }
                          options={PAYMENT_METHOD_OPTIONS}
                        />
                      </FormField>
                      {draft.paymentMethod === 'bank' ? (
                        <>
                          <FormField label="Bank name">
                            <Input
                              value={draft.bankName}
                              maxLength={80}
                              placeholder="e.g. Dutch-Bangla Bank"
                              onChange={(e) => patch('bankName', e.target.value)}
                            />
                          </FormField>
                          <FormField label="Branch">
                            <Input
                              value={draft.bankBranch}
                              maxLength={80}
                              placeholder="e.g. Gulshan"
                              onChange={(e) => patch('bankBranch', e.target.value)}
                            />
                          </FormField>
                          <FormField
                            label="Routing number"
                            hint="9 digits, needed for BEFTN transfer"
                          >
                            <Input
                              value={draft.bankRoutingNumber}
                              maxLength={9}
                              inputMode="numeric"
                              placeholder="090261234"
                              onChange={(e) =>
                                patch(
                                  'bankRoutingNumber',
                                  e.target.value.replace(/\D/g, ''),
                                )
                              }
                            />
                          </FormField>
                          <FormField label="Account number" className="sm:col-span-2">
                            <Input
                              value={draft.bankAccount}
                              maxLength={40}
                              placeholder="e.g. 123-456-7890"
                              autoComplete="off"
                              onChange={(e) => patch('bankAccount', e.target.value)}
                            />
                          </FormField>
                        </>
                      ) : draft.paymentMethod && draft.paymentMethod !== 'cash' ? (
                        <FormField
                          label={`${SALARY_PAYMENT_METHOD_LABEL[draft.paymentMethod]} number`}
                          hint="Personal account that receives the salary"
                        >
                          <Input
                            value={draft.bankAccount}
                            maxLength={14}
                            inputMode="tel"
                            placeholder="01XXXXXXXXX"
                            autoComplete="off"
                            onChange={(e) => patch('bankAccount', e.target.value)}
                          />
                        </FormField>
                      ) : null}
                    </>
                  )}
                </section>

                <section
                  aria-labelledby="emp-system"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <SectionHeading id="emp-system">
                    CRM login & shift
                  </SectionHeading>
                  {!editing || !draft.userId ? (
                    <FormField
                      label="CRM access"
                      hint={
                        editing
                          ? 'Grant login to this person without creating a duplicate profile'
                          : 'Add people here once — then invite or link CRM login'
                      }
                      className="sm:col-span-2"
                    >
                      <FormSelect
                        value={loginMode}
                        onChange={(v) => {
                          const mode = v as LoginMode;
                          setLoginMode(mode);
                          if (mode !== 'link') patch('userId', '');
                        }}
                        options={
                          editing
                            ? [
                                { value: 'none', label: 'Keep without login' },
                                {
                                  value: 'link',
                                  label: 'Link existing CRM user',
                                },
                                {
                                  value: 'invite',
                                  label: 'Invite new CRM login',
                                },
                              ]
                            : [
                                { value: 'none', label: 'No login (HR only)' },
                                {
                                  value: 'link',
                                  label: 'Link existing CRM user',
                                },
                                {
                                  value: 'invite',
                                  label: 'Invite new CRM login',
                                },
                              ]
                        }
                        placeholder="CRM access"
                      />
                    </FormField>
                  ) : null}
                  {draft.userId && editing && loginMode !== 'invite' ? (
                    <FormField
                      label="CRM login"
                      hint="Linked user sees this photo in top bar & sidebar"
                      className="sm:col-span-2"
                    >
                      <FormSelect
                        value={draft.userId}
                        onChange={(v) => {
                          patch('userId', v);
                          if (v) setLoginMode('link');
                        }}
                        options={userOptions}
                        placeholder="Link user"
                      />
                    </FormField>
                  ) : null}
                  {!editing && loginMode === 'link' ? (
                    <FormField
                      label="CRM login"
                      hint="Linked user sees this photo in top bar & sidebar"
                      className="sm:col-span-2"
                    >
                      <FormSelect
                        value={draft.userId}
                        onChange={(v) => {
                          patch('userId', v);
                          if (v) setLoginMode('link');
                        }}
                        options={userOptions}
                        placeholder="Link user"
                      />
                    </FormField>
                  ) : null}
                  {loginMode === 'invite' ? (
                    <>
                      <FormField
                        label="Invite email"
                        required
                        hint="Invite is emailed; login links to this employee"
                        className="sm:col-span-2"
                      >
                        <Input
                          type="email"
                          value={draft.email}
                          onChange={(e) => patch('email', e.target.value)}
                          placeholder="name@company.com"
                          autoComplete="email"
                        />
                      </FormField>
                      <FormField
                        label="CRM role"
                        required
                        className="sm:col-span-2"
                      >
                        <FormSelect
                          value={inviteRoleId}
                          onChange={setInviteRoleId}
                          options={
                            roles.length
                              ? roles.map((r) => ({
                                  value: r.id,
                                  label: r.name,
                                }))
                              : [
                                  {
                                    value: '',
                                    label: 'Create a custom role first',
                                  },
                                ]
                          }
                          placeholder="Select role"
                        />
                      </FormField>
                    </>
                  ) : null}
                </section>
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-background px-5 py-3 sm:gap-2 sm:px-6">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              aria-busy={saving}
              onClick={() => void handleSave()}
            >
              {saving
                ? 'Saving…'
                : loginMode === 'invite'
                  ? editing
                    ? 'Invite & save'
                    : 'Add & invite'
                  : editing
                    ? 'Save profile'
                    : 'Add employee'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(optionKind)}
        onOpenChange={(next) => {
          if (!next) {
            setOptionKind(null);
            setOptionLabel('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {optionKind === 'department'
                ? 'Add department'
                : 'Add designation'}
            </DialogTitle>
          </DialogHeader>
          <FormField
            label={
              optionKind === 'department' ? 'Department name' : 'Job title'
            }
            required
          >
            <Input
              value={optionLabel}
              onChange={(e) => setOptionLabel(e.target.value)}
              placeholder={
                optionKind === 'department'
                  ? 'e.g. Sales'
                  : 'e.g. Sales Executive'
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCreateOption();
                }
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOptionKind(null);
                setOptionLabel('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={optionSaving}
              onClick={() => void handleCreateOption()}
            >
              {optionSaving ? 'Saving…' : 'Add'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
