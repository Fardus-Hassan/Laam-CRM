"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RosterService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const leave_service_1 = require("./leave.service");
const roster_preference_util_1 = require("./roster-preference.util");
const roster_schedule_1 = require("./roster-schedule");
const DEFAULT_SHIFTS = [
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
let RosterService = class RosterService {
    constructor(prisma, leave) {
        this.prisma = prisma;
        this.leave = leave;
        this.assignmentInclude = {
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
        };
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    mapTemplate(row) {
        const buffer = Math.max(0, Math.min(180, Math.round(row.bufferMinutes ?? 10)));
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
            isOvernight: (0, types_1.isOvernightShift)(row.startTime, row.endTime),
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    resolveHours(row) {
        if (row.isOff)
            return { start: null, end: null };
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
    mapAssignment(row) {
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
    async ensureDefaultTemplates(organizationId) {
        const count = await this.prisma.shiftTemplate.count({
            where: { organizationId },
        });
        if (count > 0)
            return;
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
    async listTemplates(organizationId) {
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
        const rosterCounts = new Map(rosterUsage.map((u) => [u.shiftTemplateId, u._count._all]));
        const prefCounts = new Map(prefUsage.map((u) => [u.shiftTemplateId, u._count._all]));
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
    async templatesUsedOnPastDays(organizationId, templateId) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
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
        const out = new Set();
        for (const row of [...assignments, ...prefs]) {
            if (row.shiftTemplateId)
                out.add(row.shiftTemplateId);
        }
        return out;
    }
    /**
     * Hard delete always allowed (testing / cleanup). FK is ON DELETE SET NULL:
     * roster days and employee picks lose this shift and fall back to default
     * office hours. Caller should warn in UI (type-to-confirm).
     */
    async deleteTemplate(organizationId, id) {
        return this.prisma.$transaction(async (tx) => {
            const locked = await tx.$queryRaw `
        SELECT id FROM "ShiftTemplates"
        WHERE id = ${id} AND "organizationId" = ${organizationId}
        FOR UPDATE`;
            if (!locked.length)
                throw new common_1.NotFoundException('Shift template not found');
            const [rosterDays, prefs] = await Promise.all([
                tx.rosterAssignment.count({ where: { shiftTemplateId: id } }),
                tx.employeeRosterPreference.count({ where: { shiftTemplateId: id } }),
            ]);
            await tx.shiftTemplate.delete({ where: { id } });
            return {
                deleted: true,
                id,
                clearedRosterDays: rosterDays,
                clearedEmployeePrefs: prefs,
            };
        });
    }
    async createTemplate(organizationId, payload) {
        await this.ensureDefaultTemplates(organizationId);
        try {
            const bufferMinutes = Math.max(0, Math.min(180, Math.round(payload.bufferMinutes ?? 10)));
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
        }
        catch {
            throw new common_1.ConflictException('A shift with this code already exists');
        }
    }
    async updateTemplate(organizationId, id, payload) {
        const existing = await this.prisma.shiftTemplate.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Shift template not found');
        const startTime = payload.startTime ?? existing.startTime;
        const endTime = payload.endTime ?? existing.endTime;
        if (startTime === endTime) {
            throw new common_1.BadRequestException('Start and end time must differ');
        }
        const hoursChanged = startTime !== existing.startTime || endTime !== existing.endTime;
        if (hoursChanged) {
            const locked = await this.templatesUsedOnPastDays(organizationId, id);
            if (locked.has(id)) {
                throw new common_1.ConflictException('This shift is already used on past days, so its hours cannot change (past attendance would be recalculated). Create a new shift with the new hours and use it from now on.');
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
                        bufferMinutes: Math.max(0, Math.min(180, Math.round(payload.bufferMinutes))),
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
    async softDeactivateTemplate(organizationId, id) {
        const existing = await this.prisma.shiftTemplate.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Shift template not found');
        const row = await this.prisma.shiftTemplate.update({
            where: { id },
            data: { isActive: false },
        });
        const prefs = await this.prisma.employeeRosterPreference.findMany({
            where: { organizationId, employee: { isActive: true } },
            select: { employeeId: true, effectiveFrom: true, shiftTemplateId: true },
        });
        let pickedByEmployees = 0;
        for (const list of (0, roster_preference_util_1.groupPreferences)(prefs).values()) {
            if (list[list.length - 1].shiftTemplateId === id)
                pickedByEmployees += 1;
        }
        return { ...this.mapTemplate(row), pickedByEmployees };
    }
    async assertEmployee(organizationId, employeeId) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId, isActive: true },
            select: { id: true, name: true, devicePin: true, department: true },
        });
        if (!emp)
            throw new common_1.BadRequestException('Active employee not found');
        return emp;
    }
    async assertTemplate(organizationId, templateId) {
        const t = await this.prisma.shiftTemplate.findFirst({
            where: { id: templateId, organizationId, isActive: true },
            select: { id: true },
        });
        if (!t)
            throw new common_1.BadRequestException('Active shift template not found');
    }
    async normalizeUpsertInput(organizationId, payload) {
        await this.assertEmployee(organizationId, payload.employeeId);
        const isOff = payload.isOff === true;
        let shiftTemplateId = null;
        let startTime = null;
        let endTime = null;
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
                throw new common_1.BadRequestException('Pick a shift template or set both start and end times');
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
    async upsertAssignment(organizationId, payload) {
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
        return this.mapAssignment(row);
    }
    todayYmd() {
        return (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
    }
    assertFutureAssignmentDate(date) {
        const today = this.todayYmd();
        if (date < today) {
            throw new common_1.BadRequestException('Past days are locked — attendance has already been recorded');
        }
    }
    async assertOwnAssignmentEditable(organizationId, employeeId, date) {
        const existing = await this.prisma.rosterAssignment.findFirst({
            where: { organizationId, employeeId, date },
            select: { source: true },
        });
        if (existing && existing.source !== 'employee') {
            throw new common_1.ForbiddenException('HR set this day on the roster board — ask HR to change it');
        }
    }
    async normalizeMyDayInput(organizationId, payload) {
        this.assertFutureAssignmentDate(payload.date);
        const isOff = payload.isOff === true;
        let shiftTemplateId = null;
        if (!isOff) {
            shiftTemplateId = payload.shiftTemplateId?.trim() ?? null;
            if (!shiftTemplateId) {
                throw new common_1.BadRequestException('Pick a shift or mark the day off');
            }
            await this.assertTemplate(organizationId, shiftTemplateId);
        }
        return { date: payload.date, shiftTemplateId, isOff };
    }
    async listActiveTemplates(organizationId) {
        const rows = await this.prisma.shiftTemplate.findMany({
            where: { organizationId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
        return rows.map((r) => this.mapTemplate(r));
    }
    async upsertMyDayAssignment(organizationId, employeeId, payload) {
        const data = await this.normalizeMyDayInput(organizationId, payload);
        await this.assertOwnAssignmentEditable(organizationId, employeeId, data.date);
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
        return this.mapAssignment(row);
    }
    async bulkUpsertMyDayAssignments(organizationId, employeeId, payload) {
        let upserted = 0;
        for (const item of payload.items) {
            await this.upsertMyDayAssignment(organizationId, employeeId, item);
            upserted += 1;
        }
        return { upserted };
    }
    async deleteMyDayAssignment(organizationId, employeeId, date) {
        this.assertFutureAssignmentDate(date);
        const existing = await this.prisma.rosterAssignment.findFirst({
            where: { organizationId, employeeId, date },
            select: { id: true, source: true },
        });
        if (!existing)
            return { deleted: false };
        if (existing.source !== 'employee') {
            throw new common_1.ForbiddenException('HR set this day on the roster board — ask HR to clear it');
        }
        await this.prisma.rosterAssignment.delete({ where: { id: existing.id } });
        return { deleted: true };
    }
    async bulkUpsert(organizationId, payload) {
        let upserted = 0;
        for (const item of payload.items) {
            await this.upsertAssignment(organizationId, item);
            upserted += 1;
        }
        return { upserted };
    }
    async deleteAssignment(organizationId, employeeId, date) {
        const existing = await this.prisma.rosterAssignment.findFirst({
            where: { organizationId, employeeId, date },
            select: { id: true },
        });
        if (!existing)
            return { deleted: false };
        await this.prisma.rosterAssignment.delete({ where: { id: existing.id } });
        return { deleted: true };
    }
    /** Board-style rows for employee picks, skipping plain office-hour days. */
    async preferenceAssignments(organizationId, from, to, employeeIds) {
        const days = await (0, roster_schedule_1.loadPreferenceDays)(this.prisma, organizationId, from, to, {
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
            source: 'employee',
            createdAt: pref.createdAt.toISOString(),
            updatedAt: pref.updatedAt.toISOString(),
        }));
    }
    async listAssignments(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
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
        const hr = rows.map((r) => this.mapAssignment(r));
        if (!options.includePreferences)
            return hr;
        const scope = options.employeeId ? [options.employeeId] : options.employeeIds;
        const taken = new Set(hr.map((a) => `${a.employeeId}:${a.date}`));
        const picked = (await this.preferenceAssignments(organizationId, from, to, scope)).filter((a) => !taken.has(`${a.employeeId}:${a.date}`));
        if (!picked.length)
            return hr;
        return [...hr, ...picked].sort((a, b) => a.date.localeCompare(b.date) || a.employeeName.localeCompare(b.employeeName));
    }
    /**
     * Map empId:date → effective hours for attendance daily calc.
     * HR roster rows first; employee-picked shift / off days fill the rest.
     * Days with neither are absent from the map (office rules apply).
     */
    async getEffectiveScheduleMap(organizationId, from, to, employeeIds) {
        return (0, roster_schedule_1.loadEffectiveScheduleMap)(this.prisma, organizationId, from, to, employeeIds);
    }
    async getBoard(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const dates = (0, attendance_daily_util_1.eachDateInclusive)(from, to);
        if (dates.length > 62) {
            throw new common_1.BadRequestException('Board range cannot exceed 62 days');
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
                                mode: 'insensitive',
                            },
                        },
                        {
                            devicePin: {
                                contains: q,
                                mode: 'insensitive',
                            },
                        },
                        {
                            department: {
                                contains: q,
                                mode: 'insensitive',
                            },
                        },
                        {
                            employeeCode: {
                                contains: q,
                                mode: 'insensitive',
                            },
                        },
                    ],
                }
                : {}),
        };
        const [templates, total, employees, assignmentCount, off, policy] = await Promise.all([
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
        const byKey = new Map(assignments.map((a) => [`${a.employeeId}:${a.date}`, a]));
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
                const days = {};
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
    async listOnDuty(organizationId, date) {
        const day = date?.trim() || (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
            throw new common_1.BadRequestException('date must be YYYY-MM-DD');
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
            shiftLabel: r.shiftTemplateName ||
                `${r.effectiveStartTime}–${r.effectiveEndTime}`,
            startTime: r.effectiveStartTime,
            endTime: r.effectiveEndTime,
            shiftColor: r.shiftColor ?? null,
            isOvernight: (0, types_1.isOvernightShift)(r.effectiveStartTime, r.effectiveEndTime),
        }));
    }
    async listMismatches(organizationId, options) {
        const day = options.date?.trim() ||
            (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
            throw new common_1.BadRequestException('date must be YYYY-MM-DD');
        }
        const assignments = await this.listAssignments(organizationId, {
            from: day,
            to: day,
            includePreferences: true,
        });
        const byEmp = new Map(assignments.map((a) => [a.employeeId, a]));
        const dailyByEmp = new Map(options.dailyRows
            .filter((r) => r.date === day)
            .map((r) => [r.employeeId, r]));
        const out = [];
        const weekendDays = (await this.prisma.attendancePolicy.findUnique({
            where: { organizationId },
            select: { weekendDays: true },
        }))?.weekendDays ?? [5, 6];
        const isWeekend = weekendDays.includes((0, attendance_daily_util_1.weekdayInTimeZone)(day, attendance_daily_util_1.ATTENDANCE_TIMEZONE));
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
            if (assignment &&
                !assignment.isOff &&
                daily &&
                daily.status === 'absent' &&
                !isHoliday) {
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
                    rosterLabel: assignment.shiftTemplateName ||
                        `${assignment.effectiveStartTime}–${assignment.effectiveEndTime}`,
                    attendanceStatus: daily.status,
                });
                continue;
            }
            // Flag missing roster only on weekdays that are not holidays,
            // and only when the org already uses roster for someone that day.
            if (!assignment &&
                assignments.some((a) => a.source !== 'employee') &&
                !isWeekend &&
                !isHoliday &&
                daily &&
                daily.status !== 'leave') {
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
    async copyRange(organizationId, payload) {
        const source = await this.prisma.rosterAssignment.findMany({
            where: {
                organizationId,
                date: { gte: payload.sourceFrom, lte: payload.sourceTo },
                ...(payload.employeeIds?.length
                    ? { employeeId: { in: payload.employeeIds } }
                    : {}),
            },
        });
        if (source.length === 0)
            return { copied: 0 };
        const sourceDates = (0, attendance_daily_util_1.eachDateInclusive)(payload.sourceFrom, payload.sourceTo);
        let copied = 0;
        for (const row of source) {
            const offset = sourceDates.indexOf(row.date);
            if (offset < 0)
                continue;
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
    async myAssignments(organizationId, userId, from, to) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
            select: { id: true },
        });
        if (!emp)
            return [];
        return this.listAssignments(organizationId, {
            from,
            to,
            employeeId: emp.id,
            includePreferences: true,
        });
    }
};
exports.RosterService = RosterService;
exports.RosterService = RosterService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        leave_service_1.LeaveService])
], RosterService);
function addDaysYmd(ymd, days) {
    const d = new Date(`${ymd}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
