import type { AttendanceDailyRow, AttendanceReport } from '@laam/types';

export type AttendanceReportCellTone =
  | 'blank'
  | 'present'
  | 'late'
  | 'considered'
  | 'absent'
  | 'leave'
  | 'unpaid'
  | 'off';

export type AttendanceReportCell = {
  lines: string[];
  tone: AttendanceReportCellTone;
};

const KNOWN_LEAVE_CODES: Record<string, string> = {
  casual: 'CL',
  sick: 'SL',
  annual: 'AL',
  lwp: 'UL',
};

export function attendanceLeaveCode(
  code?: string | null,
  name?: string | null,
): string {
  const raw = code?.trim().toLowerCase() ?? '';
  if (raw && KNOWN_LEAVE_CODES[raw]) return KNOWN_LEAVE_CODES[raw];
  if (raw) return raw.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase() || 'L';
  const fromName = name?.trim();
  if (!fromName) return 'L';
  return fromName.slice(0, 3).toUpperCase();
}

function checkInHm(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(iso));
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '';
  const period = (parts.find((part) => part.type === 'dayPeriod')?.value ?? '')
    .replace(/\./g, '')
    .toUpperCase();
  if (!hour || !minute || (period !== 'AM' && period !== 'PM')) return '';
  return `${hour}:${minute} ${period}`;
}

function approvedHalf(row: AttendanceDailyRow): boolean {
  return (
    row.leaveRequestStatus === 'approved' &&
    (row.leaveDayPart === 'am' || row.leaveDayPart === 'pm')
  );
}

export function attendanceReportCell(
  row: AttendanceDailyRow | undefined,
): AttendanceReportCell {
  if (!row || row.status === 'not_employed' || row.status === 'upcoming') {
    return { lines: [], tone: 'blank' };
  }
  if (row.status === 'weekend' || row.status === 'no_shift') {
    return { lines: ['W'], tone: 'off' };
  }
  if (row.status === 'holiday') {
    return { lines: ['HL'], tone: 'off' };
  }

  const code = attendanceLeaveCode(row.leaveTypeCode, row.leaveTypeName);
  const leaveTone: AttendanceReportCellTone = row.leaveIsUnpaid ? 'unpaid' : 'leave';

  if (row.status === 'leave') {
    if (approvedHalf(row)) {
      return {
        lines: [`${code}½`, row.halfDayAbsent ? 'A½' : ''],
        tone: leaveTone,
      };
    }
    return { lines: [code], tone: leaveTone };
  }

  if (row.status === 'present') {
    const time = checkInHm(row.checkInAt) || 'P';
    if (approvedHalf(row)) {
      return { lines: [`${code}½`, time], tone: leaveTone };
    }
    return {
      lines: [time],
      tone: row.isLate ? (row.lateConsidered ? 'considered' : 'late') : 'present',
    };
  }

  if (row.status === 'absent') return { lines: ['A'], tone: 'absent' };
  return { lines: [], tone: 'blank' };
}

export function formatReportCount(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatJoinDate(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function teamAndDepartment(
  team: string | null | undefined,
  department: string | null | undefined,
): string {
  const parts = [team?.trim(), department?.trim()].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

export function attendanceReportMonthLabel(ymd: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    month: 'short',
  }).format(new Date(`${ymd}T12:00:00+06:00`));
}

export function attendanceReportDateLabel(ymd: string): string {
  return `${ymd.slice(8, 10)} ${attendanceReportMonthLabel(ymd)}`;
}

export function attendanceReportWeekday(ymd: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'short',
  }).format(new Date(`${ymd}T12:00:00+06:00`));
}

export function attendanceReportExcelSheet(report: AttendanceReport): {
  headers: Array<{ value: string; style: 'header' }>;
  rows: Array<Array<{ value: string; style: 'text' | 'present' | 'late' | 'considered' | 'absent' | 'leave' | 'unpaid' | 'off' | 'total' }>>;
  columnWidths: number[];
} {
  const headers = [
    'SL',
    'ID No',
    'Name',
    'Designation',
    'DOJ',
    'Team and Department',
    ...report.dates.map((date) => `${attendanceReportDateLabel(date)}\n${attendanceReportWeekday(date)}`),
    'Present',
    'Late',
    'Absent',
    'Leave',
    'Weekly off/Holiday',
  ].map((value) => ({ value, style: 'header' as const }));

  const rows = report.employees.map((employee) => {
    const byDate = new Map(employee.days.map((day) => [day.date, day]));
    return [
      { value: String(employee.serial), style: 'text' as const },
      { value: employee.idNo, style: 'text' as const },
      { value: employee.name, style: 'text' as const },
      { value: employee.designation || '', style: 'text' as const },
      { value: formatJoinDate(employee.joiningDate), style: 'text' as const },
      { value: teamAndDepartment(employee.team, employee.department), style: 'text' as const },
      ...report.dates.map((date) => {
        const cell = attendanceReportCell(byDate.get(date));
        return {
          value: cell.lines.filter(Boolean).join('\n'),
          style: cell.tone === 'blank' ? ('text' as const) : cell.tone,
        };
      }),
      { value: formatReportCount(employee.totals.present), style: 'total' as const },
      { value: String(employee.totals.late), style: 'total' as const },
      { value: formatReportCount(employee.totals.absent), style: 'total' as const },
      { value: formatReportCount(employee.totals.leave), style: 'total' as const },
      { value: String(employee.totals.off), style: 'total' as const },
    ];
  });
  const columnWidths = [
    28,
    72,
    120,
    96,
    64,
    150,
    ...report.dates.map(() => 70),
    52,
    42,
    52,
    48,
    96,
  ];
  return { headers, rows, columnWidths };
}
