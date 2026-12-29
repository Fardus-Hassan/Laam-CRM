"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.preferenceOn = preferenceOn;
exports.preferenceDay = preferenceDay;
exports.groupPreferences = groupPreferences;
const attendance_daily_util_1 = require("./attendance-daily.util");
/** Latest preference with effectiveFrom <= date. `rows` must be sorted by effectiveFrom asc. */
function preferenceOn(rows, date) {
    let found = null;
    for (const row of rows) {
        if (row.effectiveFrom > date)
            break;
        found = row;
    }
    return found;
}
/**
 * What an employee's own pick means for one date. Null = no opinion (office
 * rules apply): no preference, an empty one, or an office weekend when the
 * employee only picked a shift.
 */
function preferenceDay(pref, date, ctx) {
    if (!pref || (!pref.shiftTemplate && pref.offDays.length === 0))
        return null;
    const weekday = (0, attendance_daily_util_1.weekdayInTimeZone)(date, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
    const ownOffDays = pref.offDays.length > 0;
    const offDays = ownOffDays ? pref.offDays : ctx.weekendDays;
    if (offDays.includes(weekday))
        return ownOffDays ? { isOff: true } : null;
    const shift = pref.shiftTemplate;
    return {
        isOff: false,
        startTime: shift?.startTime ?? ctx.fallbackStart,
        endTime: shift?.endTime ?? ctx.fallbackEnd,
        shift,
    };
}
/** Group rows per employee, each list sorted by effectiveFrom asc. */
function groupPreferences(rows) {
    const map = new Map();
    for (const row of rows) {
        const list = map.get(row.employeeId) ?? [];
        list.push(row);
        map.set(row.employeeId, list);
    }
    for (const list of map.values()) {
        list.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
    }
    return map;
}
