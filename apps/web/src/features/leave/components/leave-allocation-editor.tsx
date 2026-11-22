'use client';

import * as React from 'react';
import type { LeaveType } from '@laam/types';
import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type LeaveAllocationDraftRow = {
  leaveTypeId: string;
  days: string;
};

function isUnpaidType(t: LeaveType | undefined): boolean {
  if (!t) return false;
  if (!t.isPaid) return true;
  const code = t.code.trim().toLowerCase();
  return code === 'lwp' || code === 'leave_without_pay';
}

export function sumAllocationDraft(
  rows: LeaveAllocationDraftRow[],
): number {
  return Math.round(
    rows.reduce((acc, row) => {
      const n = Number(row.days);
      return acc + (Number.isFinite(n) ? n : 0);
    }, 0) * 2,
  ) / 2;
}

export function LeaveAllocationEditor({
  totalDays,
  types,
  value,
  onChange,
  estimatedCutBdt,
  className,
}: {
  totalDays: number;
  types: LeaveType[];
  value: LeaveAllocationDraftRow[];
  onChange: (next: LeaveAllocationDraftRow[]) => void;
  estimatedCutBdt?: number | null;
  className?: string;
}) {
  const activeTypes = React.useMemo(
    () => types.filter((t) => t.isActive),
    [types],
  );
  const sum = sumAllocationDraft(value);
  const ok = sum === totalDays && value.every((r) => r.leaveTypeId);
  const unpaidDays = React.useMemo(() => {
    let days = 0;
    for (const row of value) {
      const t = activeTypes.find((x) => x.id === row.leaveTypeId);
      if (!isUnpaidType(t)) continue;
      const n = Number(row.days);
      if (Number.isFinite(n) && n > 0) days += n;
    }
    return Math.round(days * 2) / 2;
  }, [value, activeTypes]);

  function patch(index: number, patch: Partial<LeaveAllocationDraftRow>) {
    onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    const unused = activeTypes.find(
      (t) => !value.some((r) => r.leaveTypeId === t.id),
    );
    onChange([
      ...value,
      {
        leaveTypeId: unused?.id || activeTypes[0]?.id || '',
        days: '0.5',
      },
    ]);
  }

  return (
    <div className={cn('space-y-2 rounded-md border bg-muted/20 p-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Split leave days
        </p>
        <p
          className={cn(
            'text-[11px] tabular-nums',
            ok ? 'text-muted-foreground' : 'font-medium text-amber-700 dark:text-amber-300',
          )}
        >
          {sum} / {totalDays} days
        </p>
      </div>

      <div className="space-y-1.5">
        {value.map((row, index) => {
          const type = activeTypes.find((t) => t.id === row.leaveTypeId);
          return (
            <div
              key={`${row.leaveTypeId}-${index}`}
              className="flex flex-wrap items-center gap-1.5"
            >
              <select
                className="h-8 min-w-[9rem] flex-1 rounded-md border border-input bg-background px-2 text-xs"
                value={row.leaveTypeId}
                onChange={(e) => patch(index, { leaveTypeId: e.target.value })}
              >
                {activeTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {!t.isPaid || t.code === 'lwp' ? ' (unpaid)' : ''}
                    {!t.employeeVisible ? ' · HR only' : ''}
                  </option>
                ))}
              </select>
              <Input
                className="h-8 w-20"
                type="number"
                min={0}
                max={totalDays}
                step="0.5"
                value={row.days}
                onChange={(e) => patch(index, { days: e.target.value })}
                aria-label={`${type?.name ?? 'Type'} days`}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 shrink-0"
                disabled={value.length <= 1}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
                aria-label="Remove allocation row"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={activeTypes.length === 0 || value.length >= 6}
          onClick={addRow}
        >
          <Plus className="size-3.5" />
          Add type
        </Button>
        {!ok ? (
          <span className="text-[11px] text-amber-700 dark:text-amber-300">
            Days must add up to {totalDays}
          </span>
        ) : null}
      </div>

      {unpaidDays > 0 ? (
        <p className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-950 dark:text-amber-100">
          LWP · {unpaidDays} day{unpaidDays === 1 ? '' : 's'}
          {estimatedCutBdt != null && Number.isFinite(estimatedCutBdt) ? (
            <>
              {' '}
              · Est. salary cut{' '}
              <span className="font-semibold tabular-nums">
                ≈ ৳{Math.round(estimatedCutBdt).toLocaleString('en-BD')}
              </span>
            </>
          ) : (
            <> · Cut finalized in payroll</>
          )}
        </p>
      ) : null}
    </div>
  );
}

export function draftsFromRequest(input: {
  totalDays: number;
  leaveTypeId: string;
  withoutPayDays?: number | null;
  allocations?: Array<{ leaveTypeId: string; days: number }> | null;
  lwpTypeId?: string | null;
}): LeaveAllocationDraftRow[] {
  if (input.allocations && input.allocations.length > 0) {
    return input.allocations.map((a) => ({
      leaveTypeId: a.leaveTypeId,
      days: String(a.days),
    }));
  }
  const unpaid = Math.max(0, input.withoutPayDays ?? 0);
  const paid = Math.max(0, input.totalDays - unpaid);
  const rows: LeaveAllocationDraftRow[] = [];
  if (paid > 0) {
    rows.push({ leaveTypeId: input.leaveTypeId, days: String(paid) });
  }
  if (unpaid > 0 && input.lwpTypeId) {
    rows.push({ leaveTypeId: input.lwpTypeId, days: String(unpaid) });
  }
  if (rows.length === 0) {
    rows.push({ leaveTypeId: input.leaveTypeId, days: String(input.totalDays) });
  }
  return rows;
}

export function allocationPayloadFromDrafts(
  rows: LeaveAllocationDraftRow[],
): Array<{ leaveTypeId: string; days: number }> {
  return rows
    .map((r) => ({
      leaveTypeId: r.leaveTypeId,
      days: Math.round(Number(r.days) * 2) / 2,
    }))
    .filter((r) => r.leaveTypeId && Number.isFinite(r.days) && r.days > 0);
}
