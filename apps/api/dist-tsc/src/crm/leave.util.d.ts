/** Office weekend weekdays, or a per-date check (employee roster / own off days). */
export type RestDays = number[] | ((date: string) => boolean);
/** Count working days in [from, to] excluding rest days and holiday dates. */
export declare function countLeaveWorkingDays(fromDate: string, toDate: string, weekendDays: RestDays, holidayDates: Set<string> | string[]): number;
/**
 * Working days in [from, to] split by calendar year (Asia/Dhaka weekday rules).
 * Used so Dec→Jan leave deducts/restores the correct year balances.
 */
export declare function countLeaveWorkingDaysByYear(fromDate: string, toDate: string, weekendDays: RestDays, holidayDates: Set<string> | string[]): Map<number, number>;
export declare function daysByYearToJson(byYear: Map<number, number>): Record<string, number>;
/** Parse frozen JSON; returns null if missing/invalid (caller may recompute). */
export declare function daysByYearFromJson(raw: unknown): Map<number, number> | null;
export declare function sumDaysByYear(byYear: Map<number, number>): number;
/**
 * Yearly leave granted for months actually in the job this year.
 * November join with 10 days/year → floor(10/12*2) = 1. No decimals.
 * Joined before this year, or no joining date → the full yearly amount.
 */
export declare function proratedYearEntitlement(daysPerYear: number, joiningDate: string | null | undefined, year: number): number;
/** Quantize to half-day units to avoid float drift in balances. */
export declare function quantizeLeaveDays(days: number): number;
/**
 * Normalize unpaid (LWP) days: non-negative, 0.5 steps.
 * Returns null when the value is not a valid leave quantum.
 */
export declare function normalizeWithoutPayDays(raw: unknown): number | null;
/** Paid / balance-charged days for a request (total − LWP). */
export declare function paidLeaveDays(totalDays: number, withoutPayDays: number | null | undefined): number;
/**
 * Leave-type balance days after subtracting without-pay (LWP) days.
 * Unpaid is carved from later calendar years first, then earlier.
 * Example: 5 casual + 3 without pay → 2 days charged to casual.
 */
export declare function paidDaysByYear(byYear: Map<number, number>, withoutPayDays: number): Map<number, number>;
/** Unique sorted YYYY-MM-DD values. Empty means “the whole from–to range”. */
export declare function normalizeSelectedDates(raw: string[] | null | undefined): string[];
/** Working-day counts for an explicit date list (weekends and holidays skipped). */
export declare function countSelectedWorkingDaysByYear(dates: string[], weekendDays: RestDays, holidayDates: Set<string> | string[]): Map<number, number>;
export declare function listLeaveWorkingDates(fromDate: string, toDate: string, weekendDays: RestDays, holidayDates: Set<string> | string[]): string[];
/**
 * Calendar dates treated as LWP for attendance/payroll.
 * Convention: unpaid quantum is allocated from the **end** of the leave
 * (last working days), matching common HRMS practice.
 */
export declare function lwpDateSet(workingDates: string[], withoutPayDays: number, dayPart?: 'full' | 'am' | 'pm'): Set<string>;
/**
 * Apply half-day (am/pm): single working date becomes 0.5 day.
 * Caller must ensure fromDate === toDate for non-full dayPart.
 */
export declare function applyLeaveDayPart(byYear: Map<number, number>, dayPart: 'full' | 'am' | 'pm'): Map<number, number>;
export declare function rangesOverlap(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean;
/**
 * True when two leave day-parts conflict on an overlapping date range.
 * AM + PM on the same day is allowed; anything with `full` conflicts.
 */
export declare function leaveDayPartsConflict(a: 'full' | 'am' | 'pm', b: 'full' | 'am' | 'pm'): boolean;
//# sourceMappingURL=leave.util.d.ts.map