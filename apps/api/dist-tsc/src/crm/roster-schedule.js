"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREFERENCE_SHIFT_SELECT = void 0;
exports.loadOfficeWeekend = loadOfficeWeekend;
exports.loadPreferenceDays = loadPreferenceDays;
exports.loadEffectiveScheduleMap = loadEffectiveScheduleMap;
exports.loadRestDayCheck = loadRestDayCheck;
const attendance_daily_util_1 = require("./attendance-daily.util");
const roster_preference_util_1 = require("./roster-preference.util");
exports.PREFERENCE_SHIFT_SELECT = {
    id: true,
    name: true,
    code: true,
    startTime: true,
    endTime: true,
    bufferMinutes: true,
    color: true,
};
const DEFAULT_WEEKEND = [5, 6];
async function loadOfficeWeekend(db, organizationId) {
    const policy = await db.attendancePolicy.findUnique({
        where: { organizationId },
        select: { weekendDays: true },
    });
    return policy?.weekendDays?.length ? policy.weekendDays : DEFAULT_WEEKEND;
}
/**
 * Employee-picked shifts / off days for [from, to]. Only employees with a
 * preference are returned; HR rows are merged on top by the caller.
 * `activeOnly` hides employees who left (board views); payroll keeps them.
 */
async function loadPreferenceDays(db, organizationId, from, to, options = {}) {
    const rows = await db.employeeRosterPreference.findMany({
        where: {
            organizationId,
            effectiveFrom: { lte: to },
            ...(options.employeeIds
                ? { employeeId: { in: options.employeeIds } }
                : {}),
            ...(options.activeOnly ? { employee: { isActive: true } } : {}),
        },
        include: { shiftTemplate: { select: exports.PREFERENCE_SHIFT_SELECT } },
    });
    if (!rows.length)
        return [];
    const [policy, employees] = await Promise.all([
        db.attendancePolicy.findUnique({
            where: { organizationId },
            select: { weekendDays: true, workStartTime: true, workEndTime: true },
        }),
        db.attendanceEmployee.findMany({
            where: {
                organizationId,
                id: { in: [...new Set(rows.map((r) => r.employeeId))] },
            },
            select: {
                id: true,
                name: true,
                devicePin: true,
                department: true,
            },
        }),
    ]);
    const weekendDays = policy?.weekendDays?.length
        ? policy.weekendDays
        : DEFAULT_WEEKEND;
    const empById = new Map(employees.map((e) => [e.id, e]));
    const out = [];
    const dates = (0, attendance_daily_util_1.eachDateInclusive)(from, to);
    const ctx = {
        weekendDays,
        fallbackStart: policy?.workStartTime || '10:00',
        fallbackEnd: policy?.workEndTime || '19:00',
    };
    for (const [employeeId, list] of (0, roster_preference_util_1.groupPreferences)(rows)) {
        const employee = empById.get(employeeId);
        if (!employee)
            continue;
        for (const date of dates) {
            const pref = (0, roster_preference_util_1.preferenceOn)(list, date);
            const day = (0, roster_preference_util_1.preferenceDay)(pref, date, ctx);
            if (!pref || !day)
                continue;
            const isOfficeWeekend = weekendDays.includes((0, attendance_daily_util_1.weekdayInTimeZone)(date, attendance_daily_util_1.ATTENDANCE_TIMEZONE));
            out.push({ employee, date, pref, day, isOfficeWeekend });
        }
    }
    return out;
}
/**
 * Map empId:date → effective hours. HR roster rows first; employee-picked
 * shift / off days fill the rest. Days with neither are absent from the map
 * (office rules apply).
 */
async function loadEffectiveScheduleMap(db, organizationId, from, to, employeeIds) {
    const scope = employeeIds?.length ? employeeIds : undefined;
    const rows = await db.rosterAssignment.findMany({
        where: {
            organizationId,
            date: { gte: from, lte: to },
            ...(scope ? { employeeId: { in: scope } } : {}),
        },
        include: {
            shiftTemplate: {
                select: { startTime: true, endTime: true, bufferMinutes: true },
            },
        },
    });
    const map = new Map();
    for (const row of rows) {
        const key = `${row.employeeId}:${row.date}`;
        if (row.isOff) {
            map.set(key, {
                isOff: true,
                startTime: null,
                endTime: null,
                bufferMinutes: null,
            });
            continue;
        }
        const fromTemplate = Boolean(row.shiftTemplate);
        map.set(key, {
            isOff: false,
            startTime: row.startTime?.trim() || row.shiftTemplate?.startTime || null,
            endTime: row.endTime?.trim() || row.shiftTemplate?.endTime || null,
            bufferMinutes: fromTemplate
                ? (row.shiftTemplate?.bufferMinutes ?? 10)
                : null,
        });
    }
    const picked = await loadPreferenceDays(db, organizationId, from, to, {
        employeeIds: scope,
    });
    for (const { employee, date, day } of picked) {
        const key = `${employee.id}:${date}`;
        if (map.has(key))
            continue;
        map.set(key, day.isOff
            ? {
                isOff: true,
                startTime: null,
                endTime: null,
                bufferMinutes: null,
            }
            : {
                isOff: false,
                startTime: day.startTime,
                endTime: day.endTime,
                bufferMinutes: day.shift?.bufferMinutes != null
                    ? day.shift.bufferMinutes
                    : null,
            });
    }
    return map;
}
/**
 * Per-employee rest days, same rules as attendance: HR roster, then the
 * employee's own pick, then the office weekend. Holidays are the caller's job.
 */
async function loadRestDayCheck(db, organizationId, from, to, employeeIds) {
    const [weekendDays, schedule] = await Promise.all([
        loadOfficeWeekend(db, organizationId),
        loadEffectiveScheduleMap(db, organizationId, from, to, employeeIds),
    ]);
    return (employeeId, date) => {
        const day = schedule.get(`${employeeId}:${date}`);
        if (day)
            return day.isOff;
        return weekendDays.includes((0, attendance_daily_util_1.weekdayInTimeZone)(date, attendance_daily_util_1.ATTENDANCE_TIMEZONE));
    };
}
