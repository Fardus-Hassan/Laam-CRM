import {
  ATTENDANCE_TIMEZONE,
  buildAttendanceTodayAlerts,
  buildDailyRow,
  clampRangeToToday,
  eachDateInclusive,
  FALLBACK_ATTENDANCE_POLICY,
  formatHmAmPm,
  isPastAttendanceAlertCutoff,
  summarizeDailyRows,
} from './attendance-daily.util';

describe('attendance-daily.util', () => {
  it('formats schedule times as AM/PM', () => {
    expect(formatHmAmPm('10:00')).toBe('10:00 AM');
    expect(formatHmAmPm('19:00')).toBe('7:00 PM');
    expect(ATTENDANCE_TIMEZONE).toBe('Asia/Dhaka');
  });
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

  it('clamps range to today and rejects fully-future ranges', () => {
    const now = new Date('2026-09-10T06:00:00.000Z');
    expect(
      clampRangeToToday('2026-09-01', '2026-09-30', 'Asia/Dhaka', now),
    ).toEqual({ from: '2026-09-01', to: '2026-09-10' });
    expect(
      clampRangeToToday('2026-10-01', '2026-10-31', 'Asia/Dhaka', now),
    ).toBeNull();
    expect(
      clampRangeToToday('2026-08-01', '2026-08-31', 'Asia/Dhaka', now),
    ).toEqual({ from: '2026-08-01', to: '2026-08-31' });
  });

  it('opens alert window after work-start + grace', () => {
    const policy = {
      workStartTime: '10:00',
      lateGraceMinutes: 10,
    };
    expect(
      isPastAttendanceAlertCutoff(policy, new Date('2026-09-10T03:00:00.000Z')),
    ).toBe(false); // 09:00 BD
    expect(
      isPastAttendanceAlertCutoff(policy, new Date('2026-09-10T04:10:00.000Z')),
    ).toBe(true); // 10:10 BD
  });

  it('builds today late/absent/early-leave alert items', () => {
    const lateAndEarly = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [
        new Date('2026-09-10T04:30:00.000Z'),
        new Date('2026-09-10T12:00:00.000Z'),
      ],
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        lateGraceMinutes: 0,
        earlyLeaveGraceMinutes: 0,
        weekendDays: [],
      },
    });
    const absent = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e2',
      employeeName: 'Nila',
      devicePin: '1002',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
    });
    const alerts = buildAttendanceTodayAlerts(
      [lateAndEarly, absent],
      '2026-09-10',
      { alertWindowOpen: true },
    );
    expect(alerts.lateCount).toBe(1);
    expect(alerts.absentCount).toBe(1);
    expect(alerts.earlyLeaveCount).toBe(1);
    expect(alerts.total).toBe(3);
    expect(alerts.badgeCount).toBe(3);
    expect(alerts.items.map((i) => i.kind).sort()).toEqual([
      'absent',
      'early_leave',
      'late',
    ]);

    const preview = buildAttendanceTodayAlerts(
      [lateAndEarly, absent],
      '2026-09-10',
      { alertWindowOpen: false },
    );
    expect(preview.total).toBe(3);
    expect(preview.badgeCount).toBe(1); // early leave only before grace
  });

  it('marks AM leave as leave when only morning punches exist', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [new Date('2026-09-09T04:00:00.000Z')], // 10:00 BD — morning
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        workStartTime: '10:00',
        workEndTime: '19:00',
      },
      leaveDayPart: 'am',
    });
    expect(row.status).toBe('leave');
  });

  it('marks AM leave as present when afternoon punch exists', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [new Date('2026-09-09T09:00:00.000Z')], // 15:00 BD — afternoon
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        workStartTime: '10:00',
        workEndTime: '19:00',
        lateGraceMinutes: 0,
      },
      leaveDayPart: 'am',
    });
    expect(row.status).toBe('present');
    expect(row.isLate).toBe(true);
  });

  it('marks PM leave as present with morning check-in and early vs midday', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [
        new Date('2026-09-09T04:00:00.000Z'), // 10:00 BD
        new Date('2026-09-09T07:00:00.000Z'), // 13:00 BD before midday 14:30
      ],
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        workStartTime: '10:00',
        workEndTime: '19:00',
        lateGraceMinutes: 0,
        earlyLeaveGraceMinutes: 0,
      },
      leaveDayPart: 'pm',
    });
    expect(row.status).toBe('present');
    expect(row.isEarlyLeave).toBe(true);
  });
});
