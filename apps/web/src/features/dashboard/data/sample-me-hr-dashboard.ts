import type {
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendanceLateConsideration,
  AttendancePeriodSummary,
  LeaveBalance,
  LeaveRequest,
  PayrollLine,
} from '@laam/types';

export const SAMPLE_ME_TODAY = {
  date: '2026-11-23',
  employeeId: 'me',
  employeeName: 'You',
  devicePin: '1001',
  status: 'present',
  scheduleLabel: '10:00 AM – 7:00 PM',
  checkInAt: '2026-11-23T10:24:00+06:00',
  checkOutAt: null,
  workedMinutes: 0,
  lateMinutes: 14,
  earlyLeaveMinutes: 0,
  overtimeMinutes: 0,
  isLate: true,
  isEarlyLeave: false,
  isOvertime: false,
  punchCount: 1,
  lateConsidered: true,
  lateConsiderationRemark: 'Traffic — considered',
  displayStatus: 'Late · considered',
} as AttendanceDailyRow;

export const SAMPLE_ME_SUMMARY = {
  from: '2026-11-01',
  to: '2026-11-23',
  employeeId: 'me',
  presentDays: 16,
  absentDays: 1,
  weekendDays: 4,
  lateCheckIns: 3,
  earlyCheckOuts: 1,
  totalWorkedMinutes: 7200,
  workingDays: 17,
  totalWorkingDays: 17,
  totalPresent: 16,
  totalAbsent: 1,
  totalApprovedLeave: 2,
  totalUnpaidLeave: 0,
  totalHalfDayLeave: 0,
  totalLate: 3,
  totalEarlyLeave: 1,
  earlyLeaveDays: 1,
  overtimeDays: 0,
  totalOvertimeMinutes: 0,
  extraDutyDays: 0,
} as AttendancePeriodSummary;

export function sampleMeDailyTrend(
  from: string,
  to: string,
): AttendanceDailyRow[] {
  const rows: AttendanceDailyRow[] = [];
  const start = new Date(`${from}T12:00:00+06:00`);
  const end = new Date(`${to}T12:00:00+06:00`);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const ymd = `${y}-${m}-${day}`;
    const dow = d.getDay();
    if (dow === 5 || dow === 6) {
      rows.push({
        date: ymd,
        employeeId: 'me',
        employeeName: 'You',
        devicePin: '1001',
        status: 'weekend',
        scheduleLabel: 'Off',
        checkInAt: null,
        checkOutAt: null,
        workedMinutes: 0,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
        isLate: false,
        isEarlyLeave: false,
        isOvertime: false,
        punchCount: 0,
        lateConsidered: false,
      } as AttendanceDailyRow);
      continue;
    }
    const late = day.endsWith('3') || day.endsWith('7');
    rows.push({
      date: ymd,
      employeeId: 'me',
      employeeName: 'You',
      devicePin: '1001',
      status: day.endsWith('5') ? 'leave' : 'present',
      scheduleLabel: '10:00 AM – 7:00 PM',
      checkInAt: late ? `${ymd}T10:20:00+06:00` : `${ymd}T09:58:00+06:00`,
      checkOutAt: `${ymd}T19:02:00+06:00`,
      workedMinutes: 540,
      lateMinutes: late ? 10 : 0,
      earlyLeaveMinutes: 0,
      overtimeMinutes: 0,
      isLate: late,
      isEarlyLeave: false,
      isOvertime: false,
      punchCount: 2,
      lateConsidered: late && day.endsWith('7'),
    } as AttendanceDailyRow);
  }
  return rows;
}

export const SAMPLE_ME_LEAVE_BALANCES = [
  {
    id: 'b1',
    employeeId: 'me',
    employeeName: 'You',
    leaveTypeId: 'casual',
    leaveTypeName: 'Casual',
    leaveTypeCode: 'casual',
    year: 2026,
    entitledDays: 10,
    usedDays: 3,
    pendingDays: 1,
    remainingDays: 6,
    entitlementOverride: false,
  },
  {
    id: 'b2',
    employeeId: 'me',
    employeeName: 'You',
    leaveTypeId: 'sick',
    leaveTypeName: 'Sick',
    leaveTypeCode: 'sick',
    year: 2026,
    entitledDays: 14,
    usedDays: 2,
    pendingDays: 0,
    remainingDays: 12,
    entitlementOverride: false,
  },
] as LeaveBalance[];

export const SAMPLE_ME_LEAVE_REQUESTS = [
  {
    id: 'lr1',
    employeeId: 'me',
    employeeName: 'You',
    devicePin: '1001',
    leaveTypeId: 'casual',
    leaveTypeName: 'Casual',
    leaveTypeCode: 'casual',
    requestedByUserId: 'u1',
    fromDate: '2026-11-25',
    toDate: '2026-11-25',
    dayPart: 'full',
    days: 1,
    reason: 'Family event',
    attachmentNames: [],
    attachmentUrls: [],
    status: 'pending_manager',
    reviewNote: null,
    reviewedByUserId: null,
    reviewedAt: null,
    createdAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
  },
] as LeaveRequest[];

export const SAMPLE_ME_LATE = [
  {
    id: 'lc1',
    employeeId: 'me',
    employeeName: 'You',
    devicePin: '1001',
    date: '2026-11-23',
    remark: 'Traffic',
    status: 'pending',
    createdByUserId: 'u1',
    createdAt: '2026-11-23T05:00:00.000Z',
    updatedAt: '2026-11-23T05:00:00.000Z',
    attachmentNames: [],
    attachmentUrls: [],
  },
] as AttendanceLateConsideration[];

export const SAMPLE_ME_PAYSLIP = {
  id: 'pl1',
  yearMonth: '2026-10',
  netBdt: 42500,
  lateCount: 2,
  latePenaltyBdt: 500,
  absentDays: 0,
  absentDeductionBdt: 0,
} as unknown as PayrollLine;

export const SAMPLE_ME_PROFILE = {
  id: 'me',
  name: 'Sample Employee',
  devicePin: '1001',
  department: 'Sales',
  designation: 'Executive',
  careerTrack: 'probation',
  careerTrackEndsOn: '2026-12-15',
  imageUrl: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
} as unknown as AttendanceEmployee;
