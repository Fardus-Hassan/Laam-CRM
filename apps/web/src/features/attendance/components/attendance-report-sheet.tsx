'use client';

import * as React from 'react';
import type { AttendanceReport } from '@laam/types';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  attendanceReportCell,
  attendanceReportDateLabel,
  attendanceReportWeekday,
  formatJoinDate,
  formatReportCount,
  teamAndDepartment,
  type AttendanceReportCellTone,
} from '@/features/attendance/lib/attendance-report-sheet';

const TONE_CLASS: Record<AttendanceReportCellTone, string> = {
  blank: 'text-muted-foreground',
  present: 'text-foreground',
  late: 'bg-orange-50 font-semibold text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
  considered:
    'bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200',
  absent: 'bg-red-50 font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300',
  leave: 'bg-sky-50 font-semibold text-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
  unpaid: 'bg-violet-50 font-semibold text-violet-800 dark:bg-violet-950/40 dark:text-violet-200',
  off: 'bg-muted/60 text-muted-foreground',
};

const ID_COLS = [
  { key: 'sl', label: 'SL', width: 40, sticky: true },
  { key: 'id', label: 'ID No', width: 88, sticky: true },
  { key: 'name', label: 'Name', width: 148, sticky: true },
  { key: 'designation', label: 'Designation', width: 124, sticky: false },
  { key: 'doj', label: 'DOJ', width: 84, sticky: false },
  { key: 'team', label: 'Team and Department', width: 188, sticky: false },
] as const;

const TOTAL_COLS = [
  { key: 'present', label: 'Present', width: 62 },
  { key: 'late', label: 'Late', width: 48 },
  { key: 'absent', label: 'Absent', width: 56 },
  { key: 'leave', label: 'Leave', width: 52 },
  { key: 'off', label: 'Weekly off/Holiday', width: 118 },
] as const;

function stickyLeft(index: number) {
  return ID_COLS.slice(0, index).reduce((sum, col) => sum + col.width, 0);
}

function AttendanceReportSheetSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-live="polite">
      <p className="text-xs text-muted-foreground">Loading attendance sheet…</p>
      <div className="overflow-hidden rounded-md border">
        <div className="flex gap-2 border-b bg-muted/50 px-2 py-2">
          <Skeleton className="h-4 w-8" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 min-w-24 flex-1" />
        </div>
        <div className="space-y-2 p-2">
          {Array.from({ length: 8 }).map((_, row) => (
            <div key={row} className="flex items-center gap-2">
              <Skeleton className="h-6 w-8" />
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-6 min-w-32 flex-1" />
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AttendanceReportSheet({
  report,
  loading,
}: {
  report: AttendanceReport | null;
  loading?: boolean;
}) {
  if (loading) {
    return <AttendanceReportSheetSkeleton />;
  }
  if (!report?.employees.length) {
    return (
      <p className="px-1 py-8 text-sm text-muted-foreground">
        No employees in this range.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="max-h-[min(70vh,760px)] overflow-auto rounded-md border">
        <table className="min-w-max border-separate border-spacing-0 text-[11px]">
          <thead>
            <tr>
              {ID_COLS.map((col, index) => (
                <th
                  key={col.key}
                  style={{
                    left: col.sticky ? stickyLeft(index) : undefined,
                    minWidth: col.width,
                    width: col.width,
                  }}
                  className={cn(
                    'sticky top-0 border-b border-r bg-muted px-2 py-1.5 text-left font-medium',
                    col.sticky ? 'z-30' : 'z-20',
                  )}
                >
                  {col.label}
                </th>
              ))}
              {report.dates.map((date) => {
                const weekend = attendanceReportWeekday(date) === 'Fri' || attendanceReportWeekday(date) === 'Sat';
                return (
                  <th
                    key={date}
                    title={date}
                    className={cn(
                      'sticky top-0 z-20 min-w-[72px] border-b border-r bg-muted px-1 py-1 text-center font-medium',
                      weekend && 'bg-muted',
                    )}
                  >
                    <div>{attendanceReportDateLabel(date)}</div>
                    <div className="text-[9px] font-normal text-muted-foreground">
                      {attendanceReportWeekday(date)}
                    </div>
                  </th>
                );
              })}
              {TOTAL_COLS.map((col) => (
                <th
                  key={col.key}
                  style={{ minWidth: col.width, width: col.width }}
                  className="sticky top-0 z-20 border-b border-l bg-muted px-1 py-1.5 text-center font-medium"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.employees.map((employee, rowIndex) => {
              const byDate = new Map(employee.days.map((day) => [day.date, day]));
              const rowBg = rowIndex % 2 === 0 ? 'bg-background' : 'bg-muted';
              const identity = [
                String(employee.serial),
                employee.idNo,
                employee.name,
                employee.designation || '—',
                formatJoinDate(employee.joiningDate),
                teamAndDepartment(employee.team, employee.department),
              ];
              const totals = [
                formatReportCount(employee.totals.present),
                String(employee.totals.late),
                formatReportCount(employee.totals.absent),
                formatReportCount(employee.totals.leave),
                String(employee.totals.off),
              ];
              return (
                <tr key={employee.employeeId}>
                  {identity.map((value, index) => (
                    <td
                      key={ID_COLS[index]!.key}
                      style={{
                        left: ID_COLS[index]!.sticky ? stickyLeft(index) : undefined,
                        minWidth: ID_COLS[index]!.width,
                        width: ID_COLS[index]!.width,
                      }}
                      className={cn(
                        'border-b border-r px-2 py-1 whitespace-nowrap',
                        ID_COLS[index]!.sticky && 'sticky z-10',
                        rowBg,
                        index === 2 && 'font-medium',
                      )}
                    >
                      {value}
                    </td>
                  ))}
                  {report.dates.map((date) => {
                    const cell = attendanceReportCell(byDate.get(date));
                    return (
                      <td
                        key={date}
                        className={cn(
                          'min-w-[72px] border border-border px-1 py-1 text-center leading-tight whitespace-nowrap',
                          rowBg,
                          TONE_CLASS[cell.tone],
                        )}
                      >
                        {cell.lines.filter(Boolean).map((line) => (
                          <div key={line}>{line}</div>
                        ))}
                      </td>
                    );
                  })}
                  {totals.map((value, index) => (
                    <td
                      key={TOTAL_COLS[index]!.key}
                      style={{
                        minWidth: TOTAL_COLS[index]!.width,
                        width: TOTAL_COLS[index]!.width,
                      }}
                      className={cn(
                        'border-b border-l px-1 py-1 text-center font-medium',
                        rowBg,
                      )}
                    >
                      {value}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span>Time = check-in</span>
        <span className="text-orange-700 dark:text-orange-300">Orange = late</span>
        <span className="text-teal-800 dark:text-teal-200">Teal = late considered</span>
        <span>W = weekly off</span>
        <span>HL = holiday</span>
        <span className="text-red-700 dark:text-red-300">A = absent</span>
        <span className="text-sky-800 dark:text-sky-200">CL / SL / AL = leave</span>
        <span>CL½ = half day</span>
        <span>Off = weekly off + holiday</span>
      </div>
    </div>
  );
}
