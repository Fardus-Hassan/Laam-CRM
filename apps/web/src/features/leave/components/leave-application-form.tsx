'use client';

import * as React from 'react';
import type {
  CreateLeaveRequestPayload,
  LeaveApplicationContext,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
} from '@laam/types';
import { FileText, UserRound } from 'lucide-react';

import {
  AttachmentPreviewList,
  type AttachmentItem,
} from '@/components/attachments/attachment-preview';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { InfoHint } from '@/components/ui/info-hint';
import { Input } from '@/components/ui/input';
import { leaveApi } from '@/features/leave/api/leave-api';
import {
  formatLeaveDaysAgo,
  LeaveRecencyMeta,
} from '@/features/leave/components/leave-ui';
import { LEAVE_INFO } from '@/features/leave/lib/leave-info-copy';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function ReadOnlyField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-medium text-foreground">
        {value?.trim() ? value : '—'}
      </p>
    </div>
  );
}

function SectionTitle({
  step,
  title,
  hint,
}: {
  step: string;
  title: string;
  hint?: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-3 border-b border-border/60 pb-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
        {step}
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

export type LeaveApplicationFormProps = {
  context: LeaveApplicationContext | null;
  types: LeaveType[];
  balances: LeaveBalance[];
  submitting?: boolean;
  uploading?: boolean;
  editingRequestId?: string | null;
  initial?: LeaveRequest | null;
  onCancelEdit?: () => void;
  onSubmit: (payload: CreateLeaveRequestPayload) => Promise<void> | void;
  /** Upload file and return stored name/url for the form attachment list. */
  onUpload: (
    file: File,
  ) => Promise<{ name: string; url: string } | null> | { name: string; url: string } | null;
};

export function LeaveApplicationForm({
  context,
  types,
  balances,
  submitting,
  uploading,
  editingRequestId,
  initial,
  onCancelEdit,
  onSubmit,
  onUpload,
}: LeaveApplicationFormProps) {
  const employee = context?.employee;
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [dateMode, setDateMode] = React.useState<'range' | 'dates'>('range');
  const [pickedDates, setPickedDates] = React.useState<string[]>([]);
  const [pickMonth, setPickMonth] = React.useState(
    () => (context?.today ?? '2026-12-10').slice(0, 7),
  );
  const [dayPart, setDayPart] = React.useState<'full' | 'am' | 'pm'>('full');
  const [reasonKind, setReasonKind] = React.useState<'planned' | 'unplanned'>(
    'planned',
  );
  const [reason, setReason] = React.useState('');
  const [handoverName, setHandoverName] = React.useState('');
  const [handoverDesignation, setHandoverDesignation] = React.useState('');
  const [handoverMobile, setHandoverMobile] = React.useState('');
  const [leaveAddress, setLeaveAddress] = React.useState('');
  const [emergencyName, setEmergencyName] = React.useState('');
  const [emergencyRelation, setEmergencyRelation] = React.useState('');
  const [emergencyMobile, setEmergencyMobile] = React.useState('');
  const [attachments, setAttachments] = React.useState<AttachmentItem[]>([]);
  const [pendingPreview, setPendingPreview] =
    React.useState<AttachmentItem | null>(null);

  const activeTypes = React.useMemo(
    () => types.filter((t) => t.isActive),
    [types],
  );
  const selectedType = activeTypes.find((t) => t.id === leaveTypeId);
  const selectedIsUnpaid = Boolean(
    selectedType &&
      (!selectedType.isPaid ||
        selectedType.code.trim().toLowerCase() === 'lwp'),
  );
  const selectedBalance = balances.find((b) => b.leaveTypeId === leaveTypeId);
  const [lwpCutLabel, setLwpCutLabel] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!selectedIsUnpaid || !employee?.id) {
      setLwpCutLabel(null);
      return;
    }
    // Rough day count for estimate (inclusive calendar span; HR finalizes exact working days).
    const start = fromDate || context?.today || '';
    const end =
      dayPart === 'full' ? toDate || fromDate || start : fromDate || start;
    let days = dayPart === 'full' ? 1 : 0.5;
    if (start && end && dayPart === 'full' && end >= start) {
      const a = new Date(`${start}T00:00:00`);
      const b = new Date(`${end}T00:00:00`);
      days = Math.max(
        0.5,
        Math.floor((b.getTime() - a.getTime()) / 86_400_000) + 1,
      );
    }
    let cancelled = false;
    void leaveApi
      .estimateLwpCut(employee.id, days)
      .then((est) => {
        if (cancelled) return;
        setLwpCutLabel(
          `≈ ৳${Math.round(est.estimatedCutBdt).toLocaleString('en-BD')} (${est.basis}, ~${est.unpaidDays}d)`,
        );
      })
      .catch(() => {
        if (!cancelled) setLwpCutLabel('Finalized in payroll after approval');
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedIsUnpaid,
    employee?.id,
    fromDate,
    toDate,
    dayPart,
    context?.today,
  ]);

  React.useEffect(() => {
    if (!leaveTypeId && activeTypes[0]) setLeaveTypeId(activeTypes[0].id);
  }, [activeTypes, leaveTypeId]);

  React.useEffect(() => {
    if (!employee || initial) return;
    setLeaveAddress(employee.address ?? '');
    setEmergencyName(employee.emergencyContactName ?? '');
    setEmergencyMobile(employee.emergencyContactPhone ?? '');
  }, [employee, initial]);

  React.useEffect(() => {
    if (!initial) return;
    setLeaveTypeId(initial.leaveTypeId);
    setFromDate(initial.fromDate);
    setToDate(initial.toDate);
    if ((initial.selectedDates?.length ?? 0) > 0) {
      setDateMode('dates');
      setPickedDates([...(initial.selectedDates ?? [])].sort());
      setPickMonth((initial.selectedDates ?? [initial.fromDate])[0]!.slice(0, 7));
    } else {
      setDateMode('range');
      setPickedDates([]);
    }
    setDayPart(
      initial.dayPart === 'am' || initial.dayPart === 'pm'
        ? initial.dayPart
        : 'full',
    );
    setReasonKind(initial.reasonKind === 'unplanned' ? 'unplanned' : 'planned');
    setReason(initial.reason);
    setHandoverName(initial.handoverName ?? '');
    setHandoverDesignation(initial.handoverDesignation ?? '');
    setHandoverMobile(initial.handoverMobile ?? '');
    setLeaveAddress(initial.leaveAddress ?? '');
    setEmergencyName(initial.emergencyName ?? '');
    setEmergencyRelation(initial.emergencyRelation ?? '');
    setEmergencyMobile(initial.emergencyMobile ?? '');
    setAttachments(
      (initial.attachmentUrls ?? []).map((url, index) => ({
        url,
        name: initial.attachmentNames?.[index] ?? `File ${index + 1}`,
      })),
    );
  }, [initial]);

  function resetNew() {
    setFromDate('');
    setToDate('');
    setDateMode('range');
    setPickedDates([]);
    setDayPart('full');
    setReasonKind('planned');
    setReason('');
    setHandoverName('');
    setHandoverDesignation('');
    setHandoverMobile('');
    setLeaveAddress(employee?.address ?? '');
    setEmergencyName(employee?.emergencyContactName ?? '');
    setEmergencyRelation('');
    setEmergencyMobile(employee?.emergencyContactPhone ?? '');
    setAttachments([]);
    setPendingPreview(null);
  }

  const sortedPicked = [...pickedDates].sort();
  const spanFrom =
    dateMode === 'dates' ? (sortedPicked[0] ?? '') : fromDate;
  const spanTo =
    dateMode === 'dates'
      ? (sortedPicked[sortedPicked.length - 1] ?? '')
      : dayPart === 'full'
        ? toDate || fromDate
        : fromDate;

  async function handleSubmit() {
    await onSubmit({
      leaveTypeId,
      fromDate: spanFrom,
      toDate: spanTo,
      ...(dateMode === 'dates' ? { selectedDates: sortedPicked } : {}),
      dayPart,
      reason: reason.trim(),
      reasonKind,
      // LWP is set only by manager/HR on review — not at apply time.
      withoutPayDays: 0,
      handoverName: handoverName.trim(),
      handoverDesignation: handoverDesignation.trim(),
      handoverMobile: handoverMobile.trim(),
      leaveAddress: leaveAddress.trim(),
      emergencyName: emergencyName.trim(),
      emergencyRelation: emergencyRelation.trim(),
      emergencyMobile: emergencyMobile.trim(),
      attachmentNames: attachments.map((a) => a.name),
      attachmentUrls: attachments.map((a) => a.url),
    });
    if (!editingRequestId) resetNew();
  }

  const handoverReady = [
    handoverName,
    handoverDesignation,
    handoverMobile,
    leaveAddress,
    emergencyName,
    emergencyRelation,
    emergencyMobile,
  ].every((value) => value.trim().length > 0);
  const canSubmit =
    Boolean(leaveTypeId) &&
    (dateMode === 'dates' ? sortedPicked.length > 0 : Boolean(fromDate)) &&
    reason.trim().length >= 3 &&
    reason.trim().length <= 300 &&
    handoverReady &&
    (dateMode === 'dates' ||
      dayPart !== 'full' ||
      Boolean(toDate || fromDate));

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <FileText className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base">
                {editingRequestId
                  ? 'Edit leave application'
                  : 'Leave application'}
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Digital LA&apos;AM leave form — profile fields autofill;
                signature is your name + employee ID.
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-1.5 text-right">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Application date
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {context?.today ?? '—'}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-6')}>
        {!context?.linked || !employee ? (
          <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 px-4 py-6 text-center">
            <UserRound className="mx-auto size-8 text-amber-600" />
            <p className="mt-2 text-sm font-medium">
              Your login is not linked to an HR employee profile
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ask HR to link your CRM user before applying for leave.
            </p>
          </div>
        ) : (
          <>
            <section>
              <SectionTitle
                step="1"
                title="Applicant details"
                hint="Auto-filled from your HR profile"
              />
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <ReadOnlyField label="Name" value={employee.name} />
                <ReadOnlyField label="ID no." value={employee.employeeCode} />
                <ReadOnlyField label="Department" value={employee.department} />
                <ReadOnlyField label="Designation" value={employee.designation} />
                <ReadOnlyField
                  label="Reporting senior / manager / head"
                  value={
                    [
                      employee.managerName,
                      employee.managerDesignation,
                      employee.managerEmployeeCode,
                    ]
                      .filter((part) => part?.trim())
                      .join(' · ') || null
                  }
                />
                <ReadOnlyField label="Joining date" value={employee.joiningDate} />
              </div>
            </section>

            <section>
              <SectionTitle
                step="2"
                title="Leave details"
                hint="Type, dates, and reason"
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label="Leave type" required>
                  <FormSelect
                    value={leaveTypeId}
                    onChange={setLeaveTypeId}
                    options={activeTypes.map((t) => ({
                      value: t.id,
                      label: `${t.name} (${t.code})`,
                    }))}
                    placeholder="Select type"
                  />
                </FormField>
                <div className="rounded-lg border bg-muted/30 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">
                    {selectedIsUnpaid ? 'Est. salary cut' : 'Available balance'}
                  </p>
                  {selectedIsUnpaid ? (
                    <p className="text-sm font-semibold tabular-nums text-amber-800 dark:text-amber-200">
                      {lwpCutLabel ?? 'Calculating…'}
                    </p>
                  ) : (
                    <p className="text-lg font-semibold tabular-nums">
                      {selectedBalance?.remainingDays ?? '—'}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        days
                      </span>
                    </p>
                  )}
                </div>
                <FormField label="Nature of leave" required>
                  <FormSelect
                    value={reasonKind}
                    onChange={(v) =>
                      setReasonKind(v === 'unplanned' ? 'unplanned' : 'planned')
                    }
                    options={[
                      { value: 'planned', label: 'Planned' },
                      { value: 'unplanned', label: 'Unplanned (emergency)' },
                    ]}
                  />
                </FormField>
                <div className="sm:col-span-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={dateMode === 'range' ? 'default' : 'outline'}
                    onClick={() => setDateMode('range')}
                  >
                    Date range
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={dateMode === 'dates' ? 'default' : 'outline'}
                    onClick={() => {
                      setDateMode('dates');
                      setDayPart('full');
                    }}
                  >
                    Pick dates
                  </Button>
                </div>
                {dateMode === 'range' ? (
                  <>
                    <FormField label="From" required>
                      <Input
                        type="date"
                        value={fromDate}
                        onChange={(e) => {
                          setFromDate(e.target.value);
                          if (dayPart !== 'full') setToDate(e.target.value);
                        }}
                      />
                    </FormField>
                    <FormField label="To" required>
                      <Input
                        type="date"
                        value={dayPart === 'full' ? toDate : fromDate}
                        disabled={dayPart !== 'full'}
                        onChange={(e) => setToDate(e.target.value)}
                      />
                    </FormField>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <LeavePickCalendar
                      month={pickMonth}
                      dates={sortedPicked}
                      onMonth={setPickMonth}
                      onToggle={(date) => {
                        setPickedDates((current) => {
                          const next = current.includes(date)
                            ? current.filter((item) => item !== date)
                            : [...current, date];
                          if (next.length !== 1) setDayPart('full');
                          return next;
                        });
                      }}
                    />
                  </div>
                )}
                <ReadOnlyField
                  label="Leave days"
                  value={(() => {
                    if (dayPart !== 'full') return '0.5';
                    if (dateMode === 'dates') {
                      if (sortedPicked.length === 0) return null;
                      return String(countWeekdayPreview(sortedPicked));
                    }
                    if (!fromDate) return null;
                    const end = toDate || fromDate;
                    if (end < fromDate) return null;
                    return String(countWeekdayPreview(datesInSpan(fromDate, end)));
                  })()}
                />
                <FormField label="Day part">
                  <FormSelect
                    value={dayPart}
                    disabled={dateMode === 'dates' && sortedPicked.length > 1}
                    onChange={(v) => {
                      const next = v as 'full' | 'am' | 'pm';
                      setDayPart(next);
                      if (next !== 'full') setToDate(fromDate);
                    }}
                    options={[
                      { value: 'full', label: 'Full day(s)' },
                      { value: 'am', label: 'Half day — AM' },
                      { value: 'pm', label: 'Half day — PM' },
                    ]}
                  />
                </FormField>
                <ReadOnlyField
                  label="Date of last leave taken"
                  value={(() => {
                    const date =
                      initial?.lastLeaveTakenDate ??
                      context?.lastLeaveTakenDate ??
                      null;
                    if (!date) return 'Not Taken';
                    const ago = formatLeaveDaysAgo(
                      date,
                      context?.today ?? date,
                    );
                    return ago ? `${date} (${ago})` : date;
                  })()}
                />
              </div>
              {context ? (
                <div className="mt-3 space-y-1.5 rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5">
                  <LeaveRecencyMeta
                    lastLeaveTakenDate={
                      initial?.lastLeaveTakenDate ?? context.lastLeaveTakenDate
                    }
                    appliedAt={
                      initial?.createdAt ?? context.lastLeaveAppliedAt
                    }
                    appliedLabel={initial?.createdAt ? 'Applied' : 'Last applied'}
                    todayYmd={context.today}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {context.approvalRoute === 'manager_then_hr' ? (
                      <>
                        Approval route:{' '}
                        <span className="font-medium text-foreground/80">
                          Line manager
                          {context.employee?.managerName
                            ? ` (${context.employee.managerName})`
                            : ''}{' '}
                          → HR
                        </span>
                      </>
                    ) : (
                      <>
                        Approval route:{' '}
                        <span className="font-medium text-foreground/80">
                          Direct to HR
                        </span>
                        <span> — no active line manager assigned</span>
                      </>
                    )}
                  </p>
                </div>
              ) : null}
              <div className="mt-3">
                <FormField
                  label={
                    reasonKind === 'unplanned'
                      ? 'Emergency reason'
                      : 'Planned reason'
                  }
                  required
                >
                  <textarea
                    value={reason}
                    maxLength={300}
                    onChange={(e) => setReason(e.target.value.slice(0, 300))}
                    placeholder="Describe why you need leave (min 3 characters)"
                    className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[88px] w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {reason.trim().length}/300
                  </p>
                </FormField>
              </div>
            </section>

            <section>
              <SectionTitle
                step="3"
                title="Handover & contact"
                hint="Who covers your work and how to reach you"
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label="Colleague in charge — name" required>
                  <Input
                    value={handoverName}
                    onChange={(e) => setHandoverName(e.target.value)}
                    placeholder="Colleague name"
                  />
                </FormField>
                <FormField label="Colleague — designation" required>
                  <Input
                    value={handoverDesignation}
                    onChange={(e) => setHandoverDesignation(e.target.value)}
                    placeholder="Designation"
                  />
                </FormField>
                <FormField label="Colleague — mobile" required>
                  <Input
                    value={handoverMobile}
                    onChange={(e) => setHandoverMobile(e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </FormField>
                <FormField
                  label="Address during leave"
                  required
                  className="sm:col-span-2 lg:col-span-3"
                >
                  <textarea
                    value={leaveAddress}
                    onChange={(e) => setLeaveAddress(e.target.value)}
                    placeholder="Where you will stay during leave"
                    className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[72px] w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  />
                </FormField>
                <FormField label="Emergency contact — name" required>
                  <Input
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="Contact name"
                  />
                </FormField>
                <FormField label="Relationship" required>
                  <Input
                    value={emergencyRelation}
                    onChange={(e) => setEmergencyRelation(e.target.value)}
                    placeholder="e.g. Spouse, Parent"
                  />
                </FormField>
                <FormField label="Emergency mobile" required>
                  <Input
                    value={emergencyMobile}
                    onChange={(e) => setEmergencyMobile(e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </FormField>
              </div>
            </section>

            <section>
              <SectionTitle
                step="4"
                title="Attachments"
                hint="Optional — medical certificate for sick leave, etc."
              />
              <FormField label="Upload files (max 5)">
                <div className="space-y-2">
                  <Input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                    disabled={uploading || attachments.length >= 5}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      if (!file) return;
                      const localUrl = URL.createObjectURL(file);
                      setPendingPreview({ name: file.name, url: localUrl });
                      void (async () => {
                        try {
                          const uploaded = await onUpload(file);
                          if (!uploaded) return;
                          setAttachments((prev) =>
                            prev.some((a) => a.url === uploaded.url)
                              ? prev
                              : [...prev, uploaded],
                          );
                        } finally {
                          URL.revokeObjectURL(localUrl);
                          setPendingPreview(null);
                        }
                      })();
                    }}
                  />
                  <AttachmentPreviewList
                    items={attachments}
                    pending={pendingPreview}
                    onRemove={(item) =>
                      setAttachments((prev) =>
                        prev.filter((x) => x.url !== item.url),
                      )
                    }
                    empty={
                      <p className="text-xs text-muted-foreground">
                        No attachments yet.
                      </p>
                    }
                  />
                </div>
              </FormField>
            </section>

            <section>
              <SectionTitle
                step="5"
                title="Applicant signature"
                hint="Submitting records your name and employee ID as the digital signature"
              />
              <div className="rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-3">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Signed by
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {employee.name?.trim() || '—'}
                </p>
                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                  Employee ID: {employee.employeeCode?.trim() || '—'}
                </p>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/15 px-4 py-3">
              <div className="text-xs text-muted-foreground">
                <p className="inline-flex flex-wrap items-center gap-1">
                  Flow: Manager review → HR balance check → Final approve.
                  Weekends/holidays excluded. Only paid days reduce balance.
                  <InfoHint
                    label="LWP overview"
                    content={LEAVE_INFO.lwpGeneral}
                  />
                </p>
                {!employee.managerName ? (
                  <p className="mt-1 text-amber-600">
                    No reporting manager set — request will go straight to HR.
                  </p>
                ) : (
                  <p className="mt-1">
                    First reviewer:{' '}
                    <span className="font-medium text-foreground">
                      {employee.managerName}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {editingRequestId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={submitting}
                    onClick={onCancelEdit}
                  >
                    Cancel edit
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting || !canSubmit}
                  onClick={() => void handleSubmit()}
                >
                  {submitting
                    ? 'Saving…'
                    : editingRequestId
                      ? 'Save changes'
                      : 'Submit application'}
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function datesInSpan(from: string, to: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${from}T00:00:00`);
  const finish = new Date(`${to}T00:00:00`);
  for (const day = new Date(start); day <= finish; day.setDate(day.getDate() + 1)) {
    const y = day.getFullYear();
    const m = String(day.getMonth() + 1).padStart(2, '0');
    const d = String(day.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

function countWeekdayPreview(dates: string[]): number {
  return dates.filter((date) => {
    const weekday = new Date(`${date}T00:00:00`).getDay();
    return weekday !== 5 && weekday !== 6;
  }).length;
}

function shiftMonth(yearMonth: string, delta: number): string {
  const [year, month] = yearMonth.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthDays(yearMonth: string): string[] {
  const [year, month] = yearMonth.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: string[] = [];
  for (let day = 1; day <= last; day += 1) {
    days.push(
      `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    );
  }
  return days;
}

export function LeavePickCalendar({
  month,
  dates,
  onMonth,
  onToggle,
}: {
  month: string;
  dates: string[];
  onMonth: (month: string) => void;
  onToggle: (date: string) => void;
}) {
  const days = monthDays(month);
  const lead = days[0]
    ? new Date(`${days[0]}T12:00:00+06:00`).getDay()
    : 0;
  const cells: Array<string | null> = [
    ...Array.from({ length: lead }, () => null),
    ...days,
  ];
  const chosen = new Set(dates);
  const label = new Date(`${month}-01T12:00:00+06:00`).toLocaleDateString(
    'en-GB',
    { month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' },
  );

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => onMonth(shiftMonth(month, -1))}>
          Previous
        </Button>
        <p className="text-sm font-medium">{label}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => onMonth(shiftMonth(month, 1))}>
          Next
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase text-muted-foreground">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, index) => {
          if (!date) return <div key={`empty-${index}`} />;
          const weekday = new Date(`${date}T12:00:00+06:00`).getDay();
          const weekend = weekday === 5 || weekday === 6;
          const selected = chosen.has(date);
          return (
            <button
              key={date}
              type="button"
              onClick={() => onToggle(date)}
              className={cn(
                'h-9 rounded-md border text-sm tabular-nums',
                selected && 'border-primary bg-primary text-primary-foreground',
                !selected && weekend && 'text-muted-foreground',
              )}
            >
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {dates.length === 0
          ? 'Tap each exam or leave day. Days in between stay working days.'
          : dates.join(', ')}
      </p>
    </div>
  );
}
