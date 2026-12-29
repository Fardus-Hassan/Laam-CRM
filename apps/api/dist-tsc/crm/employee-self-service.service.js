"use strict";
var EmployeeSelfServiceService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeSelfServiceService = exports.SELF_SERVICE_TEXT_FIELDS = void 0;
exports.formatShift = formatShift;
exports.normalizeFieldModes = normalizeFieldModes;
exports.isSelfServiceOpen = isSelfServiceOpen;
exports.diffProfileSnapshots = diffProfileSnapshots;
exports.computeRequestWarnings = computeRequestWarnings;
exports.describeWarnings = describeWarnings;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const roster_preference_util_1 = require("./roster-preference.util");
const notifications_service_1 = require("./notifications.service");
const object_storage_service_1 = require("./object-storage.service");
const NON_COLUMN_FIELDS = [
    'photo',
    'manager',
    'salary',
    'rosterShift',
    'offDays',
    'rosterBoard',
];
exports.SELF_SERVICE_TEXT_FIELDS = types_1.SELF_SERVICE_PROFILE_FIELDS.filter((f) => !NON_COLUMN_FIELDS.includes(f));
/** Fields recorded when HR edits the employee record (salary / roster live elsewhere). */
const HR_DIFF_FIELDS = types_1.SELF_SERVICE_PROFILE_FIELDS.filter((f) => f !== 'salary' &&
    f !== 'rosterShift' &&
    f !== 'offDays' &&
    f !== 'rosterBoard');
const JOB_FIELDS = new Set(types_1.SELF_SERVICE_JOB_FIELDS);
function formatShift(start, end) {
    return start && end ? `${start}–${end}` : null;
}
const PROFILE_HREF = '/dashboard/profile';
const ALREADY_REVIEWED_MESSAGE = 'This request was already reviewed or cancelled. Refresh to see the latest.';
const STATUSES = [
    'applied',
    'pending',
    'approved',
    'rejected',
    'cancelled',
    'hr_updated',
];
function clampPageSize(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(50, Math.max(1, Math.floor(n)));
}
function clampPage(value, total, pageSize) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const n = Number(value);
    const requested = Number.isFinite(n) ? Math.floor(n) : 1;
    return Math.min(pages, Math.max(1, requested));
}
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
};
function normalizeFieldModes(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = { ...types_1.DEFAULT_SELF_SERVICE_FIELD_MODES };
    for (const field of types_1.SELF_SERVICE_PROFILE_FIELDS) {
        // Legacy "approval" mode: HR allowed the field, so it is editable now.
        const raw = src[field] === 'approval' ? 'direct' : src[field];
        const parsed = types_1.selfServiceFieldModeSchema.safeParse(raw);
        if (parsed.success)
            out[field] = parsed.data;
    }
    return out;
}
function isSelfServiceOpen(row, today) {
    if (!row)
        return true;
    if (!row.enabled)
        return false;
    if (row.openFrom && today < row.openFrom)
        return false;
    if (row.openUntil && today > row.openUntil)
        return false;
    return true;
}
function cleanText(value) {
    const t = typeof value === 'string' ? value.trim() : null;
    return t ? t : null;
}
function currentValue(snapshot, field) {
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
function diffProfileSnapshots(before, after) {
    const out = [];
    for (const field of HR_DIFF_FIELDS) {
        const from = currentValue(before, field);
        const to = currentValue(after, field);
        if (from !== to)
            out.push({ field, from, to });
    }
    return out;
}
/**
 * Stale = the profile no longer holds the value the employee saw when asking.
 * Locked = HR has since locked the field for self-service.
 */
function computeRequestWarnings(changes, snapshot, fieldModes) {
    const out = [];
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
function describeWarnings(warnings) {
    return warnings
        .map((w) => w.kind === 'locked'
        ? `${types_1.SELF_SERVICE_FIELD_LABELS[w.field]} is now locked`
        : `${types_1.SELF_SERVICE_FIELD_LABELS[w.field]} changed since the request`)
        .join('; ');
}
function fieldList(changes) {
    return changes.map((c) => types_1.SELF_SERVICE_FIELD_LABELS[c.field]).join(', ');
}
let EmployeeSelfServiceService = EmployeeSelfServiceService_1 = class EmployeeSelfServiceService {
    constructor(prisma, storage, notifications) {
        this.prisma = prisma;
        this.storage = storage;
        this.notifications = notifications;
        this.logger = new common_1.Logger(EmployeeSelfServiceService_1.name);
    }
    today() {
        return (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
    }
    // ── Settings (HR) ─────────────────────────────────────────────────────────
    async getSettings(organizationId) {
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
    async updateSettings(organizationId, userId, payload) {
        const current = await this.getSettings(organizationId);
        const fieldModes = normalizeFieldModes({
            ...current.fieldModes,
            ...(payload.fieldModes ?? {}),
        });
        const data = {
            enabled: payload.enabled,
            openFrom: payload.openFrom !== undefined ? payload.openFrom : current.openFrom,
            openUntil: payload.openUntil !== undefined ? payload.openUntil : current.openUntil,
            fieldModes,
            maxOffDaysPerWeek: payload.maxOffDaysPerWeek ?? current.maxOffDaysPerWeek,
            maxOffPerDay: payload.maxOffPerDay !== undefined
                ? payload.maxOffPerDay
                : current.maxOffPerDay,
            updatedByUserId: userId,
        };
        if (data.openFrom && data.openUntil && data.openUntil < data.openFrom) {
            throw new common_1.BadRequestException('Open until must be on or after open from');
        }
        const today = this.today();
        if (data.enabled && data.openUntil && data.openUntil < today) {
            throw new common_1.BadRequestException('Open until is in the past — pick a later date or clear it');
        }
        await this.prisma.employeeSelfServiceSettings.upsert({
            where: { organizationId },
            create: { organizationId, ...data },
            update: data,
        });
        const windowChanged = data.openFrom !== current.openFrom ||
            data.openUntil !== current.openUntil;
        if (data.enabled && (!current.enabled || windowChanged)) {
            void this.announceWindow(organizationId, userId, data.openFrom, data.openUntil, today);
        }
        return this.getHrSettings(organizationId);
    }
    async getHrSettings(organizationId) {
        const [settings, rosterUsage] = await Promise.all([
            this.getSettings(organizationId),
            this.rosterLimitUsage(organizationId),
        ]);
        return { ...settings, rosterUsage };
    }
    /** Tell every linked, active employee that editing is (or will be) open. */
    async announceWindow(organizationId, actorUserId, openFrom, openUntil, today) {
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
                if (!e.userId || e.userId === actorUserId)
                    continue;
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
        }
        catch (err) {
            this.logger.warn(`self-service announce failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    // ── Employee side ─────────────────────────────────────────────────────────
    async requireMyEmployee(organizationId, userId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your login is not linked to an employee profile. Ask HR to link it.');
        }
        return employee;
    }
    async requireOpen(organizationId) {
        const settings = await this.getSettings(organizationId);
        if (!settings.isOpenNow) {
            throw new common_1.ForbiddenException('Profile editing is closed right now. Ask HR if something needs changing.');
        }
        return settings;
    }
    /** Self-service day-by-day roster board (My roster page). */
    async ensureMyRosterBoardEdit(organizationId, userId) {
        const settings = await this.requireOpen(organizationId);
        if (settings.fieldModes.rosterBoard !== 'direct') {
            throw new common_1.ForbiddenException(`${types_1.SELF_SERVICE_FIELD_LABELS.rosterBoard} can't be changed here — ask HR.`);
        }
        const employee = await this.requireMyEmployee(organizationId, userId);
        return { settings, employee };
    }
    async updateMyProfile(organizationId, userId, payload, appliers) {
        const settings = await this.requireOpen(organizationId);
        const employee = await this.requireMyEmployee(organizationId, userId);
        const assertOpen = (field) => {
            if (settings.fieldModes[field] === 'locked') {
                throw new common_1.ForbiddenException(`${types_1.SELF_SERVICE_FIELD_LABELS[field]} can't be changed here — ask HR.`);
            }
        };
        const changes = [];
        for (const field of exports.SELF_SERVICE_TEXT_FIELDS) {
            if (payload[field] === undefined)
                continue;
            const next = cleanText(payload[field]);
            const prev = cleanText(employee[field]);
            if (next === prev)
                continue;
            assertOpen(field);
            changes.push({ field, from: prev, to: next });
        }
        if (payload.managerUserId !== undefined) {
            const next = payload.managerUserId ?? null;
            if (next !== employee.managerUserId) {
                assertOpen('manager');
                if (next === userId) {
                    throw new common_1.BadRequestException('You cannot be your own line manager');
                }
                changes.push({
                    field: 'manager',
                    from: employee.managerUserId,
                    to: next,
                });
            }
        }
        for (const kind of ['department', 'designation']) {
            const change = changes.find((c) => c.field === kind);
            if (change?.to)
                await this.assertHrOption(organizationId, kind, change.to);
        }
        const wantsSalary = payload.grossSalaryBdt !== undefined;
        if (wantsSalary)
            assertOpen('salary');
        const usesOtherServices = wantsSalary || changes.some((c) => JOB_FIELDS.has(c.field));
        if (usesOtherServices && !appliers) {
            throw new common_1.BadRequestException('This field cannot be saved from here');
        }
        if (wantsSalary) {
            const blocked = await appliers.salaryBlockedReason(employee.id, payload.grossSalaryBdt);
            if (blocked)
                throw new common_1.BadRequestException(blocked);
        }
        if (!usesOtherServices) {
            if (!changes.length)
                return { applied: [], pendingApproval: [] };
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
            const patch = {};
            for (const c of changes) {
                if (c.field === 'manager')
                    patch.managerUserId = c.to;
                else if (c.field === 'devicePin') {
                    patch.devicePin = c.to ?? undefined;
                }
                else if (c.field === 'gender') {
                    patch.gender = (c.to ??
                        null);
                }
                else if (c.field === 'employmentType') {
                    patch.employmentType = (c.to ??
                        null);
                }
                else if (c.field === 'paymentMethod') {
                    patch.paymentMethod = (c.to ??
                        null);
                }
                else if (c.field !== 'photo' && c.field !== 'salary') {
                    patch[c.field] = c.to;
                }
            }
            await appliers.updateEmployee(employee.id, patch);
        }
        if (wantsSalary) {
            const salary = await appliers.setGross(employee.id, payload.grossSalaryBdt);
            if (salary.from !== salary.to) {
                changes.push({
                    field: 'salary',
                    from: salary.from === null ? null : String(salary.from),
                    to: String(salary.to),
                });
            }
        }
        if (!changes.length)
            return { applied: [], pendingApproval: [] };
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
    async assertHrOption(organizationId, kind, label) {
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
            throw new common_1.BadRequestException(`Pick a ${kind} from the list — new ones are added by HR`);
        }
    }
    /** Pick-lists for unlocked job fields. */
    async getMeOptions(organizationId, userId, fieldModes, salaryOf) {
        const open = (f) => fieldModes[f] !== 'locked';
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
            select: { id: true },
        });
        const kinds = ['department', 'designation'].filter(open);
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
    rosterPreferenceRows(organizationId, employeeId) {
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
    async fullOffDays(organizationId, exceptEmployeeId, maxOffPerDay, db = this.prisma) {
        if (maxOffPerDay == null)
            return [];
        const counts = await this.offDayCounts(organizationId, exceptEmployeeId, db);
        return [...counts].filter(([, n]) => n >= maxOffPerDay).map(([day]) => day);
    }
    /** Weekday → how many active employees currently pick it as their off day. */
    async offDayCounts(organizationId, exceptEmployeeId, db = this.prisma) {
        const rows = await db.employeeRosterPreference.findMany({
            where: {
                organizationId,
                employeeId: { not: exceptEmployeeId },
                employee: { isActive: true },
            },
            select: { employeeId: true, effectiveFrom: true, offDays: true },
        });
        const counts = new Map();
        for (const list of (0, roster_preference_util_1.groupPreferences)(rows).values()) {
            for (const day of list[list.length - 1].offDays) {
                counts.set(day, (counts.get(day) ?? 0) + 1);
            }
        }
        return counts;
    }
    /** How close today's picks are to the HR limits (for the settings screen). */
    async rosterLimitUsage(organizationId) {
        const rows = await this.prisma.employeeRosterPreference.findMany({
            where: { organizationId, employee: { isActive: true } },
            select: { employeeId: true, effectiveFrom: true, offDays: true },
        });
        const counts = new Map();
        let mostOffDaysPicked = 0;
        for (const list of (0, roster_preference_util_1.groupPreferences)(rows).values()) {
            const offDays = list[list.length - 1].offDays;
            mostOffDaysPicked = Math.max(mostOffDaysPicked, offDays.length);
            for (const day of offDays)
                counts.set(day, (counts.get(day) ?? 0) + 1);
        }
        let busiestOffDay = null;
        for (const [day, count] of counts) {
            if (!busiestOffDay || count > busiestOffDay.count)
                busiestOffDay = { day, count };
        }
        return { mostOffDaysPicked, busiestOffDay };
    }
    async getMyRoster(organizationId, userId) {
        const employee = await this.requireMyEmployee(organizationId, userId);
        return this.rosterSelectionFor(organizationId, employee);
    }
    /** HR view of any employee's shift / off-day pick (same shape as self-service). */
    async getEmployeeRoster(organizationId, employeeId) {
        const employee = await this.requireOrgEmployee(organizationId, employeeId);
        return this.rosterSelectionFor(organizationId, employee);
    }
    async requireOrgEmployee(organizationId, employeeId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId, isActive: true },
        });
        if (!employee)
            throw new common_1.NotFoundException('Employee not found or inactive');
        return employee;
    }
    async rosterSelectionFor(organizationId, employee) {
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
        const toPreference = (row) => row
            ? {
                effectiveFrom: row.effectiveFrom,
                shiftTemplateId: row.shiftTemplateId,
                shiftName: row.shiftTemplate?.name ?? null,
                startTime: row.shiftTemplate?.startTime ?? null,
                endTime: row.shiftTemplate?.endTime ?? null,
                offDays: [...row.offDays].sort(),
            }
            : null;
        const currentRow = (0, roster_preference_util_1.preferenceOn)(rows, today);
        const isEmpty = (row) => !row || (!row.shiftTemplateId && row.offDays.length === 0);
        const upcomingRow = rows.filter((r) => r.effectiveFrom > today).at(-1) ?? null;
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
            fullOffDays: await this.fullOffDays(organizationId, employee.id, settings.maxOffPerDay),
        };
    }
    /**
     * Save the employee's shift / weekly off days. Always starts tomorrow so a
     * late arrival can't be fixed by switching shift, and past days never change.
     */
    async updateMyRoster(organizationId, userId, payload) {
        const settings = await this.requireOpen(organizationId);
        const employee = await this.requireMyEmployee(organizationId, userId);
        await this.saveRosterPreference(organizationId, employee.id, userId, payload, {
            settings,
            byHr: false,
        });
        return this.rosterSelectionFor(organizationId, employee);
    }
    /**
     * HR sets an employee's shift / weekly off days. Ignores the self-service
     * window, field locks and off-day limits (HR owns those rules); still starts
     * tomorrow and is recorded in the employee's change history.
     */
    async updateEmployeeRoster(organizationId, employeeId, actorUserId, payload) {
        const employee = await this.requireOrgEmployee(organizationId, employeeId);
        const settings = await this.getSettings(organizationId);
        await this.saveRosterPreference(organizationId, employee.id, actorUserId, payload, {
            settings,
            byHr: true,
        });
        return this.rosterSelectionFor(organizationId, employee);
    }
    async saveRosterPreference(organizationId, employeeId, actorUserId, payload, { settings, byHr, }) {
        const employee = { id: employeeId };
        const rows = await this.rosterPreferenceRows(organizationId, employee.id);
        const today = this.today();
        const tomorrow = (0, attendance_daily_util_1.addDaysYmd)(today, 1);
        const latest = rows.at(-1) ?? null;
        const sameDays = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
        const prevShiftId = latest?.shiftTemplateId ?? null;
        const prevOffDays = latest?.offDays ?? [];
        const shiftChanged = payload.shiftTemplateId !== prevShiftId;
        const offChanged = !sameDays(payload.offDays, prevOffDays);
        if (!shiftChanged && !offChanged)
            return;
        for (const [field, changed] of [
            ['rosterShift', shiftChanged],
            ['offDays', offChanged],
        ]) {
            if (!byHr && changed && settings.fieldModes[field] === 'locked') {
                throw new common_1.ForbiddenException(`${types_1.SELF_SERVICE_FIELD_LABELS[field]} can't be changed here — ask HR.`);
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
            throw new common_1.BadRequestException('Pick a shift from the list — HR may have removed it');
        }
        // Limits apply when off days change; a lowered limit doesn't undo existing picks.
        if (!byHr &&
            offChanged &&
            payload.offDays.length > settings.maxOffDaysPerWeek) {
            throw new common_1.BadRequestException(`You can pick at most ${settings.maxOffDaysPerWeek} off day${settings.maxOffDaysPerWeek === 1 ? '' : 's'} a week`);
        }
        const addedOffDays = payload.offDays.filter((d) => !prevOffDays.includes(d));
        // Undoing a not-yet-started change: drop tomorrow's row instead of stacking one.
        const activeToday = (0, roster_preference_util_1.preferenceOn)(rows, today);
        const revertsToToday = (activeToday?.shiftTemplateId ?? null) === payload.shiftTemplateId &&
            sameDays(activeToday?.offDays ?? [], payload.offDays);
        await this.prisma.$transaction(async (tx) => {
            if (!byHr && addedOffDays.length && settings.maxOffPerDay != null) {
                // Serialise per-org so two people can't both take the last free slot.
                await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${`roster-offday:${organizationId}`}))`;
                const full = await this.fullOffDays(organizationId, employee.id, settings.maxOffPerDay, tx);
                const blocked = addedOffDays.filter((d) => full.includes(d));
                if (blocked.length) {
                    throw new common_1.BadRequestException(`${(0, types_1.formatOffDays)(blocked)} ${blocked.length === 1 ? 'is' : 'are'} full — ${settings.maxOffPerDay === 1 ? '1 person is' : `${settings.maxOffPerDay} people are`} already off. Pick another day.`);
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
            }
            else {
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
            const shiftLabel = (s) => (s ? `${s.name} (${s.startTime}–${s.endTime})` : 'Office hours');
            const changes = [];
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
                        ? (0, types_1.formatOffDays)(prevOffDays)
                        : 'Office weekend',
                    to: payload.offDays.length
                        ? (0, types_1.formatOffDays)(payload.offDays)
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
    async uploadMyPhoto(organizationId, userId, file) {
        const settings = await this.requireOpen(organizationId);
        const employee = await this.requireMyEmployee(organizationId, userId);
        if (settings.fieldModes.photo === 'locked') {
            throw new common_1.ForbiddenException("Photo can't be changed here — ask HR.");
        }
        const uploaded = await this.storage.uploadEmployeePhoto(organizationId, employee.id, file);
        const change = {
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
        }
        catch (error) {
            await this.storage.deleteObject(uploaded.key).catch(() => undefined);
            throw error;
        }
        if (employee.imageKey && employee.imageKey !== uploaded.key) {
            await this.storage.deleteObject(employee.imageKey).catch(() => undefined);
        }
        return { applied: ['photo'], pendingApproval: [] };
    }
    async getMyPending(organizationId, userId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId },
            select: { id: true },
        });
        if (!employee)
            return null;
        const row = await this.prisma.employeeProfileChangeRequest.findFirst({
            where: {
                organizationId,
                employeeId: employee.id,
                status: 'pending',
            },
            include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
            orderBy: { createdAt: 'desc' },
        });
        if (!row)
            return null;
        const [mapped] = await this.mapMany(organizationId, [row], null);
        return mapped ?? null;
    }
    async listMyRequests(organizationId, userId, options = {}) {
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
        const rows = total === 0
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
    async cancelMyRequest(organizationId, userId, requestId) {
        const employee = await this.requireMyEmployee(organizationId, userId);
        const current = await this.prisma.employeeProfileChangeRequest.findFirst({
            where: { id: requestId, organizationId, employeeId: employee.id },
        });
        if (!current)
            throw new common_1.NotFoundException('Request not found');
        const claimed = await this.prisma.employeeProfileChangeRequest.updateMany({
            where: { id: current.id, status: 'pending' },
            data: { status: 'cancelled' },
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException('This request was already reviewed by HR. Refresh to see the result.');
        }
        if (current.photoKey) {
            await this.storage.deleteObject(current.photoKey).catch(() => undefined);
        }
        return this.getOne(organizationId, current.id);
    }
    // ── HR review ─────────────────────────────────────────────────────────────
    async listRequests(organizationId, options = {}) {
        const status = options.status?.trim();
        if (status && !STATUSES.includes(status)) {
            throw new common_1.BadRequestException(`Unknown status "${status}"`);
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
        const rows = total === 0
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
    async pendingCount(organizationId) {
        return this.prisma.employeeProfileChangeRequest.count({
            where: { organizationId, status: 'pending' },
        });
    }
    async getProfileChangeQueue(organizationId) {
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
    async review(organizationId, requestId, reviewerUserId, decision, payload = {}) {
        const current = await this.prisma.employeeProfileChangeRequest.findFirst({
            where: { id: requestId, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Request not found');
        if (current.status !== 'pending') {
            throw new common_1.ConflictException(ALREADY_REVIEWED_MESSAGE);
        }
        const changes = this.parseChanges(current.changes);
        const reviewNote = payload.reviewNote?.trim() || null;
        const settings = decision === 'approved' ? await this.getSettings(organizationId) : null;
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
                throw new common_1.ConflictException(ALREADY_REVIEWED_MESSAGE);
            if (decision !== 'approved')
                return { previousPhotoKey: null };
            const employee = await tx.attendanceEmployee.findUniqueOrThrow({
                where: { id: current.employeeId },
            });
            const warnings = computeRequestWarnings(changes, employee, settings.fieldModes);
            if (warnings.length && !payload.acknowledgeWarnings) {
                throw new common_1.ConflictException(`Check before approving: ${describeWarnings(warnings)}. Approve again to confirm.`);
            }
            const data = {};
            for (const c of changes) {
                if (exports.SELF_SERVICE_TEXT_FIELDS.includes(c.field))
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
            title: decision === 'approved'
                ? 'Profile change approved'
                : 'Profile change rejected',
            body: decision === 'approved'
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
    async bulkApprove(organizationId, reviewerUserId, ids) {
        const result = {
            approved: [],
            skipped: [],
        };
        for (const id of [...new Set(ids)]) {
            try {
                await this.review(organizationId, id, reviewerUserId, 'approved', {
                    acknowledgeWarnings: false,
                });
                result.approved.push(id);
            }
            catch (error) {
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
    async recordHrEdit(input) {
        if (!input.changes.length || !input.actorUserId)
            return;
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
        }
        catch (err) {
            this.logger.warn(`recordHrEdit failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    // ── helpers ───────────────────────────────────────────────────────────────
    parseChanges(raw) {
        if (!Array.isArray(raw))
            return [];
        const out = [];
        for (const item of raw) {
            if (!item || typeof item !== 'object' || Array.isArray(item))
                continue;
            const rec = item;
            const field = rec.field;
            const parsed = types_1.profileChangeFieldSchema.safeParse(field);
            if (!parsed.success)
                continue;
            out.push({
                field: parsed.data,
                from: typeof rec.from === 'string' ? rec.from : null,
                to: typeof rec.to === 'string' ? rec.to : null,
            });
        }
        return out;
    }
    async getOne(organizationId, id) {
        const row = await this.prisma.employeeProfileChangeRequest.findFirstOrThrow({
            where: { id, organizationId },
            include: { employee: { select: EMPLOYEE_SNAPSHOT_SELECT } },
        });
        const [mapped] = await this.mapMany(organizationId, [row], null);
        return mapped;
    }
    async mapMany(organizationId, rows, fieldModes) {
        const parsed = new Map(rows.map((r) => [r.id, this.parseChanges(r.changes)]));
        const managerIds = [...parsed.values()].flatMap((changes) => changes
            .filter((c) => c.field === 'manager')
            .flatMap((c) => [c.from, c.to]));
        const userIds = [
            ...new Set([
                ...rows.flatMap((r) => [r.requestedByUserId, r.reviewedByUserId]),
                ...managerIds,
            ].filter((v) => Boolean(v))),
        ];
        const users = userIds.length
            ? await this.prisma.user.findMany({
                where: { organizationId, id: { in: userIds } },
                select: { id: true, name: true },
            })
            : [];
        const names = new Map(users.map((u) => [u.id, u.name]));
        return rows.map((row) => {
            const status = STATUSES.includes(row.status)
                ? row.status
                : 'pending';
            const raw = parsed.get(row.id) ?? [];
            const managerName = (id) => id ? (names.get(id) ?? 'Former user') : null;
            const changes = raw.map((c) => c.field === 'manager'
                ? { ...c, from: managerName(c.from), to: managerName(c.to) }
                : c);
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
                warnings: status === 'pending' && fieldModes
                    ? computeRequestWarnings(raw, row.employee, fieldModes)
                    : [],
            };
        });
    }
};
exports.EmployeeSelfServiceService = EmployeeSelfServiceService;
exports.EmployeeSelfServiceService = EmployeeSelfServiceService = EmployeeSelfServiceService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        object_storage_service_1.ObjectStorageService,
        notifications_service_1.NotificationsService])
], EmployeeSelfServiceService);
