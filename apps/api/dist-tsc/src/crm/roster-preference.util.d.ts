export type RosterPreferenceShift = {
    id: string;
    name: string;
    code: string;
    startTime: string;
    endTime: string;
    bufferMinutes?: number | null;
    color: string | null;
};
export type RosterPreferenceRow = {
    employeeId: string;
    effectiveFrom: string;
    offDays: number[];
    shiftTemplate: RosterPreferenceShift | null;
    createdAt: Date;
    updatedAt: Date;
};
export type PreferenceDay = {
    isOff: true;
} | {
    isOff: false;
    startTime: string;
    endTime: string;
    shift: RosterPreferenceShift | null;
};
/** Latest preference with effectiveFrom <= date. `rows` must be sorted by effectiveFrom asc. */
export declare function preferenceOn<T extends {
    effectiveFrom: string;
}>(rows: readonly T[], date: string): T | null;
/**
 * What an employee's own pick means for one date. Null = no opinion (office
 * rules apply): no preference, an empty one, or an office weekend when the
 * employee only picked a shift.
 */
export declare function preferenceDay(pref: Pick<RosterPreferenceRow, 'offDays' | 'shiftTemplate'> | null, date: string, ctx: {
    weekendDays: number[];
    fallbackStart: string;
    fallbackEnd: string;
}): PreferenceDay | null;
/** Group rows per employee, each list sorted by effectiveFrom asc. */
export declare function groupPreferences<T extends {
    employeeId: string;
    effectiveFrom: string;
}>(rows: readonly T[]): Map<string, T[]>;
//# sourceMappingURL=roster-preference.util.d.ts.map