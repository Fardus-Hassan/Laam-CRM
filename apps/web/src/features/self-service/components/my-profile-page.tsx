'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceEmployee,
  EmployeeGender,
  EmployeeProfileChangeRequest,
  EmployeeSelfServiceSettings,
  SelfServiceProfileField,
  UpdateMyProfilePayload,
} from '@laam/types';
import {
  NID_FORMAT_HINT,
  PHONE_FORMAT_HINT,
  SELF_SERVICE_FIELD_LABELS,
  selfServiceFieldError,
} from '@laam/types';
import { Camera, Lock, Pencil, RefreshCw, Shield } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { PageShell } from '@/components/layout/page-shell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  formatRequestTime,
  GENDER_LABELS,
  ProfileChangeList,
  ProfileRequestStatusBadge,
} from '@/features/self-service/components/profile-change-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { formatHmAmPm } from '@/features/attendance/components/attendance-shared';
import { cn } from '@/lib/utils';

type TextField = Exclude<SelfServiceProfileField, 'photo'>;

const TEXT_FIELDS: TextField[] = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'dateOfBirth',
  'gender',
  'nid',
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

function windowNotice(settings: EmployeeSelfServiceSettings | null, today: string) {
  if (!settings?.enabled) {
    return 'Profile editing is closed. Contact HR to update your details.';
  }
  if (settings.openFrom && today < settings.openFrom) {
    return `Profile editing opens on ${settings.openFrom}.`;
  }
  if (settings.openUntil && today > settings.openUntil) {
    return `Profile editing closed on ${settings.openUntil}. Contact HR for changes.`;
  }
  return null;
}

function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate text-sm">{value || <span className="text-muted-foreground">—</span>}</p>
    </div>
  );
}

export function MyProfilePage() {
  const { user, roleLabel } = useAuth();
  const { can } = usePermissions();
  const hasHrAccess = can('attendance.self');

  const [employee, setEmployee] = React.useState<AttendanceEmployee | null>(null);
  const [settings, setSettings] = React.useState<EmployeeSelfServiceSettings | null>(
    null,
  );
  const [requests, setRequests] = React.useState<EmployeeProfileChangeRequest[]>([]);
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
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()),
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
      setSettings(meRes.settings);
      setRequests(meRes.requests);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [hasHrAccess]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const pending = requests.find((r) => r.status === 'pending') ?? null;
  const isOpen = Boolean(settings?.isOpenNow);
  const modeOf = (field: SelfServiceProfileField) =>
    settings?.fieldModes[field] ?? 'locked';
  const canEditField = (field: SelfServiceProfileField) => {
    const mode = modeOf(field);
    if (!isOpen || mode === 'locked') return false;
    return !(mode === 'approval' && pending);
  };
  const anyEditable = TEXT_FIELDS.some(canEditField);
  const notice = windowNotice(settings, today);

  function patch(field: TextField, value: string) {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) {
      setErrors((e) => ({ ...e, [field]: fieldError(field, value) ?? undefined }));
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
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      toast.error('Fix the highlighted fields and save again');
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
      if (res.pendingApproval.length) {
        toast.info(
          `Sent to HR for approval: ${res.pendingApproval
            .map((f) => SELF_SERVICE_FIELD_LABELS[f])
            .join(', ')}`,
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
      const res = await selfServiceApi.uploadMyPhoto(file);
      toast.success(
        res.pendingApproval.length ? 'Photo sent to HR for approval' : 'Photo updated',
      );
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleCancel(id: string) {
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
        maxLength={field === 'emergencyContactName' ? 120 : field === 'nid' ? 25 : isPhone ? 20 : undefined}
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
    if (field === 'gender' && raw) return GENDER_LABELS[raw as EmployeeGender] ?? raw;
    return raw;
  }

  return (
    <PageShell
      title="My profile"
      description="Your employee details. Some fields you can update yourself, others only HR can change."
      breadcrumbs={[{ label: 'My profile' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className={cn(ORDER_CARD_CLASS, 'lg:col-span-1')}>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4 py-5')}>
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="relative">
                  <Avatar className="size-24 border">
                    {photoUrl ? (
                      <AvatarImage src={photoUrl} alt={displayName} className="object-cover" />
                    ) : null}
                    <AvatarFallback className="text-xl">{initials(displayName)}</AvatarFallback>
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
                        className="absolute -bottom-1 -right-1 size-8 rounded-full border"
                        disabled={uploading}
                        title={
                          modeOf('photo') === 'approval'
                            ? 'Change photo (HR approval)'
                            : 'Change photo'
                        }
                        onClick={() => fileRef.current?.click()}
                      >
                        <Camera className="size-4" />
                      </Button>
                    </>
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  <p className="text-base font-semibold">{displayName}</p>
                  <p className="text-xs text-muted-foreground">
                    {[employee?.designation, employee?.department].filter(Boolean).join(' · ') ||
                      roleLabel}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t pt-4">
                <InfoRow label="Email" value={user.email} />
                <InfoRow label="Role" value={roleLabel} />
              </div>
              <Button type="button" variant="outline" size="sm" className="w-full" asChild>
                <Link href="/dashboard/settings/security">
                  <Shield className="size-3.5" />
                  Security & password
                </Link>
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-2">
            {!hasHrAccess ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-6')}>
                  <p className="text-sm text-muted-foreground">
                    Your role does not include an employee profile. Account details are on the left.
                  </p>
                </CardContent>
              </Card>
            ) : loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !employee ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-6')}>
                  <p className="text-sm text-muted-foreground">
                    Your login is not linked to an employee profile yet. Ask HR to link it.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                {notice ? (
                  <div className="flex items-start gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                    <Lock className="mt-0.5 size-3.5 shrink-0" />
                    {notice}
                  </div>
                ) : isOpen && settings?.openUntil ? (
                  <p className="text-xs text-muted-foreground">
                    Profile editing is open until {settings.openUntil}.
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

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader
                    className={cn(
                      ORDER_SECTION_HEADER_CLASS,
                      'flex-row items-center justify-between gap-2',
                    )}
                  >
                    <CardTitle className="text-sm">Personal details</CardTitle>
                    {editing ? (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => {
                            setDraft(toDraft(employee));
                            setErrors({});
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
                          {saving ? 'Saving…' : 'Save'}
                        </Button>
                      </div>
                    ) : anyEditable ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEditing(true)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    ) : null}
                  </CardHeader>
                  <CardContent
                    className={cn(ORDER_SECTION_BODY_CLASS, 'grid gap-4 sm:grid-cols-2')}
                  >
                    {TEXT_FIELDS.map((field) => {
                      const mode = modeOf(field);
                      const editable = canEditField(field);
                      const label = SELF_SERVICE_FIELD_LABELS[field];
                      if (editing && editable) {
                        return (
                          <FormField
                            key={field}
                            label={label}
                            error={errors[field]}
                            hint={
                              [mode === 'approval' ? 'Needs HR approval' : null, FIELD_HINTS[field]]
                                .filter(Boolean)
                                .join(' · ') || undefined
                            }
                            className={field === 'address' ? 'sm:col-span-2' : undefined}
                          >
                            {renderFieldInput(field)}
                          </FormField>
                        );
                      }
                      return (
                        <div
                          key={field}
                          className={cn(field === 'address' && 'sm:col-span-2')}
                        >
                          <div className="flex items-center gap-1.5">
                            <InfoRow label={label} value={renderFieldValue(field)} />
                            {editing && !editable ? (
                              <Lock
                                className="size-3 shrink-0 text-muted-foreground"
                                aria-label="Only HR can change this"
                              />
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      Job details
                      <Badge variant="outline" className="text-[10px] font-normal">
                        <Lock className="mr-1 size-3" />
                        HR only
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent
                    className={cn(
                      ORDER_SECTION_BODY_CLASS,
                      'grid gap-4 sm:grid-cols-2 lg:grid-cols-3',
                    )}
                  >
                    <InfoRow label="Employee code" value={employee.employeeCode} />
                    <InfoRow label="Device PIN" value={employee.devicePin} />
                    <InfoRow label="Department" value={employee.department} />
                    <InfoRow label="Designation" value={employee.designation} />
                    <InfoRow label="Joining date" value={employee.joiningDate} />
                    <InfoRow
                      label="Employment"
                      value={
                        employee.employmentType
                          ? EMPLOYMENT_LABEL[employee.employmentType]
                          : null
                      }
                    />
                    <InfoRow label="Line manager" value={employee.managerName} />
                    <InfoRow
                      label="Shift"
                      value={
                        employee.workStartTime && employee.workEndTime
                          ? `${formatHmAmPm(employee.workStartTime)} – ${formatHmAmPm(employee.workEndTime)}`
                          : 'Office hours'
                      }
                    />
                  </CardContent>
                </Card>

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader
                    className={cn(
                      ORDER_SECTION_HEADER_CLASS,
                      'flex-row items-center justify-between gap-2',
                    )}
                  >
                    <CardTitle className="text-sm">Change history</CardTitle>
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
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                    {!requests.length ? (
                      <p className="text-sm text-muted-foreground">No changes yet.</p>
                    ) : (
                      requests.map((req) => (
                        <div
                          key={req.id}
                          className="space-y-1.5 rounded-md border px-3 py-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <ProfileRequestStatusBadge status={req.status} />
                            <span className="text-[11px] text-muted-foreground">
                              {formatRequestTime(req.createdAt)}
                            </span>
                            {req.status === 'hr_updated' && req.requestedByName ? (
                              <span className="text-[11px] text-muted-foreground">
                                by {req.requestedByName}
                              </span>
                            ) : (req.status === 'approved' || req.status === 'rejected') &&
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
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
