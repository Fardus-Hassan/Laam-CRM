/**
 * Calendar-day bounds in a business time zone, independent of the server's TZ.
 * A "day" filter of 2026-09-30 in Asia/Dhaka must mean 00:00–23:59:59.999 Dhaka
 * time even when the API process runs in UTC.
 */
export declare const DEFAULT_BUSINESS_TIME_ZONE = "Asia/Dhaka";
type Ymd = {
    y: number;
    m: number;
    d: number;
};
export declare function isValidTimeZone(timeZone: string | undefined): timeZone is string;
/** Requested zone if valid, else `LAAM_BUSINESS_TIMEZONE`, else Asia/Dhaka. */
export declare function resolveBusinessTimeZone(requested?: string): string;
/** Calendar date of `instant` in `timeZone`. */
export declare function zonedYmd(instant: Date, timeZone: string): Ymd;
/** UTC instant of local midnight starting this calendar day. */
export declare function zonedStartOfDay(day: Ymd, timeZone: string): Date;
/** Last millisecond of this calendar day in `timeZone`. */
export declare function zonedEndOfDay(day: Ymd, timeZone: string): Date;
export type ClockTime = {
    h: number;
    m: number;
};
/** `HH:mm` in 24-hour form. Rejects 12-hour text and seconds. */
export declare function parseClock(raw: string | undefined): ClockTime | undefined;
/** UTC instant of a wall-clock time on this calendar day. */
export declare function zonedAtClock(day: Ymd, timeZone: string, hour: number, minute: number, second?: number, ms?: number): Date;
export declare function addDays(day: Ymd, days: number): Ymd;
/**
 * `YYYY-MM-DD` is taken as a calendar day as-is; a full ISO timestamp is
 * mapped to its calendar day in `timeZone`.
 */
export declare function parseCalendarDay(raw: string | undefined, timeZone: string): Ymd | undefined;
export type InstantRange = {
    gte?: Date;
    lte?: Date;
};
/**
 * Order-list style date filter: explicit from/to days win, else a named preset
 * relative to "today" in the business time zone.
 */
export declare function resolveZonedDateFilter(opts: {
    dateRange?: string;
    dateFrom?: string;
    dateTo?: string;
    timeZone?: string;
}, now?: Date): InstantRange | undefined;
/**
 * One window per calendar day. End minute 00 includes that whole hour
 * (10:00–17:00 keeps 17:00–17:59). A later minute stops at that minute.
 */
export declare function dailyClockWindows(fromIso: string, toIso: string, timeFrom: string, timeTo: string, timeZone?: string): Array<{
    gte: Date;
    lte: Date;
}>;
export declare function applyClockToRange(range: InstantRange | undefined, opts: {
    dateRange?: string;
    timeFrom?: string;
    timeTo?: string;
    timeZone?: string;
}): InstantRange | undefined;
export {};
//# sourceMappingURL=zoned-date-range.d.ts.map