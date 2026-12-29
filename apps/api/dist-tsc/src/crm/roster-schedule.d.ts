import type { PrismaService } from '../prisma/prisma.service';
import { type PreferenceDay, type RosterPreferenceRow } from './roster-preference.util';
type ScheduleDb = Pick<PrismaService, 'rosterAssignment' | 'employeeRosterPreference' | 'attendancePolicy' | 'attendanceEmployee'>;
export type EffectiveRosterDay = {
    isOff: boolean;
    startTime: string | null;
    endTime: string | null;
    /** Late grace for this day from the shift template (null = use org policy). */
    bufferMinutes: number | null;
};
export declare const PREFERENCE_SHIFT_SELECT: {
    readonly id: true;
    readonly name: true;
    readonly code: true;
    readonly startTime: true;
    readonly endTime: true;
    readonly bufferMinutes: true;
    readonly color: true;
};
export declare function loadOfficeWeekend(db: Pick<PrismaService, 'attendancePolicy'>, organizationId: string): Promise<number[]>;
/**
 * Employee-picked shifts / off days for [from, to]. Only employees with a
 * preference are returned; HR rows are merged on top by the caller.
 * `activeOnly` hides employees who left (board views); payroll keeps them.
 */
export declare function loadPreferenceDays(db: ScheduleDb, organizationId: string, from: string, to: string, options?: {
    employeeIds?: string[];
    activeOnly?: boolean;
}): Promise<{
    employee: {
        id: string;
        name: string;
        devicePin: string;
        department: string | null;
    };
    date: string;
    pref: RosterPreferenceRow;
    day: PreferenceDay;
    isOfficeWeekend: boolean;
}[]>;
/**
 * Map empId:date → effective hours. HR roster rows first; employee-picked
 * shift / off days fill the rest. Days with neither are absent from the map
 * (office rules apply).
 */
export declare function loadEffectiveScheduleMap(db: ScheduleDb, organizationId: string, from: string, to: string, employeeIds?: string[]): Promise<Map<string, EffectiveRosterDay>>;
/** (employeeId, date) → true when that day is a rest day (not a holiday check). */
export type RestDayCheck = (employeeId: string, date: string) => boolean;
/**
 * Per-employee rest days, same rules as attendance: HR roster, then the
 * employee's own pick, then the office weekend. Holidays are the caller's job.
 */
export declare function loadRestDayCheck(db: ScheduleDb, organizationId: string, from: string, to: string, employeeIds?: string[]): Promise<RestDayCheck>;
export {};
//# sourceMappingURL=roster-schedule.d.ts.map