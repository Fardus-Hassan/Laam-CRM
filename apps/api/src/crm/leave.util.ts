import {
  ATTENDANCE_TIMEZONE,
  eachDateInclusive,
  weekdayInTimeZone,
} from './attendance-daily.util';

/** Office weekend weekdays, or a per-date check (employee roster / own off days). */
export type RestDays = number[] | ((date: string) => boolean);

function restDayCheck(rest: RestDays): (date: string) => boolean {
  if (typeof rest === 'function') return rest;
  return (date) => rest.includes(weekdayInTimeZone(date, ATTENDANCE_TIMEZONE));
}

function dutyDateSet(
  rosterDutyDates?: Set<string> | string[],
): Set<string> {
  if (!rosterDutyDates) return new Set();
  return rosterDutyDates instanceof Set
    ? rosterDutyDates
    : new Set(rosterDutyDates);
}

/** A roster-board shift on this date counts as a leave day, even on a weekend or holiday. */
export function leaveDateIsChargeable(
  date: string,
  isRest: (date: string) => boolean,
  holidays: Set<string>,
  rosterDutyDates: Set<string>,
): boolean {
  if (rosterDutyDates.has(date)) return true;
  if (holidays.has(date)) return false;
  return !isRest(date);
}

/** Count working days in [from, to] excluding rest days and holiday dates. */
export function countLeaveWorkingDays(
  fromDate: string,
  toDate: string,
  weekendDays: RestDays,
  holidayDates: Set<string> | string[],
  rosterDutyDates?: Set<string> | string[],
): number {
  let total = 0;
  for (const days of countLeaveWorkingDaysByYear(
    fromDate,
    toDate,
    weekendDays,
    holidayDates,
    rosterDutyDates,
  ).values()) {
    total += days;
  }
  return total;
}

/**
 * Working days in [from, to] split by calendar year (Asia/Dhaka weekday rules).
 * Used so Dec→Jan leave deducts/restores the correct year balances.
 */
export function countLeaveWorkingDaysByYear(
  fromDate: string,
  toDate: string,
  weekendDays: RestDays,
  holidayDates: Set<string> | string[],
  rosterDutyDates?: Set<string> | string[],
): Map<number, number> {
  const holidays = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
  const dutyDates = dutyDateSet(rosterDutyDates);
  const isRest = restDayCheck(weekendDays);
  const byYear = new Map<number, number>();
  for (const date of eachDateInclusive(fromDate, toDate)) {
    if (!leaveDateIsChargeable(date, isRest, holidays, dutyDates)) continue;
    const year = Number(date.slice(0, 4));
    byYear.set(year, (byYear.get(year) ?? 0) + 1);
  }
  return byYear;
}

export function daysByYearToJson(
  byYear: Map<number, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [year, days] of byYear) {
    if (days > 0) out[String(year)] = days;
  }
  return out;
}

/** Parse frozen JSON; returns null if missing/invalid (caller may recompute). */
export function daysByYearFromJson(raw: unknown): Map<number, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const map = new Map<number, number>();
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const year = Number(key);
    const days = Number(value);
    if (!Number.isFinite(year) || !Number.isFinite(days) || days <= 0) continue;
    map.set(year, days);
  }
  return map.size > 0 ? map : null;
}

export function sumDaysByYear(byYear: Map<number, number>): number {
  let total = 0;
  for (const days of byYear.values()) total += days;
  return total;
}

/**
 * Yearly leave granted for months actually in the job this year.
 * November join with 10 days/year → floor(10/12*2) = 1. No decimals.
 * Joined before this year, or no joining date → the full yearly amount.
 */
export function proratedYearEntitlement(
  daysPerYear: number,
  joiningDate: string | null | undefined,
  year: number,
): number {
  const annual = Math.max(0, daysPerYear);
  if (annual === 0) return 0;
  let months = 12;
  if (joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
    const joinYear = Number(joiningDate.slice(0, 4));
    const joinMonth = Number(joiningDate.slice(5, 7));
    if (joinYear > year) months = 0;
    else if (joinYear === year) months = Math.max(0, 13 - joinMonth);
  }
  return Math.floor((annual / 12) * months);
}

/** Quantize to half-day units to avoid float drift in balances. */
export function quantizeLeaveDays(days: number): number {
  return Math.round(days * 2) / 2;
}

/**
 * Normalize unpaid (LWP) days: non-negative, 0.5 steps.
 * Returns null when the value is not a valid leave quantum.
 */
export function normalizeWithoutPayDays(raw: unknown): number | null {
  if (raw == null || raw === '') return 0;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  const q = quantizeLeaveDays(n);
  if (Math.abs(q - n) > 1e-9) return null;
  return q;
}

/** Paid / balance-charged days for a request (total − LWP). */
export function paidLeaveDays(
  totalDays: number,
  withoutPayDays: number | null | undefined,
): number {
  const total = quantizeLeaveDays(Math.max(0, totalDays));
  const unpaid = quantizeLeaveDays(Math.max(0, withoutPayDays ?? 0));
  return quantizeLeaveDays(Math.max(0, total - Math.min(total, unpaid)));
}

/**
 * Leave-type balance days after subtracting without-pay (LWP) days.
 * Unpaid is carved from later calendar years first, then earlier.
 * Example: 5 casual + 3 without pay → 2 days charged to casual.
 */
export function paidDaysByYear(
  byYear: Map<number, number>,
  withoutPayDays: number,
): Map<number, number> {
  const unpaid = Math.max(0, quantizeLeaveDays(withoutPayDays));
  if (unpaid <= 0) {
    return new Map(byYear);
  }
  const total = quantizeLeaveDays(sumDaysByYear(byYear));
  if (unpaid >= total) {
    return new Map();
  }

  let remainingUnpaid = unpaid;
  const result = new Map<number, number>();
  for (const [year, days] of byYear) {
    result.set(year, quantizeLeaveDays(days));
  }
  const years = [...result.keys()].sort((a, b) => b - a);
  for (const year of years) {
    if (remainingUnpaid <= 0) break;
    const days = result.get(year) ?? 0;
    const cut = Math.min(days, remainingUnpaid);
    const next = quantizeLeaveDays(days - cut);
    if (next <= 0) result.delete(year);
    else result.set(year, next);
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
export function normalizeSelectedDates(
  raw: string[] | null | undefined,
): string[] {
  if (!raw?.length) return [];
  const unique = new Set<string>();
  for (const value of raw) {
    const date = value.trim();
    if (YMD.test(date)) unique.add(date);
  }
  return [...unique].sort();
}

/** Working-day counts for an explicit date list (weekends and holidays skipped). */
export function countSelectedWorkingDaysByYear(
  dates: string[],
  weekendDays: RestDays,
  holidayDates: Set<string> | string[],
  rosterDutyDates?: Set<string> | string[],
): Map<number, number> {
  const holidays =
    holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
  const dutyDates = dutyDateSet(rosterDutyDates);
  const isRest = restDayCheck(weekendDays);
  const byYear = new Map<number, number>();
  for (const date of dates) {
    if (!YMD.test(date)) continue;
    if (!leaveDateIsChargeable(date, isRest, holidays, dutyDates)) continue;
    const year = Number(date.slice(0, 4));
    byYear.set(year, (byYear.get(year) ?? 0) + 1);
  }
  return byYear;
}

export function listLeaveWorkingDates(
  fromDate: string,
  toDate: string,
  weekendDays: RestDays,
  holidayDates: Set<string> | string[],
  rosterDutyDates?: Set<string> | string[],
): string[] {
  const holidays =
    holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
  const dutyDates = dutyDateSet(rosterDutyDates);
  const isRest = restDayCheck(weekendDays);
  const dates: string[] = [];
  for (const date of eachDateInclusive(fromDate, toDate)) {
    if (!leaveDateIsChargeable(date, isRest, holidays, dutyDates)) continue;
    dates.push(date);
  }
  return dates;
}

/**
 * Calendar dates treated as LWP for attendance/payroll.
 * Convention: unpaid quantum is allocated from the **end** of the leave
 * (last working days), matching common HRMS practice.
 */
export function lwpDateSet(
  workingDates: string[],
  withoutPayDays: number,
  dayPart: 'full' | 'am' | 'pm' = 'full',
): Set<string> {
  const unpaid = quantizeLeaveDays(Math.max(0, withoutPayDays));
  const out = new Set<string>();
  if (unpaid <= 0 || workingDates.length === 0) return out;

  if (dayPart !== 'full') {
    // Single half-day request: whole request is LWP if unpaid >= 0.5.
    if (unpaid >= 0.5) out.add(workingDates[0]!);
    return out;
  }

  let remaining = unpaid;
  for (let i = workingDates.length - 1; i >= 0 && remaining > 0; i--) {
    out.add(workingDates[i]!);
    remaining = quantizeLeaveDays(remaining - 1);
  }
  return out;
}

/**
 * Apply half-day (am/pm): single working date becomes 0.5 day.
 * Caller must ensure fromDate === toDate for non-full dayPart.
 */
export function applyLeaveDayPart(
  byYear: Map<number, number>,
  dayPart: 'full' | 'am' | 'pm',
): Map<number, number> {
  if (dayPart === 'full') return byYear;
  const next = new Map<number, number>();
  for (const [year, days] of byYear) {
    if (days <= 0) continue;
    next.set(year, 0.5);
  }
  return next;
}

export function rangesOverlap(
  aFrom: string,
  aTo: string,
  bFrom: string,
  bTo: string,
): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}

/**
 * True when two leave day-parts conflict on an overlapping date range.
 * AM + PM on the same day is allowed; anything with `full` conflicts.
 */
export function leaveDayPartsConflict(
  a: 'full' | 'am' | 'pm',
  b: 'full' | 'am' | 'pm',
): boolean {
  if (a === 'full' || b === 'full') return true;
  return a === b;
}
