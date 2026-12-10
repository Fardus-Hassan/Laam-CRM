import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  DEFAULT_SELF_SERVICE_FIELD_MODES,
  formatOffDays,
  profileChangeFieldSchema,
  SELF_SERVICE_FIELD_LABELS,
  SELF_SERVICE_JOB_FIELDS,
  SELF_SERVICE_PROFILE_FIELDS,
  selfServiceFieldModeSchema,
  type MyRosterSelection,
  type ProfileChangeField,
  type RosterPreference,
  type SelfServiceMeOptions,
  type UpdateMyRosterPayload,
  type UpdateAttendanceEmployeePayload,
  type BulkApproveProfileRequestsResult,
  type EmployeeProfileChangeQueue,
  type EmployeeProfileChangeRequest,
  type EmployeeSelfServiceSettings,
  type MyProfileUpdateResult,
  type ProfileChangeItem,
  type ProfileChangeRequestStatus,
  type ProfileChangeWarning,
  type ReviewProfileChangeRequestPayload,
  type SelfServiceFieldModes,
  type SelfServiceProfileField,
  type UpdateEmployeeSelfServiceSettingsPayload,
  type UpdateMyProfileParsed,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import {
  addDaysYmd,
  ATTENDANCE_TIMEZONE,
  formatDateInTimeZone,
} from './attendance-daily.util';
import { groupPreferences, preferenceOn } from './roster-preference.util';
import { NotificationsService } from './notifications.service';
import { ObjectStorageService } from './object-storage.service';

/** Fields stored as a single text column on AttendanceEmployee. */
type NonColumnField =
  | 'photo'
  | 'manager'
  | 'salary'
  | 'rosterShift'
  | 'offDays'
  | 'rosterBoard';
type ColumnField = Exclude<SelfServiceProfileField, NonColumnField>;

const NON_COLUMN_FIELDS: readonly string[] = [
  'photo',
  'manager',
  'salary',
  'rosterShift',
  'offDays',
  'rosterBoard',
] satisfies NonColumnField[];

export const SELF_SERVICE_TEXT_FIELDS: ColumnField[] =
  SELF_SERVICE_PROFILE_FIELDS.filter(
    (f): f is ColumnField => !NON_COLUMN_FIELDS.includes(f),
  );

/** Fields recorded when HR edits the employee record (salary / roster live elsewhere). */
const HR_DIFF_FIELDS: ProfileChangeField[] = SELF_SERVICE_PROFILE_FIELDS.filter(
  (f) =>
    f !== 'salary' &&
    f !== 'rosterShift' &&
    f !== 'offDays' &&
    f !== 'rosterBoard',
);

const JOB_FIELDS = new Set<ProfileChangeField>(SELF_SERVICE_JOB_FIELDS);

/** Save paths owned by other services (HR employee update, payroll). */
export type SelfServiceAppliers = {
  updateEmployee: (
    employeeId: string,
    payload: UpdateAttendanceEmployeePayload,
  ) => Promise<unknown>;
  salaryBlockedReason: (
    employeeId: string,
    grossBdt: number,
  ) => Promise<string | null>;
  setGross: (
    employeeId: string,
    grossBdt: number,
  ) => Promise<{ from: number | null; to: number }>;
};

export function formatShift(
  start: string | null,
  end: string | null,
): string | null {
  return start && end ? `${start}–${end}` : null;
}

const PROFILE_HREF = '/dashboard/profile';
const ALREADY_REVIEWED_MESSAGE =
  'This request was already reviewed or cancelled. Refresh to see the latest.';

const STATUSES: readonly ProfileChangeRequestStatus[] = [
  'applied',
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'hr_updated',
];

function clampPageSize(value: number | undefined, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(50, Math.max(1, Math.floor(n)));
}

function clampPage(value: number | undefined, total: number, pageSize: number): number {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const n = Number(value);
  const requested = Number.isFinite(n) ? Math.floor(n) : 1;
  return Math.min(pages, Math.max(1, requested));
}

type UploadedImage = {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
};

/** Profile values used for diffing / stale checks. */
export type ProfileSnapshot = Record<
  Exclude<ColumnField, 'name' | 'devicePin'>,
  string | null
> & {
  name: string;
  devicePin: string;
  imageUrl: string | null;
  managerUserId: string | null;
  workStartTime: string | null;
  workEndTime: string | null;
};

const EMPLOYEE_SNAPSHOT_SELECT = {
  name: true,
  devicePin: true,
  phone: true,
  address: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  dateOfBirth: true,
  gender: true,
  nid: true,
  employeeCode: true,
  email: true,
  department: true,
  designation: true,
  employmentType: true,
  joiningDate: true,
  lastWorkingDate: true,
  managerUserId: true,
  workStartTime: true,
  workEndTime: true,
  imageUrl: true,
  paymentMethod: true,
  bankName: true,
  bankBranch: true,
  bankRoutingNumber: true,
  bankAccount: true,
} as const;

type RequestRow = {
  id: string;
  employeeId: string;
  requestedByUserId: string;
  changes: Prisma.JsonValue;
  photoUrl: string | null;
  status: string;
  reviewNote: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  employee: ProfileSnapshot;
};

export function normalizeFieldModes(raw: unknown): SelfServiceFieldModes {
  const src =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_SELF_SERVICE_FIELD_MODES };
  for (const field of SELF_SERVICE_PROFILE_FIELDS) {
    // Legacy "approval" mode: HR allowed the field, so it is editable now.
    const raw = src[field] === 'approval' ? 'direct' : src[field];
    const parsed = selfServiceFieldModeSchema.safeParse(raw);
    if (parsed.success) out[field] = parsed.data;
  }
  return out;
}

export function isSelfServiceOpen(
  row: {
    enabled: boolean;
    openFrom: string | null;
    openUntil: string | null;
  } | null,
  today: string,
): boolean {
  if (!row) return true;
  if (!row.enabled) return false;
  if (row.openFrom && today < row.openFrom) return false;
  if (row.openUntil && today > row.openUntil) return false;
  return true;
}

function cleanText(value: string | null | undefined): string | null {
  const t = typeof value === 'string' ? value.trim() : null;
  return t ? t : null;
}

function currentValue(snapshot: ProfileSnapshot, field: ProfileChangeField) {
  switch (field) {
    case 'photo':
      return cleanText(snapshot.imageUrl);
    case 'manager':
      return cleanText(snapshot.managerUserId);
    case 'shift':
      return formatShift(snapshot.workStartTime, snapshot.workEndTime);
    case 'salary':
    case 'rosterShift':
    case 'offDays':
      return null;
    default:
      return cleanText(snapshot[field]);
  }
}

/** Field-level diff between two profile snapshots (salary lives in payroll, not here). */
export function diffProfileSnapshots(
  before: ProfileSnapshot,
  after: ProfileSnapshot,
): ProfileChangeItem[] {
  const out: ProfileChangeItem[] = [];
  for (const field of HR_DIFF_FIELDS) {
    const from = currentValue(before, field);
    const to = currentValue(after, field);
    if (from !== to) out.push({ field, from, to });
  }
  return out;
}

/**
 * Stale = the profile no longer holds the value the employee saw when asking.
 * Locked = HR has since locked the field for self-service.
 */
export function computeRequestWarnings(
  changes: ProfileChangeItem[],
  snapshot: ProfileSnapshot,
  fieldModes: SelfServiceFieldModes,
): ProfileChangeWarning[] {
  const out: ProfileChangeWarning[] = [];
  for (const c of changes) {
    const current = currentValue(snapshot, c.field);
    if (c.field !== 'shift' && fieldModes[c.field] === 'locked') {
      out.push({ field: c.field, kind: 'locked', current });
    }
    if (current !== cleanText(c.from) && current !== cleanText(c.to)) {
      out.push({ field: c.field, kind: 'stale', current });
    }
  }
  return out;
}

export function describeWarnings(warnings: ProfileChangeWarning[]): string {
  return warnings
    .map((w) =>
      w.kind === 'locked'
        ? `${SELF_SERVICE_FIELD_LABELS[w.field]} is now locked`
        : `${SELF_SERVICE_FIELD_LABELS[w.field]} changed since the request`,
    )
    .join('; ');
}

function fieldList(changes: ProfileChangeItem[]): string {
  return changes.map((c) => SELF_SERVICE_FIELD_LABELS[c.field]).join(', ');
}

@Injectable()
export class EmployeeSelfServiceService {
  private readonly logger = new Logger(EmployeeSelfServiceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  private today(): string {
    return formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
  }

  // ── Settings (HR) ─────────────────────────────────────────────────────────

  async getSettings(
    organizationId: string,
  ): Promise<EmployeeSelfServiceSettings> {
    const row = await this.prisma.employeeSelfServiceSettings.findUnique({
      where: { organizationId },
    });
    return {
      enabled: row?.enabled ?? true,
      openFrom: row?.openFrom ?? null,
      openUntil: row?.openUntil ?? null,
      fieldModes: normalizeFieldModes(row?.fieldModes),
      maxOffDaysPerWeek: row?.maxOffDaysPerWeek ?? 2,
      maxOffPerDay: row?.maxOffPerDay ?? null,
      isOpenNow: isSelfServiceOpen(row, this.today()),
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  }

  async updateSettings(
    organizationId: string,
    userId: string,
    payload: UpdateEmployeeSelfServiceSettingsPayload,
  ): Promise<EmployeeSelfServiceSettings> {
    const current = await this.getSettings(organizationId);
    const fieldModes = normalizeFieldModes({
      ...current.fieldModes,
      ...(payload.fieldModes ?? {}),
    });
    const data = {
      enabled: payload.enabled,
      openFrom:
        payload.openFrom !== undefined ? payload.openFrom : current.openFrom,
      openUntil:
        payload.openUntil !== undefined ? payload.openUntil : current.openUntil,
      fieldModes,
      maxOffDaysPerWeek: payload.maxOffDaysPerWeek ?? current.maxOffDaysPerWeek,
      maxOffPerDay:
        payload.maxOffPerDay !== undefined
          ? payload.maxOffPerDay
          : current.maxOffPerDay,
      updatedByUserId: userId,
    };
    if (data.openFrom && data.openUntil && data.openUntil < data.openFrom) {
      throw new BadRequestException('Open until must be on or after open from');
    }
    const today = this.today();
    if (data.enabled && data.openUntil && data.openUntil < today) {
      throw new BadRequestException(
        'Open until is in the past — pick a later date or clear it',
      );
    }
    await this.prisma.employeeSelfServiceSettings.upsert({
      where: { organizationId },
      create: { organizationId, ...data },
      update: data,
    });

    const windowChanged =
      data.openFrom !== current.openFrom ||
      data.openUntil !== current.openUntil;
    if (data.enabled && (!current.enabled || windowChanged)) {
      void this.announceWindow(
        organizationId,
        userId,
        data.openFrom,
        data.openUntil,
        today,
      );
    }
    return this.getHrSettings(organizationId);
  }

  async getHrSettings(
    organizationId: string,
  ): Promise<EmployeeSelfServiceSettings> {
    const [settings, rosterUsage] = await Promise.all([
      this.getSettings(organizationId),
      this.rosterLimitUsage(organizationId),
    ]);
    return { ...settings, rosterUsage };
  }

  /** Tell every linked, active employee that editing is (or will be) open. */
  private async announceWindow(
    organizationId: string,
    actorUserId: string,
    openFrom: string | null,
    openUntil: string | null,
    today: string,
  ) {
    try {
      const employees = await this.prisma.attendanceEmployee.findMany({
        where: {
          organizationId,
          isActive: true,
          userId: { not: null },
          user: { status: 'active' },
        },
        select: { userId: true },
      });
      const until = openUntil ? ` until ${openUntil}` : '';
      const upcoming = openFrom && openFrom > today;
      const title = upcoming
        ? 'Profile editing opens soon'
        : 'You can update your profile now';
      const body = upcoming
        ? `HR opened profile editing from ${openFrom}${until}. Check your details are correct.`
        : `HR opened profile editing${until}. Check your phone, address and emergency contact.`;
      for (const e of employees) {
        if (!e.userId || e.userId === actorUserId) continue;
        await this.notifications
          .create({
            organizationId,
            userId: e.userId,
            type: 'system',
            title,
            body,
            href: PROFILE_HREF,
          })
          .catch(() => undefined);
      }
    } catch (err) {
      this.logger.warn(
        `self-service announce failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // ── Employee side ─────────────────────────────────────────────────────────

  private async requireMyEmployee(organizationId: string, userId: string) {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      throw new BadRequestException(
        'Your login is not linked to an employee profile. Ask HR to link it.',
      );
    }
    return employee;
  }

  private async requireOpen(organizationId: string) {
    const settings = await this.getSettings(organizationId);
    if (!settings.isOpenNow) {
      throw new ForbiddenException(
        'Profile editing is closed right now. Ask HR if something needs changing.',
      );
    }
    return settings;
  }

  /** Self-service day-by-day roster board (My roster page). */
  async ensureMyRosterBoardEdit(organizationId: string, userId: string) {
    const settings = await this.requireOpen(organizationId);
    if (settings.fieldModes.rosterBoard !== 'direct') {
      throw new ForbiddenException(
        `${SELF_SERVICE_FIELD_LABELS.rosterBoard} can't be changed here — ask HR.`,
      );
    }
    const employee = await this.requireMyEmployee(organizationId, userId);
    return { settings, employee };
  }

  async updateMyProfile(
    organizationId: string,
    userId: string,
    payload: UpdateMyProfileParsed,
    appliers?: SelfServiceAppliers,
  ): Promise<MyProfileUpdateResult> {
    const settings = await this.requireOpen(organizationId);
    const employee = await this.requireMyEmployee(organizationId, userId);
    const assertOpen = (field: SelfServiceProfileField) => {
      if (settings.fieldModes[field] === 'locked') {
        throw new ForbiddenException(
          `${SELF_SERVICE_FIELD_LABELS[field]} can't be changed here — ask HR.`,
        );
      }
    };

    const changes: ProfileChangeItem[] = [];
    for (const field of SELF_SERVICE_TEXT_FIELDS) {
      if (payload[field] === undefined) continue;
      const next = cleanText(payload[field]);
      const prev = cleanText(employee[field]);
      if (next === prev) continue;
      assertOpen(field);
      changes.push({ field, from: prev, to: next });
    }

    if (payload.managerUserId !== undefined) {
      const next = payload.managerUserId ?? null;
      if (next !== employee.managerUserId) {
        assertOpen('manager');
        if (next === userId) {
          throw new BadRequestException('You cannot be your own line manager');
        }
        changes.push({
          field: 'manager',
          from: employee.managerUserId,
          to: next,
        });
      }
    }

    for (const kind of ['department', 'designation'] as const) {
      const change = changes.find((c) => c.field === kind);
      if (change?.to)
        await this.assertHrOption(organizationId, kind, change.to);
    }

    const wantsSalary = payload.grossSalaryBdt !== undefined;
    if (wantsSalary) assertOpen('salary');
    const usesOtherServices =
      wantsSalary || changes.some((c) => JOB_FIELDS.has(c.field));
    if (usesOtherServices && !appliers) {
      throw new BadRequestException('This field cannot be saved from here');
    }
    if (wantsSalary) {
      const blocked = await appliers!.salaryBlockedReason(
        employee.id,
        payload.grossSalaryBdt!,
      );
      if (blocked) throw new BadRequestException(blocked);
    }

    if (!usesOtherServices) {
      if (!changes.length) return { applied: [], pendingApproval: [] };
      await this.prisma.$transaction([
        this.prisma.attendanceEmployee.update({
          where: { id: employee.id },
          data: Object.fromEntries(changes.map((c) => [c.field, c.to])),
        }),
        this.prisma.employeeProfileChangeRequest.create({
          data: {
            organizationId,
            employeeId: employee.id,
            requestedByUserId: userId,
            changes,
            status: 'applied',
          },
        }),
      ]);
      return { applied: changes.map((c) => c.field), pendingApproval: [] };
    }

    // Job fields go through HR's employee update so PIN / date / shift / manager
    // rules stay identical to an HR edit.
    if (changes.length) {
      const patch: UpdateAttendanceEmployeePayload = {};
      for (const c of changes) {
        if (c.field === 'manager') patch.managerUserId = c.to;
        else if (c.field === 'devicePin') {
          patch.devicePin = c.to ?? undefined;
        } else if (c.field === 'gender') {
          patch.gender = (c.to ??
            null) as UpdateAttendanceEmployeePayload['gender'];
        } else if (c.field === 'employmentType') {
          patch.employmentType = (c.to ??
            null) as UpdateAttendanceEmployeePayload['employmentType'];
        } else if (c.field === 'paymentMethod') {
          patch.paymentMethod = (c.to ??
            null) as UpdateAttendanceEmployeePayload['paymentMethod'];
        } else if (c.field !== 'photo' && c.field !== 'salary') {
          (patch as Record<string, string | null>)[c.field] = c.to;
        }
      }
      await appliers!.updateEmployee(employee.id, patch);
    }
    if (wantsSalary) {
      const salary = await appliers!.setGross(
        employee.id,
        payload.grossSalaryBdt!,
      );
      if (salary.from !== salary.to) {
        changes.push({
          field: 'salary',
          from: salary.from === null ? null : String(salary.from),
          to: String(salary.to),
        });
      }
    }
    if (!changes.length) return { applied: [], pendingApproval: [] };
    await this.prisma.employeeProfileChangeRequest.create({
      data: {
        organizationId,
        employeeId: employee.id,
        requestedByUserId: userId,
        changes,
        status: 'applied',
      },
    });
    return { applied: changes.map((c) => c.field), pendingApproval: [] };
  }

  private async assertHrOption(
    organizationId: string,
    kind: 'department' | 'designation',
    label: string,
  ) {
    const found = await this.prisma.hrOrgOption.findFirst({
      where: {
        organizationId,
        kind,
        isActive: true,
        label: { equals: label, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException(
        `Pick a ${kind} from the list — new ones are added by HR`,
      );
    }
  }

  /** Pick-lists for unlocked job fields. */
  async getMeOptions(
    organizationId: string,
    userId: string,
    fieldModes: SelfServiceFieldModes,
    salaryOf?: (
      employeeId: string,
    ) => Promise<{ grossBdt: number | null; blockedReason: string | null }>,
  ): Promise<SelfServiceMeOptions> {
    const open = (f: SelfServiceProfileField) => fieldModes[f] !== 'locked';
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
      select: { id: true },
    });
    const kinds = (['department', 'designation'] as const).filter(open);
    const [options, managers, salary] = await Promise.all([
      kinds.length
        ? this.prisma.hrOrgOption.findMany({
            where: { organizationId, isActive: true, kind: { in: [...kinds] } },
            orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
            select: { kind: true, label: true },
          })
        : Promise.resolve([]),
      open('manager')
        ? this.prisma.user.findMany({
            where: { organizationId, status: 'active', id: { not: userId } },
            orderBy: { name: 'asc' },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      open('salary') && employee && salaryOf
        ? salaryOf(employee.id)
        : Promise.resolve(null),
    ]);
    return {
      departments: options
        .filter((o) => o.kind === 'department')
        .map((o) => o.label),
      designations: options
        .filter((o) => o.kind === 'designation')
        .map((o) => o.label),
      managers,
      salary,
    };
  }

  // ── Roster self-select ────────────────────────────────────────────────────

  private rosterPreferenceRows(organizationId: string, employeeId: string) {
    return this.prisma.employeeRosterPreference.findMany({
      where: { organizationId, employeeId },
      orderBy: { effectiveFrom: 'asc' },
      include: {
        shiftTemplate: {
          select: { id: true, name: true, startTime: true, endTime: true },
        },
      },
    });
  }

  /** Weekdays other employees have already filled up to the per-day limit. */
  private async fullOffDays(
    organizationId: string,
    exceptEmployeeId: string,
    maxOffPerDay: number | null,
    db: Pick<PrismaService, 'employeeRosterPreference'> = this.prisma,
  ): Promise<number[]> {
    if (maxOffPerDay == null) return [];
    const counts = await this.offDayCounts(
      organizationId,
      exceptEmployeeId,
      db,
    );
    return [...counts].filter(([, n]) => n >= maxOffPerDay).map(([day]) => day);
  }

  /** Weekday → how many active employees currently pick it as their off day. */
  private async offDayCounts(
    organizationId: string,
    exceptEmployeeId: string,
    db: Pick<PrismaService, 'employeeRosterPreference'> = this.prisma,
  ): Promise<Map<number, number>> {
    const rows = await db.employeeRosterPreference.findMany({
      where: {
        organizationId,
        employeeId: { not: exceptEmployeeId },
        employee: { isActive: true },
      },
      select: { employeeId: true, effectiveFrom: true, offDays: true },
    });
    const counts = new Map<number, number>();
    for (const list of groupPreferences(rows).values()) {
      for (const day of list[list.length - 1]!.offDays) {
        counts.set(day, (counts.get(day) ?? 0) + 1);
      }
    }
    return counts;
  }

  /** How close today's picks are to the HR limits (for the settings screen). */
  private async rosterLimitUsage(organizationId: string) {
    const rows = await this.prisma.employeeRosterPreference.findMany({
      where: { organizationId, employee: { isActive: true } },
      select: { employeeId: true, effectiveFrom: true, offDays: true },
    });
    const counts = new Map<number, number>();
    let mostOffDaysPicked = 0;
    for (const list of groupPreferences(rows).values()) {
      const offDays = list[list.length - 1]!.offDays;
      mostOffDaysPicked = Math.max(mostOffDaysPicked, offDays.length);
      for (const day of offDays) counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    let busiestOffDay: { day: number; count: number } | null = null;
    for (const [day, count] of counts) {
      if (!busiestOffDay || count > busiestOffDay.count)
        busiestOffDay = { day, count };
    }
    return { mostOffDaysPicked, busiestOffDay };
  }

  async getMyRoster(
    organizationId: string,
    userId: string,
  ): Promise<MyRosterSelection> {
    const employee = await this.requireMyEmployee(organizationId, userId);
    return this.rosterSelectionFor(organizationId, employee);
  }

  /** HR view of any employee's shift / off-day pick (same shape as self-service). */
  async getEmployeeRoster(
    organizationId: string,
    employeeId: string,
  ): Promise<MyRosterSelection> {
    const employee = await this.requireOrgEmployee(organizationId, employeeId);
    return this.rosterSelectionFor(organizationId, employee);
  }

  private async requireOrgEmployee(organizationId: string, employeeId: string) {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId, isActive: true },
    });
    if (!employee)
      throw new NotFoundException('Employee not found or inactive');
    return employee;
  }

  private async rosterSelectionFor(
    organizationId: string,
    employee: { id: string },
  ): Promise<MyRosterSelection> {
    const today = this.today();
    const rows = await this.rosterPreferenceRows(organizationId, employee.id);
    const keptShiftId = rows.at(-1)?.shiftTemplateId ?? null;
    const [settings, policy, shifts] = await Promise.all([
      this.getSettings(organizationId),
      this.prisma.attendancePolicy.findUnique({ where: { organizationId } }),
      this.prisma.shiftTemplate.findMany({
        where: {
          organizationId,
          OR: [
            { isActive: true },
            ...(keptShiftId ? [{ id: keptShiftId }] : []),
          ],
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          color: true,
          isActive: true,
        },
      }),
    ]);
    const toPreference = (
      row: (typeof rows)[number] | null,
    ): RosterPreference | null =>
      row
        ? {
            effectiveFrom: row.effectiveFrom,
            shiftTemplateId: row.shiftTemplateId,
            shiftName: row.shiftTemplate?.name ?? null,
            startTime: row.shiftTemplate?.startTime ?? null,
            endTime: row.shiftTemplate?.endTime ?? null,
            offDays: [...row.offDays].sort(),
          }
        : null;
    const currentRow = preferenceOn(rows, today);
    const isEmpty = (row: (typeof rows)[number] | null) =>
      !row || (!row.shiftTemplateId && row.offDays.length === 0);
    const upcomingRow =
      rows.filter((r) => r.effectiveFrom > today).at(-1) ?? null;
    return {
      current: isEmpty(currentRow) ? null : toPreference(currentRow),
      upcoming: toPreference(upcomingRow),
      shifts,
      officeWeekendDays: policy?.weekendDays?.length
        ? policy.weekendDays
        : [5, 6],
      officeHours: {
        startTime: policy?.workStartTime || '10:00',
        endTime: policy?.workEndTime || '19:00',
      },
      maxOffDaysPerWeek: settings.maxOffDaysPerWeek,
      maxOffPerDay: settings.maxOffPerDay,
      fullOffDays: await this.fullOffDays(
        organizationId,
        employee.id,
        settings.maxOffPerDay,
      ),
    };
  }

  /**
   * Save the employee's shift / weekly off days. Always starts tomorrow so a
   * late arrival can't be fixed by switching shift, and past days never change.
   */
  async updateMyRoster(
    organizationId: string,
    userId: string,
    payload: UpdateMyRosterPayload,
  ): Promise<MyRosterSelection> {
    const settings = await this.requireOpen(organizationId);
    const employee = await this.requireMyEmployee(organizationId, userId);
    await this.saveRosterPreference(
      organizationId,
      employee.id,
      userId,
      payload,
      {
        settings,
        byHr: false,
      },
    );
    return this.rosterSelectionFor(organizationId, employee);
  }

  /**
   * HR sets an employee's shift / weekly off days. Ignores the self-service
   * window, field locks and off-day limits (HR owns those rules); still starts
   * tomorrow and is recorded in the employee's change history.
   */
  async updateEmployeeRoster(
    organizationId: string,
    employeeId: string,
    actorUserId: string,
    payload: UpdateMyRosterPayload,
  ): Promise<MyRosterSelection> {
    const employee = await this.requireOrgEmployee(organizationId, employeeId);
    const settings = await this.getSettings(organizationId);
    await this.saveRosterPreference(
      organizationId,
      employee.id,
      actorUserId,
      payload,
      {
        settings,
        byHr: true,
      },
    );
    return this.rosterSelectionFor(organizationId, employee);
  }

  private async saveRosterPreference(
    organizationId: string,
    employeeId: string,
    actorUserId: string,
    payload: UpdateMyRosterPayload,
    {
      settings,
      byHr,
    }: { settings: EmployeeSelfServiceSettings; byHr: boolean },
  ): Promise<void> {
    const employee = { id: employeeId };
    const rows = await this.rosterPreferenceRows(organizationId, employee.id);
    const today = this.today();
    const tomorrow = addDaysYmd(today, 1);

    const latest = rows.at(-1) ?? null;
    const sameDays = (a: readonly number[], b: readonly number[]) =>
      a.length === b.length && [...a].sort().join() === [...b].sort().join();
    const prevShiftId = latest?.shiftTemplateId ?? null;
    const prevOffDays = latest?.offDays ?? [];
    const shiftChanged = payload.shiftTemplateId !== prevShiftId;
    const offChanged = !sameDays(payload.offDays, prevOffDays);
    if (!shiftChanged && !offChanged) return;

    for (const [field, changed] of [
      ['rosterShift', shiftChanged],
      ['offDays', offChanged],
    ] as const) {
      if (!byHr && changed && settings.fieldModes[field] === 'locked') {
        throw new ForbiddenException(
          `${SELF_SERVICE_FIELD_LABELS[field]} can't be changed here — ask HR.`,
        );
      }
    }

    // A shift HR retired stays valid for people already on it; new picks must be active.
    const shift = payload.shiftTemplateId
      ? await this.prisma.shiftTemplate.findFirst({
          where: {
            id: payload.shiftTemplateId,
            organizationId,
            ...(shiftChanged ? { isActive: true } : {}),
          },
          select: { id: true, name: true, startTime: true, endTime: true },
        })
      : null;
    if (payload.shiftTemplateId && !shift) {
      throw new BadRequestException(
        'Pick a shift from the list — HR may have removed it',
      );
    }
    // Limits apply when off days change; a lowered limit doesn't undo existing picks.
    if (
      !byHr &&
      offChanged &&
      payload.offDays.length > settings.maxOffDaysPerWeek
    ) {
      throw new BadRequestException(
        `You can pick at most ${settings.maxOffDaysPerWeek} off day${settings.maxOffDaysPerWeek === 1 ? '' : 's'} a week`,
      );
    }
    const addedOffDays = payload.offDays.filter(
      (d) => !prevOffDays.includes(d),
    );

    // Undoing a not-yet-started change: drop tomorrow's row instead of stacking one.
    const activeToday = preferenceOn(rows, today);
    const revertsToToday =
      (activeToday?.shiftTemplateId ?? null) === payload.shiftTemplateId &&
      sameDays(activeToday?.offDays ?? [], payload.offDays);
    await this.prisma.$transaction(async (tx) => {
      if (!byHr && addedOffDays.length && settings.maxOffPerDay != null) {
        // Serialise per-org so two people can't both take the last free slot.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roster-offday:${organizationId}`}))`;
        const full = await this.fullOffDays(
          organizationId,
          employee.id,
          settings.maxOffPerDay,
          tx,
        );
        const blocked = addedOffDays.filter((d) => full.includes(d));
        if (blocked.length) {
          throw new BadRequestException(
            `${formatOffDays(blocked)} ${blocked.length === 1 ? 'is' : 'are'} full — ${settings.maxOffPerDay === 1 ? '1 person is' : `${settings.maxOffPerDay} people are`} already off. Pick another day.`,
          );
        }
      }
      if (revertsToToday) {
        await tx.employeeRosterPreference.deleteMany({
          where: {
            organizationId,
            employeeId: employee.id,
            effectiveFrom: { gt: today },
          },
        });
      } else {
        await tx.employeeRosterPreference.upsert({
          where: {
            organizationId_employeeId_effectiveFrom: {
              organizationId,
              employeeId: employee.id,
              effectiveFrom: tomorrow,
            },
          },
          create: {
            organizationId,
            employeeId: employee.id,
            effectiveFrom: tomorrow,
            shiftTemplateId: payload.shiftTemplateId,
            offDays: [...payload.offDays].sort(),
          },
          update: {
            shiftTemplateId: payload.shiftTemplateId,
            offDays: [...payload.offDays].sort(),
          },
        });
      }
      const shiftLabel = (
        s: { name: string; startTime: string; endTime: string } | null,
      ) => (s ? `${s.name} (${s.startTime}–${s.endTime})` : 'Office hours');
      const changes: ProfileChangeItem[] = [];
      if (shiftChanged) {
        changes.push({
          field: 'rosterShift',
          from: shiftLabel(latest?.shiftTemplate ?? null),
          to: shiftLabel(shift),
        });
      }
      if (offChanged) {
        changes.push({
          field: 'offDays',
          from: prevOffDays.length
            ? formatOffDays(prevOffDays)
            : 'Office weekend',
          to: payload.offDays.length
            ? formatOffDays(payload.offDays)
            : 'Office weekend',
        });
      }
      await tx.employeeProfileChangeRequest.create({
        data: {
          organizationId,
          employeeId: employee.id,
          requestedByUserId: actorUserId,
          changes,
          status: 'applied',
        },
      });
    });
  }

  async uploadMyPhoto(
    organizationId: string,
    userId: string,
    file: UploadedImage,
  ): Promise<MyProfileUpdateResult> {
    const settings = await this.requireOpen(organizationId);
    const employee = await this.requireMyEmployee(organizationId, userId);
    if (settings.fieldModes.photo === 'locked') {
      throw new ForbiddenException("Photo can't be changed here — ask HR.");
    }

    const uploaded = await this.storage.uploadEmployeePhoto(
      organizationId,
      employee.id,
      file,
    );
    const change: ProfileChangeItem = {
      field: 'photo',
      from: employee.imageUrl ?? null,
      to: uploaded.url,
    };

    try {
      await this.prisma.$transaction([
        this.prisma.attendanceEmployee.update({
          where: { id: employee.id },
          data: { imageUrl: uploaded.url, imageKey: uploaded.key },
        }),
        this.prisma.employeeProfileChangeRequest.create({
          data: {
            organizationId,
            employeeId: employee.id,
            requestedByUserId: userId,
            changes: [change],
            status: 'applied',
          },
        }),
      ]);
    } catch (error) {
      await this.storage.deleteObject(uploaded.key).catch(() => undefined);
      throw error;
    }
    if (employee.imageKey && employee.imageKey !== uploaded.key) {
      await this.storage.deleteObject(employee.imageKey).catch(() => undefined);
    }
    return { applied: ['photo'], pendingApproval: [] };
  }

  async getMyPending(
    organizationId: string,
    userId: string,
  ): Promise<EmployeeProfileChangeRequest | null> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    if (!employee) return null;
    const row = await this.prisma.employeeProfileChangeRequest.findFirst({
      where: {
        organizationId,
        employeeId: employee.id,
        status: 'pending',
      },
      include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) return null;
    const [mapped] = await this.mapMany(organizationId, [row], null);
    return mapped ?? null;
  }

  async listMyRequests(
    organizationId: string,
    userId: string,
    options: { page?: number; pageSize?: number } = {},
  ): Promise<{
    items: EmployeeProfileChangeRequest[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const pageSize = clampPageSize(options.pageSize, 10);
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    if (!employee) {
      return { items: [], total: 0, page: 1, pageSize };
    }
    const where = { organizationId, employeeId: employee.id };
    const total = await this.prisma.employeeProfileChangeRequest.count({
      where,
    });
    const page = clampPage(options.page, total, pageSize);
    const rows =
      total === 0
        ? []
        : await this.prisma.employeeProfileChangeRequest.findMany({
            where,
            include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
          });
    return {
      items: await this.mapMany(organizationId, rows, null),
      total,
      page,
      pageSize,
    };
  }

  async cancelMyRequest(
    organizationId: string,
    userId: string,
    requestId: string,
  ): Promise<EmployeeProfileChangeRequest> {
    const employee = await this.requireMyEmployee(organizationId, userId);
    const current = await this.prisma.employeeProfileChangeRequest.findFirst({
      where: { id: requestId, organizationId, employeeId: employee.id },
    });
    if (!current) throw new NotFoundException('Request not found');

    const claimed = await this.prisma.employeeProfileChangeRequest.updateMany({
      where: { id: current.id, status: 'pending' },
      data: { status: 'cancelled' },
    });
    if (claimed.count !== 1) {
      throw new ConflictException(
        'This request was already reviewed by HR. Refresh to see the result.',
      );
    }
    if (current.photoKey) {
      await this.storage.deleteObject(current.photoKey).catch(() => undefined);
    }
    return this.getOne(organizationId, current.id);
  }

  // ── HR review ─────────────────────────────────────────────────────────────

  async listRequests(
    organizationId: string,
    options: {
      status?: string;
      employeeId?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ): Promise<{
    items: EmployeeProfileChangeRequest[];
    total: number;
    page: number;
    pageSize: number;
    pendingCount: number;
  }> {
    const status = options.status?.trim();
    if (status && !STATUSES.includes(status as ProfileChangeRequestStatus)) {
      throw new BadRequestException(`Unknown status "${status}"`);
    }
    const pageSize = clampPageSize(options.pageSize, 10);
    const where = {
      organizationId,
      ...(status ? { status } : {}),
      ...(options.employeeId ? { employeeId: options.employeeId } : {}),
    };
    const pendingWhere = {
      organizationId,
      status: 'pending',
      ...(options.employeeId ? { employeeId: options.employeeId } : {}),
    };
    const [total, pendingCount, settings] = await Promise.all([
      this.prisma.employeeProfileChangeRequest.count({ where }),
      this.prisma.employeeProfileChangeRequest.count({ where: pendingWhere }),
      this.getSettings(organizationId),
    ]);
    const page = clampPage(options.page, total, pageSize);
    const rows =
      total === 0
        ? []
        : await this.prisma.employeeProfileChangeRequest.findMany({
            where,
            include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
          });
    return {
      items: await this.mapMany(organizationId, rows, settings.fieldModes),
      total,
      page,
      pageSize,
      pendingCount,
    };
  }

  async pendingCount(organizationId: string): Promise<number> {
    return this.prisma.employeeProfileChangeRequest.count({
      where: { organizationId, status: 'pending' },
    });
  }

  async getProfileChangeQueue(
    organizationId: string,
  ): Promise<EmployeeProfileChangeQueue> {
    const [pendingCount, rows] = await Promise.all([
      this.pendingCount(organizationId),
      this.prisma.employeeProfileChangeRequest.findMany({
        where: { organizationId, status: 'pending' },
        include: { employee: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
        take: 6,
      }),
    ]);
    return {
      pendingCount,
      items: rows.map((row) => ({
        id: row.id,
        employeeName: row.employee.name,
        fieldCount: this.parseChanges(row.changes).length,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async review(
    organizationId: string,
    requestId: string,
    reviewerUserId: string,
    decision: 'approved' | 'rejected',
    payload: ReviewProfileChangeRequestPayload = {},
  ): Promise<EmployeeProfileChangeRequest> {
    const current = await this.prisma.employeeProfileChangeRequest.findFirst({
      where: { id: requestId, organizationId },
    });
    if (!current) throw new NotFoundException('Request not found');
    if (current.status !== 'pending') {
      throw new ConflictException(ALREADY_REVIEWED_MESSAGE);
    }

    const changes = this.parseChanges(current.changes);
    const reviewNote = payload.reviewNote?.trim() || null;
    const settings =
      decision === 'approved' ? await this.getSettings(organizationId) : null;

    const { previousPhotoKey } = await this.prisma.$transaction(async (tx) => {
      // Claim first: a second reviewer (or employee cancel) racing us gets count 0.
      const claimed = await tx.employeeProfileChangeRequest.updateMany({
        where: { id: current.id, organizationId, status: 'pending' },
        data: {
          status: decision,
          reviewNote,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1)
        throw new ConflictException(ALREADY_REVIEWED_MESSAGE);
      if (decision !== 'approved') return { previousPhotoKey: null };

      const employee = await tx.attendanceEmployee.findUniqueOrThrow({
        where: { id: current.employeeId },
      });
      const warnings = computeRequestWarnings(
        changes,
        employee,
        settings!.fieldModes,
      );
      if (warnings.length && !payload.acknowledgeWarnings) {
        throw new ConflictException(
          `Check before approving: ${describeWarnings(warnings)}. Approve again to confirm.`,
        );
      }

      const data: Record<string, string | null> = {};
      for (const c of changes) {
        if ((SELF_SERVICE_TEXT_FIELDS as string[]).includes(c.field))
          data[c.field] = c.to;
      }
      if (current.photoUrl && current.photoKey) {
        data.imageUrl = current.photoUrl;
        data.imageKey = current.photoKey;
      }
      if (Object.keys(data).length) {
        await tx.attendanceEmployee.update({
          where: { id: employee.id },
          data,
        });
      }
      return {
        previousPhotoKey: current.photoKey ? employee.imageKey : null,
      };
    });

    if (previousPhotoKey && previousPhotoKey !== current.photoKey) {
      await this.storage.deleteObject(previousPhotoKey).catch(() => undefined);
    }
    if (decision === 'rejected' && current.photoKey) {
      await this.storage.deleteObject(current.photoKey).catch(() => undefined);
    }

    const fields = fieldList(changes);
    void this.notifications
      .create({
        organizationId,
        userId: current.requestedByUserId,
        type: 'system',
        title:
          decision === 'approved'
            ? 'Profile change approved'
            : 'Profile change rejected',
        body:
          decision === 'approved'
            ? `HR approved: ${fields}.`
            : `HR rejected: ${fields}${reviewNote ? ` — ${reviewNote.slice(0, 120)}` : '.'}`,
        href: PROFILE_HREF,
      })
      .catch(() => undefined);

    return this.getOne(organizationId, current.id);
  }

  /**
   * Approve many at once. Requests with warnings are skipped — they need a
   * one-by-one look so HR doesn't overwrite newer data by accident.
   */
  async bulkApprove(
    organizationId: string,
    reviewerUserId: string,
    ids: string[],
  ): Promise<BulkApproveProfileRequestsResult> {
    const result: BulkApproveProfileRequestsResult = {
      approved: [],
      skipped: [],
    };
    for (const id of [...new Set(ids)]) {
      try {
        await this.review(organizationId, id, reviewerUserId, 'approved', {
          acknowledgeWarnings: false,
        });
        result.approved.push(id);
      } catch (error) {
        result.skipped.push({
          id,
          reason: error instanceof Error ? error.message : 'Approve failed',
        });
      }
    }
    return result;
  }

  // ── HR direct edits (audit trail) ─────────────────────────────────────────

  /**
   * Log an HR edit of self-service fields into the same history, and tell the
   * employee. Never throws — the HR save already succeeded.
   */
  async recordHrEdit(input: {
    organizationId: string;
    employeeId: string;
    employeeUserId: string | null;
    actorUserId: string | null | undefined;
    changes: ProfileChangeItem[];
  }): Promise<void> {
    if (!input.changes.length || !input.actorUserId) return;
    try {
      await this.prisma.employeeProfileChangeRequest.create({
        data: {
          organizationId: input.organizationId,
          employeeId: input.employeeId,
          requestedByUserId: input.actorUserId,
          changes: input.changes,
          status: 'hr_updated',
          reviewedByUserId: input.actorUserId,
          reviewedAt: new Date(),
        },
      });
      if (input.employeeUserId && input.employeeUserId !== input.actorUserId) {
        await this.notifications.create({
          organizationId: input.organizationId,
          userId: input.employeeUserId,
          type: 'system',
          title: 'HR updated your profile',
          body: `Changed: ${fieldList(input.changes)}.`,
          href: PROFILE_HREF,
        });
      }
    } catch (err) {
      this.logger.warn(
        `recordHrEdit failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // ── helpers ───────────────────────────────────────────────────────────────

  private parseChanges(raw: Prisma.JsonValue): ProfileChangeItem[] {
    if (!Array.isArray(raw)) return [];
    const out: ProfileChangeItem[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const field = rec.field;
      const parsed = profileChangeFieldSchema.safeParse(field);
      if (!parsed.success) continue;
      out.push({
        field: parsed.data,
        from: typeof rec.from === 'string' ? rec.from : null,
        to: typeof rec.to === 'string' ? rec.to : null,
      });
    }
    return out;
  }

  private async getOne(
    organizationId: string,
    id: string,
  ): Promise<EmployeeProfileChangeRequest> {
    const row = await this.prisma.employeeProfileChangeRequest.findFirstOrThrow(
      {
        where: { id, organizationId },
        include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
      },
    );
    const [mapped] = await this.mapMany(organizationId, [row], null);
    return mapped;
  }

  private async mapMany(
    organizationId: string,
    rows: RequestRow[],
    fieldModes: SelfServiceFieldModes | null,
  ): Promise<EmployeeProfileChangeRequest[]> {
    const parsed = new Map(
      rows.map((r) => [r.id, this.parseChanges(r.changes)]),
    );
    const managerIds = [...parsed.values()].flatMap((changes) =>
      changes
        .filter((c) => c.field === 'manager')
        .flatMap((c) => [c.from, c.to]),
    );
    const userIds = [
      ...new Set(
        [
          ...rows.flatMap((r) => [r.requestedByUserId, r.reviewedByUserId]),
          ...managerIds,
        ].filter((v): v is string => Boolean(v)),
      ),
    ];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { organizationId, id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));

    return rows.map((row) => {
      const status = STATUSES.includes(row.status as ProfileChangeRequestStatus)
        ? (row.status as ProfileChangeRequestStatus)
        : 'pending';
      const raw = parsed.get(row.id) ?? [];
      const managerName = (id: string | null) =>
        id ? (names.get(id) ?? 'Former user') : null;
      const changes = raw.map((c) =>
        c.field === 'manager'
          ? { ...c, from: managerName(c.from), to: managerName(c.to) }
          : c,
      );
      return {
        id: row.id,
        employeeId: row.employeeId,
        employeeName: row.employee.name,
        devicePin: row.employee.devicePin,
        requestedByUserId: row.requestedByUserId,
        requestedByName: names.get(row.requestedByUserId) ?? null,
        changes,
        photoUrl: row.photoUrl,
        status,
        reviewNote: row.reviewNote,
        reviewedByUserId: row.reviewedByUserId,
        reviewedByName: row.reviewedByUserId
          ? (names.get(row.reviewedByUserId) ?? null)
          : null,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        warnings:
          status === 'pending' && fieldModes
            ? computeRequestWarnings(raw, row.employee, fieldModes)
            : [],
      };
    });
  }
}
