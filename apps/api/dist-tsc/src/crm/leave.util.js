"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countLeaveWorkingDays = countLeaveWorkingDays;
exports.countLeaveWorkingDaysByYear = countLeaveWorkingDaysByYear;
exports.daysByYearToJson = daysByYearToJson;
exports.daysByYearFromJson = daysByYearFromJson;
exports.sumDaysByYear = sumDaysByYear;
exports.proratedYearEntitlement = proratedYearEntitlement;
exports.quantizeLeaveDays = quantizeLeaveDays;
exports.normalizeWithoutPayDays = normalizeWithoutPayDays;
exports.paidLeaveDays = paidLeaveDays;
exports.paidDaysByYear = paidDaysByYear;
exports.normalizeSelectedDates = normalizeSelectedDates;
exports.countSelectedWorkingDaysByYear = countSelectedWorkingDaysByYear;
exports.listLeaveWorkingDates = listLeaveWorkingDates;
exports.lwpDateSet = lwpDateSet;
exports.applyLeaveDayPart = applyLeaveDayPart;
exports.rangesOverlap = rangesOverlap;
exports.leaveDayPartsConflict = leaveDayPartsConflict;
const attendance_daily_util_1 = require("./attendance-daily.util");
function restDayCheck(rest) {
    if (typeof rest === 'function')
        return rest;
    return (date) => rest.includes((0, attendance_daily_util_1.weekdayInTimeZone)(date, attendance_daily_util_1.ATTENDANCE_TIMEZONE));
}
/** Count working days in [from, to] excluding rest days and holiday dates. */
function countLeaveWorkingDays(fromDate, toDate, weekendDays, holidayDates) {
    let total = 0;
    for (const days of countLeaveWorkingDaysByYear(fromDate, toDate, weekendDays, holidayDates).values()) {
        total += days;
    }
    return total;
}
/**
 * Working days in [from, to] split by calendar year (Asia/Dhaka weekday rules).
 * Used so Dec→Jan leave deducts/restores the correct year balances.
 */
function countLeaveWorkingDaysByYear(fromDate, toDate, weekendDays, holidayDates) {
    const holidays = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
    const isRest = restDayCheck(weekendDays);
    const byYear = new Map();
    for (const date of (0, attendance_daily_util_1.eachDateInclusive)(fromDate, toDate)) {
        if (holidays.has(date))
            continue;
        if (isRest(date))
            continue;
        const year = Number(date.slice(0, 4));
        byYear.set(year, (byYear.get(year) ?? 0) + 1);
    }
    return byYear;
}
function daysByYearToJson(byYear) {
    const out = {};
    for (const [year, days] of byYear) {
        if (days > 0)
            out[String(year)] = days;
    }
    return out;
}
/** Parse frozen JSON; returns null if missing/invalid (caller may recompute). */
function daysByYearFromJson(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const map = new Map();
    for (const [key, value] of Object.entries(raw)) {
        const year = Number(key);
        const days = Number(value);
        if (!Number.isFinite(year) || !Number.isFinite(days) || days <= 0)
            continue;
        map.set(year, days);
    }
    return map.size > 0 ? map : null;
}
function sumDaysByYear(byYear) {
    let total = 0;
    for (const days of byYear.values())
        total += days;
    return total;
}
/**
 * Yearly leave granted for months actually in the job this year.
 * November join with 10 days/year → floor(10/12*2) = 1. No decimals.
 * Joined before this year, or no joining date → the full yearly amount.
 */
function proratedYearEntitlement(daysPerYear, joiningDate, year) {
    const annual = Math.max(0, daysPerYear);
    if (annual === 0)
        return 0;
    let months = 12;
    if (joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
        const joinYear = Number(joiningDate.slice(0, 4));
        const joinMonth = Number(joiningDate.slice(5, 7));
        if (joinYear > year)
            months = 0;
        else if (joinYear === year)
            months = Math.max(0, 13 - joinMonth);
    }
    return Math.floor((annual / 12) * months);
}
/** Quantize to half-day units to avoid float drift in balances. */
function quantizeLeaveDays(days) {
    return Math.round(days * 2) / 2;
}
/**
 * Normalize unpaid (LWP) days: non-negative, 0.5 steps.
 * Returns null when the value is not a valid leave quantum.
 */
function normalizeWithoutPayDays(raw) {
    if (raw == null || raw === '')
        return 0;
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n) || n < 0)
        return null;
    const q = quantizeLeaveDays(n);
    if (Math.abs(q - n) > 1e-9)
        return null;
    return q;
}
/** Paid / balance-charged days for a request (total − LWP). */
function paidLeaveDays(totalDays, withoutPayDays) {
    const total = quantizeLeaveDays(Math.max(0, totalDays));
    const unpaid = quantizeLeaveDays(Math.max(0, withoutPayDays ?? 0));
    return quantizeLeaveDays(Math.max(0, total - Math.min(total, unpaid)));
}
/**
 * Leave-type balance days after subtracting without-pay (LWP) days.
 * Unpaid is carved from later calendar years first, then earlier.
 * Example: 5 casual + 3 without pay → 2 days charged to casual.
 */
function paidDaysByYear(byYear, withoutPayDays) {
    const unpaid = Math.max(0, quantizeLeaveDays(withoutPayDays));
    if (unpaid <= 0) {
        return new Map(byYear);
    }
    const total = quantizeLeaveDays(sumDaysByYear(byYear));
    if (unpaid >= total) {
        return new Map();
    }
    let remainingUnpaid = unpaid;
    const result = new Map();
    for (const [year, days] of byYear) {
        result.set(year, quantizeLeaveDays(days));
    }
    const years = [...result.keys()].sort((a, b) => b - a);
    for (const year of years) {
        if (remainingUnpaid <= 0)
            break;
        const days = result.get(year) ?? 0;
        const cut = Math.min(days, remainingUnpaid);
        const next = quantizeLeaveDays(days - cut);
        if (next <= 0)
            result.delete(year);
        else
            result.set(year, next);
        remainingUnpaid = quantizeLeaveDays(remainingUnpaid - cut);
    }
    return result;
}
/**
 * Working dates in range (excludes rest + holidays), chronological.
 * Half-day leave still returns the single date.
 */
const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** Unique sorted YYYY-MM-DD values. Empty means “the whole from–to range”. */
function normalizeSelectedDates(raw) {
    if (!raw?.length)
        return [];
    const unique = new Set();
    for (const value of raw) {
        const date = value.trim();
        if (YMD.test(date))
            unique.add(date);
    }
    return [...unique].sort();
}
/** Working-day counts for an explicit date list (weekends and holidays skipped). */
function countSelectedWorkingDaysByYear(dates, weekendDays, holidayDates) {
    const holidays = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
    const isRest = restDayCheck(weekendDays);
    const byYear = new Map();
    for (const date of dates) {
        if (!YMD.test(date) || holidays.has(date) || isRest(date))
            continue;
        const year = Number(date.slice(0, 4));
        byYear.set(year, (byYear.get(year) ?? 0) + 1);
    }
    return byYear;
}
function listLeaveWorkingDates(fromDate, toDate, weekendDays, holidayDates) {
    const holidays = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
    const isRest = restDayCheck(weekendDays);
    const dates = [];
    for (const date of (0, attendance_daily_util_1.eachDateInclusive)(fromDate, toDate)) {
        if (holidays.has(date))
            continue;
        if (isRest(date))
            continue;
        dates.push(date);
    }
    return dates;
}
/**
 * Calendar dates treated as LWP for attendance/payroll.
 * Convention: unpaid quantum is allocated from the **end** of the leave
 * (last working days), matching common HRMS practice.
 */
function lwpDateSet(workingDates, withoutPayDays, dayPart = 'full') {
    const unpaid = quantizeLeaveDays(Math.max(0, withoutPayDays));
    const out = new Set();
    if (unpaid <= 0 || workingDates.length === 0)
        return out;
    if (dayPart !== 'full') {
        // Single half-day request: whole request is LWP if unpaid >= 0.5.
        if (unpaid >= 0.5)
            out.add(workingDates[0]);
        return out;
    }
    let remaining = unpaid;
    for (let i = workingDates.length - 1; i >= 0 && remaining > 0; i--) {
        out.add(workingDates[i]);
        remaining = quantizeLeaveDays(remaining - 1);
    }
    return out;
}
/**
 * Apply half-day (am/pm): single working date becomes 0.5 day.
 * Caller must ensure fromDate === toDate for non-full dayPart.
 */
function applyLeaveDayPart(byYear, dayPart) {
    if (dayPart === 'full')
        return byYear;
    const next = new Map();
    for (const [year, days] of byYear) {
        if (days <= 0)
            continue;
        next.set(year, 0.5);
    }
    return next;
}
function rangesOverlap(aFrom, aTo, bFrom, bTo) {
    return aFrom <= bTo && bFrom <= aTo;
}
/**
 * True when two leave day-parts conflict on an overlapping date range.
 * AM + PM on the same day is allowed; anything with `full` conflicts.
 */
function leaveDayPartsConflict(a, b) {
    if (a === 'full' || b === 'full')
        return true;
    return a === b;
}
