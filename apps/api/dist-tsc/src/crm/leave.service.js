"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaveService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const leave_allocations_util_1 = require("./leave-allocations.util");
const leave_util_1 = require("./leave.util");
const notifications_service_1 = require("./notifications.service");
const roster_schedule_1 = require("./roster-schedule");
const OPEN_LEAVE_STATUSES = ['pending_manager', 'pending', 'approved'];
const DEFAULT_LEAVE_TYPES = [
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
let LeaveService = class LeaveService {
    constructor(prisma, notifications, permissions) {
        this.prisma = prisma;
        this.notifications = notifications;
        this.permissions = permissions;
        this.requestInclude = {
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
                orderBy: { sortOrder: 'asc' },
                include: {
                    leaveType: { select: { name: true, code: true, isPaid: true } },
                },
            },
        };
    }
    async actorCanManageLeave(userId) {
        const perms = await this.permissions.resolveForUserId(userId);
        return perms.includes('leave.manage');
    }
    /**
     * Usable line manager for leave routing: assigned, active CRM user,
     * not the same as the actor (self-manage → HR direct).
     */
    async resolveLeaveManagerUserId(organizationId, managerUserId, actorUserId) {
        const id = managerUserId?.trim() || null;
        if (!id)
            return null;
        if (actorUserId?.trim() && id === actorUserId.trim())
            return null;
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
    async resolveLeaveEmployeeScope(organizationId, actorUserId) {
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
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    mapType(row) {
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
    normalizeDayPart(value) {
        if (value === 'am' || value === 'pm')
            return value;
        return 'full';
    }
    mapRequest(row, reviewer, lwpType, managerProfile) {
        const status = row.status;
        const frozen = (0, leave_util_1.daysByYearFromJson)(row.daysByYear);
        const reasonKind = row.reasonKind === 'unplanned' ? 'unplanned' : 'planned';
        const allocations = row.allocations && row.allocations.length > 0
            ? [...row.allocations]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((a) => ({
                leaveTypeId: a.leaveTypeId,
                leaveTypeName: a.leaveType.name,
                leaveTypeCode: a.leaveType.code,
                isPaid: !(0, leave_allocations_util_1.isUnpaidLeaveType)(a.leaveType),
                days: a.days,
                sortOrder: a.sortOrder,
            }))
            : (0, leave_allocations_util_1.synthesizeAllocationsFromLegacy)({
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
            selectedDates: (0, leave_util_1.normalizeSelectedDates)(row.selectedDates),
            dayPart: this.normalizeDayPart(row.dayPart),
            days: row.days,
            daysByYear: frozen ? (0, leave_util_1.daysByYearToJson)(frozen) : null,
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
            reportingRole: row.reportingRole === 'senior' ||
                row.reportingRole === 'manager' ||
                row.reportingRole === 'head'
                ? row.reportingRole
                : null,
            recommendedDays: row.recommendedDays ?? null,
            // Never invent a reviewer name from the assigned manager profile — that
            // made print look "signed" before the LM actually reviewed. Only backfill
            // ID / designation when a real manager review already stored a name/role/days.
            managerReviewerName: row.managerReviewerName?.trim() || null,
            managerReviewerCode: row.managerReviewerCode?.trim() ||
                managerProfile?.employeeCode?.trim() ||
                null,
            managerReviewerDesignation: row.managerReviewerDesignation?.trim() ||
                managerProfile?.designation?.trim() ||
                null,
            withoutPayDays: row.withoutPayDays ?? null,
            paidDays: (0, leave_util_1.paidLeaveDays)(row.days, row.withoutPayDays),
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
    async resolveReviewerSignatures(organizationId, reviewerUserIds) {
        const ids = [
            ...new Set(reviewerUserIds
                .map((id) => id?.trim())
                .filter((id) => Boolean(id))),
        ];
        const map = new Map();
        if (!ids.length)
            return map;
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
        const empByUser = new Map(employees
            .filter((e) => e.userId)
            .map((e) => [
            e.userId,
            {
                employeeCode: e.employeeCode ?? null,
                designation: e.designation ?? null,
                name: e.name ?? null,
            },
        ]));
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
    async resolveManagerSignatureSnapshot(organizationId, reviewerUserId) {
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
    async mapRequests(organizationId, rows) {
        // Always resolve the assigned line-manager profile so ID/designation can
        // backfill for older manager approvals that only stored the name.
        const managerProfileIds = rows.map((row) => {
            const managerActed = Boolean(row.managerReviewerName) ||
                Boolean(row.reportingRole) ||
                row.recommendedDays != null;
            if (!managerActed)
                return row.employee.managerUserId ?? null;
            // After LM recommend, reviewedByUserId is still the manager until HR acts.
            if ((row.status === 'pending' || row.status === 'pending_manager') &&
                row.reviewedByUserId) {
                return row.reviewedByUserId;
            }
            return row.employee.managerUserId ?? row.reviewedByUserId ?? null;
        });
        const [reviewers, managerProfiles, lwpType] = await Promise.all([
            this.resolveReviewerSignatures(organizationId, rows.map((r) => r.reviewedByUserId)),
            this.resolveReviewerSignatures(organizationId, managerProfileIds),
            this.prisma.leaveType.findFirst({
                where: { organizationId, code: 'lwp' },
                select: { id: true, code: true, name: true, isPaid: true },
            }),
        ]);
        return rows.map((row, index) => {
            const managerUserId = managerProfileIds[index];
            const managerActed = Boolean(row.managerReviewerName) ||
                Boolean(row.reportingRole) ||
                row.recommendedDays != null;
            return this.mapRequest(row, row.reviewedByUserId
                ? reviewers.get(row.reviewedByUserId) ?? null
                : null, lwpType, 
            // Only attach for display backfill when manager already acted.
            managerActed && managerUserId
                ? managerProfiles.get(managerUserId) ?? null
                : null);
        });
    }
    async notifyEmployeeLeaveUpdate(input) {
        if (!input.userId)
            return;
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
    async resolveRequestDaysByYear(organizationId, request) {
        const frozen = (0, leave_util_1.daysByYearFromJson)(request.daysByYear);
        if (frozen)
            return frozen;
        const raw = await this.workingDaysByYear(organizationId, request.employeeId, request.fromDate, request.toDate);
        return (0, leave_util_1.applyLeaveDayPart)(raw, this.normalizeDayPart(request.dayPart));
    }
    async ensureDefaultTypes(organizationId) {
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
    async ensureLwpType(organizationId) {
        const existing = await this.prisma.leaveType.findFirst({
            where: { organizationId, code: 'lwp' },
            select: { id: true, code: true, name: true, isPaid: true },
        });
        if (existing)
            return existing;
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
        }
        catch {
            const again = await this.prisma.leaveType.findFirst({
                where: { organizationId, code: 'lwp' },
                select: { id: true, code: true, name: true, isPaid: true },
            });
            if (!again)
                throw new common_1.ConflictException('Could not create LWP leave type');
            return again;
        }
    }
    /**
     * @param audience `employee` hides types with employeeVisible=false (e.g. LWP).
     */
    async listTypes(organizationId, options) {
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
    async createType(organizationId, payload, actorUserId) {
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
        }
        catch {
            throw new common_1.ConflictException('A leave type with this code already exists');
        }
    }
    async updateType(organizationId, typeId, payload, actorUserId) {
        const existing = await this.prisma.leaveType.findFirst({
            where: { id: typeId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Leave type not found');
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
            description: [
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
        if (payload.daysPerYear !== undefined &&
            payload.daysPerYear !== existing.daysPerYear) {
            const year = Number((0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE).slice(0, 4));
            await this.syncProratedBalances(organizationId, year, undefined, typeId);
        }
        return this.mapType(row);
    }
    async deleteType(organizationId, typeId, actorUserId) {
        const existing = await this.prisma.leaveType.findFirst({
            where: { id: typeId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Leave type not found');
        const requestCount = await this.prisma.leaveRequest.count({
            where: { organizationId, leaveTypeId: typeId },
        });
        if (requestCount > 0) {
            throw new common_1.BadRequestException(`Cannot delete “${existing.name}” — ${requestCount} leave request(s) use it. Deactivate instead.`);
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
    async actorName(userId) {
        if (!userId)
            return null;
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { name: true, email: true },
        });
        return user?.name?.trim() || user?.email || null;
    }
    async recordActivity(input) {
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
        }
        catch {
            // Audit must not break the primary leave mutation.
        }
    }
    /** The employee's rest days (HR roster → own pick → office weekend). */
    async employeeRestDays(organizationId, employeeId, fromDate, toDate) {
        const isRest = await (0, roster_schedule_1.loadRestDayCheck)(this.prisma, organizationId, fromDate, toDate, [employeeId]);
        return (date) => isRest(employeeId, date);
    }
    async workingDaysByYear(organizationId, employeeId, fromDate, toDate) {
        const [restDays, holidays] = await Promise.all([
            this.employeeRestDays(organizationId, employeeId, fromDate, toDate),
            this.holidaySet(organizationId, fromDate, toDate),
        ]);
        return (0, leave_util_1.countLeaveWorkingDaysByYear)(fromDate, toDate, restDays, holidays);
    }
    /** Dates this request actually covers. Empty selectedDates means the full from–to span. */
    coveredDates(row) {
        const picked = (0, leave_util_1.normalizeSelectedDates)(row.selectedDates);
        if (picked.length > 0)
            return picked;
        return [...(0, attendance_daily_util_1.eachDateInclusive)(row.fromDate, row.toDate)];
    }
    async workingDaysForRequest(organizationId, employeeId, fromDate, toDate, selectedDates) {
        if (selectedDates.length === 0) {
            return this.workingDaysByYear(organizationId, employeeId, fromDate, toDate);
        }
        const [restDays, holidays] = await Promise.all([
            this.employeeRestDays(organizationId, employeeId, selectedDates[0], selectedDates[selectedDates.length - 1]),
            this.holidaySet(organizationId, selectedDates[0], selectedDates[selectedDates.length - 1]),
        ]);
        return (0, leave_util_1.countSelectedWorkingDaysByYear)(selectedDates, restDays, holidays);
    }
    limitToSelected(dates, selectedDates) {
        const picked = (0, leave_util_1.normalizeSelectedDates)(selectedDates);
        if (picked.length === 0)
            return dates;
        const chosen = new Set(picked);
        return dates.filter((date) => chosen.has(date));
    }
    async assertEnoughBalance(organizationId, employeeId, leaveTypeId, byYear, client = this.prisma, options = {}) {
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
            const remaining = (balance?.entitledDays ?? 0) - (balance?.usedDays ?? 0) - pending;
            if (need > remaining) {
                throw new common_1.BadRequestException(`Not enough ${year} balance (${remaining} available, need ${need}${includePending && pending > 0 ? `; ${pending} pending` : ''})`);
            }
        }
    }
    parseWithoutPayOrThrow(raw, daysTotal) {
        const normalized = (0, leave_util_1.normalizeWithoutPayDays)(raw ?? 0);
        if (normalized == null) {
            throw new common_1.BadRequestException('Without-pay days must be a non-negative multiple of 0.5');
        }
        if (normalized > daysTotal) {
            throw new common_1.BadRequestException(`Without-pay days (${normalized}) cannot exceed leave days (${daysTotal})`);
        }
        return normalized;
    }
    /** Atomically reserve pending days (create). Fails if not enough available. */
    async reservePendingDays(client, organizationId, employeeId, leaveTypeId, byYear) {
        for (const [year, days] of byYear) {
            const amount = (0, leave_util_1.quantizeLeaveDays)(days);
            if (amount <= 0)
                continue;
            const updated = await client.$executeRaw `
        UPDATE "LeaveBalances"
        SET "pendingDays" = "pendingDays" + ${amount}
        WHERE "organizationId" = ${organizationId}
          AND "employeeId" = ${employeeId}
          AND "leaveTypeId" = ${leaveTypeId}
          AND "year" = ${year}
          AND ("entitledDays" - "usedDays" - "pendingDays") >= ${amount}
      `;
            if (Number(updated) !== 1) {
                throw new common_1.BadRequestException(`Not enough ${year} balance to reserve ${amount} day(s)`);
            }
        }
    }
    /** Release pending reservation (cancel/reject) or convert on approve. */
    async adjustPendingDays(client, organizationId, employeeId, leaveTypeId, byYear, deltaSign) {
        for (const [year, days] of byYear) {
            const amount = (0, leave_util_1.quantizeLeaveDays)(days) * deltaSign;
            if (amount === 0)
                continue;
            if (amount > 0) {
                await client.$executeRaw `
          UPDATE "LeaveBalances"
          SET "pendingDays" = "pendingDays" + ${amount}
          WHERE "organizationId" = ${organizationId}
            AND "employeeId" = ${employeeId}
            AND "leaveTypeId" = ${leaveTypeId}
            AND "year" = ${year}
        `;
            }
            else {
                const release = Math.abs(amount);
                await client.$executeRaw `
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
    async applyUsedDelta(client, organizationId, employeeId, leaveTypeId, byYear, sign) {
        for (const [year, days] of byYear) {
            const amount = (0, leave_util_1.quantizeLeaveDays)(days);
            if (amount <= 0)
                continue;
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
            }
            else {
                const balance = await client.leaveBalance.findUnique({ where: key });
                if (!balance)
                    continue;
                await client.leaveBalance.update({
                    where: key,
                    data: {
                        usedDays: Math.max(0, (0, leave_util_1.quantizeLeaveDays)(balance.usedDays - amount)),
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
    async claimRequestStatus(client, organizationId, requestId, fromStatus, data, conflictMessage) {
        const claimed = await client.leaveRequest.updateMany({
            where: { id: requestId, organizationId, status: fromStatus },
            data,
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException(conflictMessage);
        }
    }
    async loadRequestMapped(client, organizationId, requestId) {
        const row = await client.leaveRequest.findFirst({
            where: { id: requestId, organizationId },
            include: this.requestInclude,
        });
        if (!row)
            throw new common_1.NotFoundException('Leave request not found');
        const [mapped] = await this.mapRequests(organizationId, [row]);
        return mapped;
    }
    async holidaySet(organizationId, from, to) {
        const rows = await this.prisma.orgHoliday.findMany({
            where: { organizationId, date: { gte: from, lte: to } },
            select: { date: true },
        });
        return new Set(rows.map((r) => r.date));
    }
    async ensureBalancesForEmployee(organizationId, employeeId, year) {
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
            if (existing)
                continue;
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
                    const remaining = Math.max(0, prev.entitledDays - prev.usedDays - prev.pendingDays);
                    carry = Math.min(remaining, maxCarry);
                }
            }
            const granted = (0, leave_util_1.proratedYearEntitlement)(type.daysPerYear, employee?.joiningDate, year);
            await this.prisma.leaveBalance.create({
                data: {
                    organizationId,
                    employeeId,
                    leaveTypeId: type.id,
                    year,
                    entitledDays: (0, leave_util_1.quantizeLeaveDays)(granted + carry),
                    usedDays: 0,
                    pendingDays: 0,
                },
            });
        }
        await this.syncProratedBalances(organizationId, year, employeeId);
    }
    /** Non-override balances follow joining-month pro-rata, not the full year up front. */
    async syncProratedBalances(organizationId, year, employeeId, leaveTypeId) {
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
            const granted = (0, leave_util_1.proratedYearEntitlement)(annual, row.employee.joiningDate, year);
            const reserved = row.usedDays + row.pendingDays;
            const carryKept = annual > 0 && row.entitledDays > annual
                ? row.entitledDays - annual
                : 0;
            const next = row.entitledDays === annual && granted < annual
                ? Math.max(granted, reserved)
                : Math.max(granted + carryKept, row.entitledDays, reserved);
            if (next === row.entitledDays)
                continue;
            await this.prisma.leaveBalance.update({
                where: { id: row.id },
                data: { entitledDays: next },
            });
        }
    }
    async listBalances(organizationId, options = {}) {
        const year = options.year ??
            Number((0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE).slice(0, 4));
        const scope = await this.resolveLeaveEmployeeScope(organizationId, options.actorUserId);
        const emptyPage = () => {
            if (options.page != null || options.pageSize != null || options.q) {
                return {
                    items: [],
                    total: 0,
                    page: Math.max(1, options.page ?? 1),
                    pageSize: Math.min(200, Math.max(1, options.pageSize ?? 50)),
                };
            }
            return [];
        };
        if (!scope.unrestricted && scope.employeeIds.length === 0) {
            return emptyPage();
        }
        if (options.employeeId &&
            !scope.unrestricted &&
            !scope.employeeIds.includes(options.employeeId)) {
            return emptyPage();
        }
        const employeeFilter = options.employeeId
            ? { employeeId: options.employeeId }
            : !scope.unrestricted
                ? { employeeId: { in: scope.employeeIds } }
                : {};
        if (options.employeeId) {
            await this.ensureBalancesForEmployee(organizationId, options.employeeId, year);
        }
        else {
            await this.syncProratedBalances(organizationId, year);
        }
        // Do not eagerly seed balances for every active employee on list/KPI loads.
        // Rows are created on leave request, type setup, or single-employee ensure above.
        const q = options.q?.trim();
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 50));
        const paginate = options.page != null || options.pageSize != null || Boolean(q);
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
                                name: { contains: q, mode: 'insensitive' },
                            },
                        },
                        {
                            leaveType: {
                                name: { contains: q, mode: 'insensitive' },
                            },
                        },
                        {
                            leaveType: {
                                code: { contains: q, mode: 'insensitive' },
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
        if (!paginate)
            return items;
        return { items, total, page, pageSize };
    }
    /**
     * Org/manager-scoped remaining leave days for KPI cards.
     * Uses SQL aggregate — never loads all balance rows into memory.
     */
    async balancesSummary(organizationId, options = {}) {
        const year = options.year ??
            Number((0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE).slice(0, 4));
        const scope = await this.resolveLeaveEmployeeScope(organizationId, options.actorUserId);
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
        const remainingTotal = (agg._sum.entitledDays ?? 0) -
            (agg._sum.usedDays ?? 0) -
            (agg._sum.pendingDays ?? 0);
        return {
            year,
            remainingTotal,
            balanceRows,
        };
    }
    async listMyBalances(organizationId, userId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee)
            return [];
        const result = await this.listBalances(organizationId, {
            employeeId: employee.id,
            actorUserId: userId,
        });
        return Array.isArray(result) ? result : result.items;
    }
    async getApplicationContext(organizationId, userId) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const officeWeekend = await (0, roster_schedule_1.loadOfficeWeekend)(this.prisma, organizationId);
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
        const activeManagerId = await this.resolveLeaveManagerUserId(organizationId, employee.managerUserId, userId);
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
        const restWeekdays = preference?.offDays?.length ? [...preference.offDays].sort() : officeWeekend;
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
    async previewLeaveDays(organizationId, actorUserId, payload) {
        const selectedDates = (0, leave_util_1.normalizeSelectedDates)(payload.selectedDates);
        if (selectedDates.length === 0) {
            throw new common_1.BadRequestException('Pick at least one date');
        }
        if (selectedDates.length > 40) {
            throw new common_1.BadRequestException('Too many dates (max 40)');
        }
        let employeeId = payload.employeeId?.trim() || '';
        if (!employeeId) {
            const me = await this.prisma.attendanceEmployee.findFirst({
                where: { organizationId, userId: actorUserId, isActive: true },
                select: { id: true },
            });
            if (!me) {
                throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
            }
            employeeId = me.id;
        }
        else {
            const scope = await this.resolveLeaveEmployeeScope(organizationId, actorUserId);
            if (!scope.unrestricted &&
                !scope.employeeIds.includes(employeeId)) {
                throw new common_1.BadRequestException('Employee is outside your leave scope');
            }
            const emp = await this.prisma.attendanceEmployee.findFirst({
                where: { id: employeeId, organizationId },
                select: { id: true },
            });
            if (!emp)
                throw new common_1.NotFoundException('Employee not found');
        }
        const fromDate = selectedDates[0];
        const toDate = selectedDates[selectedDates.length - 1];
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const [restDays, holidays, preference, officeWeekend] = await Promise.all([
            this.employeeRestDays(organizationId, employeeId, fromDate, toDate),
            this.holidaySet(organizationId, fromDate, toDate),
            this.prisma.employeeRosterPreference.findFirst({
                where: {
                    organizationId,
                    employeeId,
                    effectiveFrom: { lte: today },
                },
                orderBy: { effectiveFrom: 'desc' },
                select: { offDays: true },
            }),
            (0, roster_schedule_1.loadOfficeWeekend)(this.prisma, organizationId),
        ]);
        const skippedRestDates = [];
        const skippedHolidayDates = [];
        const workingDates = [];
        for (const date of selectedDates) {
            if (holidays.has(date)) {
                skippedHolidayDates.push(date);
                continue;
            }
            if (restDays(date)) {
                skippedRestDates.push(date);
                continue;
            }
            workingDates.push(date);
        }
        const dayPart = payload.dayPart ?? 'full';
        if (dayPart !== 'full' && workingDates.length > 1) {
            throw new common_1.BadRequestException('Half-day leave can only cover one working day');
        }
        const days = dayPart !== 'full'
            ? workingDates.length > 0
                ? 0.5
                : 0
            : workingDates.length;
        const restWeekdays = preference?.offDays?.length
            ? [...preference.offDays].sort()
            : officeWeekend;
        return {
            days: (0, leave_util_1.quantizeLeaveDays)(days),
            workingDates,
            skippedRestDates,
            skippedHolidayDates,
            restWeekdays,
        };
    }
    async createMyRequest(organizationId, userId, payload) {
        if (!userId?.trim()) {
            throw new common_1.BadRequestException('Authenticated user required');
        }
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        return this.createRequest(organizationId, userId, employee.id, payload);
    }
    async createRequest(organizationId, actorUserId, employeeId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId, isActive: true },
        });
        if (!employee)
            throw new common_1.NotFoundException('Employee not found');
        const leaveType = await this.prisma.leaveType.findFirst({
            where: { id: payload.leaveTypeId, organizationId, isActive: true },
        });
        if (!leaveType)
            throw new common_1.NotFoundException('Leave type not found');
        // Staff applying for themselves cannot pick HR-only types (e.g. hidden LWP).
        const isSelfApply = employee.userId === actorUserId;
        if (isSelfApply &&
            leaveType.employeeVisible === false &&
            !(await this.actorCanManageLeave(actorUserId))) {
            throw new common_1.BadRequestException('This leave type can only be assigned by HR / manager on review');
        }
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const selectedDates = (0, leave_util_1.normalizeSelectedDates)(payload.selectedDates);
        if (selectedDates.length > 40) {
            throw new common_1.BadRequestException('Pick at most 40 dates on one application');
        }
        const fromDate = selectedDates[0] ?? payload.fromDate;
        const toDate = selectedDates[selectedDates.length - 1] ?? payload.toDate;
        if (fromDate > toDate) {
            throw new common_1.BadRequestException('fromDate must be on or before toDate');
        }
        // Allow past dates (backfill) but block far-future spam beyond 1 year
        const maxDate = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
        if (fromDate > maxDate) {
            throw new common_1.BadRequestException('Leave start date is too far in the future');
        }
        const dayPart = payload.dayPart ?? 'full';
        if (dayPart !== 'full' && (selectedDates.length > 1 || fromDate !== toDate)) {
            throw new common_1.BadRequestException('Half-day leave must be a single date');
        }
        let byYear = await this.workingDaysForRequest(organizationId, employee.id, fromDate, toDate, selectedDates);
        byYear = (0, leave_util_1.applyLeaveDayPart)(byYear, dayPart);
        const days = (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear));
        if (days <= 0) {
            throw new common_1.BadRequestException('Selected dates have no working days for this employee (off day / weekend / holiday only)');
        }
        const attachmentNames = payload.attachmentNames ?? [];
        const attachmentUrls = payload.attachmentUrls ?? [];
        if (attachmentNames.length !== attachmentUrls.length) {
            throw new common_1.BadRequestException('attachmentNames and attachmentUrls must match');
        }
        for (const year of byYear.keys()) {
            await this.ensureBalancesForEmployee(organizationId, employeeId, year);
        }
        const managerUserId = await this.resolveLeaveManagerUserId(organizationId, employee.managerUserId, actorUserId);
        const needsManager = Boolean(managerUserId);
        const initialStatus = needsManager ? 'pending_manager' : 'pending';
        const reasonKind = payload.reasonKind === 'unplanned' ? 'unplanned' : 'planned';
        const contact = (value) => value?.trim() ? value.trim() : null;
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
                const shares = this.coveredDates(c).some((date) => incomingDates.includes(date));
                return (shares &&
                    (0, leave_util_1.leaveDayPartsConflict)(dayPart, this.normalizeDayPart(c.dayPart)));
            });
            if (overlap) {
                throw new common_1.ConflictException('Overlapping pending or approved leave already exists for these dates');
            }
            const typeUnpaid = (0, leave_allocations_util_1.isUnpaidLeaveType)(leaveType);
            const unpaid = typeUnpaid
                ? days
                : this.parseWithoutPayOrThrow(payload.withoutPayDays, days);
            const paidHold = (0, leave_util_1.paidDaysByYear)(byYear, unpaid);
            if ((0, leave_util_1.sumDaysByYear)(paidHold) > 0) {
                await this.reservePendingDays(tx, organizationId, employeeId, leaveType.id, paidHold);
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
                    daysByYear: (0, leave_util_1.daysByYearToJson)(byYear),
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
        const body = `${row.leaveType.name}: ${row.fromDate} → ${row.toDate} (${row.days}d${dayPart !== 'full' ? ` ${dayPart.toUpperCase()}` : ''})`;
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
        }
        else {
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
            description: `${body}${initialStatus === 'pending_manager' ? ' · awaiting manager' : ''}`,
            actorUserId,
        });
        const [mapped] = await this.mapRequests(organizationId, [row]);
        return mapped;
    }
    async updateMyRequest(organizationId, userId, requestId, payload) {
        if (!userId?.trim()) {
            throw new common_1.BadRequestException('Authenticated user required');
        }
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        return this.updatePendingRequest(organizationId, userId, requestId, payload, employee.id);
    }
    async updatePendingRequest(organizationId, actorUserId, requestId, payload, employeeId) {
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
        if (!current)
            throw new common_1.NotFoundException('Leave request not found');
        if (current.status !== 'pending' && current.status !== 'pending_manager') {
            throw new common_1.BadRequestException('Only pending leave can be edited');
        }
        const leaveType = await this.prisma.leaveType.findFirst({
            where: { id: payload.leaveTypeId, organizationId, isActive: true },
        });
        if (!leaveType)
            throw new common_1.NotFoundException('Leave type not found');
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const selectedDates = (0, leave_util_1.normalizeSelectedDates)(payload.selectedDates);
        if (selectedDates.length > 40) {
            throw new common_1.BadRequestException('Pick at most 40 dates on one application');
        }
        const fromDate = selectedDates[0] ?? payload.fromDate;
        const toDate = selectedDates[selectedDates.length - 1] ?? payload.toDate;
        if (fromDate > toDate) {
            throw new common_1.BadRequestException('fromDate must be on or before toDate');
        }
        const maxDate = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
        if (fromDate > maxDate) {
            throw new common_1.BadRequestException('Leave start date is too far in the future');
        }
        const dayPart = payload.dayPart ?? 'full';
        if (dayPart !== 'full' && (selectedDates.length > 1 || fromDate !== toDate)) {
            throw new common_1.BadRequestException('Half-day leave must be a single date');
        }
        let byYear = await this.workingDaysForRequest(organizationId, current.employeeId, fromDate, toDate, selectedDates);
        byYear = (0, leave_util_1.applyLeaveDayPart)(byYear, dayPart);
        const days = (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear));
        if (days <= 0) {
            throw new common_1.BadRequestException('Selected dates have no working days for this employee (off day / weekend / holiday only)');
        }
        const attachmentNames = payload.attachmentNames ?? current.attachmentNames;
        const attachmentUrls = payload.attachmentUrls ?? current.attachmentUrls;
        if (attachmentNames.length !== attachmentUrls.length) {
            throw new common_1.BadRequestException('attachmentNames and attachmentUrls must match');
        }
        for (const year of byYear.keys()) {
            await this.ensureBalancesForEmployee(organizationId, current.employeeId, year);
        }
        const oldByYear = (0, leave_util_1.daysByYearFromJson)(current.daysByYear) ??
            (await this.resolveRequestDaysByYear(organizationId, current));
        const oldUnpaid = this.parseWithoutPayOrThrow(current.withoutPayDays, (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(oldByYear)));
        const oldPaidHold = (0, leave_util_1.paidDaysByYear)(oldByYear, oldUnpaid);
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
                const shares = this.coveredDates(c).some((date) => incomingDates.includes(date));
                return (shares &&
                    (0, leave_util_1.leaveDayPartsConflict)(dayPart, this.normalizeDayPart(c.dayPart)));
            });
            if (overlap) {
                throw new common_1.ConflictException('Overlapping pending or approved leave already exists for these dates');
            }
            await this.adjustPendingDays(tx, organizationId, current.employeeId, current.leaveTypeId, oldPaidHold, -1);
            const nextUnpaid = payload.withoutPayDays != null
                ? this.parseWithoutPayOrThrow(payload.withoutPayDays, days)
                : this.parseWithoutPayOrThrow(Math.min(oldUnpaid, days), days);
            const newPaidHold = (0, leave_util_1.paidDaysByYear)(byYear, nextUnpaid);
            await this.reservePendingDays(tx, organizationId, current.employeeId, leaveType.id, newPaidHold);
            await tx.leaveRequest.update({
                where: { id: current.id },
                data: {
                    leaveTypeId: leaveType.id,
                    fromDate,
                    toDate,
                    selectedDates,
                    dayPart,
                    days,
                    daysByYear: (0, leave_util_1.daysByYearToJson)(byYear),
                    reason: payload.reason.trim(),
                    reasonKind: payload.reasonKind === 'unplanned' ? 'unplanned' : 'planned',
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
            description: `${leaveType.name}: ${payload.fromDate} → ${payload.toDate} (${days}d${dayPart !== 'full' ? ` ${dayPart.toUpperCase()}` : ''})`,
            actorUserId,
        });
        return mapped;
    }
    async listRequests(organizationId, options = {}) {
        const q = options.q?.trim();
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 50));
        const paginate = options.page != null || options.pageSize != null || Boolean(q);
        const emptyResult = () => paginate ? { items: [], total: 0, page, pageSize } : [];
        if (!options.actorUserId && !options.asSelf) {
            return emptyResult();
        }
        const canManage = options.asSelf
            ? true
            : options.actorUserId
                ? await this.actorCanManageLeave(options.actorUserId)
                : false;
        // Managers review reports only (not their own leave) in the HR inbox.
        if (!canManage &&
            !options.asSelf &&
            options.employeeId &&
            options.actorUserId) {
            const report = await this.prisma.attendanceEmployee.findFirst({
                where: {
                    id: options.employeeId,
                    organizationId,
                    managerUserId: options.actorUserId,
                },
                select: { id: true },
            });
            if (!report)
                return emptyResult();
        }
        const statusFilter = options.status === 'awaiting'
            ? { status: { in: ['pending_manager', 'pending'] } }
            : options.status === 'history'
                ? { status: { in: ['rejected', 'cancelled'] } }
                : options.status && options.status !== 'all'
                    ? { status: options.status }
                    : {};
        // HR sees org-wide "pending" (after manager). pending_manager only for
        // their own reports — never the whole org queue before the line manager acts.
        const managerScope = !options.asSelf && options.actorUserId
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
                                name: { contains: q, mode: 'insensitive' },
                            },
                        },
                        {
                            employee: {
                                devicePin: { contains: q, mode: 'insensitive' },
                            },
                        },
                        {
                            leaveType: {
                                name: { contains: q, mode: 'insensitive' },
                            },
                        },
                    ],
                }
                : {}),
        };
        const include = this.requestInclude;
        const skip = paginate ? (page - 1) * pageSize : 0;
        const take = paginate ? pageSize : 500;
        const findPage = (pageWhere, pageSkip, pageTake) => this.prisma.leaveRequest.findMany({
            where: pageWhere,
            include,
            orderBy: { createdAt: 'desc' },
            skip: pageSkip,
            take: pageTake,
        });
        let total;
        let rows;
        if (options.status && options.status !== 'all') {
            [total, rows] = await Promise.all([
                this.prisma.leaveRequest.count({ where }),
                findPage(where, skip, take),
            ]);
        }
        else {
            // Pending first (needs action), then the rest — newest first within each.
            const pendingWhere = { ...where, status: 'pending' };
            const [allCount, pendingCount] = await Promise.all([
                this.prisma.leaveRequest.count({ where }),
                this.prisma.leaveRequest.count({ where: pendingWhere }),
            ]);
            total = allCount;
            const pendingRows = skip < pendingCount ? await findPage(pendingWhere, skip, take) : [];
            const remaining = take - pendingRows.length;
            const restRows = remaining > 0
                ? await findPage({ ...where, status: { not: 'pending' } }, Math.max(0, skip - pendingCount), remaining)
                : [];
            rows = [...pendingRows, ...restRows];
        }
        const items = await this.mapRequests(organizationId, rows);
        if (!paginate)
            return items;
        return { items, total, page, pageSize };
    }
    async listMyRequests(organizationId, userId, options = {}) {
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
    async pendingCount(organizationId, actorUserId) {
        if (!actorUserId)
            return 0;
        const canManage = await this.actorCanManageLeave(actorUserId);
        const managerPending = this.prisma.leaveRequest.count({
            where: {
                organizationId,
                status: 'pending_manager',
                employee: { managerUserId: actorUserId },
            },
        });
        if (!canManage)
            return managerPending;
        const [asManager, asHr] = await Promise.all([
            managerPending,
            this.prisma.leaveRequest.count({
                where: { organizationId, status: 'pending' },
            }),
        ]);
        return asManager + asHr;
    }
    /** Compact inbox for dashboard — same ACL as pendingCount / listRequests. */
    async getInboxQueue(organizationId, actorUserId) {
        const canManage = await this.actorCanManageLeave(actorUserId);
        const managerWhere = {
            organizationId,
            status: 'pending_manager',
            employee: { managerUserId: actorUserId },
        };
        const hrWhere = {
            organizationId,
            status: 'pending',
        };
        const listWhere = canManage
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
                    status: mapped.status === 'pending_manager' ? 'pending_manager' : 'pending',
                    createdAt: mapped.createdAt,
                    lastLeaveTakenDate: mapped.lastLeaveTakenDate ?? null,
                };
            }),
        };
    }
    async reviewRequest(organizationId, requestId, reviewerUserId, decision, payload = {}) {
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
        if (!current)
            throw new common_1.NotFoundException('Leave request not found');
        const canManageLeave = await this.actorCanManageLeave(reviewerUserId);
        const isLineManager = Boolean(current.employee.managerUserId) &&
            current.employee.managerUserId === reviewerUserId;
        if (current.employee.userId && current.employee.userId === reviewerUserId) {
            throw new common_1.BadRequestException('You cannot approve or reject your own leave request');
        }
        if (current.status === 'pending_manager') {
            const activeManagerId = await this.resolveLeaveManagerUserId(organizationId, current.employee.managerUserId);
            // Manager left / inactive — HR may finish the request.
            if (!activeManagerId) {
                if (!canManageLeave) {
                    throw new common_1.BadRequestException('Only HR can review this request (no active line manager)');
                }
                if (decision === 'rejected') {
                    return this.finalizeReject(organizationId, current, reviewerUserId, payload);
                }
                return this.finalizeApprove(organizationId, current, reviewerUserId, payload);
            }
            if (!isLineManager) {
                throw new common_1.BadRequestException('Waiting for the line manager — HR sees this after they recommend or reject');
            }
            if (decision === 'rejected') {
                return this.finalizeReject(organizationId, current, reviewerUserId, payload);
            }
            // Line manager always forwards to HR — even if they also have leave.manage.
            return this.advanceManagerToHr(organizationId, current, reviewerUserId, payload);
        }
        if (current.status === 'pending') {
            if (!canManageLeave) {
                throw new common_1.BadRequestException('Only HR can approve this leave request');
            }
            if (decision === 'rejected') {
                return this.finalizeReject(organizationId, current, reviewerUserId, payload);
            }
            return this.finalizeApprove(organizationId, current, reviewerUserId, payload);
        }
        throw new common_1.BadRequestException('Only pending requests can be reviewed');
    }
    async advanceManagerToHr(organizationId, current, reviewerUserId, payload) {
        const byYear = await this.resolveRequestDaysByYear(organizationId, current);
        const daysTotal = (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear));
        // Line managers recommend days only — HR decides LWP / type splits later.
        const recommendedDays = payload.recommendedDays != null
            ? (0, leave_util_1.quantizeLeaveDays)(Number(payload.recommendedDays))
            : null;
        if (recommendedDays != null &&
            (recommendedDays <= 0 || recommendedDays > daysTotal)) {
            throw new common_1.BadRequestException(`Recommended days must be between 0.5 and ${daysTotal}`);
        }
        const signature = await this.resolveManagerSignatureSnapshot(organizationId, reviewerUserId);
        if (!signature.managerReviewerName) {
            throw new common_1.BadRequestException('Your HR profile is missing a name — update profile before approving leave');
        }
        const mapped = await this.prisma.$transaction(async (tx) => {
            await this.claimRequestStatus(tx, organizationId, current.id, 'pending_manager', {
                status: 'pending',
                reviewNote: payload.reviewNote?.trim() || null,
                reviewedByUserId: reviewerUserId,
                reviewedAt: new Date(),
                reportingRole: payload.reportingRole ?? null,
                recommendedDays,
                ...signature,
            }, 'Leave request was already reviewed');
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
        const lwpNote = recommendedDays != null && recommendedDays < daysTotal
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
    async finalizeReject(organizationId, current, reviewerUserId, payload) {
        const fromStatus = current.status;
        const signature = fromStatus === 'pending_manager'
            ? await this.resolveManagerSignatureSnapshot(organizationId, reviewerUserId)
            : null;
        const mapped = await this.prisma.$transaction(async (tx) => {
            await this.claimRequestStatus(tx, organizationId, current.id, fromStatus, {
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
                        managerReviewerDesignation: signature?.managerReviewerDesignation ?? null,
                    }
                    : {}),
            }, 'Leave request was already reviewed');
            const byYear = await this.resolveRequestDaysByYear(organizationId, current);
            const unpaid = this.parseWithoutPayOrThrow(current.withoutPayDays, (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear)));
            await this.adjustPendingDays(tx, organizationId, current.employeeId, current.leaveTypeId, (0, leave_util_1.paidDaysByYear)(byYear, unpaid), -1);
            return this.loadRequestMapped(tx, organizationId, current.id);
        });
        const note = payload.reviewNote?.trim();
        await this.notifyEmployeeLeaveUpdate({
            organizationId,
            userId: current.employee.userId,
            title: 'Leave rejected',
            body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}${note ? ` — ${note}` : ''}`,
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
    async loadTypesById(organizationId) {
        await this.ensureDefaultTypes(organizationId);
        const rows = await this.prisma.leaveType.findMany({
            where: { organizationId, isActive: true },
            select: { id: true, code: true, name: true, isPaid: true },
        });
        return new Map(rows.map((r) => [r.id, r]));
    }
    resolveReviewAllocationsOrThrow(daysTotal, primaryLeaveTypeId, typesById, payload) {
        try {
            if (payload.allocations && payload.allocations.length > 0) {
                return (0, leave_allocations_util_1.resolveLeaveAllocations)({
                    totalDays: daysTotal,
                    primaryLeaveTypeId: payload.leaveTypeId?.trim() || primaryLeaveTypeId,
                    allocations: payload.allocations,
                    typesById,
                });
            }
            const nextTypeId = payload.leaveTypeId?.trim() || primaryLeaveTypeId;
            if (!typesById.has(nextTypeId)) {
                throw new Error('Leave type not found');
            }
            const unpaid = payload.withoutPayDays != null
                ? this.parseWithoutPayOrThrow(payload.withoutPayDays, daysTotal)
                : (0, leave_allocations_util_1.isUnpaidLeaveType)(typesById.get(nextTypeId))
                    ? daysTotal
                    : 0;
            const lwp = [...typesById.values()].find((t) => t.code === 'lwp');
            const synthesized = (0, leave_allocations_util_1.synthesizeAllocationsFromLegacy)({
                totalDays: daysTotal,
                leaveTypeId: nextTypeId,
                leaveTypeName: typesById.get(nextTypeId).name,
                leaveTypeCode: typesById.get(nextTypeId).code,
                leaveTypeIsPaid: typesById.get(nextTypeId).isPaid,
                withoutPayDays: unpaid,
                lwpType: lwp ?? null,
            });
            return (0, leave_allocations_util_1.resolveLeaveAllocations)({
                totalDays: daysTotal,
                primaryLeaveTypeId: nextTypeId,
                allocations: synthesized.map((a) => ({
                    leaveTypeId: a.leaveTypeId,
                    days: a.days,
                })),
                typesById,
            });
        }
        catch (error) {
            throw new common_1.BadRequestException(error instanceof Error ? error.message : 'Invalid leave allocations');
        }
    }
    async replaceRequestAllocations(tx, leaveRequestId, allocations) {
        await tx.leaveRequestAllocation.deleteMany({ where: { leaveRequestId } });
        if (!allocations.length)
            return;
        await tx.leaveRequestAllocation.createMany({
            data: allocations.map((a) => ({
                leaveRequestId,
                leaveTypeId: a.leaveTypeId,
                days: a.days,
                sortOrder: a.sortOrder,
            })),
        });
    }
    async finalizeApprove(organizationId, current, reviewerUserId, payload) {
        const byYear = await this.resolveRequestDaysByYear(organizationId, current);
        const daysTotal = (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear));
        if (daysTotal <= 0) {
            throw new common_1.BadRequestException('Leave range has no working days under current holiday/weekend policy');
        }
        const typesById = await this.loadTypesById(organizationId);
        const plan = this.resolveReviewAllocationsOrThrow(daysTotal, current.leaveTypeId, typesById, payload);
        const unpaid = plan.withoutPayDays;
        const oldUnpaid = this.parseWithoutPayOrThrow(current.withoutPayDays, daysTotal);
        const oldPaidHold = (0, leave_util_1.paidDaysByYear)((0, leave_util_1.daysByYearFromJson)(current.daysByYear) ?? byYear, oldUnpaid);
        const holidays = await this.holidaySet(organizationId, current.fromDate, current.toDate);
        const isRest = await (0, roster_schedule_1.loadRestDayCheck)(this.prisma, organizationId, current.fromDate, current.toDate, [current.employeeId]);
        const workingDates = this.limitToSelected((0, leave_util_1.listLeaveWorkingDates)(current.fromDate, current.toDate, (date) => isRest(current.employeeId, date), holidays), current.selectedDates);
        const dayPart = this.normalizeDayPart(current.dayPart);
        const { paidByTypeYear } = (0, leave_allocations_util_1.allocationDaysByTypeYear)({
            workingDates,
            dayPart,
            allocations: plan.allocations,
        });
        const paidTotal = plan.paidDays;
        for (const year of byYear.keys()) {
            await this.ensureBalancesForEmployee(organizationId, current.employeeId, year);
        }
        for (const leaveTypeId of paidByTypeYear.keys()) {
            for (const year of paidByTypeYear.get(leaveTypeId).keys()) {
                await this.ensureBalancesForEmployee(organizationId, current.employeeId, year);
            }
        }
        const fromStatus = current.status;
        const mapped = await this.prisma.$transaction(async (tx) => {
            await this.claimRequestStatus(tx, organizationId, current.id, fromStatus, {
                status: 'approved',
                leaveTypeId: plan.primaryLeaveTypeId,
                reviewNote: payload.reviewNote?.trim() || null,
                withoutPayDays: unpaid > 0 ? unpaid : 0,
                reviewedByUserId: reviewerUserId,
                reviewedAt: new Date(),
                days: daysTotal,
                daysByYear: (0, leave_util_1.daysByYearToJson)(byYear),
            }, 'Leave request was already reviewed');
            await this.replaceRequestAllocations(tx, current.id, plan.allocations);
            // Release exact pending hold (paid portion on original type), then charge.
            await this.adjustPendingDays(tx, organizationId, current.employeeId, current.leaveTypeId, oldPaidHold, -1);
            for (const [leaveTypeId, typeByYear] of paidByTypeYear) {
                await this.assertEnoughBalance(organizationId, current.employeeId, leaveTypeId, typeByYear, tx, { includePending: true });
                await this.applyUsedDelta(tx, organizationId, current.employeeId, leaveTypeId, typeByYear, 1);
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
            body: `${allocLabel}: ${current.fromDate} → ${current.toDate}${note ? ` — ${note}` : ''}`,
        });
        await this.recordActivity({
            organizationId,
            entityType: 'leave_request',
            entityId: current.id,
            leaveRequestId: current.id,
            action: 'approved',
            label: `Leave approved — ${current.employee.name}`,
            description: `${allocLabel} (${current.fromDate} → ${current.toDate}; ${paidTotal}d balance${unpaid > 0 ? `, ${unpaid}d LWP` : ''})`,
            actorUserId: reviewerUserId,
        });
        return mapped;
    }
    async cancelMyRequest(organizationId, userId, requestId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        const current = await this.prisma.leaveRequest.findFirst({
            where: { id: requestId, organizationId, employeeId: employee.id },
            include: {
                employee: { select: { name: true, devicePin: true } },
                leaveType: { select: { name: true, code: true } },
            },
        });
        if (!current)
            throw new common_1.NotFoundException('Leave request not found');
        if (current.status === 'pending' || current.status === 'pending_manager') {
            const byYear = (0, leave_util_1.daysByYearFromJson)(current.daysByYear) ??
                (await this.resolveRequestDaysByYear(organizationId, current));
            const unpaid = this.parseWithoutPayOrThrow(current.withoutPayDays, (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear)));
            const mapped = await this.prisma.$transaction(async (tx) => {
                await this.claimRequestStatus(tx, organizationId, current.id, current.status, { status: 'cancelled' }, 'Leave request was already cancelled or reviewed');
                await this.adjustPendingDays(tx, organizationId, current.employeeId, current.leaveTypeId, (0, leave_util_1.paidDaysByYear)(byYear, unpaid), -1);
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
            const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
            if (current.fromDate < today) {
                throw new common_1.BadRequestException('Approved leave that has already started can only be revoked by HR');
            }
            return this.revokeApprovedRequest(organizationId, requestId, userId, {
                reviewNote: 'Cancelled by employee',
            });
        }
        throw new common_1.BadRequestException('Only pending or future approved leave can be cancelled');
    }
    async revokeApprovedRequest(organizationId, requestId, actorUserId, payload = {}) {
        const current = await this.prisma.leaveRequest.findFirst({
            where: { id: requestId, organizationId },
            include: {
                employee: { select: { name: true, devicePin: true, userId: true } },
                leaveType: { select: { name: true, code: true } },
            },
        });
        if (!current)
            throw new common_1.NotFoundException('Leave request not found');
        if (current.status !== 'approved') {
            throw new common_1.BadRequestException('Only approved leave can be revoked');
        }
        // Prefer frozen breakdown from approve time; legacy rows fall back to recompute.
        let byYear = (0, leave_util_1.daysByYearFromJson)(current.daysByYear);
        if (!byYear) {
            byYear = await this.resolveRequestDaysByYear(organizationId, current);
        }
        // Only reverse what was charged to leave-type used (paid portion).
        const unpaid = (0, leave_util_1.quantizeLeaveDays)(Math.max(0, current.withoutPayDays ?? 0));
        const paidByYear = (0, leave_util_1.paidDaysByYear)(byYear, unpaid);
        for (const year of byYear.keys()) {
            await this.ensureBalancesForEmployee(organizationId, current.employeeId, year);
        }
        const mapped = await this.prisma.$transaction(async (tx) => {
            await this.claimRequestStatus(tx, organizationId, current.id, 'approved', {
                status: 'cancelled',
                reviewNote: payload.reviewNote?.trim() || current.reviewNote || 'Revoked',
                reviewedByUserId: actorUserId,
                reviewedAt: new Date(),
            }, 'Leave request was already revoked or is no longer approved');
            if ((0, leave_util_1.sumDaysByYear)(paidByYear) > 0) {
                await this.applyUsedDelta(tx, organizationId, current.employeeId, current.leaveTypeId, paidByYear, -1);
            }
            return this.loadRequestMapped(tx, organizationId, current.id);
        });
        if (current.employee.userId && current.employee.userId !== actorUserId) {
            const note = payload.reviewNote?.trim();
            await this.notifyEmployeeLeaveUpdate({
                organizationId,
                userId: current.employee.userId,
                title: 'Leave revoked',
                body: `${current.leaveType.name}: ${current.fromDate} → ${current.toDate}${note ? ` — ${note}` : ''}`,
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
    async listHolidays(organizationId, options = {}) {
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
    async createHoliday(organizationId, payload, actorUserId) {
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
        }
        catch {
            throw new common_1.ConflictException('A holiday already exists on this date');
        }
    }
    async updateHoliday(organizationId, holidayId, payload, actorUserId) {
        const current = await this.prisma.orgHoliday.findFirst({
            where: { id: holidayId, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Holiday not found');
        const nextDate = payload.date ?? current.date;
        const nextName = payload.name !== undefined ? payload.name.trim() : current.name;
        if (!nextName)
            throw new common_1.BadRequestException('Name is required');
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
        }
        catch {
            throw new common_1.ConflictException('A holiday already exists on this date');
        }
    }
    async deleteHoliday(organizationId, holidayId, actorUserId) {
        const row = await this.prisma.orgHoliday.findFirst({
            where: { id: holidayId, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Holiday not found');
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
    async listActivities(organizationId, options = {}) {
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(Math.max(options.pageSize ?? options.take ?? 25, 1), 100);
        const scope = await this.resolveLeaveEmployeeScope(organizationId, options.actorUserId);
        if (!scope.unrestricted && scope.employeeIds.length === 0) {
            return { items: [], total: 0, page, pageSize };
        }
        let leaveRequestIdFilter = options.leaveRequestId || undefined;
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
            if (ids.length === 0)
                return { items: [], total: 0, page, pageSize };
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
                entityType: r.entityType,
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
    async calendar(organizationId, from, to, options = {}) {
        const scope = await this.resolveLeaveEmployeeScope(organizationId, options.actorUserId);
        if (options.employeeId &&
            !scope.unrestricted &&
            !scope.employeeIds.includes(options.employeeId)) {
            return this.listHolidays(organizationId, { from, to }).then((holidays) => holidays.map((h) => ({
                date: h.date,
                kind: 'holiday',
                label: h.name,
                employeeId: null,
                employeeName: null,
                leaveRequestId: null,
                leaveTypeId: null,
                leaveTypeCode: null,
            })));
        }
        const holidays = await this.listHolidays(organizationId, { from, to });
        const items = holidays.map((h) => ({
            date: h.date,
            kind: 'holiday',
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
        if (!scope.unrestricted &&
            scope.employeeIds.length === 0 &&
            !options.employeeId) {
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
                if (date < from || date > to)
                    continue;
                items.push({
                    date,
                    kind: 'leave',
                    label: leave.dayPart && leave.dayPart !== 'full'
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
        return items.sort((a, b) => a.date === b.date
            ? a.kind.localeCompare(b.kind)
            : a.date.localeCompare(b.date));
    }
    async getOffToday(organizationId, actorUserId) {
        const date = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const rows = await this.calendar(organizationId, date, date, {
            actorUserId,
        });
        const holiday = rows.find((row) => row.kind === 'holiday');
        const leaves = rows.filter((row) => row.kind === 'leave' && row.employeeId && row.employeeName);
        const seen = new Set();
        const items = [];
        for (const row of leaves) {
            if (seen.has(row.employeeId))
                continue;
            seen.add(row.employeeId);
            items.push({
                employeeId: row.employeeId,
                employeeName: row.employeeName,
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
    async myCalendar(organizationId, userId, from, to, options = {}) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            return this.listHolidays(organizationId, { from, to }).then((holidays) => holidays.map((h) => ({
                date: h.date,
                kind: 'holiday',
                label: h.name,
                employeeId: null,
                employeeName: null,
                leaveRequestId: null,
                leaveTypeId: null,
                leaveTypeCode: null,
            })));
        }
        return this.calendar(organizationId, from, to, {
            employeeId: employee.id,
            leaveTypeId: options.leaveTypeId,
            actorUserId: userId,
        });
    }
    async bulkReviewRequests(organizationId, reviewerUserId, payload) {
        const uniqueIds = [...new Set(payload.ids)];
        let ok = 0;
        const failed = [];
        for (const id of uniqueIds) {
            try {
                await this.reviewRequest(organizationId, id, reviewerUserId, payload.decision, {
                    reviewNote: payload.reviewNote,
                    ...(payload.decision === 'approved' &&
                        payload.withoutPayDays != null
                        ? { withoutPayDays: payload.withoutPayDays }
                        : {}),
                });
                ok += 1;
            }
            catch (error) {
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
    async adjustApprovedWithoutPay(organizationId, requestId, actorUserId, payload) {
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
        if (!current)
            throw new common_1.NotFoundException('Leave request not found');
        if (current.status !== 'approved') {
            throw new common_1.BadRequestException('Only approved leave can have type / LWP adjusted');
        }
        let byYear = (0, leave_util_1.daysByYearFromJson)(current.daysByYear);
        if (!byYear) {
            byYear = await this.resolveRequestDaysByYear(organizationId, current);
        }
        const daysTotal = (0, leave_util_1.quantizeLeaveDays)((0, leave_util_1.sumDaysByYear)(byYear));
        const typesById = await this.loadTypesById(organizationId);
        const oldPlan = this.resolveReviewAllocationsOrThrow(daysTotal, current.leaveTypeId, typesById, {
            allocations: current.allocations.length > 0
                ? current.allocations.map((a) => ({
                    leaveTypeId: a.leaveTypeId,
                    days: a.days,
                }))
                : undefined,
            withoutPayDays: current.withoutPayDays,
            leaveTypeId: current.leaveTypeId,
        });
        const newPlan = this.resolveReviewAllocationsOrThrow(daysTotal, current.leaveTypeId, typesById, payload);
        const holidays = await this.holidaySet(organizationId, current.fromDate, current.toDate);
        const isRest = await (0, roster_schedule_1.loadRestDayCheck)(this.prisma, organizationId, current.fromDate, current.toDate, [current.employeeId]);
        const workingDates = this.limitToSelected((0, leave_util_1.listLeaveWorkingDates)(current.fromDate, current.toDate, (date) => isRest(current.employeeId, date), holidays), current.selectedDates);
        const dayPart = this.normalizeDayPart(current.dayPart);
        const oldCharge = (0, leave_allocations_util_1.allocationDaysByTypeYear)({
            workingDates,
            dayPart,
            allocations: oldPlan.allocations,
        });
        const newCharge = (0, leave_allocations_util_1.allocationDaysByTypeYear)({
            workingDates,
            dayPart,
            allocations: newPlan.allocations,
        });
        for (const year of byYear.keys()) {
            await this.ensureBalancesForEmployee(organizationId, current.employeeId, year);
        }
        const mapped = await this.prisma.$transaction(async (tx) => {
            for (const [leaveTypeId, typeByYear] of oldCharge.paidByTypeYear) {
                if ((0, leave_util_1.sumDaysByYear)(typeByYear) > 0) {
                    await this.applyUsedDelta(tx, organizationId, current.employeeId, leaveTypeId, typeByYear, -1);
                }
            }
            for (const [leaveTypeId, typeByYear] of newCharge.paidByTypeYear) {
                if ((0, leave_util_1.sumDaysByYear)(typeByYear) <= 0)
                    continue;
                await this.assertEnoughBalance(organizationId, current.employeeId, leaveTypeId, typeByYear, tx, { includePending: true });
                await this.applyUsedDelta(tx, organizationId, current.employeeId, leaveTypeId, typeByYear, 1);
            }
            await tx.leaveRequest.update({
                where: { id: current.id },
                data: {
                    leaveTypeId: newPlan.primaryLeaveTypeId,
                    withoutPayDays: newPlan.withoutPayDays > 0 ? newPlan.withoutPayDays : 0,
                    reviewNote: payload.reviewNote?.trim() ||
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
    async getLwpSettings(organizationId) {
        const row = await this.prisma.payrollOrgSettings.findUnique({
            where: { organizationId },
            select: { lwpDeductionBase: true },
        });
        const basis = row?.lwpDeductionBase === 'gross' ? 'gross' : 'basic';
        return { lwpDeductionBase: basis };
    }
    async updateLwpSettings(organizationId, payload) {
        const basis = payload.lwpDeductionBase === 'gross' ? 'gross' : 'basic';
        await this.prisma.payrollOrgSettings.upsert({
            where: { organizationId },
            create: { organizationId, lwpDeductionBase: basis },
            update: { lwpDeductionBase: basis },
        });
        return { lwpDeductionBase: basis };
    }
    async estimateLwpCutForEmployee(organizationId, employeeId, unpaidDays) {
        const settings = await this.getLwpSettings(organizationId);
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
            select: { id: true },
        });
        if (!emp)
            throw new common_1.NotFoundException('Employee not found');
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
        const legacyAllowances = (profile?.houseRentBdt ?? 0) +
            (profile?.medicalBdt ?? 0) +
            (profile?.conveyanceBdt ?? 0) +
            (profile?.lunchBdt ?? 0) +
            (profile?.otherAllowanceBdt ?? 0);
        const fromGross = profile && profile.grossBdt > basicBdt
            ? profile.grossBdt - basicBdt
            : 0;
        const allowancesBdt = Math.max(legacyAllowances, fromGross);
        const expectedWorkingDays = profile?.expectedWorkingDays && profile.expectedWorkingDays > 0
            ? profile.expectedWorkingDays
            : orgSettings?.fixedWorkingDays && orgSettings.fixedWorkingDays > 0
                ? orgSettings.fixedWorkingDays
                : 26;
        const days = (0, leave_util_1.quantizeLeaveDays)(Math.max(0, unpaidDays));
        return {
            unpaidDays: days,
            basis: settings.lwpDeductionBase,
            basicBdt,
            allowancesBdt,
            expectedWorkingDays,
            estimatedCutBdt: (0, leave_allocations_util_1.estimateLwpCutBdt)({
                unpaidDays: days,
                basicBdt,
                allowancesBdt,
                expectedWorkingDays,
                basis: settings.lwpDeductionBase,
            }),
        };
    }
    async exportRequestsCsv(organizationId, options = {}) {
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
        const escape = (value) => {
            const raw = value == null ? '' : String(value);
            if (/[",\n]/.test(raw))
                return `"${raw.replaceAll('"', '""')}"`;
            return raw;
        };
        const lines = [header.join(',')];
        for (const row of rows) {
            const unpaid = row.withoutPayDays ?? 0;
            const paid = (0, leave_util_1.paidLeaveDays)(row.days, unpaid);
            lines.push([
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
                .join(','));
        }
        return `${lines.join('\n')}\n`;
    }
    mergeLeaveDayPart(existing, next) {
        if (!existing)
            return next;
        if (existing === 'full' || next === 'full' || existing !== next)
            return 'full';
        return existing;
    }
    mergeLeaveDayMeta(existing, next) {
        if (!existing)
            return next;
        // Approved wins over pending for display + payroll-facing status.
        if (existing.requestStatus === 'approved' &&
            next.requestStatus === 'pending') {
            return {
                ...existing,
                dayPart: this.mergeLeaveDayPart(existing.dayPart, next.dayPart),
            };
        }
        if (existing.requestStatus === 'pending' &&
            next.requestStatus === 'approved') {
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
            leaveTypeName: dayPart === 'full' && existing.dayPart !== 'full'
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
    async getAttendanceOffDays(organizationId, from, to) {
        const holidays = await this.holidaySet(organizationId, from, to);
        const leaveByEmployee = new Map();
        const leaveMetaByEmployee = new Map();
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
        const isRest = employeeIds.length > 0
            ? await (0, roster_schedule_1.loadRestDayCheck)(this.prisma, organizationId, from, to, employeeIds)
            : null;
        for (const leave of leaves) {
            const part = this.normalizeDayPart(leave.dayPart);
            const requestStatus = leave.status === 'approved'
                ? 'approved'
                : 'pending';
            const typeUnpaid = !leave.leaveType.isPaid;
            const restForEmp = isRest
                ? (date) => isRest(leave.employeeId, date)
                : () => false;
            const lwpDates = !typeUnpaid && (leave.withoutPayDays ?? 0) > 0
                ? (0, leave_util_1.lwpDateSet)(this.limitToSelected((0, leave_util_1.listLeaveWorkingDates)(leave.fromDate, leave.toDate, restForEmp, holidays), leave.selectedDates), leave.withoutPayDays ?? 0, part)
                : new Set();
            const byDate = leaveByEmployee.get(leave.employeeId) ?? new Map();
            const metaByDate = leaveMetaByEmployee.get(leave.employeeId) ?? new Map();
            for (const date of this.coveredDates(leave)) {
                if (date < from || date > to)
                    continue;
                const meta = {
                    dayPart: part,
                    leaveTypeName: leave.leaveType.name,
                    leaveTypeCode: leave.leaveType.code,
                    isUnpaid: typeUnpaid || lwpDates.has(date),
                    requestStatus,
                };
                metaByDate.set(date, this.mergeLeaveDayMeta(metaByDate.get(date), meta));
                // Approved-only map for status / payroll (pending never marks day as leave).
                if (requestStatus === 'approved') {
                    byDate.set(date, this.mergeLeaveDayPart(byDate.get(date), part));
                }
            }
            leaveMetaByEmployee.set(leave.employeeId, metaByDate);
            if (byDate.size)
                leaveByEmployee.set(leave.employeeId, byDate);
        }
        return { holidays, leaveByEmployee, leaveMetaByEmployee };
    }
    async updateBalanceEntitlement(organizationId, balanceId, entitledDays, actorUserId) {
        const current = await this.prisma.leaveBalance.findFirst({
            where: { id: balanceId, organizationId },
            include: {
                employee: { select: { name: true } },
                leaveType: { select: { name: true, code: true } },
            },
        });
        if (!current)
            throw new common_1.NotFoundException('Leave balance not found');
        const next = (0, leave_util_1.quantizeLeaveDays)(entitledDays);
        const floor = (0, leave_util_1.quantizeLeaveDays)(current.usedDays + current.pendingDays);
        if (next < floor) {
            throw new common_1.BadRequestException(`Entitled days cannot be below used + pending (${floor})`);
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
    async createPublicRequest(organizationSlug, payload) {
        const org = await this.prisma.organization.findFirst({
            where: { slug: organizationSlug.trim().toLowerCase(), status: 'active' },
            select: { id: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const pin = payload.devicePin.trim();
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId: org.id, devicePin: pin, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('No active employee found for this PIN');
        }
        if (employee.employeeCode?.trim()) {
            const code = payload.employeeCode?.trim() || '';
            if (!code ||
                code.toLowerCase() !== employee.employeeCode.trim().toLowerCase()) {
                throw new common_1.BadRequestException('Employee code does not match this PIN');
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
    async listPublicTypes(organizationSlug) {
        const org = await this.prisma.organization.findFirst({
            where: { slug: organizationSlug.trim().toLowerCase(), status: 'active' },
            select: { id: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        return this.listTypes(org.id, { audience: 'employee' });
    }
};
exports.LeaveService = LeaveService;
exports.LeaveService = LeaveService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        permission_resolver_service_1.PermissionResolverService])
], LeaveService);
