"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ATTENDANCE_TIMEZONE = exports.FALLBACK_ATTENDANCE_POLICY = void 0;
exports.formatHmAmPm = formatHmAmPm;
exports.formatDateInTimeZone = formatDateInTimeZone;
exports.weekdayInTimeZone = weekdayInTimeZone;
exports.eachDateInclusive = eachDateInclusive;
exports.clampRangeToToday = clampRangeToToday;
exports.isOvernightHm = isOvernightHm;
exports.addDaysYmd = addDaysYmd;
exports.punchOffsetFromAnchor = punchOffsetFromAnchor;
exports.selectPunchesForWorkDay = selectPunchesForWorkDay;
exports.localMinutesOfDay = localMinutesOfDay;
exports.buildDailyRow = buildDailyRow;
exports.isPastLastWorkingDay = isPastLastWorkingDay;
exports.applyEmploymentWindow = applyEmploymentWindow;
exports.summarizeDailyRows = summarizeDailyRows;
exports.isPastAttendanceAlertCutoff = isPastAttendanceAlertCutoff;
exports.floorCountsFromDailyRows = floorCountsFromDailyRows;
exports.buildAttendanceTodayAlerts = buildAttendanceTodayAlerts;
exports.FALLBACK_ATTENDANCE_POLICY = {
    workStartTime: '10:00',
    workEndTime: '19:00',
    lateGraceMinutes: 10,
    earlyLeaveGraceMinutes: 10,
    weekendDays: [5, 6],
    timezone: 'Asia/Dhaka',
};
/** Product default — Bangladesh local time (no per-org timezone picker). */
exports.ATTENDANCE_TIMEZONE = 'Asia/Dhaka';
function pad2(n) {
    return String(n).padStart(2, '0');
}
/** HH:mm (24h) → 12h AM/PM label for UI. */
function formatHmAmPm(hm) {
    const [hRaw, mRaw] = hm.split(':');
    const hour = Number(hRaw);
    const minute = Number(mRaw);
    if (!Number.isFinite(hour) || !Number.isFinite(minute))
        return hm;
    const period = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 || 12;
    return `${h12}:${pad2(minute)} ${period}`;
}
/** Format a Date as YYYY-MM-DD in a given IANA timezone. */
function formatDateInTimeZone(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
}
function weekdayInTimeZone(dateYmd, timeZone) {
    // Noon UTC keeps the calendar date stable across host timezones for most zones.
    const probe = new Date(`${dateYmd}T12:00:00.000Z`);
    const weekday = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short',
    }).format(probe);
    const map = {
        Sun: 0,
        Mon: 1,
        Tue: 2,
        Wed: 3,
        Thu: 4,
        Fri: 5,
        Sat: 6,
    };
    return map[weekday] ?? probe.getUTCDay();
}
function eachDateInclusive(fromYmd, toYmd) {
    const out = [];
    const start = new Date(`${fromYmd}T00:00:00.000Z`);
    const end = new Date(`${toYmd}T00:00:00.000Z`);
    for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
        const d = new Date(t);
        out.push(`${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`);
    }
    return out;
}
/**
 * Cap `to` at today in the policy timezone so future calendar days
 * are never treated as absent. Returns null when the whole range is still future.
 */
function clampRangeToToday(fromYmd, toYmd, timeZone, now = new Date()) {
    const today = formatDateInTimeZone(now, timeZone);
    const to = toYmd > today ? today : toYmd;
    if (fromYmd > to)
        return null;
    return { from: fromYmd, to };
}
function parseHmToMinutes(hm) {
    const [h, m] = hm.split(':').map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
}
/** True when end is at/before start (e.g. 22:00–06:00). */
function isOvernightHm(startTime, endTime) {
    return parseHmToMinutes(endTime) <= parseHmToMinutes(startTime);
}
function addDaysYmd(ymd, days) {
    const d = new Date(`${ymd}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
/**
 * Minutes from local midnight of `anchorYmd` to `punch` in timezone.
 * Next-calendar-day punches (overnight checkout) become 24h+ offsets.
 */
function punchOffsetFromAnchor(punch, anchorYmd, timeZone) {
    const punchYmd = formatDateInTimeZone(punch, timeZone);
    const mins = localMinutesOfDay(punch, timeZone);
    if (punchYmd === anchorYmd)
        return mins;
    const anchor = new Date(`${anchorYmd}T00:00:00.000Z`).getTime();
    const punchDay = new Date(`${punchYmd}T00:00:00.000Z`).getTime();
    const dayDiff = Math.round((punchDay - anchor) / 86_400_000);
    return dayDiff * 24 * 60 + mins;
}
/**
 * Select punches that belong to a scheduled work day.
 * Overnight: [date@start … nextDay@end]. Same-day: calendar date, excluding
 * early-morning punches that close the previous overnight shift.
 */
function selectPunchesForWorkDay(input) {
    const startMin = parseHmToMinutes(input.workStartTime);
    const endMin = parseHmToMinutes(input.workEndTime);
    const overnight = endMin <= startMin;
    const nextDay = addDaysYmd(input.date, 1);
    const prevEnd = input.previousOvernightEndTime
        ? parseHmToMinutes(input.previousOvernightEndTime)
        : null;
    return input.punches
        .filter((p) => {
        const d = formatDateInTimeZone(p, exports.ATTENDANCE_TIMEZONE);
        const m = localMinutesOfDay(p, exports.ATTENDANCE_TIMEZONE);
        if (overnight) {
            if (d === input.date && m >= startMin)
                return true;
            if (d === nextDay && m <= endMin)
                return true;
            return false;
        }
        if (d !== input.date)
            return false;
        // Belong to previous overnight checkout window — not this day's duty.
        if (prevEnd != null && m <= prevEnd)
            return false;
        return true;
    })
        .sort((a, b) => a.getTime() - b.getTime());
}
/** Minutes from local midnight for a Date in timezone. */
function localMinutesOfDay(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    // en-GB can return 24 for midnight in some engines
    const h = hour === 24 ? 0 : hour;
    return h * 60 + minute;
}
function buildDailyRow(input) {
    const policy = {
        ...exports.FALLBACK_ATTENDANCE_POLICY,
        ...input.policy,
        timezone: exports.ATTENDANCE_TIMEZONE,
    };
    const scheduleLabel = input.isRosterOff
        ? 'Off (roster)'
        : `${formatHmAmPm(policy.workStartTime)} – ${formatHmAmPm(policy.workEndTime)}`;
    const weekend = policy.weekendDays.includes(weekdayInTimeZone(input.date, exports.ATTENDANCE_TIMEZONE));
    const sorted = [...input.punches].sort((a, b) => a.getTime() - b.getTime());
    const checkIn = sorted[0] ?? null;
    const checkOut = sorted.length > 1 ? sorted[sorted.length - 1] : null;
    // Only approved leave affects day status (payroll / absence).
    const leavePart = input.leaveDayPart ??
        (input.leaveMeta?.requestStatus === 'approved'
            ? input.leaveMeta.dayPart
            : null);
    let startMin = parseHmToMinutes(policy.workStartTime);
    let endMin = parseHmToMinutes(policy.workEndTime);
    const overnight = endMin <= startMin;
    // Overnight shifts: end is next calendar morning (offset from duty-day midnight).
    if (overnight)
        endMin += 24 * 60;
    const middayMin = Math.floor((startMin + endMin) / 2);
    const punchOffsets = sorted.map((p) => punchOffsetFromAnchor(p, input.date, exports.ATTENDANCE_TIMEZONE));
    const hasMorningPunch = punchOffsets.some((m) => m < middayMin);
    const hasAfternoonPunch = punchOffsets.some((m) => m >= middayMin);
    let status;
    if (leavePart === 'full') {
        // Full-day leave: punches rare; still mark present if they came.
        status = sorted.length > 0 ? 'present' : 'leave';
    }
    else if (leavePart === 'am') {
        // Morning off — need afternoon presence to count as present.
        status = hasAfternoonPunch ? 'present' : 'leave';
    }
    else if (leavePart === 'pm') {
        // Afternoon off — need morning presence.
        status = hasMorningPunch ? 'present' : 'leave';
    }
    else if (sorted.length > 0) {
        status = 'present';
    }
    else if (input.isHoliday) {
        status = 'holiday';
    }
    else if (input.isRosterOff) {
        status = 'no_shift';
    }
    else if (weekend && !input.rosteredOnDuty) {
        // Weekend is off — unless this day is explicitly rostered on duty.
        status = 'weekend';
    }
    else {
        status = 'absent';
    }
    let lateMinutes = 0;
    let earlyLeaveMinutes = 0;
    let overtimeMinutes = 0;
    let workedMinutes = 0;
    // Effective schedule for late/early when half-day leave applies.
    let effectiveStart = startMin;
    let effectiveEnd = endMin;
    if (leavePart === 'am' && status === 'present') {
        effectiveStart = middayMin;
    }
    else if (leavePart === 'pm' && status === 'present') {
        effectiveEnd = middayMin;
    }
    if (checkIn && status === 'present') {
        const inMin = punchOffsetFromAnchor(checkIn, input.date, exports.ATTENDANCE_TIMEZONE);
        const start = effectiveStart + policy.lateGraceMinutes;
        lateMinutes = Math.max(0, inMin - start);
    }
    if (checkOut && status === 'present') {
        const outMin = punchOffsetFromAnchor(checkOut, input.date, exports.ATTENDANCE_TIMEZONE);
        const end = effectiveEnd - policy.earlyLeaveGraceMinutes;
        earlyLeaveMinutes = Math.max(0, end - outMin);
        overtimeMinutes = Math.max(0, outMin - effectiveEnd);
        if (checkIn) {
            workedMinutes = Math.max(0, Math.round((checkOut.getTime() - checkIn.getTime()) / 60_000));
        }
    }
    else if (checkIn && sorted.length === 1) {
        workedMinutes = 0;
    }
    const leaveMeta = input.leaveMeta ?? null;
    const leaveTypeName = leaveMeta?.leaveTypeName ?? null;
    const leaveRequestStatus = leaveMeta?.requestStatus ?? (leavePart ? 'approved' : null);
    const leaveDayPartOut = leaveMeta?.dayPart ?? leavePart ?? null;
    const leaveIsUnpaid = leaveMeta?.isUnpaid ?? false;
    const excusedDay = Boolean(input.isHoliday) ||
        Boolean(input.isRosterOff) ||
        (weekend && !input.rosteredOnDuty);
    const halfDayAbsent = Boolean(input.dayClosed) &&
        status === 'leave' &&
        (leavePart === 'am' || leavePart === 'pm') &&
        !excusedDay;
    return {
        date: input.date,
        employeeId: input.employeeId,
        employeeName: input.employeeName,
        devicePin: input.devicePin,
        department: input.department ?? null,
        scheduleLabel,
        status,
        checkInAt: checkIn?.toISOString() ?? null,
        checkOutAt: checkOut?.toISOString() ?? null,
        workedMinutes,
        lateMinutes,
        earlyLeaveMinutes,
        overtimeMinutes,
        isLate: status === 'present' && lateMinutes > 0,
        isEarlyLeave: status === 'present' && earlyLeaveMinutes > 0 && !!checkOut,
        isOvertime: status === 'present' && overtimeMinutes > 0 && !!checkOut,
        punchCount: sorted.length,
        leaveTypeName,
        leaveTypeCode: leaveMeta?.leaveTypeCode ?? null,
        leaveRequestStatus,
        leaveDayPart: leaveDayPartOut,
        leaveIsUnpaid,
        halfDayAbsent,
        displayStatus: computeDisplayStatus(status, leaveMeta, halfDayAbsent),
        lateConsidered: false,
        lateConsiderationRemark: null,
        lateConsiderationId: null,
    };
}
/**
 * True when calendar day is strictly after the last working day
 * (employee may still work / log in on the last working day itself).
 */
function isPastLastWorkingDay(lastWorkingDate, todayYmd) {
    const last = lastWorkingDate?.trim() || null;
    if (!last)
        return false;
    return todayYmd > last;
}
/**
 * Days outside the employment window (before joining / after last working date)
 * are not duty days. Punches still win (evidence the person worked).
 */
function applyEmploymentWindow(row, window) {
    const joining = window.joiningDate?.trim() || null;
    const last = window.lastWorkingDate?.trim() || null;
    const outside = (joining != null && row.date < joining) ||
        (last != null && row.date > last);
    if (!outside || row.status === 'present')
        return row;
    return {
        ...row,
        status: 'not_employed',
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
        isLate: false,
        isEarlyLeave: false,
        isOvertime: false,
        halfDayAbsent: false,
        leaveTypeName: null,
        leaveTypeCode: null,
        leaveRequestStatus: null,
        leaveDayPart: null,
        leaveIsUnpaid: false,
        displayStatus: 'Not employed',
        lateConsidered: false,
        lateConsiderationRemark: null,
        lateConsiderationId: null,
    };
}
function computeDisplayStatus(status, leaveMeta, halfDayAbsent = false) {
    if (status === 'present')
        return 'Present';
    if (status === 'weekend')
        return 'Weekend';
    if (status === 'holiday')
        return 'Holiday';
    if (status === 'no_shift')
        return 'no_shift';
    if (status === 'upcoming')
        return '—';
    if (status === 'not_employed')
        return 'Not employed';
    const typeName = leaveMeta?.leaveTypeName?.trim() || 'Leave';
    if (status === 'leave') {
        if (halfDayAbsent)
            return `Half ${typeName} · Other half absent`;
        return `Out · ${typeName} · Approved`;
    }
    if (status === 'absent') {
        if (leaveMeta?.requestStatus === 'pending') {
            return `Out · ${typeName} · Applied`;
        }
        if (leaveMeta?.requestStatus === 'approved') {
            return `Out · ${typeName} · Approved`;
        }
        return 'Out · Absent';
    }
    return status;
}
function summarizeDailyRows(rows, from, to, employeeId) {
    let presentDays = 0;
    let absentDays = 0;
    let weekendDays = 0;
    let lateCheckIns = 0;
    let earlyCheckOuts = 0;
    let overtimeDays = 0;
    let totalOvertimeMinutes = 0;
    let totalWorkedMinutes = 0;
    let totalWorkingDays = 0;
    let totalApprovedLeave = 0;
    let totalUnpaidLeave = 0;
    let totalHalfDayLeave = 0;
    for (const row of rows) {
        if (row.status === 'present')
            presentDays += 1;
        if (row.status === 'absent')
            absentDays += 1;
        if (row.halfDayAbsent)
            absentDays += 0.5;
        if (row.status === 'weekend')
            weekendDays += 1;
        if (row.isLate)
            lateCheckIns += 1;
        if (row.isEarlyLeave)
            earlyCheckOuts += 1;
        const ot = row.overtimeMinutes ?? 0;
        if (ot > 0 || row.isOvertime) {
            overtimeDays += 1;
            totalOvertimeMinutes += ot;
        }
        totalWorkedMinutes += row.workedMinutes;
        if (row.status !== 'weekend' &&
            row.status !== 'holiday' &&
            row.status !== 'no_shift' &&
            row.status !== 'upcoming' &&
            row.status !== 'not_employed') {
            totalWorkingDays += 1;
        }
        // Leave day counts use approved leave meta only (pending is display-only).
        if (row.leaveRequestStatus === 'approved' &&
            (row.leaveDayPart === 'full' ||
                row.leaveDayPart === 'am' ||
                row.leaveDayPart === 'pm')) {
            const days = row.leaveDayPart === 'full' ? 1 : 0.5;
            if (row.leaveIsUnpaid)
                totalUnpaidLeave += days;
            else
                totalApprovedLeave += days;
            if (row.leaveDayPart === 'am' || row.leaveDayPart === 'pm') {
                totalHalfDayLeave += 1;
            }
        }
    }
    return {
        from,
        to,
        employeeId: employeeId ?? null,
        presentDays,
        absentDays,
        weekendDays,
        lateCheckIns,
        earlyCheckOuts,
        totalWorkedMinutes,
        workingDays: presentDays + absentDays,
        totalWorkingDays,
        totalPresent: presentDays,
        totalAbsent: absentDays,
        totalApprovedLeave,
        totalUnpaidLeave,
        totalHalfDayLeave,
        totalLate: lateCheckIns,
        totalEarlyLeave: earlyCheckOuts,
        earlyLeaveDays: earlyCheckOuts,
        overtimeDays,
        totalOvertimeMinutes,
        /** @deprecated alias of overtimeDays */
        extraDutyDays: overtimeDays,
    };
}
/** True once local time is past work-start + late grace (alerts would be noisy before this). */
function isPastAttendanceAlertCutoff(policy, now = new Date()) {
    const cutoff = parseHmToMinutes(policy.workStartTime) + (policy.lateGraceMinutes ?? 0);
    return localMinutesOfDay(now, exports.ATTENDANCE_TIMEZONE) >= cutoff;
}
const NOT_EXPECTED_TODAY = new Set([
    'weekend',
    'holiday',
    'no_shift',
    'upcoming',
    'not_employed',
]);
function floorCountsFromDailyRows(rows, date) {
    const todayRows = rows.filter((row) => row.date === date);
    const inRows = todayRows.filter((row) => row.status === 'present');
    return {
        expectedCount: todayRows.filter((row) => !NOT_EXPECTED_TODAY.has(row.status)).length,
        inCount: inRows.length,
        presentCount: inRows.filter((row) => !row.isLate).length,
        onLeaveCount: todayRows.filter((row) => row.status === 'leave').length,
    };
}
function buildAttendanceTodayAlerts(rows, date, options) {
    const items = [];
    for (const row of rows) {
        if (row.date !== date)
            continue;
        if (row.status === 'absent') {
            items.push({
                employeeId: row.employeeId,
                employeeName: row.employeeName,
                devicePin: row.devicePin,
                kind: 'absent',
                checkInAt: null,
                checkOutAt: null,
            });
            continue;
        }
        if (row.isLate && !row.lateConsidered) {
            items.push({
                employeeId: row.employeeId,
                employeeName: row.employeeName,
                devicePin: row.devicePin,
                kind: 'late',
                lateMinutes: row.lateMinutes,
                checkInAt: row.checkInAt,
                checkOutAt: row.checkOutAt,
            });
        }
        if (row.isEarlyLeave) {
            items.push({
                employeeId: row.employeeId,
                employeeName: row.employeeName,
                devicePin: row.devicePin,
                kind: 'early_leave',
                earlyLeaveMinutes: row.earlyLeaveMinutes,
                checkInAt: row.checkInAt,
                checkOutAt: row.checkOutAt,
            });
        }
    }
    const lateCount = items.filter((i) => i.kind === 'late').length;
    const absentCount = items.filter((i) => i.kind === 'absent').length;
    const earlyLeaveCount = items.filter((i) => i.kind === 'early_leave').length;
    const total = lateCount + absentCount + earlyLeaveCount;
    const badgeCount = (options.alertWindowOpen ? lateCount + absentCount : 0) + earlyLeaveCount;
    return {
        date,
        lateCount,
        absentCount,
        earlyLeaveCount,
        total,
        badgeCount,
        alertWindowOpen: options.alertWindowOpen,
        items,
        ...floorCountsFromDailyRows(rows, date),
    };
}
