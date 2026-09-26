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
  SELF_SERVICE_FIELD_LABELS,
  SELF_SERVICE_PROFILE_FIELDS,
  selfServiceFieldModeSchema,
  type BulkApproveProfileRequestsResult,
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
import { ATTENDANCE_TIMEZONE, formatDateInTimeZone } from './attendance-daily.util';
import { isUniqueConstraintError } from './inventory-shared';
import { NotificationsService } from './notifications.service';
import { ObjectStorageService } from './object-storage.service';

type TextField = Exclude<SelfServiceProfileField, 'photo'>;

export const SELF_SERVICE_TEXT_FIELDS: TextField[] = SELF_SERVICE_PROFILE_FIELDS.filter(
  (f): f is TextField => f !== 'photo',
);

const PROFILE_HREF = '/dashboard/profile';
const HR_REVIEW_HREF = '/dashboard/hr/employees?tab=profile-requests';
const PENDING_CONFLICT_MESSAGE =
  'You already have changes waiting for HR approval. Cancel them or wait for review.';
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

type UploadedImage = {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
};

/** Profile values used for diffing / stale checks. */
export type ProfileSnapshot = Record<TextField, string | null> & {
  imageUrl: string | null;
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
  imageUrl: true,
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
  employee: ProfileSnapshot & { name: string; devicePin: string };
};

export function normalizeFieldModes(raw: unknown): SelfServiceFieldModes {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_SELF_SERVICE_FIELD_MODES };
  for (const field of SELF_SERVICE_PROFILE_FIELDS) {
    const parsed = selfServiceFieldModeSchema.safeParse(src[field]);
    if (parsed.success) out[field] = parsed.data;
  }
  return out;
}

export function isSelfServiceOpen(
  row: { enabled: boolean; openFrom: string | null; openUntil: string | null } | null,
  today: string,
): boolean {
  if (!row?.enabled) return false;
  if (row.openFrom && today < row.openFrom) return false;
  if (row.openUntil && today > row.openUntil) return false;
  return true;
}

function cleanText(value: string | null | undefined): string | null {
  const t = typeof value === 'string' ? value.trim() : null;
  return t ? t : null;
}

function currentValue(snapshot: ProfileSnapshot, field: SelfServiceProfileField) {
  return cleanText(field === 'photo' ? snapshot.imageUrl : snapshot[field]);
}

/** Field-level diff between two profile snapshots (text fields + photo). */
export function diffProfileSnapshots(
  before: ProfileSnapshot,
  after: ProfileSnapshot,
): ProfileChangeItem[] {
  const out: ProfileChangeItem[] = [];
  for (const field of SELF_SERVICE_PROFILE_FIELDS) {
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
    if (fieldModes[c.field] === 'locked') {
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

  async getSettings(organizationId: string): Promise<EmployeeSelfServiceSettings> {
    const row = await this.prisma.employeeSelfServiceSettings.findUnique({
      where: { organizationId },
    });
    return {
      enabled: row?.enabled ?? false,
      openFrom: row?.openFrom ?? null,
      openUntil: row?.openUntil ?? null,
      fieldModes: normalizeFieldModes(row?.fieldModes),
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
      data.openFrom !== current.openFrom || data.openUntil !== current.openUntil;
    if (data.enabled && (!current.enabled || windowChanged)) {
      void this.announceWindow(organizationId, userId, data.openFrom, data.openUntil, today);
    }
    return this.getSettings(organizationId);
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
          .create({ organizationId, userId: e.userId, type: 'system', title, body, href: PROFILE_HREF })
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

  private async assertNoPending(organizationId: string, employeeId: string) {
    const pending = await this.prisma.employeeProfileChangeRequest.findFirst({
      where: { organizationId, employeeId, status: 'pending' },
      select: { id: true },
    });
    if (pending) throw new ConflictException(PENDING_CONFLICT_MESSAGE);
  }

  async updateMyProfile(
    organizationId: string,
    userId: string,
    payload: UpdateMyProfileParsed,
  ): Promise<MyProfileUpdateResult> {
    const settings = await this.requireOpen(organizationId);
    const employee = await this.requireMyEmployee(organizationId, userId);

    const direct: ProfileChangeItem[] = [];
    const approval: ProfileChangeItem[] = [];
    for (const field of SELF_SERVICE_TEXT_FIELDS) {
      if (payload[field] === undefined) continue;
      const next = cleanText(payload[field]);
      const prev = cleanText(employee[field]);
      if (next === prev) continue;
      const mode = settings.fieldModes[field];
      if (mode === 'locked') {
        throw new ForbiddenException(
          `${SELF_SERVICE_FIELD_LABELS[field]} can't be changed here — ask HR.`,
        );
      }
      (mode === 'direct' ? direct : approval).push({ field, from: prev, to: next });
    }

    if (!direct.length && !approval.length) {
      return { applied: [], pendingApproval: [] };
    }
    if (approval.length) await this.assertNoPending(organizationId, employee.id);

    try {
      await this.prisma.$transaction(async (tx) => {
        if (direct.length) {
          await tx.attendanceEmployee.update({
            where: { id: employee.id },
            data: Object.fromEntries(direct.map((c) => [c.field, c.to])),
          });
          await tx.employeeProfileChangeRequest.create({
            data: {
              organizationId,
              employeeId: employee.id,
              requestedByUserId: userId,
              changes: direct,
              status: 'applied',
            },
          });
        }
        if (approval.length) {
          await tx.employeeProfileChangeRequest.create({
            data: {
              organizationId,
              employeeId: employee.id,
              requestedByUserId: userId,
              changes: approval,
              status: 'pending',
            },
          });
        }
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(PENDING_CONFLICT_MESSAGE);
      }
      throw error;
    }

    if (approval.length) {
      this.notifyHrPending(organizationId, userId, employee.name, approval);
    }
    return {
      applied: direct.map((c) => c.field),
      pendingApproval: approval.map((c) => c.field),
    };
  }

  async uploadMyPhoto(
    organizationId: string,
    userId: string,
    file: UploadedImage,
  ): Promise<MyProfileUpdateResult> {
    const settings = await this.requireOpen(organizationId);
    const employee = await this.requireMyEmployee(organizationId, userId);
    const mode = settings.fieldModes.photo;
    if (mode === 'locked') {
      throw new ForbiddenException("Photo can't be changed here — ask HR.");
    }
    if (mode === 'approval') await this.assertNoPending(organizationId, employee.id);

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

    if (mode === 'direct') {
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
      if (employee.imageKey && employee.imageKey !== uploaded.key) {
        await this.storage.deleteObject(employee.imageKey).catch(() => undefined);
      }
      return { applied: ['photo'], pendingApproval: [] };
    }

    try {
      await this.prisma.employeeProfileChangeRequest.create({
        data: {
          organizationId,
          employeeId: employee.id,
          requestedByUserId: userId,
          changes: [change],
          photoUrl: uploaded.url,
          photoKey: uploaded.key,
          status: 'pending',
        },
      });
    } catch (error) {
      await this.storage.deleteObject(uploaded.key).catch(() => undefined);
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(PENDING_CONFLICT_MESSAGE);
      }
      throw error;
    }
    this.notifyHrPending(organizationId, userId, employee.name, [change]);
    return { applied: [], pendingApproval: ['photo'] };
  }

  async listMyRequests(
    organizationId: string,
    userId: string,
  ): Promise<EmployeeProfileChangeRequest[]> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    if (!employee) return [];
    const rows = await this.prisma.employeeProfileChangeRequest.findMany({
      where: { organizationId, employeeId: employee.id },
      include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return this.mapMany(organizationId, rows, null);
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
    options: { status?: string; employeeId?: string } = {},
  ): Promise<EmployeeProfileChangeRequest[]> {
    const status = options.status?.trim();
    if (status && !STATUSES.includes(status as ProfileChangeRequestStatus)) {
      throw new BadRequestException(`Unknown status "${status}"`);
    }
    const [rows, settings] = await Promise.all([
      this.prisma.employeeProfileChangeRequest.findMany({
        where: {
          organizationId,
          ...(status ? { status } : {}),
          ...(options.employeeId ? { employeeId: options.employeeId } : {}),
        },
        include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.getSettings(organizationId),
    ]);
    return this.mapMany(organizationId, rows, settings.fieldModes);
  }

  async pendingCount(organizationId: string): Promise<number> {
    return this.prisma.employeeProfileChangeRequest.count({
      where: { organizationId, status: 'pending' },
    });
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
      if (claimed.count !== 1) throw new ConflictException(ALREADY_REVIEWED_MESSAGE);
      if (decision !== 'approved') return { previousPhotoKey: null };

      const employee = await tx.attendanceEmployee.findUniqueOrThrow({
        where: { id: current.employeeId },
      });
      const warnings = computeRequestWarnings(changes, employee, settings!.fieldModes);
      if (warnings.length && !payload.acknowledgeWarnings) {
        throw new ConflictException(
          `Check before approving: ${describeWarnings(warnings)}. Approve again to confirm.`,
        );
      }

      const data: Record<string, string | null> = {};
      for (const c of changes) {
        if (c.field !== 'photo') data[c.field] = c.to;
      }
      if (current.photoUrl && current.photoKey) {
        data.imageUrl = current.photoUrl;
        data.imageKey = current.photoKey;
      }
      if (Object.keys(data).length) {
        await tx.attendanceEmployee.update({ where: { id: employee.id }, data });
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
    const result: BulkApproveProfileRequestsResult = { approved: [], skipped: [] };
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

  private notifyHrPending(
    organizationId: string,
    requesterUserId: string,
    employeeName: string,
    changes: ProfileChangeItem[],
  ) {
    this.notifications.notifySafe({
      organizationId,
      type: 'hr_profile_request',
      title: `Profile change — ${employeeName}`,
      body: `Waiting for approval: ${fieldList(changes)}`,
      href: HR_REVIEW_HREF,
      excludeUserId: requesterUserId,
    });
  }

  private parseChanges(raw: Prisma.JsonValue): ProfileChangeItem[] {
    if (!Array.isArray(raw)) return [];
    const out: ProfileChangeItem[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const field = rec.field;
      if (
        typeof field !== 'string' ||
        !(SELF_SERVICE_PROFILE_FIELDS as readonly string[]).includes(field)
      ) {
        continue;
      }
      out.push({
        field: field as SelfServiceProfileField,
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
    const row = await this.prisma.employeeProfileChangeRequest.findFirstOrThrow({
      where: { id, organizationId },
      include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
    });
    const [mapped] = await this.mapMany(organizationId, [row], null);
    return mapped;
  }

  private async mapMany(
    organizationId: string,
    rows: RequestRow[],
    fieldModes: SelfServiceFieldModes | null,
  ): Promise<EmployeeProfileChangeRequest[]> {
    const userIds = [
      ...new Set(
        rows.flatMap((r) =>
          [r.requestedByUserId, r.reviewedByUserId].filter((v): v is string => Boolean(v)),
        ),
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
      const changes = this.parseChanges(row.changes);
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
          ? names.get(row.reviewedByUserId) ?? null
          : null,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        warnings:
          status === 'pending' && fieldModes
            ? computeRequestWarnings(changes, row.employee, fieldModes)
            : [],
      };
    });
  }
}
