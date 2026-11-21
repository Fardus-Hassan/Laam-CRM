import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BulkUpsertMyRosterDayPayload,
  BulkUpsertRosterAssignmentsPayload,
  CopyRosterWeekPayload,
  CreateShiftTemplatePayload,
  RosterAssignment,
  RosterBoard,
  RosterMismatchItem,
  RosterOnDutyItem,
  ShiftTemplate,
  UpdateShiftTemplatePayload,
  UpsertMyRosterDayPayload,
  UpsertRosterAssignmentPayload,
} from '@laam/types';
import { isOvernightShift } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import {
  ATTENDANCE_TIMEZONE,
  eachDateInclusive,
  formatDateInTimeZone,
  weekdayInTimeZone,
} from './attendance-daily.util';
import { LeaveService } from './leave.service';
import { groupPreferences } from './roster-preference.util';
import {
  loadEffectiveScheduleMap,
  loadPreferenceDays,
  type EffectiveRosterDay,
} from './roster-schedule';

export type { EffectiveRosterDay } from './roster-schedule';

const DEFAULT_SHIFTS: Array<{
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  color: string;
  sortOrder: number;
  bufferMinutes: number;
}> = [
  {
    name: 'Morning',
    code: 'morning',
    startTime: '09:00',
    endTime: '17:00',
    color: '#0F766E',
    sortOrder: 1,
    bufferMinutes: 10,
  },
  {
    name: 'Evening',
    code: 'evening',
    startTime: '14:00',
    endTime: '22:00',
    color: '#B45309',
    sortOrder: 2,
    bufferMinutes: 10,
  },
  {
    name: 'Night',
    code: 'night',
    startTime: '22:00',
    endTime: '06:00',
    color: '#4338CA',
    sortOrder: 3,
    bufferMinutes: 10,
  },
];

type AssignmentRow = {
  id: string;
  organizationId: string;
  employeeId: string;
  date: string;
  shiftTemplateId: string | null;
  isOff: boolean;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    name: string;
    devicePin: string;
    department: string | null;
  };
  shiftTemplate: {
    id: string;
    name: string;
    code: string;
    startTime: string;
    endTime: string;
    color: string | null;
  } | null;
};

@Injectable()
export class RosterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leave: LeaveService,
  ) {}

  requireOrg(organizationId: string | null | undefined): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  private mapTemplate(row: {
    id: string;
    code: string;
    name: string;
    startTime: string;
    endTime: string;
    bufferMinutes?: number | null;
    color: string | null;
    isActive: boolean;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }): ShiftTemplate {
    const buffer = Math.max(
      0,
      Math.min(180, Math.round(row.bufferMinutes ?? 10)),
    );
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      startTime: row.startTime,
      endTime: row.endTime,
      bufferMinutes: buffer,
      color: row.color,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      isOvernight: isOvernightShift(row.startTime, row.endTime),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private resolveHours(row: AssignmentRow): {
    start: string | null;
    end: string | null;
  } {
    if (row.isOff) return { start: null, end: null };
    if (row.startTime?.trim() && row.endTime?.trim()) {
      return { start: row.startTime.trim(), end: row.endTime.trim() };
    }
    if (row.shiftTemplate) {
      return {
        start: row.shiftTemplate.startTime,
        end: row.shiftTemplate.endTime,
      };
    }
    return { start: null, end: null };
  }

  private mapAssignment(row: AssignmentRow): RosterAssignment {
    const hours = this.resolveHours(row);
    return {
      id: row.id,
      employeeId: row.employeeId,
      employeeName: row.employee.name,
      devicePin: row.employee.devicePin,
      department: row.employee.department,
      date: row.date,
      shiftTemplateId: row.shiftTemplateId,
      shiftTemplateName: row.shiftTemplate?.name ?? null,
      shiftTemplateCode: row.shiftTemplate?.code ?? null,
      shiftColor: row.shiftTemplate?.color ?? null,
      isOff: row.isOff,
      startTime: row.startTime,
      endTime: row.endTime,
      effectiveStartTime: hours.start,
      effectiveEndTime: hours.end,
      note: row.note,
      source: row.source === 'employee' ? 'employee' : 'hr',
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async ensureDefaultTemplates(organizationId: string): Promise<void> {
    const count = await this.prisma.shiftTemplate.count({
      where: { organizationId },
    });
    if (count > 0) return;
    await this.prisma.shiftTemplate.createMany({
      data: DEFAULT_SHIFTS.map((s) => ({
        organizationId,
        name: s.name,
        code: s.code,
        startTime: s.startTime,
        endTime: s.endTime,
        bufferMinutes: s.bufferMinutes,
        color: s.color,
        sortOrder: s.sortOrder,
        isActive: true,
      })),
    });
  }

  async listTemplates(organizationId: string): Promise<ShiftTemplate[]> {
    await this.ensureDefaultTemplates(organizationId);
    const [rows, rosterUsage, prefUsage, pastLocked] = await Promise.all([
      this.prisma.shiftTemplate.findMany({
        where: { organizationId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.rosterAssignment.groupBy({
        by: ['shiftTemplateId'],
        where: { organizationId, shiftTemplateId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.employeeRosterPreference.groupBy({
        by: ['shiftTemplateId'],
        where: { organizationId, shiftTemplateId: { not: null } },
        _count: { _all: true },
      }),
      this.templatesUsedOnPastDays(organizationId),
    ]);
    const rosterCounts = new Map(
      rosterUsage.map((u) => [u.shiftTemplateId, u._count._all]),
    );
    const prefCounts = new Map(
      prefUsage.map((u) => [u.shiftTemplateId, u._count._all]),
    );
    return rows.map((r) => ({
      ...this.mapTemplate(r),
      usedInRosterDays: rosterCounts.get(r.id) ?? 0,
      usedInEmployeePrefs: prefCounts.get(r.id) ?? 0,
      usedOnPastDays: pastLocked.has(r.id),
    }));
  }

  /**
   * Template ids whose hours drive attendance on a day before today. Attendance is
   * computed live from template hours, so changing them would rewrite past days.
   */
  private async templatesUsedOnPastDays(
    organizationId: string,
    templateId?: string,
  ): Promise<Set<string>> {
    const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const idFilter = templateId ? { equals: templateId } : { not: null };
    const [assignments, prefs] = await Promise.all([
      this.prisma.rosterAssignment.groupBy({
        by: ['shiftTemplateId'],
        where: {
          organizationId,
          shiftTemplateId: idFilter,
          isOff: false,
          date: { lt: today },
          OR: [{ startTime: null }, { endTime: null }],
        },
      }),
      this.prisma.employeeRosterPreference.groupBy({
        by: ['shiftTemplateId'],
        where: {
          organizationId,
          shiftTemplateId: idFilter,
          effectiveFrom: { lt: today },
        },
      }),
    ]);
    const out = new Set<string>();
    for (const row of [...assignments, ...prefs]) {
      if (row.shiftTemplateId) out.add(row.shiftTemplateId);
    }
    return out;
  }

  /**
   * Hard delete only when nothing references the shift. Locks the template row so a
   * concurrent roster/preference insert cannot slip in between the check and delete
   * (the FK is ON DELETE SET NULL, which would silently wipe those days' hours).
   */
  async deleteTemplate(
    organizationId: string,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "ShiftTemplates"
        WHERE id = ${id} AND "organizationId" = ${organizationId}
        FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Shift template not found');
      const [rosterDays, prefs] = await Promise.all([
        tx.rosterAssignment.count({ where: { shiftTemplateId: id } }),
        tx.employeeRosterPreference.count({ where: { shiftTemplateId: id } }),
      ]);
      if (rosterDays > 0 || prefs > 0) {
        const parts: string[] = [];
        if (rosterDays > 0) {
          parts.push(`${rosterDays} roster day${rosterDays === 1 ? '' : 's'}`);
        }
        if (prefs > 0) {
          parts.push(
            `${prefs} employee shift preference${prefs === 1 ? '' : 's'}`,
          );
        }
        throw new ConflictException(
          `This shift is in use (${parts.join(' and ')}). Replace it with another shift everywhere first, or deactivate it instead.`,
        );
      }
      const total = await tx.shiftTemplate.count({ where: { organizationId } });
      if (total <= 1) {
        throw new ConflictException(
          'Keep at least one shift template. Deactivate it instead.',
        );
      }
      await tx.shiftTemplate.delete({ where: { id } });
      return { deleted: true as const, id };
    });
  }

  async createTemplate(
    organizationId: string,
    payload: CreateShiftTemplatePayload,
  ): Promise<ShiftTemplate> {
    await this.ensureDefaultTemplates(organizationId);
    try {
      const bufferMinutes = Math.max(
        0,
        Math.min(180, Math.round(payload.bufferMinutes ?? 10)),
      );
      const row = await this.prisma.shiftTemplate.create({
        data: {
          organizationId,
          name: payload.name.trim(),
          code: payload.code.trim().toLowerCase(),
          startTime: payload.startTime,
          endTime: payload.endTime,
          bufferMinutes,
          color: payload.color?.trim() || null,
          isActive: payload.isActive ?? true,
          sortOrder: payload.sortOrder ?? 100,
        },
      });
      return this.mapTemplate(row);
    } catch {
      throw new ConflictException('A shift with this code already exists');
    }
  }

  async updateTemplate(
    organizationId: string,
    id: string,
    payload: UpdateShiftTemplatePayload,
  ): Promise<ShiftTemplate> {
    const existing = await this.prisma.shiftTemplate.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Shift template not found');
    const startTime = payload.startTime ?? existing.startTime;
    const endTime = payload.endTime ?? existing.endTime;
    if (startTime === endTime) {
      throw new BadRequestException('Start and end time must differ');
    }
    const hoursChanged =
      startTime !== existing.startTime || endTime !== existing.endTime;
    if (hoursChanged) {
      const locked = await this.templatesUsedOnPastDays(organizationId, id);
      if (locked.has(id)) {
        throw new ConflictException(
          'This shift is already used on past days, so its hours cannot change (past attendance would be recalculated). Create a new shift with the new hours and use it from now on.',
        );
      }
    }
    const row = await this.prisma.shiftTemplate.update({
      where: { id },
      data: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.startTime !== undefined
          ? { startTime: payload.startTime }
          : {}),
        ...(payload.endTime !== undefined ? { endTime: payload.endTime } : {}),
        ...(payload.bufferMinutes !== undefined
          ? {
              bufferMinutes: Math.max(
                0,
                Math.min(180, Math.round(payload.bufferMinutes)),
              ),
            }
          : {}),
        ...(payload.color !== undefined
          ? { color: payload.color?.trim() || null }
          : {}),
        ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
        ...(payload.sortOrder !== undefined
          ? { sortOrder: payload.sortOrder }
          : {}),
      },
    });
    return this.mapTemplate(row);
  }

  async softDeactivateTemplate(
    organizationId: string,
    id: string,
  ): Promise<ShiftTemplate> {
    const existing = await this.prisma.shiftTemplate.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Shift template not found');
    const row = await this.prisma.shiftTemplate.update({
      where: { id },
      data: { isActive: false },
    });
    const prefs = await this.prisma.employeeRosterPreference.findMany({
      where: { organizationId, employee: { isActive: true } },
      select: { employeeId: true, effectiveFrom: true, shiftTemplateId: true },
    });
    let pickedByEmployees = 0;
    for (const list of groupPreferences(prefs).values()) {
      if (list[list.length - 1]!.shiftTemplateId === id) pickedByEmployees += 1;
    }
    return { ...this.mapTemplate(row), pickedByEmployees };
  }

  private async assertEmployee(
    organizationId: string,
    employeeId: string,
  ): Promise<{ id: string; name: string; devicePin: string; department: string | null }> {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId, isActive: true },
      select: { id: true, name: true, devicePin: true, department: true },
    });
    if (!emp) throw new BadRequestException('Active employee not found');
    return emp;
  }

  private async assertTemplate(
    organizationId: string,
    templateId: string,
  ): Promise<void> {
    const t = await this.prisma.shiftTemplate.findFirst({
      where: { id: templateId, organizationId, isActive: true },
      select: { id: true },
    });
    if (!t) throw new BadRequestException('Active shift template not found');
  }

  private async normalizeUpsertInput(
    organizationId: string,
    payload: UpsertRosterAssignmentPayload,
  ): Promise<{
    employeeId: string;
    date: string;
    shiftTemplateId: string | null;
    isOff: boolean;
    startTime: string | null;
    endTime: string | null;
    note: string | null;
  }> {
    await this.assertEmployee(organizationId, payload.employeeId);
    const isOff = payload.isOff === true;
    let shiftTemplateId: string | null = null;
    let startTime: string | null = null;
    let endTime: string | null = null;
    if (!isOff) {
      if (payload.shiftTemplateId?.trim()) {
        shiftTemplateId = payload.shiftTemplateId.trim();
        await this.assertTemplate(organizationId, shiftTemplateId);
      }
      if (payload.startTime?.trim() && payload.endTime?.trim()) {
        startTime = payload.startTime.trim();
        endTime = payload.endTime.trim();
      }
      if (!shiftTemplateId && !(startTime && endTime)) {
        throw new BadRequestException(
          'Pick a shift template or set both start and end times',
        );
      }
    }
    return {
      employeeId: payload.employeeId,
      date: payload.date,
      shiftTemplateId,
      isOff,
      startTime,
      endTime,
      note: payload.note?.trim() || null,
    };
  }

  private assignmentInclude = {
    employee: {
      select: {
        id: true,
        name: true,
        devicePin: true,
        department: true,
      },
    },
    shiftTemplate: {
      select: {
        id: true,
        name: true,
        code: true,
        startTime: true,
        endTime: true,
        color: true,
      },
    },
  } as const;

  async upsertAssignment(
    organizationId: string,
    payload: UpsertRosterAssignmentPayload,
  ): Promise<RosterAssignment> {
    const data = await this.normalizeUpsertInput(organizationId, payload);
    const row = await this.prisma.rosterAssignment.upsert({
      where: {
        organizationId_employeeId_date: {
          organizationId,
          employeeId: data.employeeId,
          date: data.date,
        },
      },
      create: {
        organizationId,
        ...data,
        source: 'hr',
      },
      update: {
        shiftTemplateId: data.shiftTemplateId,
        isOff: data.isOff,
        startTime: data.startTime,
        endTime: data.endTime,
        note: data.note,
        source: 'hr',
      },
      include: this.assignmentInclude,
    });
    return this.mapAssignment(row as AssignmentRow);
  }

  private todayYmd(): string {
    return formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
  }

  private assertFutureAssignmentDate(date: string): void {
    const today = this.todayYmd();
    if (date < today) {
      throw new BadRequestException(
        'Past days are locked — attendance has already been recorded',
      );
    }
  }

  private async assertOwnAssignmentEditable(
    organizationId: string,
    employeeId: string,
    date: string,
  ): Promise<void> {
    const existing = await this.prisma.rosterAssignment.findFirst({
      where: { organizationId, employeeId, date },
      select: { source: true },
    });
    if (existing && existing.source !== 'employee') {
      throw new ForbiddenException(
        'HR set this day on the roster board — ask HR to change it',
      );
    }
  }

  private async normalizeMyDayInput(
    organizationId: string,
    payload: UpsertMyRosterDayPayload,
  ): Promise<{
    date: string;
    shiftTemplateId: string | null;
    isOff: boolean;
  }> {
    this.assertFutureAssignmentDate(payload.date);
    const isOff = payload.isOff === true;
    let shiftTemplateId: string | null = null;
    if (!isOff) {
      shiftTemplateId = payload.shiftTemplateId?.trim() ?? null;
      if (!shiftTemplateId) {
        throw new BadRequestException('Pick a shift or mark the day off');
      }
      await this.assertTemplate(organizationId, shiftTemplateId);
    }
    return { date: payload.date, shiftTemplateId, isOff };
  }

  async listActiveTemplates(organizationId: string): Promise<ShiftTemplate[]> {
    const rows = await this.prisma.shiftTemplate.findMany({
      where: { organizationId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => this.mapTemplate(r));
  }

  async upsertMyDayAssignment(
    organizationId: string,
    employeeId: string,
    payload: UpsertMyRosterDayPayload,
  ): Promise<RosterAssignment> {
    const data = await this.normalizeMyDayInput(organizationId, payload);
    await this.assertOwnAssignmentEditable(
      organizationId,
      employeeId,
      data.date,
    );
    const row = await this.prisma.rosterAssignment.upsert({
      where: {
        organizationId_employeeId_date: {
          organizationId,
          employeeId,
          date: data.date,
        },
      },
      create: {
        organizationId,
        employeeId,
        date: data.date,
        shiftTemplateId: data.shiftTemplateId,
        isOff: data.isOff,
        startTime: null,
        endTime: null,
        note: null,
        source: 'employee',
      },
      update: {
        shiftTemplateId: data.shiftTemplateId,
        isOff: data.isOff,
        startTime: null,
        endTime: null,
        note: null,
        source: 'employee',
      },
      include: this.assignmentInclude,
    });
    return this.mapAssignment(row as AssignmentRow);
  }

  async bulkUpsertMyDayAssignments(
    organizationId: string,
    employeeId: string,
    payload: BulkUpsertMyRosterDayPayload,
  ): Promise<{ upserted: number }> {
    let upserted = 0;
    for (const item of payload.items) {
      await this.upsertMyDayAssignment(organizationId, employeeId, item);
      upserted += 1;
    }
    return { upserted };
  }

  async deleteMyDayAssignment(
    organizationId: string,
    employeeId: string,
    date: string,
  ): Promise<{ deleted: boolean }> {
    this.assertFutureAssignmentDate(date);
    const existing = await this.prisma.rosterAssignment.findFirst({
      where: { organizationId, employeeId, date },
      select: { id: true, source: true },
    });
    if (!existing) return { deleted: false };
    if (existing.source !== 'employee') {
      throw new ForbiddenException(
        'HR set this day on the roster board — ask HR to clear it',
      );
    }
    await this.prisma.rosterAssignment.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  async bulkUpsert(
    organizationId: string,
    payload: BulkUpsertRosterAssignmentsPayload,
  ): Promise<{ upserted: number }> {
    let upserted = 0;
    for (const item of payload.items) {
      await this.upsertAssignment(organizationId, item);
      upserted += 1;
    }
    return { upserted };
  }

  async deleteAssignment(
    organizationId: string,
    employeeId: string,
    date: string,
  ): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.rosterAssignment.findFirst({
      where: { organizationId, employeeId, date },
      select: { id: true },
    });
    if (!existing) return { deleted: false };
    await this.prisma.rosterAssignment.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  /** Board-style rows for employee picks, skipping plain office-hour days. */
  private async preferenceAssignments(
    organizationId: string,
    from: string,
    to: string,
    employeeIds?: string[],
  ): Promise<RosterAssignment[]> {
    const days = await loadPreferenceDays(this.prisma, organizationId, from, to, {
      employeeIds,
      activeOnly: true,
    });
    return days
      .filter(({ day, isOfficeWeekend }) => day.isOff || day.shift || isOfficeWeekend)
      .map(({ employee, date, pref, day }) => ({
        id: `pref:${employee.id}:${date}`,
        employeeId: employee.id,
        employeeName: employee.name,
        devicePin: employee.devicePin,
        department: employee.department,
        date,
        shiftTemplateId: day.isOff ? null : (day.shift?.id ?? null),
        shiftTemplateName: day.isOff ? null : (day.shift?.name ?? null),
        shiftTemplateCode: day.isOff ? null : (day.shift?.code ?? null),
        shiftColor: day.isOff ? null : (day.shift?.color ?? null),
        isOff: day.isOff,
        startTime: null,
        endTime: null,
        effectiveStartTime: day.isOff ? null : day.startTime,
        effectiveEndTime: day.isOff ? null : day.endTime,
        note: null,
        source: 'employee' as const,
        createdAt: pref.createdAt.toISOString(),
        updatedAt: pref.updatedAt.toISOString(),
      }));
  }

  async listAssignments(
    organizationId: string,
    options: {
      from: string;
      to: string;
      employeeId?: string;
      employeeIds?: string[];
      /** Add employee-picked shifts / off days where HR has no entry. */
      includePreferences?: boolean;
    },
  ): Promise<RosterAssignment[]> {
    const from = options.from.trim();
    const to = options.to.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new BadRequestException('from/to must be YYYY-MM-DD');
    }
    if (from > to) throw new BadRequestException('from must be <= to');
    if (options.employeeIds && options.employeeIds.length === 0) {
      return [];
    }
    const rows = await this.prisma.rosterAssignment.findMany({
      where: {
        organizationId,
        date: { gte: from, lte: to },
        ...(options.employeeId ? { employeeId: options.employeeId } : {}),
        ...(options.employeeIds
          ? { employeeId: { in: options.employeeIds } }
          : {}),
      },
      include: this.assignmentInclude,
      orderBy: [{ date: 'asc' }, { employee: { name: 'asc' } }],
    });
    const hr = rows.map((r) => this.mapAssignment(r as AssignmentRow));
    if (!options.includePreferences) return hr;
    const scope = options.employeeId ? [options.employeeId] : options.employeeIds;
    const taken = new Set(hr.map((a) => `${a.employeeId}:${a.date}`));
    const picked = (await this.preferenceAssignments(organizationId, from, to, scope)).filter(
      (a) => !taken.has(`${a.employeeId}:${a.date}`),
    );
    if (!picked.length) return hr;
    return [...hr, ...picked].sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.employeeName.localeCompare(b.employeeName),
    );
  }

  /**
   * Map empId:date → effective hours for attendance daily calc.
   * HR roster rows first; employee-picked shift / off days fill the rest.
   * Days with neither are absent from the map (office rules apply).
   */
  async getEffectiveScheduleMap(
    organizationId: string,
    from: string,
    to: string,
    employeeIds?: string[],
  ): Promise<Map<string, EffectiveRosterDay>> {
    return loadEffectiveScheduleMap(this.prisma, organizationId, from, to, employeeIds);
  }

  async getBoard(
    organizationId: string,
    options: {
      from: string;
      to: string;
      employeeId?: string;
      q?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<RosterBoard> {
    const from = options.from.trim();
    const to = options.to.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new BadRequestException('from/to must be YYYY-MM-DD');
    }
    if (from > to) throw new BadRequestException('from must be <= to');
    const dates = eachDateInclusive(from, to);
    if (dates.length > 62) {
      throw new BadRequestException('Board range cannot exceed 62 days');
    }

    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
    const q = options.q?.trim();
    const employeeWhere = {
      organizationId,
      isActive: true,
      ...(options.employeeId ? { id: options.employeeId } : {}),
      ...(q
        ? {
            OR: [
              {
                name: {
                  contains: q,
                  mode: 'insensitive' as const,
                },
              },
              {
                devicePin: {
                  contains: q,
                  mode: 'insensitive' as const,
                },
              },
              {
                department: {
                  contains: q,
                  mode: 'insensitive' as const,
                },
              },
              {
                employeeCode: {
                  contains: q,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [templates, total, employees, assignmentCount, off, policy] =
      await Promise.all([
        this.listTemplates(organizationId),
        this.prisma.attendanceEmployee.count({ where: employeeWhere }),
        this.prisma.attendanceEmployee.findMany({
          where: employeeWhere,
          orderBy: [{ name: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            name: true,
            devicePin: true,
            department: true,
          },
        }),
        this.prisma.rosterAssignment.count({
          where: {
            organizationId,
            date: { gte: from, lte: to },
            employee: { is: employeeWhere },
          },
        }),
        this.leave.getAttendanceOffDays(organizationId, from, to),
        this.prisma.attendancePolicy.findUnique({
          where: { organizationId },
          select: { weekendDays: true },
        }),
      ]);

    const employeeIds = employees.map((e) => e.id);
    const assignments = await this.listAssignments(organizationId, {
      from,
      to,
      employeeIds,
      includePreferences: true,
    });

    const byKey = new Map(
      assignments.map((a) => [`${a.employeeId}:${a.date}`, a] as const),
    );

    return {
      from,
      to,
      templates: templates.filter((t) => t.isActive),
      weekendDays: policy?.weekendDays?.length ? policy.weekendDays : [5, 6],
      holidays: [...off.holidays].sort(),
      total,
      page,
      pageSize,
      assignmentCount,
      employees: employees.map((emp) => {
        const days: Record<string, RosterAssignment | null> = {};
        for (const d of dates) {
          days[d] = byKey.get(`${emp.id}:${d}`) ?? null;
        }
        return {
          employeeId: emp.id,
          employeeName: emp.name,
          devicePin: emp.devicePin,
          department: emp.department,
          days,
        };
      }),
    };
  }

  async listOnDuty(
    organizationId: string,
    date?: string,
  ): Promise<RosterOnDutyItem[]> {
    const day =
      date?.trim() || formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    const rows = await this.listAssignments(organizationId, {
      from: day,
      to: day,
      includePreferences: true,
    });
    return rows
      .filter((r) => !r.isOff && r.effectiveStartTime && r.effectiveEndTime)
      .map((r) => ({
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        devicePin: r.devicePin,
        department: r.department,
        date: r.date,
        shiftLabel:
          r.shiftTemplateName ||
          `${r.effectiveStartTime}–${r.effectiveEndTime}`,
        startTime: r.effectiveStartTime!,
        endTime: r.effectiveEndTime!,
        shiftColor: r.shiftColor ?? null,
        isOvernight: isOvernightShift(
          r.effectiveStartTime!,
          r.effectiveEndTime!,
        ),
      }));
  }

  async listMismatches(
    organizationId: string,
    options: {
      date?: string;
      dailyRows: Array<{
        date: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department?: string | null;
        status: string;
        punchCount: number;
      }>;
      activeEmployeeIds: string[];
    },
  ): Promise<RosterMismatchItem[]> {
    const day =
      options.date?.trim() ||
      formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }

    const assignments = await this.listAssignments(organizationId, {
      from: day,
      to: day,
      includePreferences: true,
    });
    const byEmp = new Map(assignments.map((a) => [a.employeeId, a]));
    const dailyByEmp = new Map(
      options.dailyRows
        .filter((r) => r.date === day)
        .map((r) => [r.employeeId, r]),
    );

    const out: RosterMismatchItem[] = [];
    const weekendDays =
      (
        await this.prisma.attendancePolicy.findUnique({
          where: { organizationId },
          select: { weekendDays: true },
        })
      )?.weekendDays ?? [5, 6];
    const isWeekend = weekendDays.includes(
      weekdayInTimeZone(day, ATTENDANCE_TIMEZONE),
    );
    const off = await this.leave.getAttendanceOffDays(organizationId, day, day);
    const isHoliday = off.holidays.has(day);

    for (const empId of options.activeEmployeeIds) {
      const assignment = byEmp.get(empId);
      const daily = dailyByEmp.get(empId);
      const name = daily?.employeeName ?? assignment?.employeeName ?? empId;
      const pin = daily?.devicePin ?? assignment?.devicePin ?? '';
      const dept = daily?.department ?? assignment?.department ?? null;

      if (assignment?.isOff && (daily?.punchCount ?? 0) > 0) {
        out.push({
          kind: 'worked_on_off',
          date: day,
          employeeId: empId,
          employeeName: name,
          devicePin: pin,
          department: dept,
          message: 'Rostered off but punched in',
          rosterLabel: 'Off',
          attendanceStatus: daily?.status ?? null,
        });
        continue;
      }

      if (
        assignment &&
        !assignment.isOff &&
        daily &&
        daily.status === 'absent' &&
        !isHoliday
      ) {
        out.push({
          kind: 'absent_on_duty',
          date: day,
          employeeId: empId,
          employeeName: name,
          devicePin: pin,
          department: dept,
          message: isWeekend
            ? 'Rostered on weekend duty but marked absent'
            : 'Rostered on duty but marked absent',
          rosterLabel:
            assignment.shiftTemplateName ||
            `${assignment.effectiveStartTime}–${assignment.effectiveEndTime}`,
          attendanceStatus: daily.status,
        });
        continue;
      }

      // Flag missing roster only on weekdays that are not holidays,
      // and only when the org already uses roster for someone that day.
      if (
        !assignment &&
        assignments.some((a) => a.source !== 'employee') &&
        !isWeekend &&
        !isHoliday &&
        daily &&
        daily.status !== 'leave'
      ) {
        out.push({
          kind: 'no_assignment',
          date: day,
          employeeId: empId,
          employeeName: name,
          devicePin: pin,
          department: dept,
          message: 'No roster assignment for this working day',
          rosterLabel: null,
          attendanceStatus: daily.status,
        });
      }
    }

    return out;
  }

  async copyRange(
    organizationId: string,
    payload: CopyRosterWeekPayload,
  ): Promise<{ copied: number }> {
    const source = await this.prisma.rosterAssignment.findMany({
      where: {
        organizationId,
        date: { gte: payload.sourceFrom, lte: payload.sourceTo },
        ...(payload.employeeIds?.length
          ? { employeeId: { in: payload.employeeIds } }
          : {}),
      },
    });
    if (source.length === 0) return { copied: 0 };

    const sourceDates = eachDateInclusive(payload.sourceFrom, payload.sourceTo);
    let copied = 0;
    for (const row of source) {
      const offset = sourceDates.indexOf(row.date);
      if (offset < 0) continue;
      const targetDate = addDaysYmd(payload.targetFrom, offset);
      await this.prisma.rosterAssignment.upsert({
        where: {
          organizationId_employeeId_date: {
            organizationId,
            employeeId: row.employeeId,
            date: targetDate,
          },
        },
        create: {
          organizationId,
          employeeId: row.employeeId,
          date: targetDate,
          shiftTemplateId: row.shiftTemplateId,
          isOff: row.isOff,
          startTime: row.startTime,
          endTime: row.endTime,
          note: row.note,
          source: 'hr',
        },
        update: {
          shiftTemplateId: row.shiftTemplateId,
          isOff: row.isOff,
          startTime: row.startTime,
          endTime: row.endTime,
          note: row.note,
          source: 'hr',
        },
      });
      copied += 1;
    }
    return { copied };
  }

  async myAssignments(
    organizationId: string,
    userId: string,
    from: string,
    to: string,
  ): Promise<RosterAssignment[]> {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
      select: { id: true },
    });
    if (!emp) return [];
    return this.listAssignments(organizationId, {
      from,
      to,
      employeeId: emp.id,
      includePreferences: true,
    });
  }
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
