import type {
  HrAttendanceStatus,
  HrAttendanceTrend,
  HrRequestsOverview,
} from '@laam/types';

export const SAMPLE_HR_ATTENDANCE_STATUS: HrAttendanceStatus = {
  date: '2026-11-22',
  present: 42,
  absent: 3,
  late: 5,
  earlyLeave: 2,
  onLeave: 4,
  lateConsidered: 2,
  leavePending: 3,
  lateConsiderPending: 2,
  correctionPending: 1,
  expected: 49,
};

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function eachYmd(from: string, to: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${from}T12:00:00+06:00`);
  const end = new Date(`${to}T12:00:00+06:00`);
  while (cursor <= end) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayLabel(ymd: string): string {
  const [, month, day] = ymd.split('-');
  const weekday =
    WEEKDAYS[new Date(`${ymd}T12:00:00+06:00`).getDay()] ?? '';
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? month}\n${weekday}`;
}

/** One point per calendar day in the range (matches live API). */
export function sampleHrAttendanceTrend(
  from = '2026-11-01',
  to = '2026-11-22',
): HrAttendanceTrend {
  const dates = eachYmd(from, to);
  const points = dates.map((date, index) => {
    const weekday = new Date(`${date}T12:00:00+06:00`).getDay();
    const isWeekend = weekday === 5 || weekday === 6; // Fri/Sat (BD)
    if (isWeekend) {
      return {
        date,
        label: dayLabel(date),
        present: 0,
        absent: 0,
        late: 0,
        leave: 0,
        duty: 0,
        presentRate: 0,
        absentRate: 0,
        lateRate: 0,
      };
    }
    const duty = 45 + (index % 3);
    const leave = 1 + (index % 4);
    const late = 2 + (index % 5);
    const absent = index % 3 === 0 ? 2 : 1;
    const present = Math.max(0, duty - leave - absent);
    const rate = (part: number, whole: number) =>
      whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
    return {
      date,
      label: dayLabel(date),
      present,
      absent,
      late,
      leave,
      duty,
      presentRate: rate(present, duty),
      absentRate: rate(absent, duty),
      lateRate: rate(late, duty),
    };
  });

  const totals = points.reduce(
    (acc, point) => {
      acc.present += point.present;
      acc.absent += point.absent;
      acc.late += point.late;
      acc.leave += point.leave;
      acc.duty += point.duty;
      return acc;
    },
    { present: 0, absent: 0, late: 0, leave: 0, duty: 0 },
  );

  return {
    from,
    to,
    sample: true,
    points,
    totals,
  };
}

export const SAMPLE_HR_ATTENDANCE_TREND: HrAttendanceTrend =
  sampleHrAttendanceTrend();

export const SAMPLE_HR_REQUESTS_OVERVIEW: HrRequestsOverview = {
  from: '2026-11-01',
  to: '2026-11-22',
  sample: true,
  sections: [
    {
      id: 'leave',
      label: 'Leave requests',
      total: 14,
      href: '/dashboard/hr/leave',
      items: [
        {
          id: 'l1',
          kind: 'leave',
          kindLabel: 'Leave',
          employeeId: 'e1',
          employeeName: 'Rafi Hasan',
          summary: 'Casual: 2026-11-24 (1d)',
          detail: 'Family function in hometown',
          status: 'pending',
          createdAt: '2026-11-22T04:00:00.000Z',
          href: '/dashboard/hr/leave',
        },
        {
          id: 'l2',
          kind: 'leave',
          kindLabel: 'Leave',
          employeeId: 'e4',
          employeeName: 'Sadia Rahman',
          summary: 'Sick: 2026-11-20 → 2026-11-21 (2d)',
          detail: 'Fever and doctor visit',
          status: 'approved',
          createdAt: '2026-11-19T08:00:00.000Z',
          href: '/dashboard/hr/leave',
        },
      ],
    },
    {
      id: 'late_consider',
      label: 'Late consider',
      total: 7,
      href: '/dashboard/hr/leave?tab=late',
      items: [
        {
          id: 'lc1',
          kind: 'late_consider',
          kindLabel: 'Late consider',
          employeeId: 'e2',
          employeeName: 'Nusrat Jahan',
          summary: 'Late consider · 2026-11-22',
          detail: 'Traffic jam on airport road',
          status: 'pending',
          createdAt: '2026-11-22T03:10:00.000Z',
          href: '/dashboard/hr/leave?tab=late',
        },
        {
          id: 'lc2',
          kind: 'late_consider',
          kindLabel: 'Late consider',
          employeeId: 'e5',
          employeeName: 'Karim Ali',
          summary: 'Late consider · 2026-11-18',
          detail: 'Child school admission',
          status: 'approved',
          createdAt: '2026-11-18T05:00:00.000Z',
          href: '/dashboard/hr/leave?tab=late',
        },
      ],
    },
    {
      id: 'correction',
      label: 'Attendance correction',
      total: 4,
      href: '/dashboard/hr/corrections',
      items: [
        {
          id: 'c1',
          kind: 'correction',
          kindLabel: 'Correction',
          employeeId: 'e3',
          employeeName: 'Karim Ali',
          summary: 'Punch fix · 2026-11-21',
          detail: 'Forgot to punch out',
          status: 'pending',
          createdAt: '2026-11-21T12:00:00.000Z',
          href: '/dashboard/hr/corrections',
        },
      ],
    },
    {
      id: 'manual_punch',
      label: 'Manual punch',
      total: 9,
      href: '/dashboard/hr/attendance',
      items: [
        {
          id: 'm1',
          kind: 'manual_punch',
          kindLabel: 'Manual punch',
          employeeId: 'e6',
          employeeName: 'Imran Hossain',
          summary: 'Manual punch · 22 Nov 2026, 09:05',
          detail: 'Device offline — HR entry',
          status: 'recorded',
          createdAt: '2026-11-22T03:05:00.000Z',
          href: '/dashboard/hr/attendance',
        },
        {
          id: 'm2',
          kind: 'manual_punch',
          kindLabel: 'Manual punch',
          employeeId: 'e7',
          employeeName: 'Fahim Reza',
          summary: 'Manual punch · 21 Nov 2026, 18:02',
          detail: null,
          status: 'recorded',
          createdAt: '2026-11-21T12:02:00.000Z',
          href: '/dashboard/hr/attendance',
        },
      ],
    },
  ],
};
