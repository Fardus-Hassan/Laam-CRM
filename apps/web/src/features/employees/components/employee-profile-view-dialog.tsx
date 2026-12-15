'use client';

import * as React from 'react';
import type { AttendanceEmployee } from '@laam/types';
import { SALARY_PAYMENT_METHOD_LABEL } from '@laam/types';
import { Mail, MapPin, Pencil, Phone, UserRound } from 'lucide-react';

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
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
};

const GENDER_LABEL: Record<string, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function Field({
  label,
  value,
  className,
}: {
  label: string;
  value?: string | null;
  className?: string;
}) {
  const display = value?.trim() || '—';
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm">{display}</dd>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        <span className="h-px flex-1 bg-border" aria-hidden />
        <span>{title}</span>
        <span className="h-px flex-1 bg-border" aria-hidden />
      </h3>
      <dl className="grid gap-3 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

type EmployeeProfileViewDialogProps = {
  open: boolean;
  employee: AttendanceEmployee | null;
  onClose: () => void;
  onEdit?: (employee: AttendanceEmployee) => void;
  canEdit?: boolean;
};

export function EmployeeProfileViewDialog({
  open,
  employee,
  onClose,
  onEdit,
  canEdit = false,
}: EmployeeProfileViewDialogProps) {
  if (!employee) return null;

  const tenure = formatJobDuration(employee.joiningDate);
  const contactEmail =
    employee.email?.trim() || employee.userEmail?.trim() || null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{employee.name}</DialogTitle>
          <DialogDescription>Employee profile</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* CV header */}
          <div className="border-b bg-muted/25 px-5 py-5 sm:px-6">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:text-left">
              <Avatar className="size-[120px] shrink-0 rounded-lg ring-1 ring-border">
                {employee.imageUrl ? (
                  <AvatarImage
                    src={employee.imageUrl}
                    alt=""
                    className="rounded-lg object-cover"
                  />
                ) : null}
                <AvatarFallback className="rounded-lg bg-muted text-muted-foreground">
                  {employee.name.trim() ? (
                    <span className="text-3xl font-semibold tracking-tight">
                      {initials(employee.name)}
                    </span>
                  ) : (
                    <UserRound className="size-12 opacity-40" aria-hidden />
                  )}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div className="space-y-1">
                  <h2 className="text-xl font-semibold tracking-tight">
                    {employee.name}
                  </h2>
                  <p className="text-sm font-medium text-primary">
                    {employee.designation?.trim() || 'No designation'}
                  </p>
                  {employee.department?.trim() ? (
                    <p className="text-xs text-muted-foreground">
                      {employee.department}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                  <Badge
                    variant="secondary"
                    className={cn(
                      'capitalize',
                      employee.isActive
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                        : 'text-muted-foreground',
                    )}
                  >
                    {employee.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                  {employee.employmentType ? (
                    <Badge variant="outline" className="font-normal">
                      {EMPLOYMENT_LABEL[employee.employmentType] ??
                        employee.employmentType}
                    </Badge>
                  ) : null}
                  {employee.employeeCode ? (
                    <Badge
                      variant="outline"
                      className="font-normal tabular-nums"
                    >
                      ID {employee.employeeCode}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1 text-sm text-muted-foreground sm:items-start">
                  {employee.phone?.trim() ? (
                    <a
                      href={`tel:${employee.phone}`}
                      className="inline-flex items-center justify-center gap-1.5 hover:text-foreground sm:justify-start"
                    >
                      <Phone className="size-3.5 shrink-0" aria-hidden />
                      <span className="tabular-nums">{employee.phone}</span>
                    </a>
                  ) : null}
                  {contactEmail ? (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="inline-flex items-center justify-center gap-1.5 hover:text-foreground sm:justify-start"
                    >
                      <Mail className="size-3.5 shrink-0" aria-hidden />
                      <span className="break-all">{contactEmail}</span>
                    </a>
                  ) : null}
                  {employee.address?.trim() ? (
                    <p className="inline-flex items-start justify-center gap-1.5 sm:justify-start">
                      <MapPin
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />
                      <span>{employee.address}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5 px-5 py-5 sm:px-6">
            <Section title="Employment">
              <Field
                label="Joining date"
                value={
                  employee.joiningDate ? formatDate(employee.joiningDate) : null
                }
              />
              <Field label="Tenure" value={tenure} />
              <Field label="Device PIN" value={employee.devicePin} />
              <Field label="Line manager" value={employee.managerName} />
              <Field
                label="CRM login"
                value={
                  employee.userName
                    ? [employee.userName, employee.userEmail]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Not linked'
                }
              />
            </Section>

            <Section title="Personal">
              <Field
                label="Date of birth"
                value={
                  employee.dateOfBirth ? formatDate(employee.dateOfBirth) : null
                }
              />
              <Field
                label="Gender"
                value={
                  employee.gender
                    ? (GENDER_LABEL[employee.gender] ?? employee.gender)
                    : null
                }
              />
              <Field label="NID / national ID" value={employee.nid} />
              <Field label="Phone" value={employee.phone} />
              <Field
                label="Email"
                value={employee.email}
                className="sm:col-span-2"
              />
              <Field
                label="Address"
                value={employee.address}
                className="sm:col-span-2"
              />
            </Section>

            <Section title="Emergency contact">
              <Field
                label="Contact name"
                value={employee.emergencyContactName}
              />
              <Field
                label="Contact phone"
                value={employee.emergencyContactPhone}
              />
            </Section>
            <Section title="Salary payment">
              <Field
                label="Paid by"
                value={
                  employee.paymentMethod
                    ? SALARY_PAYMENT_METHOD_LABEL[employee.paymentMethod]
                    : null
                }
              />
              {employee.paymentMethod === 'bank' ? (
                <>
                  <Field
                    label="Bank"
                    value={
                      [employee.bankName, employee.bankBranch]
                        .filter(Boolean)
                        .join(', ') || null
                    }
                  />
                  <Field label="Routing number" value={employee.bankRoutingNumber} />
                </>
              ) : null}
              {employee.paymentMethod && employee.paymentMethod !== 'cash' ? (
                <Field
                  label={employee.paymentMethod === 'bank' ? 'Account number' : 'Wallet number'}
                  value={employee.bankAccount}
                />
              ) : null}
            </Section>
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t px-5 py-3 sm:gap-2 sm:px-6">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          {canEdit && onEdit ? (
            <Button
              type="button"
              onClick={() => {
                onClose();
                onEdit(employee);
              }}
            >
              <Pencil className="size-3.5" />
              Edit profile
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
