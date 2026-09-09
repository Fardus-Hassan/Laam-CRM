'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
  AttendancePolicy,
} from '@laam/types';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function formatClock(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatMinutes(mins: number) {
  if (!mins) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function statusBadge(row: AttendanceDailyRow) {
  if (row.status === 'present') {
    return (
      <Badge variant="success" className="text-[10px]">
        Present
      </Badge>
    );
  }
  if (row.status === 'absent') {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Absent
      </Badge>
    );
  }
  if (row.status === 'weekend') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        Weekend
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="text-[10px]">
      {row.status}
    </Badge>
  );
}

export function AttendanceSummaryCards({
  summary,
}: {
  summary: AttendancePeriodSummary | null;
}) {
  const items = [
    { label: 'Present', value: summary?.presentDays ?? 0 },
    { label: 'Absent', value: summary?.absentDays ?? 0 },
    { label: 'Weekends', value: summary?.weekendDays ?? 0 },
    { label: 'Late check-in', value: summary?.lateCheckIns ?? 0 },
    { label: 'Early check-out', value: summary?.earlyCheckOuts ?? 0 },
    {
      label: 'Worked',
      value: formatMinutes(summary?.totalWorkedMinutes ?? 0),
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <Card key={item.label} className={ORDER_CARD_CLASS}>
          <CardContent className="space-y-1 p-3">
            <p className="text-[11px] text-muted-foreground">{item.label}</p>
            <p className="text-lg font-semibold tabular-nums">{item.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function AttendanceDailyTable({
  rows,
  showEmployee,
}: {
  rows: AttendanceDailyRow[];
  showEmployee?: boolean;
}) {
  if (!rows.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No attendance rows for this range.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            {showEmployee ? <TableHead>Employee</TableHead> : null}
            <TableHead>Schedule</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Check-in</TableHead>
            <TableHead>Check-out</TableHead>
            <TableHead>Worked</TableHead>
            <TableHead>Late</TableHead>
            <TableHead>Early</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.employeeId}-${row.date}`}>
              <TableCell className="whitespace-nowrap font-medium">
                {row.date}
              </TableCell>
              {showEmployee ? (
                <TableCell>
                  <div className="font-medium">{row.employeeName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    PIN {row.devicePin}
                    {row.department ? ` · ${row.department}` : ''}
                  </div>
                </TableCell>
              ) : null}
              <TableCell className="text-xs text-muted-foreground">
                {row.scheduleLabel}
              </TableCell>
              <TableCell>{statusBadge(row)}</TableCell>
              <TableCell>
                <span className={cn(row.isLate && 'text-amber-600')}>
                  {formatClock(row.checkInAt)}
                </span>
                {row.isLate ? (
                  <div className="text-[10px] text-amber-600">
                    {formatMinutes(row.lateMinutes)} late
                  </div>
                ) : null}
              </TableCell>
              <TableCell>
                <span className={cn(row.isEarlyLeave && 'text-amber-600')}>
                  {formatClock(row.checkOutAt)}
                </span>
                {row.isEarlyLeave ? (
                  <div className="text-[10px] text-amber-600">
                    {formatMinutes(row.earlyLeaveMinutes)} early
                  </div>
                ) : null}
              </TableCell>
              <TableCell>{formatMinutes(row.workedMinutes)}</TableCell>
              <TableCell>{row.isLate ? formatMinutes(row.lateMinutes) : '—'}</TableCell>
              <TableCell>
                {row.isEarlyLeave ? formatMinutes(row.earlyLeaveMinutes) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function AttendancePolicyCard({
  policy,
  canEdit,
  saving,
  onSave,
}: {
  policy: AttendancePolicy | null;
  canEdit: boolean;
  saving?: boolean;
  onSave: (next: AttendancePolicy) => void | Promise<void>;
}) {
  const [draft, setDraft] = React.useState<AttendancePolicy | null>(policy);

  React.useEffect(() => {
    setDraft(policy);
  }, [policy]);

  if (!draft) return null;

  const weekendLabels = [
    { day: 0, label: 'Sun' },
    { day: 1, label: 'Mon' },
    { day: 2, label: 'Tue' },
    { day: 3, label: 'Wed' },
    { day: 4, label: 'Thu' },
    { day: 5, label: 'Fri' },
    { day: 6, label: 'Sat' },
  ];

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Office shift policy</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">Start</span>
            <input
              type="time"
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={draft.workStartTime}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({ ...draft, workStartTime: e.target.value })
              }
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">End</span>
            <input
              type="time"
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={draft.workEndTime}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({ ...draft, workEndTime: e.target.value })
              }
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">Late grace (min)</span>
            <input
              type="number"
              min={0}
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={draft.lateGraceMinutes}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  lateGraceMinutes: Number(e.target.value) || 0,
                })
              }
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">Early grace (min)</span>
            <input
              type="number"
              min={0}
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={draft.earlyLeaveGraceMinutes}
              disabled={!canEdit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  earlyLeaveGraceMinutes: Number(e.target.value) || 0,
                })
              }
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {weekendLabels.map((w) => {
            const on = draft.weekendDays.includes(w.day);
            return (
              <button
                key={w.day}
                type="button"
                disabled={!canEdit}
                className={cn(
                  'rounded-md border px-2 py-1 text-xs',
                  on
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground',
                )}
                onClick={() => {
                  const set = new Set(draft.weekendDays);
                  if (set.has(w.day)) set.delete(w.day);
                  else set.add(w.day);
                  setDraft({ ...draft, weekendDays: [...set].sort() });
                }}
              >
                {w.label}
              </button>
            );
          })}
        </div>
        {canEdit ? (
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50"
            disabled={saving}
            onClick={() => void onSave(draft)}
          >
            {saving ? 'Saving…' : 'Save policy'}
          </button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function monthRange(yearMonth: string): { from: string; to: string } {
  const [y, m] = yearMonth.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return {
    from: `${yearMonth}-01`,
    to: `${yearMonth}-${String(last).padStart(2, '0')}`,
  };
}

export function currentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
