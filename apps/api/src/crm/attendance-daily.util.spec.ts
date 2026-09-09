import {
  buildDailyRow,
  eachDateInclusive,
  FALLBACK_ATTENDANCE_POLICY,
  summarizeDailyRows,
} from './attendance-daily.util';

describe('attendance-daily.util', () => {
  it('marks weekend with no punches', () => {
    const row = buildDailyRow({
      date: '2026-09-11',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
    });
    expect(row.status).toBe('weekend');
  });

  it('detects late check-in and early leave', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [
        new Date('2026-09-09T04:30:00.000Z'),
        new Date('2026-09-09T12:00:00.000Z'),
      ],
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        workStartTime: '10:00',
        workEndTime: '19:00',
        lateGraceMinutes: 0,
        earlyLeaveGraceMinutes: 0,
      },
    });
    expect(row.status).toBe('present');
    expect(row.isLate).toBe(true);
    expect(row.lateMinutes).toBe(30);
    expect(row.isEarlyLeave).toBe(true);
    expect(row.earlyLeaveMinutes).toBe(60);
  });

  it('summarizes a period', () => {
    const dates = eachDateInclusive('2026-09-01', '2026-09-03');
    expect(dates).toEqual(['2026-09-01', '2026-09-02', '2026-09-03']);
    const rows = dates.map((date) =>
      buildDailyRow({
        date,
        employeeId: 'e1',
        employeeName: 'Rafi',
        devicePin: '1',
        punches: [],
        policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [5, 6] },
      }),
    );
    const summary = summarizeDailyRows(rows, '2026-09-01', '2026-09-03');
    expect(summary.absentDays + summary.weekendDays).toBe(3);
  });
});
