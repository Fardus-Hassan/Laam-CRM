import type { PrismaService } from '../prisma/prisma.service';
import {
  ATTENDANCE_TIMEZONE,
  eachDateInclusive,
  weekdayInTimeZone,
} from './attendance-daily.util';
import {
  groupPreferences,
  preferenceDay,
  preferenceOn,
  type PreferenceDay,
  type RosterPreferenceRow,
} from './roster-preference.util';

type ScheduleDb = Pick<
  PrismaService,
  | 'rosterAssignment'
  | 'employeeRosterPreference'
  | 'attendancePolicy'
  | 'attendanceEmployee'
>;

export type EffectiveRosterDay = {
  isOff: boolean;
  startTime: string | null;
  endTime: string | null;
  /** Late grace for this day from the shift template (null = use org policy). */
  bufferMinutes: number | null;
  /** True when this day comes from a date roster row, not a weekly preference. */
  fromAssignment: boolean;
};

export const PREFERENCE_SHIFT_SELECT = {
  id: true,
  name: true,
  code: true,
  startTime: true,
  endTime: true,
  bufferMinutes: true,
  color: true,
} as const;

const DEFAULT_WEEKEND = [5, 6];

export async function loadOfficeWeekend(
  db: Pick<PrismaService, 'attendancePolicy'>,
  organizationId: string,
): Promise<number[]> {
  const policy = await db.attendancePolicy.findUnique({
    where: { organizationId },
    select: { weekendDays: true },
  });
  return policy?.weekendDays?.length ? policy.weekendDays : DEFAULT_WEEKEND;
}

/**
 * Employee-picked shifts / off days for [from, to]. Only employees with a
 * preference are returned; HR rows are merged on top by the caller.
 * `activeOnly` hides employees who left (board views); payroll keeps them.
 */
export async function loadPreferenceDays(
  db: ScheduleDb,
  organizationId: string,
  from: string,
  to: string,
  options: { employeeIds?: string[]; activeOnly?: boolean } = {},
) {
  const rows = await db.employeeRosterPreference.findMany({
    where: {
      organizationId,
      effectiveFrom: { lte: to },
      ...(options.employeeIds
        ? { employeeId: { in: options.employeeIds } }
        : {}),
      ...(options.activeOnly ? { employee: { isActive: true } } : {}),
    },
    include: { shiftTemplate: { select: PREFERENCE_SHIFT_SELECT } },
  });
  if (!rows.length) return [];
  const [policy, employees] = await Promise.all([
    db.attendancePolicy.findUnique({
      where: { organizationId },
      select: { weekendDays: true, workStartTime: true, workEndTime: true },
    }),
    db.attendanceEmployee.findMany({
      where: {
        organizationId,
        id: { in: [...new Set(rows.map((r) => r.employeeId))] },
      },
      select: {
        id: true,
        name: true,
        devicePin: true,
        department: true,
      },
    }),
  ]);
  const weekendDays = policy?.weekendDays?.length
    ? policy.weekendDays
    : DEFAULT_WEEKEND;
  const empById = new Map(employees.map((e) => [e.id, e]));
  const out: Array<{
    employee: (typeof employees)[number];
    date: string;
    pref: RosterPreferenceRow;
    day: PreferenceDay;
    isOfficeWeekend: boolean;
  }> = [];
  const dates = eachDateInclusive(from, to);
  const ctx = {
    weekendDays,
    fallbackStart: policy?.workStartTime || '10:00',
    fallbackEnd: policy?.workEndTime || '19:00',
  };
  for (const [employeeId, list] of groupPreferences(
    rows as RosterPreferenceRow[],
  )) {
    const employee = empById.get(employeeId);
    if (!employee) continue;
    for (const date of dates) {
      const pref = preferenceOn(list, date);
      const day = preferenceDay(pref, date, ctx);
      if (!pref || !day) continue;
      const isOfficeWeekend = weekendDays.includes(
        weekdayInTimeZone(date, ATTENDANCE_TIMEZONE),
      );
      out.push({ employee, date, pref, day, isOfficeWeekend });
    }
  }
  return out;
}

/**
 * Map empId:date → effective hours. HR roster rows first; employee-picked
 * shift / off days fill the rest. Days with neither are absent from the map
 * (office rules apply).
 */
export async function loadEffectiveScheduleMap(
  db: ScheduleDb,
  organizationId: string,
  from: string,
  to: string,
  employeeIds?: string[],
): Promise<Map<string, EffectiveRosterDay>> {
  const scope = employeeIds?.length ? employeeIds : undefined;
  const rows = await db.rosterAssignment.findMany({
    where: {
      organizationId,
      date: { gte: from, lte: to },
      ...(scope ? { employeeId: { in: scope } } : {}),
    },
    include: {
      shiftTemplate: {
        select: { startTime: true, endTime: true, bufferMinutes: true },
      },
    },
  });
  const map = new Map<string, EffectiveRosterDay>();
  for (const row of rows) {
    const key = `${row.employeeId}:${row.date}`;
    if (row.isOff) {
      map.set(key, {
        isOff: true,
        startTime: null,
        endTime: null,
        bufferMinutes: null,
        fromAssignment: true,
      });
      continue;
    }
    const fromTemplate = Boolean(row.shiftTemplate);
    map.set(key, {
      isOff: false,
      startTime: row.startTime?.trim() || row.shiftTemplate?.startTime || null,
      endTime: row.endTime?.trim() || row.shiftTemplate?.endTime || null,
      bufferMinutes: fromTemplate
        ? (row.shiftTemplate?.bufferMinutes ?? 10)
        : null,
      fromAssignment: true,
    });
  }
  const picked = await loadPreferenceDays(db, organizationId, from, to, {
    employeeIds: scope,
  });
  for (const { employee, date, day } of picked) {
    const key = `${employee.id}:${date}`;
    if (map.has(key)) continue;
    map.set(
      key,
      day.isOff
        ? {
            isOff: true,
            startTime: null,
            endTime: null,
            bufferMinutes: null,
            fromAssignment: false,
          }
        : {
            isOff: false,
            startTime: day.startTime,
            endTime: day.endTime,
            bufferMinutes:
              day.shift?.bufferMinutes != null
                ? day.shift.bufferMinutes
                : null,
            fromAssignment: false,
          },
    );
  }
  return map;
}

/**
 * Dates the roster board paints as a shift. Plain office-hour preference days
 * stay hidden on the board, so they are not included.
 */
export async function loadBoardShiftDates(
  db: ScheduleDb,
  organizationId: string,
  from: string,
  to: string,
  employeeIds: string[],
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (employeeIds.length === 0) return out;
  for (const employeeId of employeeIds) out.set(employeeId, new Set());

  const rows = await db.rosterAssignment.findMany({
    where: {
      organizationId,
      employeeId: { in: employeeIds },
      date: { gte: from, lte: to },
    },
    select: { employeeId: true, date: true, isOff: true },
  });
  const assigned = new Set<string>();
  for (const row of rows) {
    assigned.add(`${row.employeeId}:${row.date}`);
    if (!row.isOff) out.get(row.employeeId)?.add(row.date);
  }

  const picked = await loadPreferenceDays(db, organizationId, from, to, {
    employeeIds,
  });
  for (const { employee, date, day, isOfficeWeekend } of picked) {
    if (assigned.has(`${employee.id}:${date}`)) continue;
    if (!day.isOff && (day.shift || isOfficeWeekend)) {
      out.get(employee.id)?.add(date);
    }
  }
  return out;
}

/** (employeeId, date) → true when that day is a rest day (not a holiday check). */
export type RestDayCheck = (employeeId: string, date: string) => boolean;

/**
 * Per-employee rest days, same rules as attendance: HR roster, then the
 * employee's own pick, then the office weekend. Holidays are the caller's job.
 */
export async function loadRestDayCheck(
  db: ScheduleDb,
  organizationId: string,
  from: string,
  to: string,
  employeeIds?: string[],
): Promise<RestDayCheck> {
  const [weekendDays, schedule] = await Promise.all([
    loadOfficeWeekend(db, organizationId),
    loadEffectiveScheduleMap(db, organizationId, from, to, employeeIds),
  ]);
  return (employeeId, date) => {
    const day = schedule.get(`${employeeId}:${date}`);
    if (day) return day.isOff;
    return weekendDays.includes(weekdayInTimeZone(date, ATTENDANCE_TIMEZONE));
  };
}
