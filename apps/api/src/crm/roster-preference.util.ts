import { ATTENDANCE_TIMEZONE, weekdayInTimeZone } from './attendance-daily.util';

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

export type PreferenceDay =
  | { isOff: true }
  | { isOff: false; startTime: string; endTime: string; shift: RosterPreferenceShift | null };

/** Latest preference with effectiveFrom <= date. `rows` must be sorted by effectiveFrom asc. */
export function preferenceOn<T extends { effectiveFrom: string }>(
  rows: readonly T[],
  date: string,
): T | null {
  let found: T | null = null;
  for (const row of rows) {
    if (row.effectiveFrom > date) break;
    found = row;
  }
  return found;
}

/**
 * What an employee's own pick means for one date. Null = no opinion (office
 * rules apply): no preference, an empty one, or an office weekend when the
 * employee only picked a shift.
 */
export function preferenceDay(
  pref: Pick<RosterPreferenceRow, 'offDays' | 'shiftTemplate'> | null,
  date: string,
  ctx: { weekendDays: number[]; fallbackStart: string; fallbackEnd: string },
): PreferenceDay | null {
  if (!pref || (!pref.shiftTemplate && pref.offDays.length === 0)) return null;
  const weekday = weekdayInTimeZone(date, ATTENDANCE_TIMEZONE);
  const ownOffDays = pref.offDays.length > 0;
  const offDays = ownOffDays ? pref.offDays : ctx.weekendDays;
  if (offDays.includes(weekday)) return ownOffDays ? { isOff: true } : null;
  const shift = pref.shiftTemplate;
  return {
    isOff: false,
    startTime: shift?.startTime ?? ctx.fallbackStart,
    endTime: shift?.endTime ?? ctx.fallbackEnd,
    shift,
  };
}

/** Group rows per employee, each list sorted by effectiveFrom asc. */
export function groupPreferences<T extends { employeeId: string; effectiveFrom: string }>(
  rows: readonly T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>();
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
