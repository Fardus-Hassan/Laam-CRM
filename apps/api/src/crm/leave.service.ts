import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  AdjustLeaveWithoutPayPayload,
  AttendanceLeaveDayMeta,
  BulkReviewLeaveRequestsPayload,
  CreateLeaveRequestPayload,
  CreateLeaveTypePayload,
  CreateOrgHolidayPayload,
  LeaveActivity,
  LeaveBalance,
  LeaveCalendarItem,
  LeaveDayPart,
  LeaveInboxQueue,
  LeaveOffToday,
  LeaveRequest,
  LeaveType,
  OrgHoliday,
  ReviewLeaveRequestPayload,
  UpdateLeaveTypePayload,
  UpdateOrgHolidayPayload,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { PermissionResolverService } from '../common/permission-resolver.service';
import {
  ATTENDANCE_TIMEZONE,
  eachDateInclusive,
  formatDateInTimeZone,
} from './attendance-daily.util';
import {
  allocationDaysByTypeYear,
  estimateLwpCutBdt,
  isUnpaidLeaveType,
  resolveLeaveAllocations,
  synthesizeAllocationsFromLegacy,
  type LeaveAllocationResolved,
  type LeaveTypeRef,
} from './leave-allocations.util';
import {
  applyLeaveDayPart,
  countLeaveWorkingDaysByYear,
  countSelectedWorkingDaysByYear,
  daysByYearFromJson,
  daysByYearToJson,
  leaveDayPartsConflict,
  leaveDateIsChargeable,
  listLeaveWorkingDates,
  lwpDateSet,
  normalizeSelectedDates,
  normalizeWithoutPayDays,
  paidDaysByYear,
  paidLeaveDays,
  proratedYearEntitlement,
  quantizeLeaveDays,
  sumDaysByYear,
} from './leave.util';
import { NotificationsService } from './notifications.service';
import {
  loadEffectiveScheduleMap,
  loadOfficeWeekend,
  loadRestDayCheck,
} from './roster-schedule';

type LeaveTx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

const OPEN_LEAVE_STATUSES = ['pending_manager', 'pending', 'approved'] as const;

const DEFAULT_LEAVE_TYPES: Array<{
  name: string;
  code: string;
  daysPerYear: number;
  sortOrder: number;
  isPaid?: boolean;
  employeeVisible?: boolean;
}> = [
  { name: 'Casual', code: 'casual', daysPerYear: 10, sortOrder: 1 },
  { name: 'Sick', code: 'sick', daysPerYear: 14, sortOrder: 2 },
  { name: 'Annual', code: 'annual', daysPerYear: 15, sortOrder: 3 },
  {
    name: 'Leave Without Pay',
    code: 'lwp',
    daysPerYear: 0,
    sortOrder: 90,
    isPaid: false,
    employeeVisible: false,
  },
];

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly permissions: PermissionResolverService,
  ) {}

  private async actorCanManageLeave(userId: string): Promise<boolean> {
    const perms = await this.permissions.resolveForUserId(userId);
    return perms.includes('leave.manage');
  }

  /**
   * Usable line manager for leave routing: assigned, active CRM user,
   * not the same as the actor (self-manage → HR direct).
   */
  private async resolveLeaveManagerUserId(
    organizationId: string,
    managerUserId: string | null | undefined,
    actorUserId?: string | null,
  ): Promise<string | null> {
    const id = managerUserId?.trim() || null;
    if (!id) return null;
    if (actorUserId?.trim() && id === actorUserId.trim()) return null;
    const manager = await this.prisma.user.findFirst({
      where: {
        id,
        organizationId,
        status: 'active',
      },
      select: { id: true },
    });
    return manager?.id ?? null;
  }

  /**
   * HR (`leave.manage`) sees org-wide leave data.
   * Others only see self + direct reports (attendance employees they manage).
   * Missing actor fails closed (empty scope) — never org-wide by default.
   */
  private async resolveLeaveEmployeeScope(
    organizationId: string,
    actorUserId?: string,
  ): Promise<
    { unrestricted: true } | { unrestricted: false; employeeIds: string[] }
  > {
    if (!actorUserId) {
      return { unrestricted: false, employeeIds: [] };
    }
    if (await this.actorCanManageLeave(actorUserId)) {
      return { unrestricted: true };
    }
    const employees = await this.prisma.attendanceEmployee.findMany({
      where: {
        organizationId,
        isActive: true,
        OR: [{ userId: actorUserId }, { managerUserId: actorUserId }],
      },
      select: { id: true },
    });
    return {
      unrestricted: false,
      employeeIds: employees.map((e) => e.id),
    };
  }

  requireOrg(
    organizationId: string | null | undefined,
  ): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  private mapType(row: {
    id: string;
    name: string;
    code: string;
    daysPerYear: number;
    maxCarryForwardDays: number;
    isPaid: boolean;
    isActive: boolean;
    employeeVisible?: boolean;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }): LeaveType {
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      daysPerYear: row.daysPerYear,
      maxCarryForwardDays: row.maxCarryForwardDays ?? 0,
      isPaid: row.isPaid,
      isActive: row.isActive,
      employeeVisible: row.employeeVisible ?? true,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private normalizeDayPart(value: string | null | undefined): LeaveDayPart {
    if (value === 'am' || value === 'pm') return value;
    return 'full';
  }

  private mapRequest(row: {
    id: string;
    employeeId: string;
    leaveTypeId: string;
    requestedByUserId: string;
    fromDate: string;
    toDate: string;
    selectedDates?: string[] | null;
    dayPart?: string | null;
    days: number;
    daysByYear?: unknown;
    reason: string;
    reasonKind?: string | null;
    lastLeaveTakenDate?: string | null;
    handoverName?: string | null;
    handoverDesignation?: string | null;
    handoverMobile?: string | null;
    leaveAddress?: string | null;
    emergencyName?: string | null;
    emergencyRelation?: string | null;
    emergencyMobile?: string | null;
    reportingRole?: string | null;
    recommendedDays?: number | null;
    managerReviewerName?: string | null;
    managerReviewerCode?: string | null;
    managerReviewerDesignation?: string | null;
    withoutPayDays?: number | null;
    attachmentNames?: string[] | null;
    attachmentUrls?: string[] | null;
    status: string;
    reviewNote: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    employee: {
      name: string;
      devicePin: string;
      employeeCode?: string | null;
      department?: string | null;
      designation?: string | null;
      joiningDate?: string | null;
      imageUrl?: string | null;
      managerUserId?: string | null;
      manager?: { name: string } | null;
    };
    leaveType: { name: string; code: string; isPaid?: boolean };
    allocations?: Array<{
      leaveTypeId: string;
      days: number;
      sortOrder: number;
      leaveType: { name: string; code: string; isPaid: boolean };
    }>;
  },
    reviewer?: {
      name: string | null;
      employeeCode: string | null;
      designation?: string | null;
    } | null,
    lwpType?: LeaveTypeRef | null,
    managerProfile?: {
      name: string | null;
      employeeCode: string | null;
      designation: string | null;
    } | null,
  ): LeaveRequest {
    const status = row.status as LeaveRequest['status'];
    const frozen = daysByYearFromJson(row.daysByYear);
    const reasonKind =
      row.reasonKind === 'unplanned' ? 'unplanned' : 'planned';
    const allocations: LeaveAllocationResolved[] =
      row.allocations && row.allocations.length > 0
        ? [...row.allocations]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((a) => ({
              leaveTypeId: a.leaveTypeId,
              leaveTypeName: a.leaveType.name,
              leaveTypeCode: a.leaveType.code,
              isPaid: !isUnpaidLeaveType(a.leaveType),
              days: a.days,
              sortOrder: a.sortOrder,
            }))
        : synthesizeAllocationsFromLegacy({
            totalDays: row.days,
            leaveTypeId: row.leaveTypeId,
            leaveTypeName: row.leaveType.name,
            leaveTypeCode: row.leaveType.code,
            leaveTypeIsPaid: row.leaveType.isPaid ?? true,
            withoutPayDays: row.withoutPayDays,
            lwpType: lwpType ?? null,
          });
    return {
      id: row.id,
      employeeId: row.employeeId,
      employeeName: row.employee.name,
      employeeImageUrl: row.employee.imageUrl?.trim() || null,
      devicePin: row.employee.devicePin,
      employeeCode: row.employee.employeeCode ?? null,
      department: row.employee.department ?? null,
      designation: row.employee.designation ?? null,
      joiningDate: row.employee.joiningDate ?? null,
      managerName: row.employee.manager?.name?.trim() || null,
      managerUserId: row.employee.managerUserId ?? null,
      leaveTypeId: row.leaveTypeId,
      leaveTypeName: row.leaveType.name,
      leaveTypeCode: row.leaveType.code,
      requestedByUserId: row.requestedByUserId,
      fromDate: row.fromDate,
      toDate: row.toDate,
      selectedDates: normalizeSelectedDates(row.selectedDates),
      dayPart: this.normalizeDayPart(row.dayPart),
      days: row.days,
      daysByYear: frozen ? daysByYearToJson(frozen) : null,
      reason: row.reason,
      reasonKind,
      lastLeaveTakenDate: row.lastLeaveTakenDate ?? null,
      handoverName: row.handoverName ?? null,
      handoverDesignation: row.handoverDesignation ?? null,
      handoverMobile: row.handoverMobile ?? null,
      leaveAddress: row.leaveAddress ?? null,
      emergencyName: row.emergencyName ?? null,
      emergencyRelation: row.emergencyRelation ?? null,
      emergencyMobile: row.emergencyMobile ?? null,
      reportingRole:
        row.reportingRole === 'senior' ||
        row.reportingRole === 'manager' ||
        row.reportingRole === 'head'
          ? row.reportingRole
          : null,
      recommendedDays: row.recommendedDays ?? null,
      // Never invent a reviewer name from the assigned manager profile — that
      // made print look "signed" before the LM actually reviewed. Only backfill
      // ID / designation when a real manager review already stored a name/role/days.
      managerReviewerName: row.managerReviewerName?.trim() || null,
      managerReviewerCode:
        row.managerReviewerCode?.trim() ||
        managerProfile?.employeeCode?.trim() ||
        null,
      managerReviewerDesignation:
        row.managerReviewerDesignation?.trim() ||
        managerProfile?.designation?.trim() ||
        null,
      withoutPayDays: row.withoutPayDays ?? null,
      paidDays: paidLeaveDays(row.days, row.withoutPayDays),
      allocations,
      attachmentNames: row.attachmentNames ?? [],
      attachmentUrls: row.attachmentUrls ?? [],
      status,
      reviewNote: row.reviewNote,
      reviewedByUserId: row.reviewedByUserId,
      reviewedByName: reviewer?.name?.trim() || null,
      reviewedByEmployeeCode: reviewer?.employeeCode?.trim() || null,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async resolveReviewerSignatures(
    organizationId: string,
    reviewerUserIds: Array<string | null | undefined>,
  ): Promise<
    Map<
      string,
      {
        name: string | null;
        employeeCode: string | null;
        designation: string | null;
      }
    >
  > {
    const ids = [
      ...new Set(
        reviewerUserIds
          .map((id) => id?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const map = new Map<
      string,
      {
        name: string | null;
        employeeCode: string | null;
        designation: string | null;
      }
    >();
    if (!ids.length) return map;

    const [users, employees] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      }),
      this.prisma.attendanceEmployee.findMany({
        where: { organizationId, userId: { in: ids } },
        select: {
          userId: true,
          employeeCode: true,
          designation: true,
          name: true,
        },
      }),
    ]);
    const empByUser = new Map(
      employees
        .filter((e) => e.userId)
        .map((e) => [
          e.userId as string,
          {
            employeeCode: e.employeeCode ?? null,
            designation: e.designation ?? null,
            name: e.name ?? null,
          },
        ]),
    );
    for (const user of users) {
      const emp = empByUser.get(user.id);
      map.set(user.id, {
        name: emp?.name?.trim() || user.name || null,
        employeeCode: emp?.employeeCode ?? null,
        designation: emp?.designation ?? null,
      });
    }
    return map;
  }

  /** Snapshot written on LM review — used by leave PDF signature. */
  private async resolveManagerSignatureSnapshot(
    organizationId: string,
    reviewerUserId: string,
  ): Promise<{
    managerReviewerName: string | null;
    managerReviewerCode: string | null;
    managerReviewerDesignation: string | null;
  }> {
    const map = await this.resolveReviewerSignatures(organizationId, [
      reviewerUserId,
    ]);
    const profile = map.get(reviewerUserId);
    return {
      managerReviewerName: profile?.name?.trim() || null,
      managerReviewerCode: profile?.employeeCode?.trim() || null,
      managerReviewerDesignation: profile?.designation?.trim() || null,
    };
  }

  private async mapRequests(
    organizationId: string,
    rows: Parameters<LeaveService['mapRequest']>[0][],
  ): Promise<LeaveRequest[]> {
    // Always resolve the assigned line-manager profile so ID/designation can
    // backfill for older manager approvals that only stored the name.
    const managerProfileIds = rows.map((row) => {
      const managerActed =
        Boolean(row.managerReviewerName) ||
        Boolean(row.reportingRole) ||
        row.recommendedDays != null;
      if (!managerActed) return row.employee.managerUserId ?? null;
      // After LM recommend, reviewedByUserId is still the manager until HR acts.
      if (
        (row.status === 'pending' || row.status === 'pending_manager') &&
        row.reviewedByUserId
      ) {
        return row.reviewedByUserId;
      }
      return row.employee.managerUserId ?? row.reviewedByUserId ?? null;
    });
    const [reviewers, managerProfiles, lwpType] = await Promise.all([
      this.resolveReviewerSignatures(
        organizationId,
        rows.map((r) => r.reviewedByUserId),
      ),
      this.resolveReviewerSignatures(organizationId, managerProfileIds),
      this.prisma.leaveType.findFirst({
        where: { organizationId, code: 'lwp' },
        select: { id: true, code: true, name: true, isPaid: true },
      }),
    ]);
    return rows.map((row, index) => {
      const managerUserId = managerProfileIds[index];
      const managerActed =
        Boolean(row.managerReviewerName) ||
        Boolean(row.reportingRole) ||
        row.recommendedDays != null;
      return this.mapRequest(
        row,
        row.reviewedByUserId
          ? reviewers.get(row.reviewedByUserId) ?? null
          : null,
        lwpType,
        // Only attach for display backfill when manager already acted.
        managerActed && managerUserId
          ? managerProfiles.get(managerUserId) ?? null
          : null,
      );
    });
  }

  private async notifyEmployeeLeaveUpdate(input: {
    organizationId: string;
    userId: string | null | undefined;
    title: string;
    body: string;
  }): Promise<void> {
    if (!input.userId) return;
    await this.notifications
      .create({
        organizationId: input.organizationId,
        userId: input.userId,
        type: 'leave_update',
        title: input.title,
        body: input.body,
        href: '/dashboard/hr/my-leave',
      })
      .catch(() => undefined);
  }

  /** Prefer frozen create-time map (keeps half-day + avoids policy drift). */
  private async resolveRequestDaysByYear(
    organizationId: string,
    request: {
      employeeId: string;
      fromDate: string;
      toDate: string;
      dayPart?: string | null;
      daysByYear?: unknown;
    },
  ): Promise<Map<number, number>> {
    const frozen = daysByYearFromJson(request.daysByYear);
    if (frozen) return frozen;
    const raw = await this.workingDaysByYear(
      organizationId,
      request.employeeId,
      request.fromDate,
      request.toDate,
    );
    return applyLeaveDayPart(raw, this.normalizeDayPart(request.dayPart));
  }

  async ensureDefaultTypes(organizationId: string): Promise<void> {
    const count = await this.prisma.leaveType.count({
      where: { organizationId },
    });
    if (count === 0) {
      await this.prisma.leaveType.createMany({
        data: DEFAULT_LEAVE_TYPES.map((t) => ({
          organizationId,
          name: t.name,
          code: t.code,
          daysPerYear: t.daysPerYear,
          sortOrder: t.sortOrder,
          isPaid: t.isPaid ?? true,
          isActive: true,
          employeeVisible: t.employeeVisible ?? true,
        })),
      });
      return;
    }
    // Existing orgs: ensure LWP type exists (idempotent).
    await this.ensureLwpType(organizationId);
  }

  async ensureLwpType(organizationId: string): Promise<LeaveTypeRef> {
    const existing = await this.prisma.leaveType.findFirst({
      where: { organizationId, code: 'lwp' },
      select: { id: true, code: true, name: true, isPaid: true },
    });
    if (existing) return existing;
    try {
      return await this.prisma.leaveType.create({
        data: {
          organizationId,
          name: 'Leave Without Pay',
          code: 'lwp',
          daysPerYear: 0,
          maxCarryForwardDays: 0,
          isPaid: false,
          isActive: true,
          employeeVisible: false,
          sortOrder: 90,
        },
        select: { id: true, code: true, name: true, isPaid: true },
      });
    } catch {
      const again = await this.prisma.leaveType.findFirst({
        where: { organizationId, code: 'lwp' },
        select: { id: true, code: true, name: true, isPaid: true },
      });
      if (!again) throw new ConflictException('Could not create LWP leave type');
      return again;
    }
  }

  /**
   * @param audience `employee` hides types with employeeVisible=false (e.g. LWP).
   */
  async listTypes(
    organizationId: string,
    options?: { audience?: 'employee' | 'hr' },
  ): Promise<LeaveType[]> {
    await this.ensureDefaultTypes(organizationId);
    const rows = await this.prisma.leaveType.findMany({
      where: {
        organizationId,
        ...(options?.audience === 'employee'
          ? { employeeVisible: true, isActive: true }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => this.mapType(r));
  }

  async createType(
    organizationId: string,
    payload: CreateLeaveTypePayload,
    actorUserId?: string,
  ): Promise<LeaveType> {
    await this.ensureDefaultTypes(organizationId);
    try {
      const row = await this.prisma.leaveType.create({
        data: {
          organizationId,
          name: payload.name.trim(),
          code: payload.code.trim().toLowerCase(),
          daysPerYear: payload.daysPerYear,
          maxCarryForwardDays: payload.maxCarryForwardDays ?? 0,
          isPaid: payload.isPaid ?? true,
          isActive: payload.isActive ?? true,
          employeeVisible: payload.employeeVisible ?? true,
          sortOrder: payload.sortOrder ?? 100,
        },
      });
      await this.recordActivity({
        organizationId,
        entityType: 'leave_type',
        entityId: row.id,
        action: 'created',
        label: `Leave type created — ${row.name}`,
        description: `${row.daysPerYear} days/year`,
        actorUserId,
      });
      return this.mapType(row);
    } catch {
      throw new ConflictException('A leave type with this code already exists');
    }
  }

  async updateType(
    organizationId: string,
    typeId: string,
    payload: UpdateLeaveTypePayload,
    actorUserId?: string,
  ): Promise<LeaveType> {
    const existing = await this.prisma.leaveType.findFirst({
      where: { id: typeId, organizationId },
    });
    if (!existing) throw new NotFoundException('Leave type not found');

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.leaveType.update({
        where: { id: typeId },
        data: {
          ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
          ...(payload.daysPerYear !== undefined
            ? { daysPerYear: payload.daysPerYear }
            : {}),
          ...(payload.maxCarryForwardDays !== undefined
            ? { maxCarryForwardDays: payload.maxCarryForwardDays }
            : {}),
          ...(payload.isPaid !== undefined ? { isPaid: payload.isPaid } : {}),
          ...(payload.isActive !== undefined
            ? { isActive: payload.isActive }
            : {}),
          ...(payload.employeeVisible !== undefined
            ? { employeeVisible: payload.employeeVisible }
            : {}),
          ...(payload.sortOrder !== undefined
            ? { sortOrder: payload.sortOrder }
            : {}),
        },
      });

      return updated;
    });

    await this.recordActivity({
      organizationId,
      entityType: 'leave_type',
      entityId: row.id,
      action: 'updated',
      label: `Leave type updated — ${row.name}`,
      description:
        [
          payload.daysPerYear !== undefined &&
          payload.daysPerYear !== existing.daysPerYear
            ? `days/year ${existing.daysPerYear} → ${payload.daysPerYear}`
            : null,
          payload.isActive !== undefined &&
          payload.isActive !== existing.isActive
            ? `active ${existing.isActive} → ${payload.isActive}`
            : null,
          payload.isPaid !== undefined && payload.isPaid !== existing.isPaid
            ? `paid ${existing.isPaid} → ${payload.isPaid}`
            : null,
        ]
          .filter(Boolean)
          .join('; ') || null,
      actorUserId,
    });

    if (
      payload.daysPerYear !== undefined &&
      payload.daysPerYear !== existing.daysPerYear
    ) {
      const year = Number(
        formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE).slice(0, 4),
      );
      await this.syncProratedBalances(organizationId, year, undefined, typeId);
    }

    return this.mapType(row);
  }

  async deleteType(
    organizationId: string,
    typeId: string,
    actorUserId?: string,
  ): Promise<void> {
    const existing = await this.prisma.leaveType.findFirst({
      where: { id: typeId, organizationId },
    });
    if (!existing) throw new NotFoundException('Leave type not found');

    const requestCount = await this.prisma.leaveRequest.count({
      where: { organizationId, leaveTypeId: typeId },
    });
    if (requestCount > 0) {
      throw new BadRequestException(
        `Cannot delete “${existing.name}” — ${requestCount} leave request(s) use it. Deactivate instead.`,
      );
    }

    await this.prisma.leaveType.delete({ where: { id: typeId } });
    await this.recordActivity({
      organizationId,
      entityType: 'leave_type',
      entityId: typeId,
      action: 'deleted',
      label: `Leave type deleted — ${existing.name}`,
      description: existing.code,
      actorUserId,
    });
  }

  private async actorName(
    userId: string | null | undefined,
  ): Promise<string | null> {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    return user?.name?.trim() || user?.email || null;
  }

  private async recordActivity(input: {
    organizationId: string;
    entityType: LeaveActivity['entityType'];
    entityId?: string | null;
    leaveRequestId?: string | null;
    action: string;
    label: string;
    description?: string | null;
    actorUserId?: string | null;
    client?: LeaveTx | PrismaService;
  }): Promise<void> {
    const client = input.client ?? this.prisma;
    const actorName = await this.actorName(input.actorUserId);
    try {
      await client.leaveActivity.create({
        data: {
          organizationId: input.organizationId,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          leaveRequestId: input.leaveRequestId ?? null,
          action: input.action,
          label: input.label,
          description: input.description ?? null,
          actorUserId: input.actorUserId ?? null,
          actorName,
        },
      });
    } catch {
      // Audit must not break the primary leave mutation.
    }
  }

  /** The employee's rest days (HR roster → own pick → office weekend). */
  private async employeeRestDays(
    organizationId: string,
    employeeId: string,
    fromDate: string,
    toDate: string,
  ): Promise<(date: string) => boolean> {
    const isRest = await loadRestDayCheck(
      this.prisma,
      organizationId,
      fromDate,
      toDate,
      [employeeId],
    );
    return (date) => isRest(employeeId, date);
  }

  /**
   * Dates the roster board shows as a shift. These stay leave days on
   * weekends and holidays for that employee.
   */
  private async rosterDutyDates(
    organizationId: string,
    employeeId: string,
    fromDate: string,
    toDate: string,
  ): Promise<Set<string>> {
    const byEmployee = await this.rosterDutyDatesByEmployee(
      organizationId,
      [employeeId],
      fromDate,
      toDate,
    );
    return byEmployee.get(employeeId) ?? new Set<string>();
  }

  private async rosterDutyDatesByEmployee(
    organizationId: string,
    employeeIds: string[],
    fromDate: string,
    toDate: string,
  ): Promise<Map<string, Set<string>>> {
    const out = new Map<string, Set<string>>();
    if (employeeIds.length === 0) return out;
    const schedule = await loadEffectiveScheduleMap(
      this.prisma,
      organizationId,
      fromDate,
      toDate,
      employeeIds,
    );
    for (const employeeId of employeeIds) {
      const dates = new Set<string>();
      for (const date of eachDateInclusive(fromDate, toDate)) {
        const day = schedule.get(`${employeeId}:${date}`);
        if (day && !day.isOff) {
          dates.add(date);
        }
      }
      out.set(employeeId, dates);
    }
    return out;
  }

  private async leaveCountInputs(
    organizationId: string,
    employeeId: string,
    fromDate: string,
    toDate: string,
  ) {
    const [restDays, holidays, dutyDates] = await Promise.all([
      this.employeeRestDays(organizationId, employeeId, fromDate, toDate),
      this.holidaySet(organizationId, fromDate, toDate),
      this.rosterDutyDates(organizationId, employeeId, fromDate, toDate),
    ]);
    return { restDays, holidays, dutyDates };
  }

  private async workingDaysByYear(
    organizationId: string,
    employeeId: string,
    fromDate: string,
    toDate: string,
  ): Promise<Map<number, number>> {
    const { restDays, holidays, dutyDates } = await this.leaveCountInputs(
      organizationId,
      employeeId,
      fromDate,
      toDate,
    );
    return countLeaveWorkingDaysByYear(
      fromDate,
      toDate,
      restDays,
      holidays,
      dutyDates,
    );
  }

  /** Dates this request actually covers. Empty selectedDates means the full from–to span. */
  private coveredDates(row: {
    fromDate: string;
    toDate: string;
    selectedDates?: string[] | null;
  }): string[] {
    const picked = normalizeSelectedDates(row.selectedDates);
    if (picked.length > 0) return picked;
    return [...eachDateInclusive(row.fromDate, row.toDate)];
  }

  private async workingDaysForRequest(
    organizationId: string,
    employeeId: string,
    fromDate: string,
    toDate: string,
    selectedDates: string[],
  ): Promise<Map<number, number>> {
    if (selectedDates.length === 0) {
      return this.workingDaysByYear(
        organizationId,
        employeeId,
        fromDate,
        toDate,
      );
    }
    const { restDays, holidays, dutyDates } = await this.leaveCountInputs(
      organizationId,
      employeeId,
      selectedDates[0]!,
      selectedDates[selectedDates.length - 1]!,
    );
    return countSelectedWorkingDaysByYear(
      selectedDates,
      restDays,
      holidays,
      dutyDates,
    );
  }

  private limitToSelected(
    dates: string[],
    selectedDates?: string[] | null,
  ): string[] {
    const picked = normalizeSelectedDates(selectedDates);
    if (picked.length === 0) return dates;
    const chosen = new Set(picked);
    return dates.filter((date) => chosen.has(date));
  }

  private async assertEnoughBalance(
    organizationId: string,
    employeeId: string,
    leaveTypeId: string,
    byYear: Map<number, number>,
    client: LeaveTx | PrismaService = this.prisma,
    options: { includePending?: boolean } = {},
  ): Promise<void> {
    const includePending = options.includePending !== false;
    for (const [year, need] of byYear) {
      const balance = await client.leaveBalance.findUnique({
        where: {
          organizationId_employeeId_leaveTypeId_year: {
            organizationId,
            employeeId,
            leaveTypeId,
            year,
          },
        },
      });
      const pending = includePending ? (balance?.pendingDays ?? 0) : 0;
      const remaining =
        (balance?.entitledDays ?? 0) - (balance?.usedDays ?? 0) - pending;
      if (need > remaining) {
        throw new BadRequestException(
          `Not enough ${year} balance (${remaining} available, need ${need}${
            includePending && pending > 0 ? `; ${pending} pending` : ''
          })`,
        );
      }
    }
  }

  private parseWithoutPayOrThrow(
    raw: unknown,
    daysTotal: number,
  ): number {
    const normalized = normalizeWithoutPayDays(raw ?? 0);
    if (normalized == null) {
      throw new BadRequestException(
        'Without-pay days must be a non-negative multiple of 0.5',
      );
    }
    if (normalized > daysTotal) {
      throw new BadRequestException(
        `Without-pay days (${normalized}) cannot exceed leave days (${daysTotal})`,
      );
    }
    return normalized;
  }

  /** Atomically reserve pending days (create). Fails if not enough available. */
  private async reservePendingDays(
    client: LeaveTx,
    organizationId: string,
    employeeId: string,
    leaveTypeId: string,
    byYear: Map<number, number>,
  ): Promise<void> {
    for (const [year, days] of byYear) {
      const amount = quantizeLeaveDays(days);
      if (amount <= 0) continue;
      const updated = await client.$executeRaw`
        UPDATE "LeaveBalances"
        SET "pendingDays" = "pendingDays" + ${amount}
        WHERE "organizationId" = ${organizationId}
          AND "employeeId" = ${employeeId}
          AND "leaveTypeId" = ${leaveTypeId}
          AND "year" = ${year}
          AND ("entitledDays" - "usedDays" - "pendingDays") >= ${amount}
      `;
      if (Number(updated) !== 1) {
        throw new BadRequestException(
          `Not enough ${year} balance to reserve ${amount} day(s)`,
        );
      }
    }
  }

  /** Release pending reservation (cancel/reject) or convert on approve. */
  private async adjustPendingDays(
    client: LeaveTx,
    organizationId: string,
    employeeId: string,
    leaveTypeId: string,
    byYear: Map<number, number>,
    deltaSign: 1 | -1,
  ): Promise<void> {
    for (const [year, days] of byYear) {
      const amount = quantizeLeaveDays(days) * deltaSign;
      if (amount === 0) continue;
      if (amount > 0) {
        await client.$executeRaw`
          UPDATE "LeaveBalances"
          SET "pendingDays" = "pendingDays" + ${amount}
          WHERE "organizationId" = ${organizationId}
            AND "employeeId" = ${employeeId}
            AND "leaveTypeId" = ${leaveTypeId}
            AND "year" = ${year}
        `;
      } else {
        const release = Math.abs(amount);
        await client.$executeRaw`
          UPDATE "LeaveBalances"
          SET "pendingDays" = GREATEST(0, "pendingDays" - ${release})
          WHERE "organizationId" = ${organizationId}
            AND "employeeId" = ${employeeId}
            AND "leaveTypeId" = ${leaveTypeId}
            AND "year" = ${year}
        `;
      }
    }
  }

  private async applyUsedDelta(
    client: LeaveTx,
    organizationId: string,
    employeeId: string,
    leaveTypeId: string,
    byYear: Map<number, number>,
    sign: 1 | -1,
  ): Promise<void> {
    for (const [year, days] of byYear) {
      const amount = quantizeLeaveDays(days);
      if (amount <= 0) continue;
      const key = {
        organizationId_employeeId_leaveTypeId_year: {
          organizationId,
          employeeId,
          leaveTypeId,
          year,
        },
      };
      if (sign > 0) {
        await client.leaveBalance.update({
          where: key,
          data: { usedDays: { increment: amount } },
        });
      } else {
        const balance = await client.leaveBalance.findUnique({ where: key });
        if (!balance) continue;
        await client.leaveBalance.update({
          where: key,
          data: {
            usedDays: Math.max(0, quantizeLeaveDays(balance.usedDays - amount)),
          },
        });
      }
    }
  }

  /**
   * Atomic status transition. Only one concurrent caller wins (updateMany count).
   * Balance mutations must run in the same transaction after this claim so a
   * failed balance check rolls the status change back.
   */
  private async claimRequestStatus(
    client: LeaveTx,
    organizationId: string,
    requestId: string,
    fromStatus: string,
    data: {
      status: string;
      leaveTypeId?: string;
      reviewNote?: string | null;
      reviewedByUserId?: string | null;
      reviewedAt?: Date | null;
      days?: number;
      daysByYear?: Record<string, number>;
      withoutPayDays?: number | null;
      reportingRole?: string | null;
      recommendedDays?: number | null;
      managerReviewerName?: string | null;
      managerReviewerCode?: string | null;
      managerReviewerDesignation?: string | null;
    },
    conflictMessage: string,
  ): Promise<void> {
    const claimed = await client.leaveRequest.updateMany({
      where: { id: requestId, organizationId, status: fromStatus },
      data,
    });
    if (claimed.count !== 1) {
      throw new ConflictException(conflictMessage);
    }
  }

  private requestInclude = {
    employee: {
      select: {
        name: true,
        devicePin: true,
        employeeCode: true,
        department: true,
        designation: true,
        joiningDate: true,
        imageUrl: true,
        managerUserId: true,
        manager: { select: { name: true } },
      },
    },
    leaveType: { select: { name: true, code: true, isPaid: true } },
    allocations: {
      orderBy: { sortOrder: 'asc' as const },
      include: {
        leaveType: { select: { name: true, code: true, isPaid: true } },
      },
    },
  } as const;

  private async loadRequestMapped(
    client: LeaveTx | PrismaService,
    organizationId: string,
    requestId: string,
  ): Promise<LeaveRequest> {
    const row = await client.leaveRequest.findFirst({
      where: { id: requestId, organizationId },
      include: this.requestInclude,
    });
    if (!row) throw new NotFoundException('Leave request not found');
    const [mapped] = await this.mapRequests(organizationId, [row]);
    return mapped;
  }

  private async holidaySet(
    organizationId: string,
    from: string,
    to: string,
  ): Promise<Set<string>> {
    const rows = await this.prisma.orgHoliday.findMany({
      where: { organizationId, date: { gte: from, lte: to } },
      select: { date: true },
    });
    return new Set(rows.map((r) => r.date));
  }

  async ensureBalancesForEmployee(
    organizationId: string,
    employeeId: string,
    year: number,
  ): Promise<void> {
    await this.ensureDefaultTypes(organizationId);
    const types = await this.prisma.leaveType.findMany({
      where: { organizationId, isActive: true },
    });
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId },
      select: { joiningDate: true },
    });
    for (const type of types) {
      const existing = await this.prisma.leaveBalance.findUnique({
        where: {
          organizationId_employeeId_leaveTypeId_year: {
            organizationId,
            employeeId,
            leaveTypeId: type.id,
            year,
          },
        },
      });
      if (existing) continue;

      let carry = 0;
      const maxCarry = type.maxCarryForwardDays ?? 0;
      if (maxCarry > 0) {
        const prev = await this.prisma.leaveBalance.findUnique({
          where: {
            organizationId_employeeId_leaveTypeId_year: {
              organizationId,
              employeeId,
              leaveTypeId: type.id,
              year: year - 1,
            },
          },
        });
        if (prev) {
          const remaining = Math.max(
            0,
            prev.entitledDays - prev.usedDays - prev.pendingDays,
          );
          carry = Math.min(remaining, maxCarry);
        }
      }

      const granted = proratedYearEntitlement(
        type.daysPerYear,
        employee?.joiningDate,
        year,
      );
      await this.prisma.leaveBalance.create({
        data: {
          organizationId,
          employeeId,
          leaveTypeId: type.id,
          year,
          entitledDays: quantizeLeaveDays(granted + carry),
          usedDays: 0,
          pendingDays: 0,
        },
      });
    }
    await this.syncProratedBalances(organizationId, year, employeeId);
  }

  /** Non-override balances follow joining-month pro-rata, not the full year up front. */
  private async syncProratedBalances(
    organizationId: string,
    year: number,
    employeeId?: string,
    leaveTypeId?: string,
  ): Promise<void> {
    const rows = await this.prisma.leaveBalance.findMany({
      where: {
        organizationId,
        year,
        entitlementOverride: false,
        ...(employeeId ? { employeeId } : {}),
        ...(leaveTypeId ? { leaveTypeId } : {}),
      },
      select: {
        id: true,
        entitledDays: true,
        usedDays: true,
        pendingDays: true,
        employee: { select: { joiningDate: true } },
        leaveType: { select: { daysPerYear: true } },
      },
    });
    for (const row of rows) {
      const annual = Math.max(0, row.leaveType.daysPerYear);
      const granted = proratedYearEntitlement(
        annual,
        row.employee.joiningDate,
        year,
      );
      const reserved = row.usedDays + row.pendingDays;
      const carryKept =
        annual > 0 && row.entitledDays > annual
          ? row.entitledDays - annual
          : 0;
      const next =
        row.entitledDays === annual && granted < annual
          ? Math.max(granted, reserved)
          : Math.max(granted + carryKept, row.entitledDays, reserved);
      if (next === row.entitledDays) continue;
      await this.prisma.leaveBalance.update({
        where: { id: row.id },
        data: { entitledDays: next },
      });
    }
  }

  async listBalances(
    organizationId: string,
    options: {
      employeeId?: string;
      year?: number;
      actorUserId?: string;
      q?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ): Promise<
    | LeaveBalance[]
    | {
        items: LeaveBalance[];
        total: number;
        page: number;
        pageSize: number;
      }
  > {
    const year =
      options.year ??
      Number(formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE).slice(0, 4));
    const scope = await this.resolveLeaveEmployeeScope(
      organizationId,
      options.actorUserId,
    );
    const emptyPage = () => {
      if (options.page != null || options.pageSize != null || options.q) {
        return {
          items: [] as LeaveBalance[],
          total: 0,
          page: Math.max(1, options.page ?? 1),
          pageSize: Math.min(200, Math.max(1, options.pageSize ?? 50)),
        };
      }
      return [] as LeaveBalance[];
    };
    if (!scope.unrestricted && scope.employeeIds.length === 0) {
      return emptyPage();
    }
    if (
      options.employeeId &&
      !scope.unrestricted &&
      !scope.employeeIds.includes(options.employeeId)
    ) {
      return emptyPage();
    }

    const employeeFilter = options.employeeId
      ? { employeeId: options.employeeId }
      : !scope.unrestricted
        ? { employeeId: { in: scope.employeeIds } }
        : {};

    if (options.employeeId) {
      await this.ensureBalancesForEmployee(
        organizationId,
        options.employeeId,
        year,
      );
    } else {
      await this.syncProratedBalances(organizationId, year);
    }
    // Do not eagerly seed balances for every active employee on list/KPI loads.
    // Rows are created on leave request, type setup, or single-employee ensure above.

    const q = options.q?.trim();
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 50));
    const paginate =
      options.page != null || options.pageSize != null || Boolean(q);

    const where = {
      organizationId,
      year,
      ...employeeFilter,
      employee: { isActive: true },
      ...(q
        ? {
            OR: [
              {
                employee: {
                  name: { contains: q, mode: 'insensitive' as const },
                },
              },
              {
                leaveType: {
                  name: { contains: q, mode: 'insensitive' as const },
                },
              },
              {
                leaveType: {
                  code: { contains: q, mode: 'insensitive' as const },
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.leaveBalance.count({ where }),
      this.prisma.leaveBalance.findMany({
        where,
        include: {
          employee: { select: { name: true } },
          leaveType: { select: { name: true, code: true } },
        },
        orderBy: [
          { employee: { name: 'asc' } },
          { leaveType: { sortOrder: 'asc' } },
        ],
        skip: paginate ? (page - 1) * pageSize : 0,
        take: paginate ? pageSize : undefined,
      }),
    ]);

    const items = rows.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      employeeName: r.employee.name,
      leaveTypeId: r.leaveTypeId,
      leaveTypeName: r.leaveType.name,
      leaveTypeCode: r.leaveType.code,
      year: r.year,
      entitledDays: r.entitledDays,
      usedDays: r.usedDays,
      pendingDays: r.pendingDays,
      remainingDays: r.entitledDays - r.usedDays - r.pendingDays,
      entitlementOverride: Boolean(r.entitlementOverride),
    }));
    if (!paginate) return items;
    return { items, total, page, pageSize };
  }

  /**
   * Org/manager-scoped remaining leave days for KPI cards.
   * Uses SQL aggregate — never loads all balance rows into memory.
   */
  async balancesSummary(
    organizationId: string,
    options: { year?: number; actorUserId?: string } = {},
  ): Promise<{ year: number; remainingTotal: number; balanceRows: number }> {
    const year =
      options.year ??
      Number(formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE).slice(0, 4));
    const scope = await this.resolveLeaveEmployeeScope(
      organizationId,
      options.actorUserId,
    );
    if (!scope.unrestricted && scope.employeeIds.length === 0) {
      return { year, remainingTotal: 0, balanceRows: 0 };
    }

    const where = {
      organizationId,
      year,
      employee: { isActive: true },
      ...(!scope.unrestricted ? { employeeId: { in: scope.employeeIds } } : {}),
    };

    const [agg, balanceRows] = await Promise.all([
      this.prisma.leaveBalance.aggregate({
        where,
        _sum: {
          entitledDays: true,
          usedDays: true,
          pendingDays: true,
        },
      }),
      this.prisma.leaveBalance.count({ where }),
    ]);

    const remainingTotal =
      (agg._sum.entitledDays ?? 0) -
      (agg._sum.usedDays ?? 0) -
      (agg._sum.pendingDays ?? 0);

    return {
      year,
      remainingTotal,
      balanceRows,
    };
  }

  async listMyBalances(
    organizationId: string,
    userId: string,
  ): Promise<LeaveBalance[]> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) return [];
    const result = await this.listBalances(organizationId, {
      employeeId: employee.id,
      actorUserId: userId,
    });
    return Array.isArray(result) ? result : result.items;
  }

  async getApplicationContext(
    organizationId: string,
    userId: string,
  ): Promise<{
    linked: boolean;
    today: string;
    employee: {
      id: string;
      name: string;
      employeeCode: string | null;
      department: string | null;
      designation: string | null;
      joiningDate: string | null;
      managerUserId: string | null;
      managerName: string | null;
      managerDesignation: string | null;
      managerEmployeeCode: string | null;
      emergencyContactName: string | null;
      emergencyContactPhone: string | null;
      address: string | null;
    } | null;
    lastLeaveTakenDate: string | null;
    lastLeaveAppliedAt: string | null;
    approvalRoute: 'manager_then_hr' | 'hr_direct';
    restWeekdays: number[];
  }> {
    const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const officeWeekend = await loadOfficeWeekend(this.prisma, organizationId);
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        department: true,
        designation: true,
        joiningDate: true,
        managerUserId: true,
        manager: { select: { name: true } },
        emergencyContactName: true,
        emergencyContactPhone: true,
        address: true,
      },
    });
    if (!employee) {
      return {
        linked: false,
        today,
        employee: null,
        lastLeaveTakenDate: null,
        lastLeaveAppliedAt: null,
        approvalRoute: 'hr_direct',
        restWeekdays: officeWeekend,
      };
    }
    const activeManagerId = await this.resolveLeaveManagerUserId(
      organizationId,
      employee.managerUserId,
      userId,
    );
    const managerProfile = activeManagerId
      ? await this.prisma.attendanceEmployee.findFirst({
          where: {
            organizationId,
            userId: activeManagerId,
            isActive: true,
          },
          select: { name: true, designation: true, employeeCode: true },
        })
      : null;
    const [lastApproved, lastApplied, preference] = await Promise.all([
      this.prisma.leaveRequest.findFirst({
        where: {
          organizationId,
          employeeId: employee.id,
          status: 'approved',
        },
        orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
        select: { toDate: true },
      }),
      this.prisma.leaveRequest.findFirst({
        where: {
          organizationId,
          employeeId: employee.id,
          status: { not: 'cancelled' },
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.employeeRosterPreference.findFirst({
        where: {
          organizationId,
          employeeId: employee.id,
          effectiveFrom: { lte: today },
        },
        orderBy: { effectiveFrom: 'desc' },
        select: { offDays: true },
      }),
    ]);
    const restWeekdays =
      preference?.offDays?.length ? [...preference.offDays].sort() : officeWeekend;
    return {
      linked: true,
      today,
      employee: {
        id: employee.id,
        name: employee.name,
        employeeCode: employee.employeeCode,
        department: employee.department,
        designation: employee.designation,
        joiningDate: employee.joiningDate,
        managerUserId: activeManagerId,
        managerName: activeManagerId
          ? managerProfile?.name?.trim() ||
            employee.manager?.name?.trim() ||
            null
          : null,
        managerDesignation: managerProfile?.designation?.trim() || null,
        managerEmployeeCode: managerProfile?.employeeCode?.trim() || null,
        emergencyContactName: employee.emergencyContactName,
        emergencyContactPhone: employee.emergencyContactPhone,
        address: employee.address,
      },
      lastLeaveTakenDate: lastApproved?.toDate ?? null,
      lastLeaveAppliedAt: lastApplied?.createdAt.toISOString() ?? null,
      approvalRoute: activeManagerId ? 'manager_then_hr' : 'hr_direct',
      restWeekdays,
    };
  }

  /** Working-day count for picked dates (roster offs + org holidays). */
  async previewLeaveDays(
    organizationId: string,
    actorUserId: string,
    payload: {
      selectedDates: string[];
      dayPart?: 'full' | 'am' | 'pm';
      employeeId?: string;
    },
  ): Promise<{
    days: number;
    workingDates: string[];
    skippedRestDates: string[];
    skippedHolidayDates: string[];
    restWeekdays: number[];
  }> {
    const selectedDates = normalizeSelectedDates(payload.selectedDates);
    if (selectedDates.length === 0) {
      throw new BadRequestException('Pick at least one date');
    }
    if (selectedDates.length > 40) {
      throw new BadRequestException('Too many dates (max 40)');
    }

    let employeeId = payload.employeeId?.trim() || '';
    if (!employeeId) {
      const me = await this.prisma.attendanceEmployee.findFirst({
        where: { organizationId, userId: actorUserId, isActive: true },
        select: { id: true },
      });
      if (!me) {
        throw new BadRequestException(
          'Your CRM login is not linked to an attendance employee',
        );
      }
      employeeId = me.id;
    } else {
      const scope = await this.resolveLeaveEmployeeScope(
        organizationId,
        actorUserId,
      );
      if (
        !scope.unrestricted &&
        !scope.employeeIds.includes(employeeId)
      ) {
        throw new BadRequestException('Employee is outside your leave scope');
      }
      const emp = await this.prisma.attendanceEmployee.findFirst({
        where: { id: employeeId, organizationId },
        select: { id: true },
      });
      if (!emp) throw new NotFoundException('Employee not found');
    }

    const fromDate = selectedDates[0]!;
    const toDate = selectedDates[selectedDates.length - 1]!;
    const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const [{ restDays, holidays, dutyDates }, preference, officeWeekend] =
      await Promise.all([
        this.leaveCountInputs(organizationId, employeeId, fromDate, toDate),
        this.prisma.employeeRosterPreference.findFirst({
          where: {
            organizationId,
            employeeId,
            effectiveFrom: { lte: today },
          },
          orderBy: { effectiveFrom: 'desc' },
          select: { offDays: true },
        }),
        loadOfficeWeekend(this.prisma, organizationId),
      ]);

    const skippedRestDates: string[] = [];
    const skippedHolidayDates: string[] = [];
    const workingDates: string[] = [];
    for (const date of selectedDates) {
      if (leaveDateIsChargeable(date, restDays, holidays, dutyDates)) {
        workingDates.push(date);
        continue;
      }
      if (holidays.has(date) && !dutyDates.has(date)) {
        skippedHolidayDates.push(date);
        continue;
      }
      skippedRestDates.push(date);
    }

    const dayPart = payload.dayPart ?? 'full';
    if (dayPart !== 'full' && workingDates.length > 1) {
      throw new BadRequestException(
        'Half-day leave can only cover one working day',
      );
    }
    const days =
      dayPart !== 'full'
        ? workingDates.length > 0
          ? 0.5
          : 0
        : workingDates.length;

    const restWeekdays =
      preference?.offDays?.length
        ? [...preference.offDays].sort()
        : officeWeekend;

    return {
      days: quantizeLeaveDays(days),
      workingDates,
      skippedRestDates,
      skippedHolidayDates,
      restWeekdays,
    };
  }

  /** Which dates this employee can pick for leave in [from, to]. A roster-board shift stays selectable on a holiday. */
  async leaveDayOptions(
    organizationId: string,
    actorUserId: string,
    query: { from: string; to: string; employeeId?: string },
  ): Promise<{
    from: string;
    to: string;
    days: Array<{
      date: string;
      selectable: boolean;
      reason: 'work' | 'duty' | 'off' | 'holiday';
    }>;
  }> {
    if (query.from > query.to) {
      throw new BadRequestException('from must be on or before to');
    }
    const span = eachDateInclusive(query.from, query.to);
    if (span.length === 0 || span.length > 62) {
      throw new BadRequestException('Pick a date range of at most 62 days');
    }

    let employeeId = query.employeeId?.trim() || '';
    if (!employeeId) {
      const me = await this.prisma.attendanceEmployee.findFirst({
        where: { organizationId, userId: actorUserId, isActive: true },
        select: { id: true },
      });
      if (!me) {
        throw new BadRequestException(
          'Your CRM login is not linked to an attendance employee',
        );
      }
      employeeId = me.id;
    } else {
      const scope = await this.resolveLeaveEmployeeScope(
        organizationId,
        actorUserId,
      );
      if (!scope.unrestricted && !scope.employeeIds.includes(employeeId)) {
        throw new BadRequestException('Employee is outside your leave scope');
      }
      const emp = await this.prisma.attendanceEmployee.findFirst({
        where: { id: employeeId, organizationId },
        select: { id: true },
      });
      if (!emp) throw new NotFoundException('Employee not found');
    }

    const { restDays, holidays, dutyDates } = await this.leaveCountInputs(
      organizationId,
      employeeId,
      query.from,
      query.to,
    );
    return {
      from: query.from,
      to: query.to,
      days: span.map((date) => {
        if (dutyDates.has(date)) {
          return { date, selectable: true, reason: 'duty' as const };
        }
        if (holidays.has(date)) {
          return { date, selectable: false, reason: 'holiday' as const };
        }
        if (restDays(date)) {
          return { date, selectable: false, reason: 'off' as const };
        }
        return { date, selectable: true, reason: 'work' as const };
      }),
    };
  }

  async createMyRequest(
    organizationId: string,
    userId: string,
    payload: CreateLeaveRequestPayload,
  ): Promise<LeaveRequest> {
    if (!userId?.trim()) {
      throw new BadRequestException('Authenticated user required');
    }
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      throw new BadRequestException(
        'Your CRM login is not linked to an attendance employee',
      );
    }
    return this.createRequest(organizationId, userId, employee.id, payload);
  }

  async createRequest(
    organizationId: string,
    actorUserId: string,
    employeeId: string,
    payload: {
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      selectedDates?: string[];
      dayPart?: LeaveDayPart;
      reason: string;
      reasonKind?: 'planned' | 'unplanned';
      withoutPayDays?: number;
      handoverName?: string | null;
      handoverDesignation?: string | null;
      handoverMobile?: string | null;
      leaveAddress?: string | null;
      emergencyName?: string | null;
      emergencyRelation?: string | null;
      emergencyMobile?: string | null;
      attachmentNames?: string[];
      attachmentUrls?: string[];
    },
  ): Promise<LeaveRequest> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const leaveType = await this.prisma.leaveType.findFirst({
      where: { id: payload.leaveTypeId, organizationId, isActive: true },
    });
    if (!leaveType) throw new NotFoundException('Leave type not found');

    // Staff applying for themselves cannot pick HR-only types (e.g. hidden LWP).
    const isSelfApply = employee.userId === actorUserId;
    if (
      isSelfApply &&
      leaveType.employeeVisible === false &&
      !(await this.actorCanManageLeave(actorUserId))
    ) {
      throw new BadRequestException(
        'This leave type can only be assigned by HR / manager on review',
      );
    }

    const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const selectedDates = normalizeSelectedDates(payload.selectedDates);
    if (selectedDates.length > 40) {
      throw new BadRequestException('Pick at most 40 dates on one application');
    }
    const fromDate = selectedDates[0] ?? payload.fromDate;
    const toDate = selectedDates[selectedDates.length - 1] ?? payload.toDate;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must be on or before toDate');
    }
    // Allow past dates (backfill) but block far-future spam beyond 1 year
    const maxDate = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
    if (fromDate > maxDate) {
      throw new BadRequestException(
        'Leave start date is too far in the future',
      );
    }

    const dayPart = payload.dayPart ?? 'full';
    if (dayPart !== 'full' && (selectedDates.length > 1 || fromDate !== toDate)) {
      throw new BadRequestException('Half-day leave must be a single date');
    }
    let byYear = await this.workingDaysForRequest(
      organizationId,
      employee.id,
      fromDate,
      toDate,
      selectedDates,
    );
    byYear = applyLeaveDayPart(byYear, dayPart);
    const days = quantizeLeaveDays(sumDaysByYear(byYear));
    if (days <= 0) {
      throw new BadRequestException(
        'Selected dates have no working days for this employee (off day / weekend / holiday only)',
      );
    }

    const attachmentNames = payload.attachmentNames ?? [];
    const attachmentUrls = payload.attachmentUrls ?? [];
    if (attachmentNames.length !== attachmentUrls.length) {
      throw new BadRequestException(
        'attachmentNames and attachmentUrls must match',
      );
    }

    for (const year of byYear.keys()) {
      await this.ensureBalancesForEmployee(organizationId, employeeId, year);
    }

    const managerUserId = await this.resolveLeaveManagerUserId(
      organizationId,
      employee.managerUserId,
      actorUserId,
    );
    const needsManager = Boolean(managerUserId);
    const initialStatus = needsManager ? 'pending_manager' : 'pending';
    const reasonKind = payload.reasonKind === 'unplanned' ? 'unplanned' : 'planned';
    const contact = (value?: string | null) =>
      value?.trim() ? value.trim() : null;
    const lastApproved = await this.prisma.leaveRequest.findFirst({
      where: {
        organizationId,
        employeeId,
        status: 'approved',
      },
      orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
      select: { toDate: true },
    });
    const formFields = {
      reasonKind,
      lastLeaveTakenDate: lastApproved?.toDate ?? null,
      handoverName: contact(payload.handoverName),
      handoverDesignation: contact(payload.handoverDesignation),
      handoverMobile: contact(payload.handoverMobile),
      leaveAddress: contact(payload.leaveAddress),
      emergencyName: contact(payload.emergencyName),
      emergencyRelation: contact(payload.emergencyRelation),
      emergencyMobile: contact(payload.emergencyMobile),
    };

    const row = await this.prisma.$transaction(async (tx) => {
      const candidates = await tx.leaveRequest.findMany({
        where: {
          organizationId,
          employeeId,
          status: { in: [...OPEN_LEAVE_STATUSES] },
          fromDate: { lte: toDate },
          toDate: { gte: fromDate },
        },
        select: {
          id: true,
          dayPart: true,
          fromDate: true,
          toDate: true,
          selectedDates: true,
        },
      });
      const incomingDates = this.coveredDates({
        fromDate,
        toDate,
        selectedDates,
      });
      const overlap = candidates.find((c) => {
        const shares = this.coveredDates(c).some((date) =>
          incomingDates.includes(date),
        );
        return (
          shares &&
          leaveDayPartsConflict(dayPart, this.normalizeDayPart(c.dayPart))
        );
      });
      if (overlap) {
        throw new ConflictException(
          'Overlapping pending or approved leave already exists for these dates',
        );
      }
      const typeUnpaid = isUnpaidLeaveType(leaveType);
      const unpaid = typeUnpaid
        ? days
        : this.parseWithoutPayOrThrow(payload.withoutPayDays, days);
      const paidHold = paidDaysByYear(byYear, unpaid);
      if (sumDaysByYear(paidHold) > 0) {
        await this.reservePendingDays(
          tx,
          organizationId,
          employeeId,
          leaveType.id,
          paidHold,
        );
      }
      return tx.leaveRequest.create({
        data: {
          organizationId,
          employeeId,
          leaveTypeId: leaveType.id,
          requestedByUserId: actorUserId,
          fromDate,
          toDate,
          selectedDates,
          dayPart,
          days,
          daysByYear: daysByYearToJson(byYear),
          withoutPayDays: unpaid > 0 ? unpaid : 0,
          reason: payload.reason.trim(),
          ...formFields,
          attachmentNames,
          attachmentUrls,
          status: initialStatus,
        },
        include: this.requestInclude,
      });
    });

    const body = `${row.leaveType.name}: ${row.fromDate} → ${row.toDate} (${row.days}d${
      dayPart !== 'full' ? ` ${dayPart.toUpperCase()}` : ''
    })`;

    if (initialStatus === 'pending_manager' && managerUserId) {
      await this.notifications
        .create({
          organizationId,
          userId: managerUserId,
          type: 'leave_update',
          title: `Leave needs your approval — ${row.employee.name}`,
          body,
          href: '/dashboard/hr/leave',
        })
        .catch(() => undefined);
    } else {
      this.notifications.notifySafe({
        organizationId,
        type: 'leave_request',
        title: `Leave request — ${row.employee.name}`,
        body,
        href: '/dashboard/hr/leave',
        excludeUserId: actorUserId,
      });
    }

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: row.id,
      leaveRequestId: row.id,
      action: 'created',
      label: `Leave requested — ${row.employee.name}`,
      description: `${body}${
        initialStatus === 'pending_manager' ? ' · awaiting manager' : ''
      }`,
      actorUserId,
    });

    const [mapped] = await this.mapRequests(organizationId, [row]);
    return mapped;
  }

  async updateMyRequest(
    organizationId: string,
    userId: string,
    requestId: string,
    payload: CreateLeaveRequestPayload,
  ): Promise<LeaveRequest> {
    if (!userId?.trim()) {
      throw new BadRequestException('Authenticated user required');
    }
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      throw new BadRequestException(
        'Your CRM login is not linked to an attendance employee',
      );
    }
    return this.updatePendingRequest(
      organizationId,
      userId,
      requestId,
      payload,
      employee.id,
    );
  }

  async updatePendingRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    payload: CreateLeaveRequestPayload,
    employeeId?: string,
  ): Promise<LeaveRequest> {
    const current = await this.prisma.leaveRequest.findFirst({
      where: {
        id: requestId,
        organizationId,
        ...(employeeId ? { employeeId } : {}),
      },
      include: {
        employee: { select: { name: true, devicePin: true } },
        leaveType: { select: { name: true, code: true } },
      },
    });
    if (!current) throw new NotFoundException('Leave request not found');
    if (current.status !== 'pending' && current.status !== 'pending_manager') {
      throw new BadRequestException('Only pending leave can be edited');
    }

    const leaveType = await this.prisma.leaveType.findFirst({
      where: { id: payload.leaveTypeId, organizationId, isActive: true },
    });
    if (!leaveType) throw new NotFoundException('Leave type not found');

    const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const selectedDates = normalizeSelectedDates(payload.selectedDates);
    if (selectedDates.length > 40) {
      throw new BadRequestException('Pick at most 40 dates on one application');
    }
    const fromDate = selectedDates[0] ?? payload.fromDate;
    const toDate = selectedDates[selectedDates.length - 1] ?? payload.toDate;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must be on or before toDate');
    }
    const maxDate = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
    if (fromDate > maxDate) {
      throw new BadRequestException(
        'Leave start date is too far in the future',
      );
    }

    const dayPart = payload.dayPart ?? 'full';
    if (dayPart !== 'full' && (selectedDates.length > 1 || fromDate !== toDate)) {
      throw new BadRequestException('Half-day leave must be a single date');
    }
    let byYear = await this.workingDaysForRequest(
      organizationId,
      current.employeeId,
      fromDate,
      toDate,
      selectedDates,
    );
    byYear = applyLeaveDayPart(byYear, dayPart);
    const days = quantizeLeaveDays(sumDaysByYear(byYear));
    if (days <= 0) {
      throw new BadRequestException(
        'Selected dates have no working days for this employee (off day / weekend / holiday only)',
      );
    }

    const attachmentNames = payload.attachmentNames ?? current.attachmentNames;
    const attachmentUrls = payload.attachmentUrls ?? current.attachmentUrls;
    if (attachmentNames.length !== attachmentUrls.length) {
      throw new BadRequestException(
        'attachmentNames and attachmentUrls must match',
      );
    }

    for (const year of byYear.keys()) {
      await this.ensureBalancesForEmployee(
        organizationId,
        current.employeeId,
        year,
      );
    }

    const oldByYear =
      daysByYearFromJson(current.daysByYear) ??
      (await this.resolveRequestDaysByYear(organizationId, current));
    const oldUnpaid = this.parseWithoutPayOrThrow(
      current.withoutPayDays,
      quantizeLeaveDays(sumDaysByYear(oldByYear)),
    );
    const oldPaidHold = paidDaysByYear(oldByYear, oldUnpaid);

    const mapped = await this.prisma.$transaction(async (tx) => {
      const candidates = await tx.leaveRequest.findMany({
        where: {
          organizationId,
          employeeId: current.employeeId,
          id: { not: current.id },
          status: { in: [...OPEN_LEAVE_STATUSES] },
          fromDate: { lte: toDate },
          toDate: { gte: fromDate },
        },
        select: {
          id: true,
          dayPart: true,
          fromDate: true,
          toDate: true,
          selectedDates: true,
        },
      });
      const incomingDates = this.coveredDates({
        fromDate,
        toDate,
        selectedDates,
      });
      const overlap = candidates.find((c) => {
        const shares = this.coveredDates(c).some((date) =>
          incomingDates.includes(date),
        );
        return (
          shares &&
          leaveDayPartsConflict(dayPart, this.normalizeDayPart(c.dayPart))
        );
      });
      if (overlap) {
        throw new ConflictException(
          'Overlapping pending or approved leave already exists for these dates',
        );
      }
      await this.adjustPendingDays(
        tx,
        organizationId,
        current.employeeId,
        current.leaveTypeId,
        oldPaidHold,
        -1,
      );

      const nextUnpaid =
        payload.withoutPayDays != null
          ? this.parseWithoutPayOrThrow(payload.withoutPayDays, days)
          : this.parseWithoutPayOrThrow(
              Math.min(oldUnpaid, days),
              days,
            );
      const newPaidHold = paidDaysByYear(byYear, nextUnpaid);
      await this.reservePendingDays(
        tx,
        organizationId,
        current.employeeId,
        leaveType.id,
        newPaidHold,
      );

      await tx.leaveRequest.update({
        where: { id: current.id },
        data: {
          leaveTypeId: leaveType.id,
          fromDate,
          toDate,
          selectedDates,
          dayPart,
          days,
          daysByYear: daysByYearToJson(byYear),
          reason: payload.reason.trim(),
          reasonKind:
            payload.reasonKind === 'unplanned' ? 'unplanned' : 'planned',
          handoverName: payload.handoverName?.trim() || null,
          handoverDesignation: payload.handoverDesignation?.trim() || null,
          handoverMobile: payload.handoverMobile?.trim() || null,
          leaveAddress: payload.leaveAddress?.trim() || null,
          emergencyName: payload.emergencyName?.trim() || null,
          emergencyRelation: payload.emergencyRelation?.trim() || null,
          emergencyMobile: payload.emergencyMobile?.trim() || null,
          withoutPayDays: nextUnpaid > 0 ? nextUnpaid : 0,
          attachmentNames,
          attachmentUrls,
        },
      });
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'updated',
      label: `Leave updated — ${current.employee.name}`,
      description: `${leaveType.name}: ${payload.fromDate} → ${payload.toDate} (${days}d${
        dayPart !== 'full' ? ` ${dayPart.toUpperCase()}` : ''
      })`,
      actorUserId,
    });

    return mapped;
  }

  async listRequests(
    organizationId: string,
    options: {
      status?: string;
      employeeId?: string;
      actorUserId?: string;
      /** Own/my leave list — skip manager-only inbox filter. */
      asSelf?: boolean;
      q?: string;
      page?: number;
      pageSize?: number;
      from?: string;
      to?: string;
    } = {},
  ): Promise<
    | LeaveRequest[]
    | {
        items: LeaveRequest[];
        total: number;
        page: number;
        pageSize: number;
      }
  > {
    const q = options.q?.trim();
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 50));
    const paginate =
      options.page != null || options.pageSize != null || Boolean(q);
    const emptyResult = () =>
      paginate ? { items: [], total: 0, page, pageSize } : [];

    if (!options.actorUserId && !options.asSelf) {
      return emptyResult();
    }
    const canManage = options.asSelf
      ? true
      : options.actorUserId
        ? await this.actorCanManageLeave(options.actorUserId)
        : false;
    // Managers review reports only (not their own leave) in the HR inbox.
    if (
      !canManage &&
      !options.asSelf &&
      options.employeeId &&
      options.actorUserId
    ) {
      const report = await this.prisma.attendanceEmployee.findFirst({
        where: {
          id: options.employeeId,
          organizationId,
          managerUserId: options.actorUserId,
        },
        select: { id: true },
      });
      if (!report) return emptyResult();
    }

    const statusFilter =
      options.status === 'awaiting'
        ? { status: { in: ['pending_manager', 'pending'] } }
        : options.status === 'history'
          ? { status: { in: ['rejected', 'cancelled'] } }
          : options.status && options.status !== 'all'
            ? { status: options.status }
            : {};
    // HR sees org-wide "pending" (after manager). pending_manager only for
    // their own reports — never the whole org queue before the line manager acts.
    const managerScope =
      !options.asSelf && options.actorUserId
        ? !canManage || options.status === 'pending_manager'
          ? { employee: { managerUserId: options.actorUserId } }
          : {}
        : {};
    const where = {
      organizationId,
      ...statusFilter,
      ...(options.employeeId ? { employeeId: options.employeeId } : {}),
      ...managerScope,
      ...(options.from && options.to
        ? {
            AND: [
              { fromDate: { lte: options.to } },
              { toDate: { gte: options.from } },
            ],
          }
        : {}),
      ...(q
        ? {
            OR: [
              {
                employee: {
                  name: { contains: q, mode: 'insensitive' as const },
                },
              },
              {
                employee: {
                  devicePin: { contains: q, mode: 'insensitive' as const },
                },
              },
              {
                leaveType: {
                  name: { contains: q, mode: 'insensitive' as const },
                },
              },
            ],
          }
        : {}),
    };

    const include = this.requestInclude;
    const skip = paginate ? (page - 1) * pageSize : 0;
    const take = paginate ? pageSize : 500;
    const findPage = (
      pageWhere: Prisma.LeaveRequestWhereInput,
      pageSkip: number,
      pageTake: number,
    ) =>
      this.prisma.leaveRequest.findMany({
        where: pageWhere,
        include,
        orderBy: { createdAt: 'desc' },
        skip: pageSkip,
        take: pageTake,
      });

    let total: number;
    let rows: Awaited<ReturnType<typeof findPage>>;
    if (options.status && options.status !== 'all') {
      [total, rows] = await Promise.all([
        this.prisma.leaveRequest.count({ where }),
        findPage(where, skip, take),
      ]);
    } else {
      // Pending first (needs action), then the rest — newest first within each.
      const pendingWhere = { ...where, status: 'pending' };
      const [allCount, pendingCount] = await Promise.all([
        this.prisma.leaveRequest.count({ where }),
        this.prisma.leaveRequest.count({ where: pendingWhere }),
      ]);
      total = allCount;
      const pendingRows =
        skip < pendingCount ? await findPage(pendingWhere, skip, take) : [];
      const remaining = take - pendingRows.length;
      const restRows =
        remaining > 0
          ? await findPage(
              { ...where, status: { not: 'pending' } },
              Math.max(0, skip - pendingCount),
              remaining,
            )
          : [];
      rows = [...pendingRows, ...restRows];
    }
    const items = await this.mapRequests(organizationId, rows);
    if (!paginate) return items;
    return { items, total, page, pageSize };
  }

  async listMyRequests(
    organizationId: string,
    userId: string,
    options: { status?: string; page?: number; pageSize?: number } = {},
  ): Promise<
    | LeaveRequest[]
    | {
        items: LeaveRequest[];
        total: number;
        page: number;
        pageSize: number;
      }
  > {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      if (options.page != null || options.pageSize != null) {
        return {
          items: [],
          total: 0,
          page: options.page ?? 1,
          pageSize: options.pageSize ?? 50,
        };
      }
      return [];
    }
    return this.listRequests(organizationId, {
      employeeId: employee.id,
      actorUserId: userId,
      asSelf: true,
      status: options.status,
      page: options.page,
      pageSize: options.pageSize,
    });
  }

  async pendingCount(
    organizationId: string,
    actorUserId?: string,
  ): Promise<number> {
    if (!actorUserId) return 0;
    const canManage = await this.actorCanManageLeave(actorUserId);
    const managerPending = this.prisma.leaveRequest.count({
      where: {
        organizationId,
        status: 'pending_manager',
        employee: { managerUserId: actorUserId },
      },
    });
    if (!canManage) return managerPending;
    const [asManager, asHr] = await Promise.all([
      managerPending,
      this.prisma.leaveRequest.count({
        where: { organizationId, status: 'pending' },
      }),
    ]);
    return asManager + asHr;
  }

  /** Compact inbox for dashboard — same ACL as pendingCount / listRequests. */
  async getInboxQueue(
    organizationId: string,
    actorUserId: string,
  ): Promise<LeaveInboxQueue> {
    const canManage = await this.actorCanManageLeave(actorUserId);
    const managerWhere: Prisma.LeaveRequestWhereInput = {
      organizationId,
      status: 'pending_manager',
      employee: { managerUserId: actorUserId },
    };
    const hrWhere: Prisma.LeaveRequestWhereInput = {
      organizationId,
      status: 'pending',
    };
    const listWhere: Prisma.LeaveRequestWhereInput = canManage
      ? { OR: [managerWhere, hrWhere] }
      : managerWhere;

    const [pendingManagerCount, pendingHrCount, rows] = await Promise.all([
      this.prisma.leaveRequest.count({ where: managerWhere }),
      canManage
        ? this.prisma.leaveRequest.count({ where: hrWhere })
        : Promise.resolve(0),
      this.prisma.leaveRequest.findMany({
        where: listWhere,
        include: {
          employee: { select: { name: true, devicePin: true } },
          leaveType: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 6,
      }),
    ]);

    return {
      pendingManagerCount,
      pendingHrCount,
      total: pendingManagerCount + pendingHrCount,
      items: rows.map((row) => {
        const mapped = this.mapRequest(row);
        return {
          id: mapped.id,
          employeeName: mapped.employeeName,
          leaveTypeName: mapped.leaveTypeName,
          fromDate: mapped.fromDate,
          toDate: mapped.toDate,
          days: mapped.days,
          status:
            mapped.status === 'pending_manager' ? 'pending_manager' : 'pending',
          createdAt: mapped.createdAt,
          lastLeaveTakenDate: mapped.lastLeaveTakenDate ?? null,
        };
      }),
    };
  }

  async reviewRequest(
    organizationId: string,
    requestId: string,
    reviewerUserId: string,
    decision: 'approved' | 'rejected',
    payload: ReviewLeaveRequestPayload = {},
  ): Promise<LeaveRequest> {
    const current = await this.prisma.leaveRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        employee: {
          select: {
            name: true,
            devicePin: true,
            userId: true,
            managerUserId: true,
          },
        },
        leaveType: { select: { name: true, code: true } },
      },
    });
    if (!current) throw new NotFoundException('Leave request not found');

    const canManageLeave = await this.actorCanManageLeave(reviewerUserId);
    const isLineManager =
      Boolean(current.employee.managerUserId) &&
      current.employee.managerUserId === reviewerUserId;

    if (current.employee.userId && current.employee.userId === reviewerUserId) {
      throw new BadRequestException(
        'You cannot approve or reject your own leave request',
      );
    }

    if (current.status === 'pending_manager') {
      const activeManagerId = await this.resolveLeaveManagerUserId(
        organizationId,
        current.employee.managerUserId,
      );
      // Manager left / inactive — HR may finish the request.
      if (!activeManagerId) {
        if (!canManageLeave) {
          throw new BadRequestException(
            'Only HR can review this request (no active line manager)',
          );
        }
        if (decision === 'rejected') {
          return this.finalizeReject(
            organizationId,
            current,
            reviewerUserId,
            payload,
          );
        }
        return this.finalizeApprove(
          organizationId,
          current,
          reviewerUserId,
          payload,
        );
      }
      if (!isLineManager) {
        throw new BadRequestException(
          'Waiting for the line manager — HR sees this after they recommend or reject',
        );
      }
      if (decision === 'rejected') {
        return this.finalizeReject(
          organizationId,
          current,
          reviewerUserId,
          payload,
        );
      }
      // Line manager always forwards to HR — even if they also have leave.manage.
      return this.advanceManagerToHr(
        organizationId,
        current,
        reviewerUserId,
        payload,
      );
    }

    if (current.status === 'pending') {
      if (!canManageLeave) {
        throw new BadRequestException('Only HR can approve this leave request');
      }
      if (decision === 'rejected') {
        return this.finalizeReject(
          organizationId,
          current,
          reviewerUserId,
          payload,
        );
      }
      return this.finalizeApprove(
        organizationId,
        current,
        reviewerUserId,
        payload,
      );
    }

    throw new BadRequestException('Only pending requests can be reviewed');
  }

  private async advanceManagerToHr(
    organizationId: string,
    current: {
      id: string;
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      daysByYear?: unknown;
      dayPart?: string | null;
      withoutPayDays?: number | null;
      employee: { name: string; userId: string | null };
      leaveType: { name: string };
    },
    reviewerUserId: string,
    payload: ReviewLeaveRequestPayload,
  ): Promise<LeaveRequest> {
    const byYear = await this.resolveRequestDaysByYear(
      organizationId,
      current,
    );
    const daysTotal = quantizeLeaveDays(sumDaysByYear(byYear));
    // Line managers recommend days only — HR decides LWP / type splits later.
    const recommendedDays =
      payload.recommendedDays != null
        ? quantizeLeaveDays(Number(payload.recommendedDays))
        : null;
    if (
      recommendedDays != null &&
      (recommendedDays <= 0 || recommendedDays > daysTotal)
    ) {
      throw new BadRequestException(
        `Recommended days must be between 0.5 and ${daysTotal}`,
      );
    }

    const signature = await this.resolveManagerSignatureSnapshot(
      organizationId,
      reviewerUserId,
    );
    if (!signature.managerReviewerName) {
      throw new BadRequestException(
        'Your HR profile is missing a name — update profile before approving leave',
      );
    }

    const mapped = await this.prisma.$transaction(async (tx) => {
      await this.claimRequestStatus(
        tx,
        organizationId,
        current.id,
        'pending_manager',
        {
          status: 'pending',
          reviewNote: payload.reviewNote?.trim() || null,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          reportingRole: payload.reportingRole ?? null,
          recommendedDays,
          ...signature,
        },
        'Leave request was already reviewed',
      );
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    this.notifications.notifySafe({
      organizationId,
      type: 'leave_request',
      title: `Leave awaiting HR — ${current.employee.name}`,
      body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}`,
      href: '/dashboard/hr/leave',
      excludeUserId: reviewerUserId,
    });

    const lwpNote =
      recommendedDays != null && recommendedDays < daysTotal
        ? ` · recommends ${recommendedDays}d`
        : '';
    await this.notifyEmployeeLeaveUpdate({
      organizationId,
      userId: current.employee.userId,
      title: 'Leave approved by manager',
      body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate} — waiting for HR${lwpNote}`,
    });

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'manager_approved',
      label: `Manager approved — ${current.employee.name}`,
      description: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}${lwpNote}`,
      actorUserId: reviewerUserId,
    });

    return mapped;
  }

  private async finalizeReject(
    organizationId: string,
    current: {
      id: string;
      status: string;
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      daysByYear?: unknown;
      dayPart?: string | null;
      withoutPayDays?: number | null;
      employee: { name: string; userId: string | null };
      leaveType: { name: string };
    },
    reviewerUserId: string,
    payload: ReviewLeaveRequestPayload,
  ): Promise<LeaveRequest> {
    const fromStatus = current.status;
    const signature =
      fromStatus === 'pending_manager'
        ? await this.resolveManagerSignatureSnapshot(
            organizationId,
            reviewerUserId,
          )
        : null;
    const mapped = await this.prisma.$transaction(async (tx) => {
      await this.claimRequestStatus(
        tx,
        organizationId,
        current.id,
        fromStatus,
        {
          status: 'rejected',
          reviewNote: payload.reviewNote?.trim() || null,
          // Reject does not apply LWP; clear any prior manager recommendation.
          withoutPayDays: null,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          ...(fromStatus === 'pending_manager'
            ? {
                reportingRole: payload.reportingRole ?? null,
                recommendedDays: null,
                managerReviewerName: signature?.managerReviewerName ?? null,
                managerReviewerCode: signature?.managerReviewerCode ?? null,
                managerReviewerDesignation:
                  signature?.managerReviewerDesignation ?? null,
              }
            : {}),
        },
        'Leave request was already reviewed',
      );
      const byYear = await this.resolveRequestDaysByYear(
        organizationId,
        current,
      );
      const unpaid = this.parseWithoutPayOrThrow(
        current.withoutPayDays,
        quantizeLeaveDays(sumDaysByYear(byYear)),
      );
      await this.adjustPendingDays(
        tx,
        organizationId,
        current.employeeId,
        current.leaveTypeId,
        paidDaysByYear(byYear, unpaid),
        -1,
      );
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    const note = payload.reviewNote?.trim();
    await this.notifyEmployeeLeaveUpdate({
      organizationId,
      userId: current.employee.userId,
      title: 'Leave rejected',
      body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}${
        note ? ` — ${note}` : ''
      }`,
    });

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'rejected',
      label: `Leave rejected — ${current.employee.name}`,
      description: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}`,
      actorUserId: reviewerUserId,
    });

    return mapped;
  }

  private async loadTypesById(
    organizationId: string,
  ): Promise<Map<string, LeaveTypeRef>> {
    await this.ensureDefaultTypes(organizationId);
    const rows = await this.prisma.leaveType.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, code: true, name: true, isPaid: true },
    });
    return new Map(rows.map((r) => [r.id, r]));
  }

  private resolveReviewAllocationsOrThrow(
    daysTotal: number,
    primaryLeaveTypeId: string,
    typesById: Map<string, LeaveTypeRef>,
    payload: {
      leaveTypeId?: string;
      allocations?: Array<{ leaveTypeId: string; days: number }>;
      withoutPayDays?: number | null;
    },
  ) {
    try {
      if (payload.allocations && payload.allocations.length > 0) {
        return resolveLeaveAllocations({
          totalDays: daysTotal,
          primaryLeaveTypeId:
            payload.leaveTypeId?.trim() || primaryLeaveTypeId,
          allocations: payload.allocations,
          typesById,
        });
      }
      const nextTypeId = payload.leaveTypeId?.trim() || primaryLeaveTypeId;
      if (!typesById.has(nextTypeId)) {
        throw new Error('Leave type not found');
      }
      const unpaid =
        payload.withoutPayDays != null
          ? this.parseWithoutPayOrThrow(payload.withoutPayDays, daysTotal)
          : isUnpaidLeaveType(typesById.get(nextTypeId)!)
            ? daysTotal
            : 0;
      const lwp = [...typesById.values()].find((t) => t.code === 'lwp');
      const synthesized = synthesizeAllocationsFromLegacy({
        totalDays: daysTotal,
        leaveTypeId: nextTypeId,
        leaveTypeName: typesById.get(nextTypeId)!.name,
        leaveTypeCode: typesById.get(nextTypeId)!.code,
        leaveTypeIsPaid: typesById.get(nextTypeId)!.isPaid,
        withoutPayDays: unpaid,
        lwpType: lwp ?? null,
      });
      return resolveLeaveAllocations({
        totalDays: daysTotal,
        primaryLeaveTypeId: nextTypeId,
        allocations: synthesized.map((a) => ({
          leaveTypeId: a.leaveTypeId,
          days: a.days,
        })),
        typesById,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid leave allocations',
      );
    }
  }

  private async replaceRequestAllocations(
    tx: LeaveTx,
    leaveRequestId: string,
    allocations: LeaveAllocationResolved[],
  ): Promise<void> {
    await tx.leaveRequestAllocation.deleteMany({ where: { leaveRequestId } });
    if (!allocations.length) return;
    await tx.leaveRequestAllocation.createMany({
      data: allocations.map((a) => ({
        leaveRequestId,
        leaveTypeId: a.leaveTypeId,
        days: a.days,
        sortOrder: a.sortOrder,
      })),
    });
  }

  private async finalizeApprove(
    organizationId: string,
    current: {
      id: string;
      status: string;
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      selectedDates?: string[] | null;
      daysByYear?: unknown;
      dayPart?: string | null;
      withoutPayDays?: number | null;
      employee: { name: string; userId: string | null };
      leaveType: { name: string };
    },
    reviewerUserId: string,
    payload: ReviewLeaveRequestPayload,
  ): Promise<LeaveRequest> {
    const byYear = await this.resolveRequestDaysByYear(organizationId, current);
    const daysTotal = quantizeLeaveDays(sumDaysByYear(byYear));
    if (daysTotal <= 0) {
      throw new BadRequestException(
        'Leave range has no working days under current holiday/weekend policy',
      );
    }
    const typesById = await this.loadTypesById(organizationId);
    const plan = this.resolveReviewAllocationsOrThrow(
      daysTotal,
      current.leaveTypeId,
      typesById,
      payload,
    );
    const unpaid = plan.withoutPayDays;
    const oldUnpaid = this.parseWithoutPayOrThrow(
      current.withoutPayDays,
      daysTotal,
    );
    const oldPaidHold = paidDaysByYear(
      daysByYearFromJson(current.daysByYear) ?? byYear,
      oldUnpaid,
    );
    const { restDays, holidays, dutyDates } = await this.leaveCountInputs(
      organizationId,
      current.employeeId,
      current.fromDate,
      current.toDate,
    );
    const workingDates = this.limitToSelected(
      listLeaveWorkingDates(
        current.fromDate,
        current.toDate,
        restDays,
        holidays,
        dutyDates,
      ),
      current.selectedDates,
    );
    const dayPart = this.normalizeDayPart(current.dayPart);
    const { paidByTypeYear } = allocationDaysByTypeYear({
      workingDates,
      dayPart,
      allocations: plan.allocations,
    });
    const paidTotal = plan.paidDays;

    for (const year of byYear.keys()) {
      await this.ensureBalancesForEmployee(
        organizationId,
        current.employeeId,
        year,
      );
    }
    for (const leaveTypeId of paidByTypeYear.keys()) {
      for (const year of paidByTypeYear.get(leaveTypeId)!.keys()) {
        await this.ensureBalancesForEmployee(
          organizationId,
          current.employeeId,
          year,
        );
      }
    }

    const fromStatus = current.status;
    const mapped = await this.prisma.$transaction(async (tx) => {
      await this.claimRequestStatus(
        tx,
        organizationId,
        current.id,
        fromStatus,
        {
          status: 'approved',
          leaveTypeId: plan.primaryLeaveTypeId,
          reviewNote: payload.reviewNote?.trim() || null,
          withoutPayDays: unpaid > 0 ? unpaid : 0,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          days: daysTotal,
          daysByYear: daysByYearToJson(byYear),
        },
        'Leave request was already reviewed',
      );
      await this.replaceRequestAllocations(tx, current.id, plan.allocations);

      // Release exact pending hold (paid portion on original type), then charge.
      await this.adjustPendingDays(
        tx,
        organizationId,
        current.employeeId,
        current.leaveTypeId,
        oldPaidHold,
        -1,
      );
      for (const [leaveTypeId, typeByYear] of paidByTypeYear) {
        await this.assertEnoughBalance(
          organizationId,
          current.employeeId,
          leaveTypeId,
          typeByYear,
          tx,
          { includePending: true },
        );
        await this.applyUsedDelta(
          tx,
          organizationId,
          current.employeeId,
          leaveTypeId,
          typeByYear,
          1,
        );
      }
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    const note = payload.reviewNote?.trim();
    const allocLabel = plan.allocations
      .map((a) => `${a.days}d ${a.leaveTypeName}`)
      .join(' + ');
    await this.notifyEmployeeLeaveUpdate({
      organizationId,
      userId: current.employee.userId,
      title: 'Leave approved',
      body: `${allocLabel}: ${current.fromDate} → ${current.toDate}${
        note ? ` — ${note}` : ''
      }`,
    });

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'approved',
      label: `Leave approved — ${current.employee.name}`,
      description: `${allocLabel} (${current.fromDate} → ${current.toDate}; ${paidTotal}d balance${
        unpaid > 0 ? `, ${unpaid}d LWP` : ''
      })`,
      actorUserId: reviewerUserId,
    });

    return mapped;
  }

  async cancelMyRequest(
    organizationId: string,
    userId: string,
    requestId: string,
  ): Promise<LeaveRequest> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      throw new BadRequestException(
        'Your CRM login is not linked to an attendance employee',
      );
    }
    const current = await this.prisma.leaveRequest.findFirst({
      where: { id: requestId, organizationId, employeeId: employee.id },
      include: {
        employee: { select: { name: true, devicePin: true } },
        leaveType: { select: { name: true, code: true } },
      },
    });
    if (!current) throw new NotFoundException('Leave request not found');
    if (current.status === 'pending' || current.status === 'pending_manager') {
      const byYear =
        daysByYearFromJson(current.daysByYear) ??
        (await this.resolveRequestDaysByYear(organizationId, current));
      const unpaid = this.parseWithoutPayOrThrow(
        current.withoutPayDays,
        quantizeLeaveDays(sumDaysByYear(byYear)),
      );
      const mapped = await this.prisma.$transaction(async (tx) => {
        await this.claimRequestStatus(
          tx,
          organizationId,
          current.id,
          current.status,
          { status: 'cancelled' },
          'Leave request was already cancelled or reviewed',
        );
        await this.adjustPendingDays(
          tx,
          organizationId,
          current.employeeId,
          current.leaveTypeId,
          paidDaysByYear(byYear, unpaid),
          -1,
        );
        return this.loadRequestMapped(tx, organizationId, current.id);
      });
      await this.recordActivity({
        organizationId,
        entityType: 'leave_request',
        entityId: current.id,
        leaveRequestId: current.id,
        action: 'cancelled',
        label: `Leave cancelled — ${current.employee.name}`,
        description: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}`,
        actorUserId: userId,
      });
      return mapped;
    }
    if (current.status === 'approved') {
      const today = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
      if (current.fromDate < today) {
        throw new BadRequestException(
          'Approved leave that has already started can only be revoked by HR',
        );
      }
      return this.revokeApprovedRequest(organizationId, requestId, userId, {
        reviewNote: 'Cancelled by employee',
      });
    }
    throw new BadRequestException(
      'Only pending or future approved leave can be cancelled',
    );
  }

  async revokeApprovedRequest(
    organizationId: string,
    requestId: string,
    actorUserId: string,
    payload: ReviewLeaveRequestPayload = {},
  ): Promise<LeaveRequest> {
    const current = await this.prisma.leaveRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        employee: { select: { name: true, devicePin: true, userId: true } },
        leaveType: { select: { name: true, code: true } },
      },
    });
    if (!current) throw new NotFoundException('Leave request not found');
    if (current.status !== 'approved') {
      throw new BadRequestException('Only approved leave can be revoked');
    }

    // Prefer frozen breakdown from approve time; legacy rows fall back to recompute.
    let byYear = daysByYearFromJson(current.daysByYear);
    if (!byYear) {
      byYear = await this.resolveRequestDaysByYear(organizationId, current);
    }
    // Only reverse what was charged to leave-type used (paid portion).
    const unpaid = quantizeLeaveDays(
      Math.max(0, current.withoutPayDays ?? 0),
    );
    const paidByYear = paidDaysByYear(byYear, unpaid);
    for (const year of byYear.keys()) {
      await this.ensureBalancesForEmployee(
        organizationId,
        current.employeeId,
        year,
      );
    }

    const mapped = await this.prisma.$transaction(async (tx) => {
      await this.claimRequestStatus(
        tx,
        organizationId,
        current.id,
        'approved',
        {
          status: 'cancelled',
          reviewNote:
            payload.reviewNote?.trim() || current.reviewNote || 'Revoked',
          reviewedByUserId: actorUserId,
          reviewedAt: new Date(),
        },
        'Leave request was already revoked or is no longer approved',
      );
      if (sumDaysByYear(paidByYear) > 0) {
        await this.applyUsedDelta(
          tx,
          organizationId,
          current.employeeId,
          current.leaveTypeId,
          paidByYear,
          -1,
        );
      }
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    if (current.employee.userId && current.employee.userId !== actorUserId) {
      const note = payload.reviewNote?.trim();
      await this.notifyEmployeeLeaveUpdate({
        organizationId,
        userId: current.employee.userId,
        title: 'Leave revoked',
        body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}${
          note ? ` — ${note}` : ''
        }`,
      });
    }

    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'revoked',
      label: `Leave revoked — ${current.employee.name}`,
      description: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}`,
      actorUserId,
    });

    return mapped;
  }

  async listHolidays(
    organizationId: string,
    options: { from?: string; to?: string } = {},
  ): Promise<OrgHoliday[]> {
    const rows = await this.prisma.orgHoliday.findMany({
      where: {
        organizationId,
        ...(options.from || options.to
          ? {
              date: {
                ...(options.from ? { gte: options.from } : {}),
                ...(options.to ? { lte: options.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      name: r.name,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createHoliday(
    organizationId: string,
    payload: CreateOrgHolidayPayload,
    actorUserId?: string,
  ): Promise<OrgHoliday> {
    try {
      const row = await this.prisma.orgHoliday.create({
        data: {
          organizationId,
          date: payload.date,
          name: payload.name.trim(),
        },
      });
      await this.recordActivity({
        organizationId,
        entityType: 'holiday',
        entityId: row.id,
        action: 'created',
        label: `Holiday added — ${row.name}`,
        description: row.date,
        actorUserId,
      });
      return {
        id: row.id,
        date: row.date,
        name: row.name,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    } catch {
      throw new ConflictException('A holiday already exists on this date');
    }
  }

  async updateHoliday(
    organizationId: string,
    holidayId: string,
    payload: UpdateOrgHolidayPayload,
    actorUserId?: string,
  ): Promise<OrgHoliday> {
    const current = await this.prisma.orgHoliday.findFirst({
      where: { id: holidayId, organizationId },
    });
    if (!current) throw new NotFoundException('Holiday not found');
    const nextDate = payload.date ?? current.date;
    const nextName = payload.name !== undefined ? payload.name.trim() : current.name;
    if (!nextName) throw new BadRequestException('Name is required');
    try {
      const row = await this.prisma.orgHoliday.update({
        where: { id: holidayId },
        data: { date: nextDate, name: nextName },
      });
      await this.recordActivity({
        organizationId,
        entityType: 'holiday',
        entityId: row.id,
        action: 'updated',
        label: `Holiday updated — ${row.name}`,
        description: row.date,
        actorUserId,
      });
      return {
        id: row.id,
        date: row.date,
        name: row.name,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    } catch {
      throw new ConflictException('A holiday already exists on this date');
    }
  }

  async deleteHoliday(
    organizationId: string,
    holidayId: string,
    actorUserId?: string,
  ): Promise<void> {
    const row = await this.prisma.orgHoliday.findFirst({
      where: { id: holidayId, organizationId },
    });
    if (!row) throw new NotFoundException('Holiday not found');
    await this.prisma.orgHoliday.delete({ where: { id: holidayId } });
    await this.recordActivity({
      organizationId,
      entityType: 'holiday',
      entityId: holidayId,
      action: 'deleted',
      label: `Holiday removed — ${row.name}`,
      description: row.date,
      actorUserId,
    });
  }

  async listActivities(
    organizationId: string,
    options: {
      leaveRequestId?: string;
      page?: number;
      pageSize?: number;
      /** @deprecated Prefer page/pageSize */
      take?: number;
      actorUserId?: string;
    } = {},
  ): Promise<{
    items: LeaveActivity[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(
      Math.max(options.pageSize ?? options.take ?? 25, 1),
      100,
    );
    const scope = await this.resolveLeaveEmployeeScope(
      organizationId,
      options.actorUserId,
    );
    if (!scope.unrestricted && scope.employeeIds.length === 0) {
      return { items: [], total: 0, page, pageSize };
    }

    let leaveRequestIdFilter: string | { in: string[] } | undefined =
      options.leaveRequestId || undefined;
    if (!scope.unrestricted) {
      const scopedRequests = await this.prisma.leaveRequest.findMany({
        where: {
          organizationId,
          employeeId: { in: scope.employeeIds },
          ...(options.leaveRequestId ? { id: options.leaveRequestId } : {}),
        },
        select: { id: true },
      });
      const ids = scopedRequests.map((r) => r.id);
      if (options.leaveRequestId && !ids.includes(options.leaveRequestId)) {
        return { items: [], total: 0, page, pageSize };
      }
      if (ids.length === 0) return { items: [], total: 0, page, pageSize };
      leaveRequestIdFilter = { in: ids };
    }

    const where = {
      organizationId,
      ...(leaveRequestIdFilter ? { leaveRequestId: leaveRequestIdFilter } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.leaveActivity.count({ where }),
      this.prisma.leaveActivity.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        entityType: r.entityType as LeaveActivity['entityType'],
        entityId: r.entityId,
        leaveRequestId: r.leaveRequestId,
        action: r.action,
        label: r.label,
        description: r.description,
        actorUserId: r.actorUserId,
        actorName: r.actorName,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }

  async calendar(
    organizationId: string,
    from: string,
    to: string,
    options: {
      employeeId?: string;
      leaveTypeId?: string;
      actorUserId?: string;
    } = {},
  ): Promise<LeaveCalendarItem[]> {
    const scope = await this.resolveLeaveEmployeeScope(
      organizationId,
      options.actorUserId,
    );
    if (
      options.employeeId &&
      !scope.unrestricted &&
      !scope.employeeIds.includes(options.employeeId)
    ) {
      return this.listHolidays(organizationId, { from, to }).then((holidays) =>
        holidays.map((h) => ({
          date: h.date,
          kind: 'holiday' as const,
          label: h.name,
          employeeId: null,
          employeeName: null,
          leaveRequestId: null,
          leaveTypeId: null,
          leaveTypeCode: null,
        })),
      );
    }

    const holidays = await this.listHolidays(organizationId, { from, to });
    const items: LeaveCalendarItem[] = holidays.map((h) => ({
      date: h.date,
      kind: 'holiday' as const,
      label: h.name,
      employeeId: null,
      employeeName: null,
      leaveRequestId: null,
      leaveTypeId: null,
      leaveTypeCode: null,
    }));

    const employeeFilter = options.employeeId
      ? { employeeId: options.employeeId }
      : !scope.unrestricted
        ? { employeeId: { in: scope.employeeIds } }
        : {};

    if (
      !scope.unrestricted &&
      scope.employeeIds.length === 0 &&
      !options.employeeId
    ) {
      return items;
    }

    const leaves = await this.prisma.leaveRequest.findMany({
      where: {
        organizationId,
        status: 'approved',
        fromDate: { lte: to },
        toDate: { gte: from },
        ...employeeFilter,
        ...(options.leaveTypeId ? { leaveTypeId: options.leaveTypeId } : {}),
        employee: { isActive: true },
      },
      include: {
        employee: { select: { name: true } },
        leaveType: { select: { name: true, code: true, id: true } },
      },
    });

    for (const leave of leaves) {
      for (const date of this.coveredDates(leave)) {
        if (date < from || date > to) continue;
        items.push({
          date,
          kind: 'leave',
          label:
            leave.dayPart && leave.dayPart !== 'full'
              ? `${leave.leaveType.name} (${leave.dayPart.toUpperCase()})`
              : leave.leaveType.name,
          employeeId: leave.employeeId,
          employeeName: leave.employee.name,
          leaveRequestId: leave.id,
          leaveTypeId: leave.leaveTypeId,
          leaveTypeCode: leave.leaveType.code,
        });
      }
    }

    return items.sort((a, b) =>
      a.date === b.date
        ? a.kind.localeCompare(b.kind)
        : a.date.localeCompare(b.date),
    );
  }

  async getOffToday(
    organizationId: string,
    actorUserId: string,
  ): Promise<LeaveOffToday> {
    const date = formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);
    const rows = await this.calendar(organizationId, date, date, {
      actorUserId,
    });
    const holiday = rows.find((row) => row.kind === 'holiday');
    const leaves = rows.filter(
      (row) => row.kind === 'leave' && row.employeeId && row.employeeName,
    );
    const seen = new Set<string>();
    const items: LeaveOffToday['items'] = [];
    for (const row of leaves) {
      if (seen.has(row.employeeId!)) continue;
      seen.add(row.employeeId!);
      items.push({
        employeeId: row.employeeId!,
        employeeName: row.employeeName!,
        label: row.label,
        leaveRequestId: row.leaveRequestId ?? null,
      });
    }
    return {
      date,
      holidayName: holiday?.label ?? null,
      count: items.length,
      items: items.slice(0, 6),
    };
  }

  /** Self-scoped calendar: org holidays + only this user's approved leave. */
  async myCalendar(
    organizationId: string,
    userId: string,
    from: string,
    to: string,
    options: { leaveTypeId?: string } = {},
  ): Promise<LeaveCalendarItem[]> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
    if (!employee) {
      return this.listHolidays(organizationId, { from, to }).then((holidays) =>
        holidays.map((h) => ({
          date: h.date,
          kind: 'holiday' as const,
          label: h.name,
          employeeId: null,
          employeeName: null,
          leaveRequestId: null,
          leaveTypeId: null,
          leaveTypeCode: null,
        })),
      );
    }
    return this.calendar(organizationId, from, to, {
      employeeId: employee.id,
      leaveTypeId: options.leaveTypeId,
      actorUserId: userId,
    });
  }

  async bulkReviewRequests(
    organizationId: string,
    reviewerUserId: string,
    payload: BulkReviewLeaveRequestsPayload,
  ): Promise<{ ok: number; failed: Array<{ id: string; error: string }> }> {
    const uniqueIds = [...new Set(payload.ids)];
    let ok = 0;
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of uniqueIds) {
      try {
        await this.reviewRequest(
          organizationId,
          id,
          reviewerUserId,
          payload.decision,
          {
            reviewNote: payload.reviewNote,
            ...(payload.decision === 'approved' &&
            payload.withoutPayDays != null
              ? { withoutPayDays: payload.withoutPayDays }
              : {}),
          },
        );
        ok += 1;
      } catch (error) {
        failed.push({
          id,
          error: error instanceof Error ? error.message : 'Failed',
        });
      }
    }
    return { ok, failed };
  }

  /**
   * HR: change type split / LWP on an approved request and rebalance used days.
   */
  async adjustApprovedWithoutPay(
    organizationId: string,
    requestId: string,
    actorUserId: string,
    payload: AdjustLeaveWithoutPayPayload,
  ): Promise<LeaveRequest> {
    const current = await this.prisma.leaveRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        employee: { select: { name: true, devicePin: true, userId: true } },
        leaveType: { select: { name: true, code: true, isPaid: true } },
        allocations: {
          orderBy: { sortOrder: 'asc' },
          include: {
            leaveType: { select: { name: true, code: true, isPaid: true } },
          },
        },
      },
    });
    if (!current) throw new NotFoundException('Leave request not found');
    if (current.status !== 'approved') {
      throw new BadRequestException(
        'Only approved leave can have type / LWP adjusted',
      );
    }

    let byYear = daysByYearFromJson(current.daysByYear);
    if (!byYear) {
      byYear = await this.resolveRequestDaysByYear(organizationId, current);
    }
    const daysTotal = quantizeLeaveDays(sumDaysByYear(byYear));
    const typesById = await this.loadTypesById(organizationId);
    const oldPlan = this.resolveReviewAllocationsOrThrow(
      daysTotal,
      current.leaveTypeId,
      typesById,
      {
        allocations:
          current.allocations.length > 0
            ? current.allocations.map((a) => ({
                leaveTypeId: a.leaveTypeId,
                days: a.days,
              }))
            : undefined,
        withoutPayDays: current.withoutPayDays,
        leaveTypeId: current.leaveTypeId,
      },
    );
    const newPlan = this.resolveReviewAllocationsOrThrow(
      daysTotal,
      current.leaveTypeId,
      typesById,
      payload,
    );

    const { restDays, holidays, dutyDates } = await this.leaveCountInputs(
      organizationId,
      current.employeeId,
      current.fromDate,
      current.toDate,
    );
    const workingDates = this.limitToSelected(
      listLeaveWorkingDates(
        current.fromDate,
        current.toDate,
        restDays,
        holidays,
        dutyDates,
      ),
      current.selectedDates,
    );
    const dayPart = this.normalizeDayPart(current.dayPart);
    const oldCharge = allocationDaysByTypeYear({
      workingDates,
      dayPart,
      allocations: oldPlan.allocations,
    });
    const newCharge = allocationDaysByTypeYear({
      workingDates,
      dayPart,
      allocations: newPlan.allocations,
    });

    for (const year of byYear.keys()) {
      await this.ensureBalancesForEmployee(
        organizationId,
        current.employeeId,
        year,
      );
    }

    const mapped = await this.prisma.$transaction(async (tx) => {
      for (const [leaveTypeId, typeByYear] of oldCharge.paidByTypeYear) {
        if (sumDaysByYear(typeByYear) > 0) {
          await this.applyUsedDelta(
            tx,
            organizationId,
            current.employeeId,
            leaveTypeId,
            typeByYear,
            -1,
          );
        }
      }
      for (const [leaveTypeId, typeByYear] of newCharge.paidByTypeYear) {
        if (sumDaysByYear(typeByYear) <= 0) continue;
        await this.assertEnoughBalance(
          organizationId,
          current.employeeId,
          leaveTypeId,
          typeByYear,
          tx,
          { includePending: true },
        );
        await this.applyUsedDelta(
          tx,
          organizationId,
          current.employeeId,
          leaveTypeId,
          typeByYear,
          1,
        );
      }
      await tx.leaveRequest.update({
        where: { id: current.id },
        data: {
          leaveTypeId: newPlan.primaryLeaveTypeId,
          withoutPayDays:
            newPlan.withoutPayDays > 0 ? newPlan.withoutPayDays : 0,
          reviewNote:
            payload.reviewNote?.trim() ||
            current.reviewNote ||
            'Leave type / LWP adjusted',
          reviewedByUserId: actorUserId,
          reviewedAt: new Date(),
        },
      });
      await this.replaceRequestAllocations(tx, current.id, newPlan.allocations);
      return this.loadRequestMapped(tx, organizationId, current.id);
    });

    const oldLabel = oldPlan.allocations
      .map((a) => `${a.days}d ${a.leaveTypeName}`)
      .join(' + ');
    const newLabel = newPlan.allocations
      .map((a) => `${a.days}d ${a.leaveTypeName}`)
      .join(' + ');
    await this.recordActivity({
      organizationId,
      entityType: 'leave_request',
      entityId: current.id,
      leaveRequestId: current.id,
      action: 'allocations_adjusted',
      label: `Leave split adjusted — ${current.employee.name}`,
      description: `${oldLabel} → ${newLabel}`,
      actorUserId,
    });

    return mapped;
  }

  async getLwpSettings(organizationId: string): Promise<{
    lwpDeductionBase: 'basic' | 'gross';
  }> {
    const row = await this.prisma.payrollOrgSettings.findUnique({
      where: { organizationId },
      select: { lwpDeductionBase: true },
    });
    const basis = row?.lwpDeductionBase === 'gross' ? 'gross' : 'basic';
    return { lwpDeductionBase: basis };
  }

  async updateLwpSettings(
    organizationId: string,
    payload: { lwpDeductionBase: 'basic' | 'gross' },
  ): Promise<{ lwpDeductionBase: 'basic' | 'gross' }> {
    const basis = payload.lwpDeductionBase === 'gross' ? 'gross' : 'basic';
    await this.prisma.payrollOrgSettings.upsert({
      where: { organizationId },
      create: { organizationId, lwpDeductionBase: basis },
      update: { lwpDeductionBase: basis },
    });
    return { lwpDeductionBase: basis };
  }

  async estimateLwpCutForEmployee(
    organizationId: string,
    employeeId: string,
    unpaidDays: number,
  ): Promise<{
    unpaidDays: number;
    basis: 'basic' | 'gross';
    basicBdt: number;
    allowancesBdt: number;
    expectedWorkingDays: number;
    estimatedCutBdt: number;
  }> {
    const settings = await this.getLwpSettings(organizationId);
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId },
      select: { id: true },
    });
    if (!emp) throw new NotFoundException('Employee not found');

    const profile = await this.prisma.employeeSalaryProfile.findFirst({
      where: {
        organizationId,
        employeeId,
        OR: [{ effectiveTo: null }, { effectiveTo: '' }],
      },
      orderBy: { effectiveFrom: 'desc' },
      select: {
        basicBdt: true,
        grossBdt: true,
        houseRentBdt: true,
        medicalBdt: true,
        conveyanceBdt: true,
        lunchBdt: true,
        otherAllowanceBdt: true,
        expectedWorkingDays: true,
      },
    });
    const orgSettings = await this.prisma.payrollOrgSettings.findUnique({
      where: { organizationId },
      select: { fixedWorkingDays: true },
    });
    const basicBdt = profile?.basicBdt ?? 0;
    const legacyAllowances =
      (profile?.houseRentBdt ?? 0) +
      (profile?.medicalBdt ?? 0) +
      (profile?.conveyanceBdt ?? 0) +
      (profile?.lunchBdt ?? 0) +
      (profile?.otherAllowanceBdt ?? 0);
    const fromGross =
      profile && profile.grossBdt > basicBdt
        ? profile.grossBdt - basicBdt
        : 0;
    const allowancesBdt = Math.max(legacyAllowances, fromGross);
    const expectedWorkingDays =
      profile?.expectedWorkingDays && profile.expectedWorkingDays > 0
        ? profile.expectedWorkingDays
        : orgSettings?.fixedWorkingDays && orgSettings.fixedWorkingDays > 0
          ? orgSettings.fixedWorkingDays
          : 26;
    const days = quantizeLeaveDays(Math.max(0, unpaidDays));
    return {
      unpaidDays: days,
      basis: settings.lwpDeductionBase,
      basicBdt,
      allowancesBdt,
      expectedWorkingDays,
      estimatedCutBdt: estimateLwpCutBdt({
        unpaidDays: days,
        basicBdt,
        allowancesBdt,
        expectedWorkingDays,
        basis: settings.lwpDeductionBase,
      }),
    };
  }

  async exportRequestsCsv(
    organizationId: string,
    options: {
      status?: string;
      employeeId?: string;
      actorUserId?: string;
    } = {},
  ): Promise<string> {
    const result = await this.listRequests(organizationId, options);
    const rows = Array.isArray(result) ? result : result.items;
    const header = [
      'id',
      'employee',
      'devicePin',
      'leaveType',
      'fromDate',
      'toDate',
      'dayPart',
      'days',
      'paidDays',
      'withoutPayDays',
      'status',
      'reason',
      'reviewNote',
      'createdAt',
    ];
    const escape = (value: string | number | null | undefined) => {
      const raw = value == null ? '' : String(value);
      if (/[",\n]/.test(raw)) return `"${raw.replaceAll('"', '""')}"`;
      return raw;
    };
    const lines = [header.join(',')];
    for (const row of rows) {
      const unpaid = row.withoutPayDays ?? 0;
      const paid = paidLeaveDays(row.days, unpaid);
      lines.push(
        [
          row.id,
          row.employeeName,
          row.devicePin,
          row.leaveTypeName,
          row.fromDate,
          row.toDate,
          row.dayPart,
          row.days,
          paid,
          unpaid > 0 ? unpaid : '',
          row.status,
          row.reason,
          row.reviewNote,
          row.createdAt,
        ]
          .map(escape)
          .join(','),
      );
    }
    return `${lines.join('\n')}\n`;
  }

  private mergeLeaveDayPart(
    existing: LeaveDayPart | undefined,
    next: LeaveDayPart,
  ): LeaveDayPart {
    if (!existing) return next;
    if (existing === 'full' || next === 'full' || existing !== next)
      return 'full';
    return existing;
  }

  private mergeLeaveDayMeta(
    existing: AttendanceLeaveDayMeta | undefined,
    next: AttendanceLeaveDayMeta,
  ): AttendanceLeaveDayMeta {
    if (!existing) return next;
    // Approved wins over pending for display + payroll-facing status.
    if (
      existing.requestStatus === 'approved' &&
      next.requestStatus === 'pending'
    ) {
      return {
        ...existing,
        dayPart: this.mergeLeaveDayPart(existing.dayPart, next.dayPart),
      };
    }
    if (
      existing.requestStatus === 'pending' &&
      next.requestStatus === 'approved'
    ) {
      return {
        ...next,
        dayPart: this.mergeLeaveDayPart(existing.dayPart, next.dayPart),
      };
    }
    const dayPart = this.mergeLeaveDayPart(existing.dayPart, next.dayPart);
    // Prefer unpaid flag if either overlapping request is unpaid.
    const isUnpaid = existing.isUnpaid || next.isUnpaid;
    return {
      ...existing,
      dayPart,
      isUnpaid,
      leaveTypeName:
        dayPart === 'full' && existing.dayPart !== 'full'
          ? next.leaveTypeName || existing.leaveTypeName
          : existing.leaveTypeName,
      leaveTypeCode: existing.leaveTypeCode ?? next.leaveTypeCode ?? null,
    };
  }

  /**
   * For attendance daily: holiday dates + approved leave day-parts by employeeId/date.
   * Also returns leave meta (approved + pending) for UI labels / period counts.
   * AM+PM on the same day merges to `full`.
   * `leaveByEmployee` stays approved-only so payroll / roster callers are unchanged.
   */
  async getAttendanceOffDays(
    organizationId: string,
    from: string,
    to: string,
  ): Promise<{
    holidays: Set<string>;
    leaveByEmployee: Map<string, Map<string, LeaveDayPart>>;
    leaveMetaByEmployee: Map<string, Map<string, AttendanceLeaveDayMeta>>;
  }> {
    const holidays = await this.holidaySet(organizationId, from, to);
    const leaveByEmployee = new Map<string, Map<string, LeaveDayPart>>();
    const leaveMetaByEmployee = new Map<
      string,
      Map<string, AttendanceLeaveDayMeta>
    >();
    const leaves = await this.prisma.leaveRequest.findMany({
      where: {
        organizationId,
        status: { in: ['approved', 'pending', 'pending_manager'] },
        fromDate: { lte: to },
        toDate: { gte: from },
      },
      select: {
        employeeId: true,
        fromDate: true,
        toDate: true,
        selectedDates: true,
        dayPart: true,
        days: true,
        withoutPayDays: true,
        status: true,
        leaveType: {
          select: { name: true, code: true, isPaid: true },
        },
      },
    });
    const employeeIds = [...new Set(leaves.map((l) => l.employeeId))];
    const isRest =
      employeeIds.length > 0
        ? await loadRestDayCheck(
            this.prisma,
            organizationId,
            from,
            to,
            employeeIds,
          )
        : null;
    const dutyByEmployee = await this.rosterDutyDatesByEmployee(
      organizationId,
      employeeIds,
      from,
      to,
    );
    for (const leave of leaves) {
      const part = this.normalizeDayPart(leave.dayPart);
      const requestStatus =
        leave.status === 'approved'
          ? ('approved' as const)
          : ('pending' as const);
      const typeUnpaid = !leave.leaveType.isPaid;
      const restForEmp: (date: string) => boolean = isRest
        ? (date) => isRest(leave.employeeId, date)
        : () => false;
      const lwpDates =
        !typeUnpaid && (leave.withoutPayDays ?? 0) > 0
          ? lwpDateSet(
              this.limitToSelected(
                listLeaveWorkingDates(
                  leave.fromDate,
                  leave.toDate,
                  restForEmp,
                  holidays,
                  dutyByEmployee.get(leave.employeeId) ?? new Set<string>(),
                ),
                leave.selectedDates,
              ),
              leave.withoutPayDays ?? 0,
              part,
            )
          : new Set<string>();
      const byDate = leaveByEmployee.get(leave.employeeId) ?? new Map();
      const metaByDate = leaveMetaByEmployee.get(leave.employeeId) ?? new Map();
      for (const date of this.coveredDates(leave)) {
        if (date < from || date > to) continue;
        const meta: AttendanceLeaveDayMeta = {
          dayPart: part,
          leaveTypeName: leave.leaveType.name,
          leaveTypeCode: leave.leaveType.code,
          isUnpaid: typeUnpaid || lwpDates.has(date),
          requestStatus,
        };
        metaByDate.set(
          date,
          this.mergeLeaveDayMeta(metaByDate.get(date), meta),
        );
        // Approved-only map for status / payroll (pending never marks day as leave).
        if (requestStatus === 'approved') {
          byDate.set(date, this.mergeLeaveDayPart(byDate.get(date), part));
        }
      }
      leaveMetaByEmployee.set(leave.employeeId, metaByDate);
      if (byDate.size) leaveByEmployee.set(leave.employeeId, byDate);
    }
    return { holidays, leaveByEmployee, leaveMetaByEmployee };
  }

  async updateBalanceEntitlement(
    organizationId: string,
    balanceId: string,
    entitledDays: number,
    actorUserId?: string,
  ): Promise<LeaveBalance> {
    const current = await this.prisma.leaveBalance.findFirst({
      where: { id: balanceId, organizationId },
      include: {
        employee: { select: { name: true } },
        leaveType: { select: { name: true, code: true } },
      },
    });
    if (!current) throw new NotFoundException('Leave balance not found');
    const next = quantizeLeaveDays(entitledDays);
    const floor = quantizeLeaveDays(current.usedDays + current.pendingDays);
    if (next < floor) {
      throw new BadRequestException(
        `Entitled days cannot be below used + pending (${floor})`,
      );
    }
    const row = await this.prisma.leaveBalance.update({
      where: { id: balanceId },
      data: {
        entitledDays: next,
        entitlementOverride: true,
      },
      include: {
        employee: { select: { name: true } },
        leaveType: { select: { name: true, code: true } },
      },
    });
    await this.recordActivity({
      organizationId,
      entityType: 'leave_type',
      entityId: row.leaveTypeId,
      action: 'balance_override',
      label: `Entitlement override — ${row.employee.name} / ${row.leaveType.name}`,
      description: `${current.entitledDays} → ${next} (${row.year})`,
      actorUserId,
    });
    return {
      id: row.id,
      employeeId: row.employeeId,
      employeeName: row.employee.name,
      leaveTypeId: row.leaveTypeId,
      leaveTypeName: row.leaveType.name,
      leaveTypeCode: row.leaveType.code,
      year: row.year,
      entitledDays: row.entitledDays,
      usedDays: row.usedDays,
      pendingDays: row.pendingDays,
      remainingDays: row.entitledDays - row.usedDays - row.pendingDays,
      entitlementOverride: row.entitlementOverride,
    };
  }

  /**
   * Public kiosk: resolve employee by device PIN (+ optional employeeCode) and create leave.
   */
  async createPublicRequest(
    organizationSlug: string,
    payload: {
      devicePin: string;
      employeeCode?: string | null;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      dayPart?: LeaveDayPart;
      reason: string;
    },
  ): Promise<LeaveRequest> {
    const org = await this.prisma.organization.findFirst({
      where: { slug: organizationSlug.trim().toLowerCase(), status: 'active' },
      select: { id: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const pin = payload.devicePin.trim();
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId: org.id, devicePin: pin, isActive: true },
    });
    if (!employee) {
      throw new BadRequestException('No active employee found for this PIN');
    }
    if (employee.employeeCode?.trim()) {
      const code = payload.employeeCode?.trim() || '';
      if (
        !code ||
        code.toLowerCase() !== employee.employeeCode.trim().toLowerCase()
      ) {
        throw new BadRequestException('Employee code does not match this PIN');
      }
    }

    return this.createRequest(org.id, `kiosk:${employee.id}`, employee.id, {
      leaveTypeId: payload.leaveTypeId,
      fromDate: payload.fromDate,
      toDate: payload.toDate,
      dayPart: payload.dayPart,
      reason: payload.reason,
    });
  }

  async listPublicTypes(organizationSlug: string): Promise<LeaveType[]> {
    const org = await this.prisma.organization.findFirst({
      where: { slug: organizationSlug.trim().toLowerCase(), status: 'active' },
      select: { id: true },
    });
    if (!org) throw new NotFoundException('Organization not found');
    return this.listTypes(org.id, { audience: 'employee' });
  }
}
