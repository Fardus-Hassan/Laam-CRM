'use client';

import * as React from 'react';
import type { LeaveBalance, LeaveCalendarItem, LeaveRequest } from '@laam/types';
import {
  CalendarCheck,
  CalendarDays,
  Clock3,
  Inbox,
  PlaneTakeoff,
  Scale,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/info-hint';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { quantizeHalfDay } from '@/features/leave/lib/leave-charge';
import {
  LEAVE_INFO,
  LEAVE_POLICY_RULES,
  LEAVE_POLICY_TITLE,
} from '@/features/leave/lib/leave-info-copy';
import { formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Calendar-day gap between two YYYY-MM-DD (or ISO) values. */
export function leaveCalendarDaysBetween(
  from: string | null | undefined,
  to: string | null | undefined,
): number | null {
  const a = (from ?? '').slice(0, 10);
  const b = (to ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    return null;
  }
  const start = Date.UTC(
    Number(a.slice(0, 4)),
    Number(a.slice(5, 7)) - 1,
    Number(a.slice(8, 10)),
  );
  const end = Date.UTC(
    Number(b.slice(0, 4)),
    Number(b.slice(5, 7)) - 1,
    Number(b.slice(8, 10)),
  );
  return Math.round((end - start) / 86_400_000);
}

/** Leave request span or multi-day pick list for UI / export labels. */
export function formatLeaveDatesDisplay(
  fromDate: string,
  toDate: string,
  selectedDates?: string[] | null,
): string {
  if ((selectedDates?.length ?? 0) > 1) {
    return selectedDates!.map((d) => formatDate(d)).join(', ');
  }
  const from = formatDate(fromDate);
  if (toDate !== fromDate) {
    return `${from} → ${formatDate(toDate)}`;
  }
  return from;
}

/** Human label: Today / Yesterday / N days ago / On date. */
export function formatLeaveDaysAgo(
  dateOrIso: string | null | undefined,
  todayYmd: string,
): string | null {
  const days = leaveCalendarDaysBetween(dateOrIso, todayYmd);
  if (days == null) return null;
  if (days < 0) {
    const ahead = Math.abs(days);
    if (ahead === 0) return 'Today';
    if (ahead === 1) return 'Tomorrow';
    return `In ${ahead} days`;
  }
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

/** Compact meta: last leave taken + when this request was applied. */
export function LeaveRecencyMeta({
  lastLeaveTakenDate,
  appliedAt,
  todayYmd,
  appliedLabel = 'Applied',
  className,
  showIcons = false,
}: {
  lastLeaveTakenDate?: string | null;
  appliedAt?: string | null;
  todayYmd: string;
  /** e.g. "Applied" (this request) or "Last applied" (prior request). */
  appliedLabel?: string;
  className?: string;
  showIcons?: boolean;
}) {
  const takenAgo = formatLeaveDaysAgo(lastLeaveTakenDate, todayYmd);
  const appliedAgo = formatLeaveDaysAgo(appliedAt, todayYmd);
  const showTaken = lastLeaveTakenDate != null || appliedAt != null;
  if (!showTaken && !appliedAgo) return null;

  return (
    <div
      className={cn(
        'flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground',
        showIcons && 'items-center gap-x-4',
        className,
      )}
    >
      <span
        className={cn(showIcons && 'inline-flex items-center gap-1.5')}
        title={
          lastLeaveTakenDate ? formatDate(lastLeaveTakenDate) : undefined
        }
      >
        {showIcons ? (
          <CalendarCheck className="size-3.5 shrink-0" aria-hidden />
        ) : null}
        Last leave:{' '}
        {lastLeaveTakenDate ? (
          <>
            <span className="font-medium text-foreground/80">
              {takenAgo ?? formatDate(lastLeaveTakenDate)}
            </span>
            {takenAgo ? (
              <span className="text-muted-foreground">
                {' '}
                · {formatDate(lastLeaveTakenDate)}
              </span>
            ) : null}
          </>
        ) : (
          <span className="font-medium text-foreground/80">Not Taken</span>
        )}
      </span>
      {appliedAgo ? (
        <span
          className={cn(showIcons && 'inline-flex items-center gap-1.5')}
          title={appliedAt ? formatDateTime(appliedAt) : undefined}
        >
          {showIcons ? (
            <Clock3 className="size-3.5 shrink-0" aria-hidden />
          ) : null}
          {appliedLabel}:{' '}
          <span className="font-medium text-foreground/80">{appliedAgo}</span>
        </span>
      ) : null}
    </div>
  );
}

export function LeavePolicyNotes({ className }: { className?: string }) {
  return (
    <section
      lang="bn"
      className={cn('rounded-xl border border-border/70 bg-muted/20 px-4 py-3', className)}
    >
      <h2 className="text-sm font-semibold">{LEAVE_POLICY_TITLE}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
        {LEAVE_POLICY_RULES.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Compact LWP notice — only when unpaid days exist (or draft LWP while HR types).
 * Shows days + estimated salary cut when provided.
 */
export function LeaveLwpNotice({
  withoutPayDays,
  draftWithoutPay,
  estimatedCutBdt,
  className,
}: {
  withoutPayDays?: number | null;
  draftWithoutPay?: number | null;
  /** Approx. BDT cut (daily rate × LWP). Omit when unknown. */
  estimatedCutBdt?: number | null;
  className?: string;
}) {
  const unpaid = quantizeHalfDay(
    Math.max(
      0,
      draftWithoutPay != null ? draftWithoutPay : (withoutPayDays ?? 0),
    ),
  );
  if (unpaid <= 0) return null;

  const cutLabel =
    estimatedCutBdt != null && Number.isFinite(estimatedCutBdt)
      ? `≈ ৳${Math.round(estimatedCutBdt).toLocaleString('en-BD')}`
      : 'Finalized in payroll (daily rate × LWP)';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs',
        className,
      )}
    >
      <span className="font-medium text-amber-900 dark:text-amber-200">
        LWP · {unpaid} day{unpaid === 1 ? '' : 's'}
      </span>
      <span className="text-muted-foreground">
        Est. salary cut:{' '}
        <span className="font-semibold tabular-nums text-foreground">
          {cutLabel}
        </span>
      </span>
      <InfoHint label="LWP details" content={LEAVE_INFO.lwpGeneral} />
    </div>
  );
}

/** @deprecated Prefer LeaveLwpNotice — kept for HR review draft preview. */
export function LeaveChargeTable({
  leaveTypeName,
  totalDays,
  withoutPayDays,
  draftWithoutPay,
  className,
  showInfo = true,
  estimatedCutBdt,
}: {
  leaveTypeName?: string | null;
  totalDays: number;
  withoutPayDays?: number | null;
  draftWithoutPay?: number | null;
  className?: string;
  showInfo?: boolean;
  estimatedCutBdt?: number | null;
}) {
  void leaveTypeName;
  void totalDays;
  void showInfo;
  return (
    <LeaveLwpNotice
      withoutPayDays={withoutPayDays}
      draftWithoutPay={draftWithoutPay}
      estimatedCutBdt={estimatedCutBdt}
      className={className}
    />
  );
}

export function LeaveStatusBadge({ status }: { status: LeaveRequest['status'] }) {
  if (status === 'approved')
    return (
      <Badge variant="success" className="text-[10px]">
        Approved
      </Badge>
    );
  if (status === 'rejected')
    return (
      <Badge variant="destructive" className="text-[10px]">
        Rejected
      </Badge>
    );
  if (status === 'cancelled')
    return (
      <Badge variant="secondary" className="text-[10px]">
        Cancelled
      </Badge>
    );
  if (status === 'pending_manager')
    return (
      <Badge
        variant="secondary"
        className="bg-sky-500/15 text-[10px] text-sky-700 dark:text-sky-400"
      >
        Awaiting manager
      </Badge>
    );
  return (
    <Badge
      variant="secondary"
      className="bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-400"
    >
      {status === 'pending' ? 'Awaiting HR' : 'Pending'}
    </Badge>
  );
}

export function LeaveSegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string; count?: number }>;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <Button
            key={opt.value}
            type="button"
            size="sm"
            variant={active ? 'default' : 'ghost'}
            className={cn(
              'h-8 gap-1.5 px-3 text-xs',
              !active && 'text-muted-foreground',
            )}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
            {typeof opt.count === 'number' ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  active ? 'bg-background/25' : 'bg-background/80',
                )}
              >
                {opt.count}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

export function LeaveKpiStrip({
  pending,
  onLeave,
  remainingTotal,
}: {
  pending: number;
  onLeave: number;
  remainingTotal: number;
}) {
  const items = [
    {
      label: 'Pending review',
      value: pending,
      hint: 'Needs action',
      icon: Inbox,
      tone: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
    },
    {
      label: 'Approved (visible)',
      value: onLeave,
      hint: 'Active requests',
      icon: PlaneTakeoff,
      tone: 'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_12%,transparent)] text-[var(--brand-primary-dark,#0b4d2a)]',
    },
    {
      label: 'Team days left',
      value: remainingTotal,
      hint: 'Remaining balances',
      icon: Scale,
      tone: 'bg-sky-500/10 text-sky-800 dark:text-sky-300',
    },
  ] as const;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            'flex min-h-[108px] flex-col justify-between rounded-xl p-4',
            item.tone,
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium opacity-80">{item.label}</p>
            <item.icon className="size-4 opacity-70" />
          </div>
          <div>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {item.value}
            </p>
            <p className="text-xs opacity-70">{item.hint}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Phone: two per row. Once the block is wide enough, every balance sits on one row. */
function balanceGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2) return 'grid-cols-2';
  if (count === 3) return 'grid-cols-2 @min-[36rem]:grid-cols-3';
  return 'grid-cols-2 @min-[40rem]:grid-cols-4';
}

export function LeaveBalanceCards({
  balances,
  editable = false,
  onSaveEntitled,
}: {
  balances: LeaveBalance[];
  editable?: boolean;
  onSaveEntitled?: (id: string, entitledDays: number) => Promise<void> | void;
}) {
  if (balances.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No leave balances yet. Ask HR to set leave types.
      </p>
    );
  }

  return (
    <div className="@container">
      <div className={cn('grid gap-2 sm:gap-3', balanceGridClass(balances.length))}>
        {balances.map((b) => (
          <LeaveBalanceCard
            key={b.id}
            balance={b}
            editable={editable}
            onSaveEntitled={onSaveEntitled}
          />
        ))}
      </div>
    </div>
  );
}

function LeaveBalanceCard({
  balance: b,
  editable,
  onSaveEntitled,
}: {
  balance: LeaveBalance;
  editable?: boolean;
  onSaveEntitled?: (id: string, entitledDays: number) => Promise<void> | void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState(String(b.entitledDays));
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setValue(String(b.entitledDays));
  }, [b.entitledDays]);

  const usedPct =
    b.entitledDays > 0
      ? Math.min(100, Math.round((b.usedDays / b.entitledDays) * 100))
      : 0;
  const pendingPct =
    b.entitledDays > 0
      ? Math.min(
          100 - usedPct,
          Math.round((b.pendingDays / b.entitledDays) * 100),
        )
      : 0;

  async function save() {
    const next = Number(value);
    if (!Number.isFinite(next) || next < 0 || !onSaveEntitled) return;
    setSaving(true);
    try {
      await onSaveEntitled(b.id, next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0 rounded-xl border bg-card p-3 shadow-none sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium leading-snug">{b.leaveTypeName}</p>
          <p className="text-[11px] text-muted-foreground">{b.year}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
            {b.leaveTypeCode}
          </span>
          {b.entitlementOverride ? (
            <span className="text-[10px] text-amber-700 dark:text-amber-400">
              Custom
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:mt-3 sm:text-3xl">
        {b.remainingDays}
        <span className="ml-1 text-sm font-normal text-muted-foreground">
          left
        </span>
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div className="flex h-full w-full">
          <div
            className="h-full bg-[var(--brand-primary,#127a3b)]"
            style={{ width: `${usedPct}%` }}
          />
          <div
            className="h-full bg-amber-400/80"
            style={{ width: `${pendingPct}%` }}
          />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-0.5">
          {b.usedDays} used
          <InfoHint label="Used days meaning" content={LEAVE_INFO.balanceUsed} />
        </span>
        {b.pendingDays > 0 ? (
          <span>{b.pendingDays} pending</span>
        ) : null}
        {editable && editing ? (
          <span className="inline-flex items-center gap-1">
            <input
              type="number"
              min={0}
              step={0.5}
              className="h-7 w-16 rounded border bg-background px-1.5 text-xs tabular-nums"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <button
              type="button"
              className="text-[var(--brand-primary,#127a3b)] underline-offset-2 hover:underline"
              disabled={saving}
              onClick={() => void save()}
            >
              Save
            </button>
            <button
              type="button"
              className="hover:underline"
              onClick={() => {
                setEditing(false);
                setValue(String(b.entitledDays));
              }}
            >
              Cancel
            </button>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            {b.entitledDays} entitled
            {editable ? (
              <button
                type="button"
                className="underline-offset-2 hover:underline"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            ) : null}
          </span>
        )}
      </div>
    </div>
  );
}

type LeaveBalanceEmployeeGroup = {
  employeeId: string;
  employeeName: string;
  years: number[];
  rows: LeaveBalance[];
};

function groupLeaveBalancesByEmployee(
  balances: LeaveBalance[],
): LeaveBalanceEmployeeGroup[] {
  const order: string[] = [];
  const map = new Map<string, LeaveBalanceEmployeeGroup>();
  for (const b of balances) {
    let group = map.get(b.employeeId);
    if (!group) {
      group = {
        employeeId: b.employeeId,
        employeeName: b.employeeName,
        years: [],
        rows: [],
      };
      map.set(b.employeeId, group);
      order.push(b.employeeId);
    }
    group.rows.push(b);
    if (!group.years.includes(b.year)) group.years.push(b.year);
  }
  for (const group of map.values()) {
    group.years.sort((a, b) => b - a);
    group.rows.sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return a.leaveTypeName.localeCompare(b.leaveTypeName, undefined, {
        sensitivity: 'base',
      });
    });
  }
  return order.map((id) => map.get(id)!);
}

function formatLeaveDays(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function LeaveBalanceTable({
  balances,
  editable = false,
  onSaveEntitled,
}: {
  balances: LeaveBalance[];
  editable?: boolean;
  onSaveEntitled?: (id: string, entitledDays: number) => Promise<void> | void;
}) {
  const groups = React.useMemo(
    () => groupLeaveBalancesByEmployee(balances),
    [balances],
  );

  if (balances.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No leave balances yet.</p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <Table className="min-w-[640px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-9 w-[28%] border-r border-border/60 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Employee
            </TableHead>
            <TableHead className="h-9 w-[22%] border-r border-border/60 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Leave type
            </TableHead>
            <TableHead className="h-9 w-[12.5%] border-r border-border/60 px-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Left
            </TableHead>
            <TableHead className="h-9 w-[12.5%] border-r border-border/60 px-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Used
            </TableHead>
            <TableHead className="h-9 w-[12.5%] border-r border-border/60 px-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Pending
            </TableHead>
            <TableHead className="h-9 w-[12.5%] px-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Entitled
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group, groupIndex) =>
            group.rows.map((b, rowIndex) => (
              <LeaveBalanceTableRow
                key={b.id}
                balance={b}
                showEmployee={rowIndex === 0}
                employeeRowSpan={group.rows.length}
                years={group.years}
                isFirstInGroup={rowIndex === 0}
                isLastInGroup={rowIndex === group.rows.length - 1}
                isLastGroup={groupIndex === groups.length - 1}
                editable={editable}
                onSaveEntitled={onSaveEntitled}
              />
            )),
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function LeaveBalanceTableRow({
  balance: b,
  showEmployee,
  employeeRowSpan,
  years,
  isFirstInGroup,
  isLastInGroup,
  isLastGroup,
  editable,
  onSaveEntitled,
}: {
  balance: LeaveBalance;
  showEmployee: boolean;
  employeeRowSpan: number;
  years: number[];
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isLastGroup: boolean;
  editable?: boolean;
  onSaveEntitled?: (id: string, entitledDays: number) => Promise<void> | void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState(String(b.entitledDays));
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setValue(String(b.entitledDays));
  }, [b.entitledDays]);

  async function save() {
    const next = Number(value);
    if (!Number.isFinite(next) || next < 0 || !onSaveEntitled) return;
    setSaving(true);
    try {
      await onSaveEntitled(b.id, next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const groupDivider =
    isLastInGroup && !isLastGroup ? 'border-b-2 border-border' : 'border-b border-border/50';
  const pendingHighlight = b.pendingDays > 0;

  return (
    <TableRow
      className={cn(
        'hover:bg-muted/30',
        isFirstInGroup && 'bg-muted/15',
        groupDivider,
      )}
    >
      {showEmployee ? (
        <TableCell
          rowSpan={employeeRowSpan}
          className={cn(
            'align-top border-r border-border/60 px-3 py-2.5',
            isLastInGroup && !isLastGroup && 'border-b-2 border-border',
          )}
        >
          <div className="space-y-1">
            <EmployeeNameLink
              employeeId={b.employeeId}
              name={b.employeeName}
              className="text-sm font-semibold leading-snug"
            />
            <div className="flex flex-wrap gap-1">
              {years.map((year) => (
                <Badge
                  key={year}
                  variant="secondary"
                  className="h-5 rounded px-1.5 text-[10px] font-medium tabular-nums"
                >
                  {year}
                </Badge>
              ))}
              <span className="text-[10px] text-muted-foreground">
                {employeeRowSpan} type{employeeRowSpan === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </TableCell>
      ) : null}
      <TableCell className="border-r border-border/60 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">
            {b.leaveTypeName}
          </span>
          {years.length > 1 ? (
            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
              {b.year}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="border-r border-border/60 px-3 py-2 text-right text-sm font-semibold tabular-nums">
        {formatLeaveDays(b.remainingDays)}
      </TableCell>
      <TableCell className="border-r border-border/60 px-3 py-2 text-right text-sm tabular-nums text-muted-foreground">
        {formatLeaveDays(b.usedDays)}
      </TableCell>
      <TableCell
        className={cn(
          'border-r border-border/60 px-3 py-2 text-right text-sm tabular-nums',
          pendingHighlight
            ? 'font-medium text-amber-600 dark:text-amber-400'
            : 'text-muted-foreground',
        )}
      >
        {formatLeaveDays(b.pendingDays)}
      </TableCell>
      <TableCell className="px-3 py-2 text-right text-sm tabular-nums">
        {editable && editing ? (
          <span className="inline-flex items-center justify-end gap-1.5">
            <input
              type="number"
              min={0}
              step={0.5}
              className="h-7 w-14 rounded border bg-background px-1.5 text-xs tabular-nums"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <button
              type="button"
              className="text-xs text-[var(--brand-primary,#127a3b)] underline-offset-2 hover:underline"
              disabled={saving}
              onClick={() => void save()}
            >
              Save
            </button>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:underline"
              onClick={() => {
                setEditing(false);
                setValue(String(b.entitledDays));
              }}
            >
              Cancel
            </button>
          </span>
        ) : (
          <span className="inline-flex items-center justify-end gap-1.5">
            <span>{formatLeaveDays(b.entitledDays)}</span>
            {editable ? (
              <button
                type="button"
                className="text-xs font-normal text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            ) : null}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

function daysInMonth(yearMonth: string): string[] {
  const [y, m] = yearMonth.split('-').map(Number);
  const out: string[] = [];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= last; d++) {
    out.push(
      `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    );
  }
  return out;
}

function weekdaySun0(ymd: string): number {
  return new Date(`${ymd}T12:00:00+06:00`).getDay();
}

export function LeaveMonthCalendar({
  yearMonth,
  items,
  compactEmployee = false,
}: {
  yearMonth: string;
  items: LeaveCalendarItem[];
  compactEmployee?: boolean;
}) {
  const byDate = React.useMemo(() => {
    const map = new Map<string, LeaveCalendarItem[]>();
    for (const item of items) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [items]);

  const days = daysInMonth(yearMonth);
  const lead = days[0] ? weekdaySun0(days[0]) : 0;
  const cells: Array<string | null> = [
    ...Array.from({ length: lead }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, idx) => {
          if (!date) {
            return <div key={`e-${idx}`} className="min-h-[72px] rounded-md" />;
          }
          const dayItems = byDate.get(date) ?? [];
          const hasLeave = dayItems.some((i) => i.kind === 'leave');
          const hasHoliday = dayItems.some((i) => i.kind === 'holiday');
          return (
            <div
              key={date}
              className={cn(
                'min-h-[72px] rounded-md border p-1.5',
                hasHoliday && 'border-sky-300/60 bg-sky-500/5',
                hasLeave && !hasHoliday && 'border-emerald-300/60 bg-emerald-500/5',
              )}
            >
              <p className="text-[11px] font-medium tabular-nums text-muted-foreground">
                {Number(date.slice(8))}
              </p>
              <div className="mt-1 space-y-0.5">
                {dayItems.slice(0, 2).map((item, i) => (
                  <p
                    key={`${item.kind}-${i}`}
                    className={cn(
                      'truncate rounded px-1 py-0.5 text-[10px] leading-tight',
                      item.kind === 'holiday'
                        ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                        : 'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_18%,transparent)] text-[var(--brand-primary-dark,#0b4d2a)]',
                    )}
                    title={
                      item.employeeName
                        ? `${item.label} · ${item.employeeName}`
                        : item.label
                    }
                  >
                    {item.kind === 'holiday'
                      ? item.label
                      : compactEmployee
                        ? item.label
                        : item.employeeName
                          ? `${item.employeeName.split(' ')[0]} · ${item.label}`
                          : item.label}
                  </p>
                ))}
                {dayItems.length > 2 ? (
                  <p className="text-[10px] text-muted-foreground">
                    +{dayItems.length - 2} more
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 pt-2 text-sm text-muted-foreground">
          <CalendarDays className="size-3.5" />
          No leave or holidays this month.
        </p>
      ) : null}
    </div>
  );
}

function leaveFieldVisible(value: React.ReactNode): boolean {
  if (value == null || value === false || value === '') return false;
  if (typeof value === 'string' && !value.trim()) return false;
  return true;
}

/** Small labeled value used on leave request cards. */
export function LeaveDetailField({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  if (!leaveFieldVisible(value)) return null;
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="mt-0.5 text-xs text-foreground/90">{value}</div>
    </div>
  );
}

/** Profile photo when saved, otherwise the name initial. */
export function LeavePersonAvatar({
  name,
  imageUrl,
}: {
  name: string;
  imageUrl?: string | null;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const src = imageUrl?.trim() || null;
  return (
    <Avatar className="size-9">
      {src ? <AvatarImage src={src} alt="" className="object-cover" /> : null}
      <AvatarFallback className="bg-sky-500/15 text-sm font-semibold text-sky-700 dark:text-sky-300">
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}

/** Icon + label + value, used to scan a leave card quickly. */
export function LeaveFact({
  icon: Icon,
  label,
  value,
  className,
}: {
  icon?: React.ElementType;
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  if (!leaveFieldVisible(value)) return null;
  return (
    <div className={cn('flex min-w-0 items-start gap-1.5', className)}>
      {Icon ? (
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon className="size-3" aria-hidden />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <div className="text-sm font-medium leading-snug break-words text-foreground">
          {value}
        </div>
      </div>
    </div>
  );
}

export function LeaveReasonText({
  text,
  label = 'Reason',
  className,
}: {
  text: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const ref = React.useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [overflowing, setOverflowing] = React.useState(false);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, expanded]);

  const value = text?.trim();
  if (!value) return null;

  return (
    <div
      className={cn(
        'rounded-lg border border-border/80 bg-muted/25 px-3 py-2',
        className,
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        ref={ref}
        className={cn(
          'mt-0.5 whitespace-pre-wrap break-words text-sm leading-snug text-foreground',
          !expanded && 'line-clamp-3',
        )}
      >
        {value}
      </p>
      {overflowing || expanded ? (
        <button
          type="button"
          className="mt-1 text-xs font-medium text-primary hover:underline"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      ) : null}
    </div>
  );
}

export function LeaveEmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-lg border border-dashed px-4 py-8 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description ? (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

/** Paper-form stand-in: actor name + ID / designation (no drawn signature). */
export function LeaveDigitalSignature({
  label = 'Reviewer',
  name,
  employeeId,
  className,
}: {
  label?: string;
  name: string | null | undefined;
  /** Employee code, or "code · designation". */
  employeeId: string | null | undefined;
  className?: string;
}) {
  const displayName = name?.trim() || '—';
  const displayMeta = employeeId?.trim() || '—';
  return (
    <div
      className={cn(
        'rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-3',
        className,
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">{displayName}</p>
      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
        {displayMeta}
      </p>
    </div>
  );
}
