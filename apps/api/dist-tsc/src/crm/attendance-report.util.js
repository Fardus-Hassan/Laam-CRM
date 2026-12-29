"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attendanceReportTotals = attendanceReportTotals;
function halfLeave(row) {
    return (row.leaveRequestStatus === 'approved' &&
        (row.leaveDayPart === 'am' || row.leaveDayPart === 'pm'));
}
function attendanceReportTotals(days) {
    let present = 0;
    let late = 0;
    let absent = 0;
    let leave = 0;
    let off = 0;
    for (const row of days) {
        if (row.status === 'not_employed' || row.status === 'upcoming')
            continue;
        if (row.status === 'weekend' ||
            row.status === 'holiday' ||
            row.status === 'no_shift') {
            off += 1;
            continue;
        }
        if (row.status === 'leave') {
            leave += halfLeave(row) ? 0.5 : 1;
            if (row.halfDayAbsent)
                absent += 0.5;
            continue;
        }
        if (row.status === 'present') {
            present += halfLeave(row) ? 0.5 : 1;
            if (halfLeave(row))
                leave += 0.5;
            if (row.isLate)
                late += 1;
            continue;
        }
        if (row.status === 'absent')
            absent += 1;
    }
    return { present, late, absent, leave, off };
}
