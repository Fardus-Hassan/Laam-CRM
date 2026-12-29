import type { AttendanceDailyRow, AttendanceLeaveDayMeta, AttendancePeriodSummary, AttendancePolicy, AttendanceTodayAlerts } from '@laam/types';
export declare const FALLBACK_ATTENDANCE_POLICY: AttendancePolicy;
/** Product default — Bangladesh local time (no per-org timezone picker). */
export declare const ATTENDANCE_TIMEZONE = "Asia/Dhaka";
/** HH:mm (24h) → 12h AM/PM label for UI. */
export declare function formatHmAmPm(hm: string): string;
/** Format a Date as YYYY-MM-DD in a given IANA timezone. */
export declare function formatDateInTimeZone(date: Date, timeZone: string): string;
export declare function weekdayInTimeZone(dateYmd: string, timeZone: string): number;
export declare function eachDateInclusive(fromYmd: string, toYmd: string): string[];
/**
 * Cap `to` at today in the policy timezone so future calendar days
 * are never treated as absent. Returns null when the whole range is still future.
 */
export declare function clampRangeToToday(fromYmd: string, toYmd: string, timeZone: string, now?: Date): {
    from: string;
    to: string;
} | null;
/** True when end is at/before start (e.g. 22:00–06:00). */
export declare function isOvernightHm(startTime: string, endTime: string): boolean;
export declare function addDaysYmd(ymd: string, days: number): string;
/**
 * Minutes from local midnight of `anchorYmd` to `punch` in timezone.
 * Next-calendar-day punches (overnight checkout) become 24h+ offsets.
 */
export declare function punchOffsetFromAnchor(punch: Date, anchorYmd: string, timeZone: string): number;
/**
 * Select punches that belong to a scheduled work day.
 * Overnight: [date@start … nextDay@end]. Same-day: calendar date, excluding
 * early-morning punches that close the previous overnight shift.
 */
export declare function selectPunchesForWorkDay(input: {
    date: string;
    workStartTime: string;
    workEndTime: string;
    punches: Date[];
    /** Previous day overnight end (HH:mm) when that day was overnight duty. */
    previousOvernightEndTime?: string | null;
}): Date[];
/** Minutes from local midnight for a Date in timezone. */
export declare function localMinutesOfDay(date: Date, timeZone: string): number;
export declare function buildDailyRow(input: {
    date: string;
    employeeId: string;
    employeeName: string;
    devicePin: string;
    department?: string | null;
    punches: Date[];
    policy: AttendancePolicy;
    /** Org holiday on this date */
    isHoliday?: boolean;
    /**
     * Approved leave day-part for this employee/date.
     * `full` | `am` | `pm`. Omit/undefined = not on leave.
     */
    leaveDayPart?: 'full' | 'am' | 'pm' | null;
    /**
     * Leave overlay (approved or pending) for display / period leave counts.
     * Pending never drives attendance status — only displayStatus.
     */
    leaveMeta?: AttendanceLeaveDayMeta | null;
    /** Roster marked this day as off / no duty. */
    isRosterOff?: boolean;
    /**
     * Explicit on-duty roster for this day — weekend no longer excuses absence.
     */
    rosteredOnDuty?: boolean;
    /**
     * Day is over, so a half-day leave with no punch in the other half is a
     * 0.5-day absence. Leave false for today / future (the other half may still come).
     */
    dayClosed?: boolean;
}): AttendanceDailyRow;
/**
 * True when calendar day is strictly after the last working day
 * (employee may still work / log in on the last working day itself).
 */
export declare function isPastLastWorkingDay(lastWorkingDate: string | null | undefined, todayYmd: string): boolean;
/**
 * Days outside the employment window (before joining / after last working date)
 * are not duty days. Punches still win (evidence the person worked).
 */
export declare function applyEmploymentWindow(row: AttendanceDailyRow, window: {
    joiningDate?: string | null;
    lastWorkingDate?: string | null;
}): AttendanceDailyRow;
export declare function summarizeDailyRows(rows: AttendanceDailyRow[], from: string, to: string, employeeId?: string | null): AttendancePeriodSummary;
/** True once local time is past work-start + late grace (alerts would be noisy before this). */
export declare function isPastAttendanceAlertCutoff(policy: Pick<AttendancePolicy, 'workStartTime' | 'lateGraceMinutes'>, now?: Date): boolean;
export declare function floorCountsFromDailyRows(rows: AttendanceDailyRow[], date: string): {
    expectedCount: number;
    inCount: number;
    presentCount: number;
    onLeaveCount: number;
};
export declare function buildAttendanceTodayAlerts(rows: AttendanceDailyRow[], date: string, options: {
    alertWindowOpen: boolean;
}): AttendanceTodayAlerts;
//# sourceMappingURL=attendance-daily.util.d.ts.map