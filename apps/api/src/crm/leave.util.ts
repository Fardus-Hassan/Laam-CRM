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

/** Count working days in [from, to] excluding rest days and holiday dates. */
export function countLeaveWorkingDays(
  fromDate: string,
  toDate: string,
  weekendDays: RestDays,
  holidayDates: Set<string> | string[],
): number {
  let total = 0;
  for (const days of countLeaveWorkingDaysByYear(
    fromDate,
    toDate,
    weekendDays,
    holidayDates,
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
): Map<number, number> {
  const holidays = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
  const isRest = restDayCheck(weekendDays);
  const byYear = new Map<number, number>();
  for (const date of eachDateInclusive(fromDate, toDate)) {
    if (holidays.has(date)) continue;
    if (isRest(date)) continue;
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

/** Quantize to half-day units to avoid float drift in balances. */
export function quantizeLeaveDays(days: number): number {
  return Math.round(days * 2) / 2;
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
