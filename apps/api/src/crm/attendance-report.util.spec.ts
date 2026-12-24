import { attendanceReportTotals } from './attendance-report.util';
import type { AttendanceDailyRow } from '@laam/types';

function day(
  partial: Partial<AttendanceDailyRow> & Pick<AttendanceDailyRow, 'status'>,
): AttendanceDailyRow {
  return {
    date: '2026-12-01',
    employeeId: 'e1',
    employeeName: 'Rafi',
    devicePin: '1001',
    scheduleLabel: 'Day',
    checkInAt: null,
    checkOutAt: null,
    workedMinutes: 0,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    isLate: false,
    isEarlyLeave: false,
    punchCount: 0,
    ...partial,
  };
}

describe('attendanceReportTotals', () => {
  it('counts half-day leave and the worked half separately', () => {
    const totals = attendanceReportTotals([
      day({
        status: 'present',
        isLate: true,
        leaveDayPart: 'pm',
        leaveRequestStatus: 'approved',
      }),
      day({
        status: 'leave',
        leaveDayPart: 'am',
        leaveRequestStatus: 'approved',
        halfDayAbsent: true,
      }),
      day({ status: 'absent' }),
      day({ status: 'weekend' }),
      day({ status: 'holiday' }),
      day({ status: 'upcoming' }),
    ]);

    expect(totals).toEqual({
      present: 0.5,
      late: 1,
      absent: 1.5,
      leave: 1,
      off: 2,
    });
  });
});
