import {
  applyEmploymentWindow,
  ATTENDANCE_TIMEZONE,
  buildAttendanceTodayAlerts,
  floorCountsFromDailyRows,
  buildDailyRow,
  clampRangeToToday,
  eachDateInclusive,
  FALLBACK_ATTENDANCE_POLICY,
  formatHmAmPm,
  isOvernightHm,
  isPastAttendanceAlertCutoff,
  isPastLastWorkingDay,
  selectPunchesForWorkDay,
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

  it('detects overtime after schedule end', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [
        // 10:00 BD = 04:00Z, 20:00 BD = 14:00Z (1h past 19:00 end)
        new Date('2026-09-09T04:00:00.000Z'),
        new Date('2026-09-09T14:00:00.000Z'),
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
    expect(row.isEarlyLeave).toBe(false);
    expect(row.isOvertime).toBe(true);
    expect(row.overtimeMinutes).toBe(60);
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
    expect(summary.totalPresent).toBe(summary.presentDays);
    expect(summary.totalAbsent).toBe(summary.absentDays);
    expect(summary.totalLate).toBe(summary.lateCheckIns);
    expect(summary.totalEarlyLeave).toBe(summary.earlyCheckOuts);
    expect(summary.earlyLeaveDays).toBe(summary.earlyCheckOuts);
    expect(summary.overtimeDays).toBe(0);
    expect(summary.totalOvertimeMinutes).toBe(0);
  });

  it('sets displayStatus for out-of-office and leave overlays', () => {
    const absent = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
    });
    expect(absent.status).toBe('absent');
    expect(absent.displayStatus).toBe('Out · Absent');

    const pending = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
      leaveMeta: {
        dayPart: 'full',
        leaveTypeName: 'Sick Leave',
        leaveTypeCode: 'sick',
        isUnpaid: false,
        requestStatus: 'pending',
      },
    });
    expect(pending.status).toBe('absent');
    expect(pending.displayStatus).toBe('Out · Sick Leave · Applied');

    const approved = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
      leaveDayPart: 'full',
      leaveMeta: {
        dayPart: 'full',
        leaveTypeName: 'Sick Leave',
        leaveTypeCode: 'sick',
        isUnpaid: false,
        requestStatus: 'approved',
      },
    });
    expect(approved.status).toBe('leave');
    expect(approved.leaveTypeCode).toBe('sick');
    expect(approved.displayStatus).toBe('Out · Sick Leave · Approved');
  });

  it('counts TAL / TUL / THDL in period summary', () => {
    const paidFull = buildDailyRow({
      date: '2026-09-07',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
      leaveDayPart: 'full',
      leaveMeta: {
        dayPart: 'full',
        leaveTypeName: 'Casual',
        isUnpaid: false,
        requestStatus: 'approved',
      },
    });
    const unpaidHalf = buildDailyRow({
      date: '2026-09-08',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
      leaveDayPart: 'am',
      leaveMeta: {
        dayPart: 'am',
        leaveTypeName: 'Unpaid',
        isUnpaid: true,
        requestStatus: 'approved',
      },
    });
    const pendingOnly = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1',
      punches: [],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
      leaveMeta: {
        dayPart: 'full',
        leaveTypeName: 'Sick',
        isUnpaid: false,
        requestStatus: 'pending',
      },
    });
    const summary = summarizeDailyRows(
      [paidFull, unpaidHalf, pendingOnly],
      '2026-09-07',
      '2026-09-09',
    );
    expect(summary.totalApprovedLeave).toBe(1);
    expect(summary.totalUnpaidLeave).toBe(0.5);
    expect(summary.totalHalfDayLeave).toBe(1);
    expect(summary.totalAbsent).toBe(1); // pending stays unauthorized absent
    expect(summary.totalWorkingDays).toBe(3);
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

  it('counts expected present and leave for today floor', () => {
    const present = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e3',
      employeeName: 'Karim',
      devicePin: '1003',
      punches: [new Date('2026-09-10T04:05:00.000Z')],
      policy: { ...FALLBACK_ATTENDANCE_POLICY, weekendDays: [] },
    });
    const weekend = buildDailyRow({
      date: '2026-09-11',
      employeeId: 'e3',
      employeeName: 'Karim',
      devicePin: '1003',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
    });
    const late = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e4',
      employeeName: 'Rafi',
      devicePin: '1004',
      punches: [new Date('2026-09-10T04:30:00.000Z')],
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        weekendDays: [],
        lateGraceMinutes: 0,
      },
    });
    const counts = floorCountsFromDailyRows([present, late, weekend], '2026-09-10');
    expect(late.isLate).toBe(true);
    expect(counts.expectedCount).toBe(2);
    expect(counts.inCount).toBe(2);
    expect(counts.presentCount).toBe(1);
    expect(counts.presentCount + counts.onLeaveCount).toBeLessThanOrEqual(
      counts.expectedCount,
    );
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
    expect(row.halfDayAbsent).toBe(false);
  });

  it('flags the missing other half of a half-day leave as 0.5 absent once the day is over', () => {
    const base = {
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [] as Date[],
      policy: FALLBACK_ATTENDANCE_POLICY,
      leaveDayPart: 'am' as const,
    };
    const open = buildDailyRow(base);
    expect(open.halfDayAbsent).toBe(false);

    const closed = buildDailyRow({ ...base, dayClosed: true });
    expect(closed.status).toBe('leave');
    expect(closed.halfDayAbsent).toBe(true);

    const summary = summarizeDailyRows([closed], '2026-09-09', '2026-09-09');
    expect(summary.totalAbsent).toBe(0.5);
    expect(summary.totalApprovedLeave).toBe(0.5);

    const worked = buildDailyRow({
      ...base,
      dayClosed: true,
      punches: [new Date('2026-09-09T09:00:00.000Z')], // 15:00 BD
    });
    expect(worked.status).toBe('present');
    expect(worked.halfDayAbsent).toBe(false);
  });

  it('isPastLastWorkingDay is true only after the exit date', () => {
    expect(isPastLastWorkingDay(null, '2026-09-10')).toBe(false);
    expect(isPastLastWorkingDay('2026-09-10', '2026-09-10')).toBe(false);
    expect(isPastLastWorkingDay('2026-09-10', '2026-09-11')).toBe(true);
    expect(isPastLastWorkingDay('2026-09-10', '2026-09-09')).toBe(false);
  });

  it('marks days outside the employment window as not employed (not absent)', () => {
    const absent = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
    });
    expect(absent.status).toBe('absent');

    const beforeJoin = applyEmploymentWindow(absent, { joiningDate: '2026-09-15' });
    expect(beforeJoin.status).toBe('not_employed');
    const afterExit = applyEmploymentWindow(absent, { lastWorkingDate: '2026-09-05' });
    expect(afterExit.status).toBe('not_employed');
    const inside = applyEmploymentWindow(absent, {
      joiningDate: '2026-09-01',
      lastWorkingDate: '2026-09-09',
    });
    expect(inside.status).toBe('absent');

    const summary = summarizeDailyRows([beforeJoin], '2026-09-09', '2026-09-09');
    expect(summary.totalAbsent).toBe(0);
    expect(summary.totalWorkingDays).toBe(0);

    const punched = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [new Date('2026-09-09T04:00:00.000Z')],
      policy: FALLBACK_ATTENDANCE_POLICY,
    });
    expect(
      applyEmploymentWindow(punched, { joiningDate: '2026-09-15' }).status,
    ).toBe('present');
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

  it('marks roster off day as no_shift when no punches', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
      isRosterOff: true,
    });
    expect(row.status).toBe('no_shift');
    expect(row.scheduleLabel).toBe('Off (roster)');
  });

  it('marks roster off day as present when they punched anyway', () => {
    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [new Date('2026-09-09T04:30:00.000Z')],
      policy: FALLBACK_ATTENDANCE_POLICY,
      isRosterOff: true,
    });
    expect(row.status).toBe('present');
  });

  it('marks weekend as absent when explicitly rostered on duty', () => {
    const row = buildDailyRow({
      date: '2026-09-11', // Friday BD weekend default
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
      rosteredOnDuty: true,
    });
    expect(row.status).toBe('absent');
  });

  it('marks a holiday as absent when that date is rostered on duty', () => {
    const row = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
      isHoliday: true,
      rosteredOnDuty: true,
    });
    expect(row.status).toBe('absent');
  });

  it('keeps holiday status when the holiday is not rostered on duty', () => {
    const row = buildDailyRow({
      date: '2026-09-10',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches: [],
      policy: FALLBACK_ATTENDANCE_POLICY,
      isHoliday: true,
    });
    expect(row.status).toBe('holiday');
  });

  it('keeps weekend status when not rostered on duty', () => {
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

  it('attributes overnight checkout on next calendar morning to duty day', () => {
    expect(isOvernightHm('22:00', '06:00')).toBe(true);
    const punches = selectPunchesForWorkDay({
      date: '2026-09-09',
      workStartTime: '22:00',
      workEndTime: '06:00',
      // Asia/Dhaka = UTC+6:
      // 2026-09-09 22:30 BD = 2026-09-09T16:30:00Z
      // 2026-09-10 05:45 BD = 2026-09-09T23:45:00Z
      punches: [
        new Date('2026-09-09T16:30:00.000Z'), // 22:30 BD
        new Date('2026-09-10T00:00:00.000Z'), // 06:00 BD next morning
      ],
    });
    expect(punches).toHaveLength(2);

    const row = buildDailyRow({
      date: '2026-09-09',
      employeeId: 'e1',
      employeeName: 'Rafi',
      devicePin: '1001',
      punches,
      policy: {
        ...FALLBACK_ATTENDANCE_POLICY,
        workStartTime: '22:00',
        workEndTime: '06:00',
        lateGraceMinutes: 0,
        earlyLeaveGraceMinutes: 0,
      },
      rosteredOnDuty: true,
    });
    expect(row.status).toBe('present');
    expect(row.checkOutAt).toBeTruthy();
    expect(row.workedMinutes).toBeGreaterThan(0);
    expect(row.isEarlyLeave).toBe(false);
    expect(row.isLate).toBe(true); // 30 min after 22:00
  });

  it('excludes previous overnight checkout from next day shift', () => {
    const punches = selectPunchesForWorkDay({
      date: '2026-09-10',
      workStartTime: '09:00',
      workEndTime: '17:00',
      previousOvernightEndTime: '06:00',
      punches: [
        new Date('2026-09-09T23:45:00.000Z'), // 05:45 BD Sep 10 — night checkout
        new Date('2026-09-10T04:00:00.000Z'), // 10:00 BD Sep 10 — day check-in
      ],
    });
    expect(punches).toHaveLength(1);
    expect(punches[0]!.toISOString()).toBe('2026-09-10T04:00:00.000Z');
  });
});
