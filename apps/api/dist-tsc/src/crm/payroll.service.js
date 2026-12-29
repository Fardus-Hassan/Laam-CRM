"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const leave_util_1 = require("./leave.util");
const attendance_service_1 = require("./attendance.service");
const leave_service_1 = require("./leave.service");
const late_sms_util_1 = require("./late-sms.util");
const payroll_line_calc_util_1 = require("./payroll-line-calc.util");
const payroll_activity_service_1 = require("./payroll-activity.service");
const payroll_bank_file_util_1 = require("./payroll-bank-file.util");
const payroll_loan_service_1 = require("./payroll-loan.service");
const payroll_salary_sheet_util_1 = require("./payroll-salary-sheet.util");
const roster_schedule_1 = require("./roster-schedule");
function parseSalaryStructure(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const o = raw;
    const basicPercent = Number(o.basicPercent);
    const remainderAllowanceTypeId = typeof o.remainderAllowanceTypeId === 'string' ? o.remainderAllowanceTypeId : '';
    if (!Number.isFinite(basicPercent) || basicPercent <= 0 || !remainderAllowanceTypeId) {
        return null;
    }
    const items = [];
    for (const it of Array.isArray(o.items) ? o.items : []) {
        if (!it || typeof it !== 'object')
            continue;
        const r = it;
        const mode = r.mode;
        const value = Number(r.value);
        if (typeof r.allowanceTypeId !== 'string' ||
            (mode !== 'percent_gross' && mode !== 'percent_basic' && mode !== 'fixed') ||
            !Number.isFinite(value) ||
            value < 0) {
            continue;
        }
        items.push({ allowanceTypeId: r.allowanceTypeId, mode, value });
    }
    return { enabled: o.enabled === true, basicPercent, items, remainderAllowanceTypeId };
}
function periodBounds(yearMonth, startDay) {
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
        throw new common_1.BadRequestException('yearMonth must be YYYY-MM');
    }
    return (0, types_1.payrollPeriodBounds)(yearMonth, startDay);
}
function profileDaysOr(profileDays, orgDays) {
    return profileDays != null && profileDays >= 1 ? profileDays : orgDays;
}
/** Runs saved before pay cycles existed covered the calendar month. */
function storedPeriodRange(row) {
    if (row.periodFrom && row.periodTo) {
        return { from: row.periodFrom, to: row.periodTo };
    }
    const calendar = (0, types_1.payrollPeriodBounds)(row.yearMonth, 1);
    return { from: calendar.from, to: calendar.to };
}
function addDays(ymd, days) {
    const d = new Date(`${ymd}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
function parseAllowancesJson(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            out[k] = { mode: 'fixed', amountBdt: v };
            continue;
        }
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            const obj = v;
            const mode = obj.mode === 'percent_basic' || obj.mode === 'percent_gross'
                ? obj.mode
                : 'fixed';
            const amountBdt = typeof obj.amountBdt === 'number' && Number.isFinite(obj.amountBdt)
                ? Math.max(0, obj.amountBdt)
                : 0;
            const percent = typeof obj.percent === 'number' && Number.isFinite(obj.percent)
                ? Math.min(100, Math.max(0, obj.percent))
                : undefined;
            out[k] = { mode, amountBdt, ...(percent !== undefined ? { percent } : {}) };
        }
    }
    return out;
}
const DEFAULT_ALLOWANCE_SEED = [
    { name: 'House rent', code: 'house_rent', sortOrder: 10 },
    { name: 'Medical', code: 'medical', sortOrder: 20 },
    { name: 'Conveyance', code: 'conveyance', sortOrder: 30 },
    { name: 'Lunch & snacks', code: 'lunch', sortOrder: 40 },
    { name: 'Other', code: 'other', sortOrder: 90 },
];
const DEFAULT_PAYROLL_SETTINGS = {
    deductionBase: 'basic',
    lwpDeductionBase: 'basic',
    workingDaysMode: 'fixed',
    fixedWorkingDays: 26,
    lateEveryDays: 3,
    lateDeductDays: 1,
    earlyLeaveEveryDays: 0,
    earlyLeaveDeductDays: 1,
    overtimeEnabled: false,
    overtimeGraceMinutes: 15,
    overtimeHoursPerDay: 8,
    overtimeMultiplier: 1.5,
    ppcRequireSeparateApprover: true,
    payrollRequireSeparateApprover: true,
    lateSmsEnabled: false,
    lateSmsMessage: types_1.DEFAULT_LATE_SMS_MESSAGE,
    payCycleStartDay: 1,
    salarySheetSignatures: types_1.DEFAULT_SALARY_SHEET_SIGNATURES,
};
const AUDIT_MAX_LINES = 60;
const SETTINGS_AUDIT_LABELS = {
    deductionBase: 'Cut from',
    workingDaysMode: 'Working days mode',
    fixedWorkingDays: 'Fixed working days',
    payCycleStartDay: 'Pay period start day',
    lateEveryDays: 'Late: every N days',
    lateDeductDays: 'Late: days cut',
    earlyLeaveEveryDays: 'Early leave: every N days',
    earlyLeaveDeductDays: 'Early leave: days cut',
    overtimeEnabled: 'Overtime',
    overtimeGraceMinutes: 'OT grace minutes',
    overtimeHoursPerDay: 'OT hours per day',
    overtimeMultiplier: 'OT multiplier',
    ppcRequireSeparateApprover: 'Staff purchase needs a second approver',
    payrollRequireSeparateApprover: 'Payroll needs a second approver',
    lateSmsEnabled: 'Late SMS',
    lateSmsMessage: 'Late SMS text',
    salarySheetSignatures: 'Salary sheet sign-off',
};
function parseSignatures(raw) {
    if (!Array.isArray(raw))
        return types_1.DEFAULT_SALARY_SHEET_SIGNATURES;
    const out = [];
    for (const item of raw) {
        const parsed = types_1.salarySheetSignatureSchema.safeParse(item);
        if (parsed.success)
            out.push(parsed.data);
    }
    return out;
}
/** Common Bangladesh salary-sheet extras. Rule-based ones start off so nothing changes pay until HR turns them on. */
const DEFAULT_PAY_ITEM_SEED = [
    { name: 'Increment', code: 'increment', kind: 'earning', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 10 },
    { name: 'Arrear', code: 'arrear', kind: 'earning', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 20 },
    { name: 'Mobile Bill', code: 'mobile_bill', kind: 'earning', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 30 },
    { name: 'TA/DA', code: 'ta_da', kind: 'earning', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 40 },
    { name: 'Tax', code: 'tax', kind: 'deduction', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 110 },
    { name: 'Loan', code: 'loan', kind: 'deduction', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 120 },
    { name: 'Advance', code: 'advance', kind: 'deduction', calcMode: 'manual', value: 0, minEarningsBdt: 0, isActive: true, sortOrder: 130 },
    { name: 'Provident Fund', code: 'pf', kind: 'deduction', calcMode: 'percent_basic', value: 0, minEarningsBdt: 0, isActive: false, sortOrder: 140 },
    { name: 'Revenue Stamp', code: 'revenue_stamp', kind: 'deduction', calcMode: 'fixed', value: 10, minEarningsBdt: 400, isActive: false, sortOrder: 150 },
];
function payItemRuleText(t) {
    switch (t.calcMode) {
        case 'manual':
            return 'Amount entered each month';
        case 'percent_basic':
            return `${t.value}% of basic`;
        case 'percent_gross':
            return `${t.value}% of gross`;
        case 'fixed':
            return t.minEarningsBdt > 0
                ? `Tk ${t.value} when earnings reach Tk ${t.minEarningsBdt}`
                : `Tk ${t.value} every month`;
    }
}
function parseLinePayItems(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const item of raw) {
        const parsed = types_1.payrollLinePayItemSchema.safeParse(item);
        if (parsed.success)
            out.push(parsed.data);
    }
    return out;
}
let PayrollService = class PayrollService {
    constructor(prisma, attendance, leave, activity, loans) {
        this.prisma = prisma;
        this.attendance = attendance;
        this.leave = leave;
        this.activity = activity;
        this.loans = loans;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    mapSettings(row) {
        return {
            deductionBase: row.deductionBase === 'gross' ? 'gross' : 'basic',
            lwpDeductionBase: row.lwpDeductionBase === 'gross' ? 'gross' : 'basic',
            workingDaysMode: row.workingDaysMode === 'calendar' ? 'calendar' : 'fixed',
            fixedWorkingDays: row.fixedWorkingDays,
            lateEveryDays: row.lateEveryDays,
            lateDeductDays: row.lateDeductDays,
            earlyLeaveEveryDays: row.earlyLeaveEveryDays,
            earlyLeaveDeductDays: row.earlyLeaveDeductDays,
            overtimeEnabled: row.overtimeEnabled,
            overtimeGraceMinutes: row.overtimeGraceMinutes,
            overtimeHoursPerDay: row.overtimeHoursPerDay,
            overtimeMultiplier: row.overtimeMultiplier,
            ppcRequireSeparateApprover: row.ppcRequireSeparateApprover,
            payrollRequireSeparateApprover: row.payrollRequireSeparateApprover ?? true,
            lateSmsEnabled: row.lateSmsEnabled ?? false,
            lateSmsMessage: row.lateSmsMessage?.trim() || types_1.DEFAULT_LATE_SMS_MESSAGE,
            payCycleStartDay: Math.min(28, Math.max(1, row.payCycleStartDay ?? 1)),
            salarySheetSignatures: parseSignatures(row.salarySheetSignatures),
            updatedAt: row.updatedAt?.toISOString(),
        };
    }
    /**
     * Late-salary cut for one employee this month. Same profile and rule as payroll.
     * Payroll still applies the cut when the month is generated.
     */
    async lateSalaryCut(organizationId, employeeId, yearMonth, lateCount) {
        const settings = await this.getSettings(organizationId);
        const range = await this.coveredRange(organizationId, yearMonth, settings);
        const orgDays = settings.workingDaysMode === 'calendar'
            ? range.days
            : settings.fixedWorkingDays || 26;
        const profile = await this.resolveProfileForMonth(organizationId, employeeId, range);
        if (!profile) {
            return {
                totalBdt: 0,
                thisLateBdt: 0,
                flatPerLateBdt: 0,
                hasSalary: false,
            };
        }
        const [allowanceTypes, salaryStructure] = await Promise.all([
            this.ensureAllowanceTypes(organizationId),
            this.activeSalaryStructure(organizationId),
        ]);
        const resolved = this.computeBreakdown(profile, allowanceTypes, salaryStructure);
        const expectedWorkingDays = profileDaysOr(profile.expectedWorkingDays, orgDays);
        const amounts = (0, late_sms_util_1.lateCutAmounts)({
            lateCount,
            basicBdt: resolved.basicBdt,
            allowancesBdt: resolved.total,
            expectedWorkingDays,
            latePenaltyFlatBdt: profile.latePenaltyBdt,
            settings,
        });
        return {
            ...amounts,
            flatPerLateBdt: profile.latePenaltyBdt,
            hasSalary: true,
        };
    }
    /** Pay period a work date falls in, with the dates that period actually covers. */
    async periodForDate(organizationId, workDate) {
        const settings = await this.getSettings(organizationId);
        const yearMonth = (0, types_1.payrollYearMonthForDate)(workDate, settings.payCycleStartDay);
        const range = await this.coveredRange(organizationId, yearMonth, settings);
        return { yearMonth, from: range.from, to: range.to };
    }
    /**
     * Dates a run for `yearMonth` covers. Starts the day after the last approved or paid
     * run, so moving the start day never counts a paid day twice.
     * `days` stays the full cycle length for the calendar day-rate.
     */
    async coveredRange(organizationId, yearMonth, settings) {
        const bounds = periodBounds(yearMonth, settings.payCycleStartDay);
        const locked = await this.prisma.payrollPeriod.findMany({
            where: { organizationId, status: { not: 'draft' } },
            select: { yearMonth: true, periodFrom: true, periodTo: true, status: true },
            orderBy: { yearMonth: 'desc' },
            take: 36,
        });
        const own = locked.find((row) => row.yearMonth === yearMonth);
        if (own)
            return { ...storedPeriodRange(own), days: bounds.days };
        let from = bounds.from;
        for (const row of locked) {
            const covered = storedPeriodRange(row);
            if (row.yearMonth < yearMonth) {
                if (covered.to >= from)
                    from = addDays(covered.to, 1);
            }
            else if (covered.from <= bounds.to) {
                throw new common_1.BadRequestException(`${yearMonth} (${bounds.from} to ${bounds.to}) overlaps ${row.yearMonth} payroll, already ${row.status} for ${covered.from} to ${covered.to}.`);
            }
        }
        if (from > bounds.to) {
            throw new common_1.BadRequestException(`${yearMonth} has no days left: ${bounds.from} to ${bounds.to} is already covered by an approved payroll.`);
        }
        return { from, to: bounds.to, days: bounds.days };
    }
    async getSettings(organizationId) {
        const row = await this.prisma.payrollOrgSettings.findUnique({
            where: { organizationId },
        });
        if (!row)
            return { ...DEFAULT_PAYROLL_SETTINGS };
        return this.mapSettings(row);
    }
    async updateSettings(organizationId, payload, actorUserId) {
        if (payload.workingDaysMode === 'fixed' && payload.fixedWorkingDays < 1) {
            throw new common_1.BadRequestException('fixedWorkingDays must be at least 1');
        }
        const before = await this.getSettings(organizationId);
        const row = await this.prisma.payrollOrgSettings.upsert({
            where: { organizationId },
            create: {
                organizationId,
                deductionBase: payload.deductionBase,
                workingDaysMode: payload.workingDaysMode,
                fixedWorkingDays: payload.fixedWorkingDays,
                lateEveryDays: payload.lateEveryDays,
                lateDeductDays: payload.lateDeductDays,
                earlyLeaveEveryDays: payload.earlyLeaveEveryDays,
                earlyLeaveDeductDays: payload.earlyLeaveDeductDays,
                overtimeEnabled: payload.overtimeEnabled,
                overtimeGraceMinutes: payload.overtimeGraceMinutes,
                overtimeHoursPerDay: payload.overtimeHoursPerDay,
                overtimeMultiplier: payload.overtimeMultiplier,
                ppcRequireSeparateApprover: payload.ppcRequireSeparateApprover,
                lateSmsEnabled: payload.lateSmsEnabled,
                lateSmsMessage: payload.lateSmsMessage.trim() || types_1.DEFAULT_LATE_SMS_MESSAGE,
                payCycleStartDay: payload.payCycleStartDay ?? 1,
                payrollRequireSeparateApprover: payload.payrollRequireSeparateApprover ?? true,
                ...(payload.salarySheetSignatures !== undefined
                    ? { salarySheetSignatures: payload.salarySheetSignatures }
                    : {}),
            },
            update: {
                deductionBase: payload.deductionBase,
                workingDaysMode: payload.workingDaysMode,
                fixedWorkingDays: payload.fixedWorkingDays,
                lateEveryDays: payload.lateEveryDays,
                lateDeductDays: payload.lateDeductDays,
                earlyLeaveEveryDays: payload.earlyLeaveEveryDays,
                earlyLeaveDeductDays: payload.earlyLeaveDeductDays,
                overtimeEnabled: payload.overtimeEnabled,
                overtimeGraceMinutes: payload.overtimeGraceMinutes,
                overtimeHoursPerDay: payload.overtimeHoursPerDay,
                overtimeMultiplier: payload.overtimeMultiplier,
                ppcRequireSeparateApprover: payload.ppcRequireSeparateApprover,
                lateSmsEnabled: payload.lateSmsEnabled,
                lateSmsMessage: payload.lateSmsMessage.trim() || types_1.DEFAULT_LATE_SMS_MESSAGE,
                ...(payload.payCycleStartDay !== undefined
                    ? { payCycleStartDay: payload.payCycleStartDay }
                    : {}),
                ...(payload.salarySheetSignatures !== undefined
                    ? { salarySheetSignatures: payload.salarySheetSignatures }
                    : {}),
                ...(payload.payrollRequireSeparateApprover !== undefined
                    ? { payrollRequireSeparateApprover: payload.payrollRequireSeparateApprover }
                    : {}),
            },
        });
        const after = this.mapSettings(row);
        const description = (0, payroll_activity_service_1.describeChanges)(before, after, SETTINGS_AUDIT_LABELS);
        if (description) {
            await this.activity.record({
                organizationId,
                entityType: 'settings',
                action: 'updated',
                label: 'Payroll rules changed',
                description,
                actorUserId,
            });
        }
        return after;
    }
    // ── Pay items (extra earnings / deductions on the salary sheet) ────────────
    mapPayItemType(row) {
        const calcMode = row.calcMode === 'percent_basic' ||
            row.calcMode === 'percent_gross' ||
            row.calcMode === 'fixed'
            ? row.calcMode
            : 'manual';
        return {
            id: row.id,
            name: row.name,
            kind: row.kind === 'deduction' ? 'deduction' : 'earning',
            calcMode,
            value: row.value,
            minEarningsBdt: row.minEarningsBdt,
            code: row.code,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    /** Seeds the default pay items once per org. Idempotent. */
    async ensurePayItemTypes(organizationId) {
        const count = await this.prisma.payrollPayItemType.count({
            where: { organizationId },
        });
        if (count > 0)
            return;
        await this.prisma.payrollPayItemType.createMany({
            data: DEFAULT_PAY_ITEM_SEED.map((s) => ({ organizationId, ...s })),
            skipDuplicates: true,
        });
    }
    async listPayItemTypes(organizationId, opts) {
        await this.ensurePayItemTypes(organizationId);
        const rows = await this.prisma.payrollPayItemType.findMany({
            where: {
                organizationId,
                ...(opts?.includeInactive ? {} : { isActive: true }),
            },
            orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
        });
        return rows.map((r) => this.mapPayItemType(r));
    }
    async assertPayItemNameFree(organizationId, name, exceptId) {
        const dup = await this.prisma.payrollPayItemType.findFirst({
            where: {
                organizationId,
                name: { equals: name, mode: 'insensitive' },
                ...(exceptId ? { id: { not: exceptId } } : {}),
            },
            select: { id: true },
        });
        if (dup)
            throw new common_1.BadRequestException(`Pay item "${name}" already exists`);
    }
    async createPayItemType(organizationId, payload, actorUserId) {
        await this.ensurePayItemTypes(organizationId);
        const activeCount = await this.prisma.payrollPayItemType.count({
            where: { organizationId, isActive: true },
        });
        if (activeCount >= types_1.PAYROLL_MAX_PAY_ITEM_TYPES) {
            throw new common_1.BadRequestException(`Maximum ${types_1.PAYROLL_MAX_PAY_ITEM_TYPES} active pay items. Turn one off first.`);
        }
        const name = payload.name.trim();
        await this.assertPayItemNameFree(organizationId, name);
        const maxSort = await this.prisma.payrollPayItemType.aggregate({
            where: { organizationId, kind: payload.kind },
            _max: { sortOrder: true },
        });
        const row = await this.prisma.payrollPayItemType.create({
            data: {
                organizationId,
                name,
                kind: payload.kind,
                calcMode: payload.calcMode,
                value: payload.value,
                minEarningsBdt: payload.minEarningsBdt,
                sortOrder: payload.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 10,
                isActive: true,
            },
        });
        const created = this.mapPayItemType(row);
        await this.activity.record({
            organizationId,
            entityType: 'pay_item_type',
            entityId: created.id,
            action: 'created',
            label: `Pay item added: ${created.name} (${created.kind})`,
            description: payItemRuleText(created),
            actorUserId,
        });
        return created;
    }
    async updatePayItemType(organizationId, id, payload, actorUserId) {
        const existing = await this.prisma.payrollPayItemType.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Pay item not found');
        const calcMode = payload.calcMode ?? existing.calcMode;
        const value = payload.value ?? existing.value;
        if (calcMode.startsWith('percent') && value > 100) {
            throw new common_1.BadRequestException('Percent must be 0–100');
        }
        const name = payload.name?.trim();
        if (name && name.toLowerCase() !== existing.name.toLowerCase()) {
            await this.assertPayItemNameFree(organizationId, name, id);
        }
        if (payload.isActive === true && !existing.isActive) {
            const activeCount = await this.prisma.payrollPayItemType.count({
                where: { organizationId, isActive: true },
            });
            if (activeCount >= types_1.PAYROLL_MAX_PAY_ITEM_TYPES) {
                throw new common_1.BadRequestException(`Maximum ${types_1.PAYROLL_MAX_PAY_ITEM_TYPES} active pay items. Turn one off first.`);
            }
        }
        const row = await this.prisma.payrollPayItemType.update({
            where: { id },
            data: {
                ...(name ? { name } : {}),
                ...(payload.calcMode !== undefined ? { calcMode: payload.calcMode } : {}),
                ...(payload.value !== undefined ? { value: payload.value } : {}),
                ...(payload.minEarningsBdt !== undefined
                    ? { minEarningsBdt: payload.minEarningsBdt }
                    : {}),
                ...(payload.sortOrder !== undefined ? { sortOrder: payload.sortOrder } : {}),
                ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
            },
        });
        const before = this.mapPayItemType(existing);
        const after = this.mapPayItemType(row);
        const description = (0, payroll_activity_service_1.describeChanges)(before, after, {
            name: 'Name',
            calcMode: 'Worked out as',
            value: 'Value',
            minEarningsBdt: 'Only if earnings ≥',
            isActive: 'Active',
        });
        if (description) {
            await this.activity.record({
                organizationId,
                entityType: 'pay_item_type',
                entityId: id,
                action: payload.isActive === undefined || payload.isActive === existing.isActive
                    ? 'updated'
                    : payload.isActive
                        ? 'activated'
                        : 'deactivated',
                label: `Pay item changed: ${after.name}`,
                description,
                actorUserId,
            });
        }
        return after;
    }
    async listPayItemEntries(organizationId, yearMonth) {
        periodBounds(yearMonth, 1);
        const rows = await this.prisma.payrollPayItemEntry.findMany({
            where: { organizationId, yearMonth },
            orderBy: [{ employeeId: 'asc' }],
        });
        return rows.map((r) => ({
            employeeId: r.employeeId,
            typeId: r.typeId,
            yearMonth: r.yearMonth,
            amountBdt: r.amountBdt,
            note: r.note,
            updatedAt: r.updatedAt.toISOString(),
        }));
    }
    /**
     * Monthly amounts for manual pay items. Amount 0 removes the entry.
     * Approved or paid months are locked; a draft must be regenerated to pick changes up.
     */
    async savePayItemEntries(organizationId, userId, payload, source = 'screen') {
        periodBounds(payload.yearMonth, 1);
        const period = await this.prisma.payrollPeriod.findUnique({
            where: {
                organizationId_yearMonth: { organizationId, yearMonth: payload.yearMonth },
            },
            select: { status: true },
        });
        if (period && period.status !== 'draft') {
            throw new common_1.BadRequestException(`${payload.yearMonth} payroll is already ${period.status}, so its amounts are locked.`);
        }
        if (payload.entries.length === 0) {
            return { saved: 0, removed: 0, needsRegenerate: false };
        }
        const typeIds = [...new Set(payload.entries.map((e) => e.typeId))];
        const employeeIds = [...new Set(payload.entries.map((e) => e.employeeId))];
        const [types, employees] = await Promise.all([
            this.prisma.payrollPayItemType.findMany({
                where: { organizationId, id: { in: typeIds } },
                select: { id: true, name: true, calcMode: true },
            }),
            this.prisma.attendanceEmployee.findMany({
                where: { organizationId, id: { in: employeeIds } },
                select: { id: true, name: true },
            }),
        ]);
        const typeById = new Map(types.map((t) => [t.id, t]));
        const employeeName = new Map(employees.map((e) => [e.id, e.name]));
        if (typeById.size !== typeIds.length) {
            throw new common_1.BadRequestException('One or more pay items do not exist');
        }
        const notManual = types.find((t) => t.calcMode !== 'manual');
        if (notManual) {
            throw new common_1.BadRequestException(`"${notManual.name}" is calculated automatically; it has no monthly amount to enter.`);
        }
        if (employees.length !== employeeIds.length) {
            throw new common_1.BadRequestException('One or more employees do not exist');
        }
        const existing = await this.prisma.payrollPayItemEntry.findMany({
            where: {
                organizationId,
                yearMonth: payload.yearMonth,
                employeeId: { in: employeeIds },
                typeId: { in: typeIds },
            },
            select: { employeeId: true, typeId: true, amountBdt: true },
        });
        const before = new Map(existing.map((e) => [`${e.employeeId}:${e.typeId}`, e.amountBdt]));
        let saved = 0;
        let removed = 0;
        const changeLines = [];
        await this.prisma.$transaction(async (tx) => {
            for (const e of payload.entries) {
                const amountBdt = (0, payroll_line_calc_util_1.roundMoney)(e.amountBdt);
                const previous = before.get(`${e.employeeId}:${e.typeId}`) ?? 0;
                if (amountBdt === previous)
                    continue;
                changeLines.push(`${employeeName.get(e.employeeId)} · ${typeById.get(e.typeId)?.name}: ${previous} → ${amountBdt}`);
                if (amountBdt <= 0) {
                    const res = await tx.payrollPayItemEntry.deleteMany({
                        where: {
                            organizationId,
                            employeeId: e.employeeId,
                            yearMonth: payload.yearMonth,
                            typeId: e.typeId,
                        },
                    });
                    removed += res.count;
                    continue;
                }
                await tx.payrollPayItemEntry.upsert({
                    where: {
                        organizationId_employeeId_yearMonth_typeId: {
                            organizationId,
                            employeeId: e.employeeId,
                            yearMonth: payload.yearMonth,
                            typeId: e.typeId,
                        },
                    },
                    create: {
                        organizationId,
                        employeeId: e.employeeId,
                        typeId: e.typeId,
                        yearMonth: payload.yearMonth,
                        amountBdt,
                        note: e.note?.trim() || null,
                        updatedByUserId: userId,
                    },
                    update: {
                        amountBdt,
                        note: e.note?.trim() || null,
                        updatedByUserId: userId,
                    },
                });
                saved += 1;
            }
            if (changeLines.length > 0) {
                const shown = changeLines.slice(0, AUDIT_MAX_LINES);
                await this.activity.record({
                    organizationId,
                    entityType: 'pay_item_entry',
                    yearMonth: payload.yearMonth,
                    action: source === 'excel' ? 'imported' : 'updated',
                    label: `${payload.yearMonth} monthly amounts ${source === 'excel' ? 'imported from Excel' : 'changed'} (${changeLines.length})`,
                    description: shown.join('\n') +
                        (changeLines.length > shown.length
                            ? `\n…and ${changeLines.length - shown.length} more`
                            : ''),
                    actorUserId: userId,
                }, tx);
            }
        });
        return {
            saved,
            removed,
            needsRegenerate: period?.status === 'draft' && changeLines.length > 0,
        };
    }
    /** Active pay item rules plus this month's manual amounts, by employee. */
    async loadPayItemsForMonth(organizationId, yearMonth) {
        await this.ensurePayItemTypes(organizationId);
        const [types, entries] = await Promise.all([
            this.prisma.payrollPayItemType.findMany({
                where: { organizationId, isActive: true },
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            }),
            this.prisma.payrollPayItemEntry.findMany({
                where: { organizationId, yearMonth },
                select: { employeeId: true, typeId: true, amountBdt: true },
            }),
        ]);
        const rules = types.map((t) => {
            const mapped = this.mapPayItemType(t);
            return {
                typeId: mapped.id,
                name: mapped.name,
                kind: mapped.kind,
                calcMode: mapped.calcMode,
                value: mapped.value,
                minEarningsBdt: mapped.minEarningsBdt,
            };
        });
        const manualByEmployee = new Map();
        for (const e of entries) {
            const row = manualByEmployee.get(e.employeeId) ?? {};
            row[e.typeId] = e.amountBdt;
            manualByEmployee.set(e.employeeId, row);
        }
        return { rules, manualByEmployee };
    }
    mapAllowanceType(row) {
        return {
            id: row.id,
            name: row.name,
            code: row.code,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    /** Ensure org has default allowance types (House, Medical, …). Idempotent. */
    async ensureAllowanceTypes(organizationId) {
        const existing = await this.prisma.payrollAllowanceType.findMany({
            where: { organizationId },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
        if (existing.length > 0) {
            return existing.map((r) => this.mapAllowanceType(r));
        }
        await this.prisma.payrollAllowanceType.createMany({
            data: DEFAULT_ALLOWANCE_SEED.map((s) => ({
                organizationId,
                name: s.name,
                code: s.code,
                sortOrder: s.sortOrder,
                isActive: true,
            })),
        });
        const rows = await this.prisma.payrollAllowanceType.findMany({
            where: { organizationId },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
        return rows.map((r) => this.mapAllowanceType(r));
    }
    async listAllowanceTypes(organizationId, opts) {
        await this.ensureAllowanceTypes(organizationId);
        const rows = await this.prisma.payrollAllowanceType.findMany({
            where: {
                organizationId,
                ...(opts?.includeInactive ? {} : { isActive: true }),
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
        return rows.map((r) => this.mapAllowanceType(r));
    }
    async createAllowanceType(organizationId, payload) {
        await this.ensureAllowanceTypes(organizationId);
        const activeCount = await this.prisma.payrollAllowanceType.count({
            where: { organizationId, isActive: true },
        });
        if (activeCount >= types_1.PAYROLL_MAX_ALLOWANCE_TYPES) {
            throw new common_1.BadRequestException(`Maximum ${types_1.PAYROLL_MAX_ALLOWANCE_TYPES} active allowance types per organization`);
        }
        const name = payload.name.trim();
        const dup = await this.prisma.payrollAllowanceType.findFirst({
            where: { organizationId, name: { equals: name, mode: 'insensitive' } },
        });
        if (dup)
            throw new common_1.BadRequestException('Allowance type name already exists');
        const maxSort = await this.prisma.payrollAllowanceType.aggregate({
            where: { organizationId },
            _max: { sortOrder: true },
        });
        const row = await this.prisma.payrollAllowanceType.create({
            data: {
                organizationId,
                name,
                code: payload.code?.trim() || null,
                sortOrder: payload.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 10,
                isActive: true,
            },
        });
        return this.mapAllowanceType(row);
    }
    async updateAllowanceType(organizationId, id, payload) {
        const existing = await this.prisma.payrollAllowanceType.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.BadRequestException('Allowance type not found');
        if (payload.name !== undefined) {
            const name = payload.name.trim();
            const dup = await this.prisma.payrollAllowanceType.findFirst({
                where: {
                    organizationId,
                    name: { equals: name, mode: 'insensitive' },
                    NOT: { id },
                },
            });
            if (dup)
                throw new common_1.BadRequestException('Allowance type name already exists');
        }
        if (payload.isActive === false && existing.isActive) {
            await this.assertNotInStructure(organizationId, id);
        }
        if (payload.isActive === true && !existing.isActive) {
            const activeCount = await this.prisma.payrollAllowanceType.count({
                where: { organizationId, isActive: true },
            });
            if (activeCount >= types_1.PAYROLL_MAX_ALLOWANCE_TYPES) {
                throw new common_1.BadRequestException(`Maximum ${types_1.PAYROLL_MAX_ALLOWANCE_TYPES} active allowance types per organization`);
            }
        }
        const row = await this.prisma.payrollAllowanceType.update({
            where: { id },
            data: {
                ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
                ...(payload.code !== undefined
                    ? { code: payload.code?.trim() || null }
                    : {}),
                ...(payload.sortOrder !== undefined ? { sortOrder: payload.sortOrder } : {}),
                ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
            },
        });
        return this.mapAllowanceType(row);
    }
    // ── Org salary structure ──────────────────────────────────────────────────
    async loadStoredStructure(organizationId) {
        const row = await this.prisma.payrollOrgSettings.findUnique({
            where: { organizationId },
            select: {
                salaryStructureJson: true,
                salaryStructureUpdatedAt: true,
                salaryStructureUpdatedByUserId: true,
            },
        });
        return { row, stored: parseSalaryStructure(row?.salaryStructureJson) };
    }
    /** Active structure rule, or null when HR has not turned it on. */
    async activeSalaryStructure(organizationId) {
        const { stored } = await this.loadStoredStructure(organizationId);
        return stored?.enabled ? stored : null;
    }
    async getSalaryStructure(organizationId) {
        const types = await this.ensureAllowanceTypes(organizationId);
        const { row, stored } = await this.loadStoredStructure(organizationId);
        const fallbackRemainder = types.find((t) => t.isActive && t.code === 'other')?.id ??
            types.find((t) => t.isActive)?.id ??
            null;
        const updatedBy = row?.salaryStructureUpdatedByUserId
            ? await this.prisma.user.findFirst({
                where: { id: row.salaryStructureUpdatedByUserId, organizationId },
                select: { name: true },
            })
            : null;
        const rule = stored ?? {
            basicPercent: 50,
            items: [],
            remainderAllowanceTypeId: fallbackRemainder ?? '',
        };
        return {
            enabled: stored?.enabled ?? false,
            basicPercent: rule.basicPercent,
            items: rule.items,
            remainderAllowanceTypeId: rule.remainderAllowanceTypeId || fallbackRemainder,
            minGrossBdt: (0, payroll_line_calc_util_1.minGrossForSalaryStructure)(rule),
            updatedAt: row?.salaryStructureUpdatedAt?.toISOString() ?? null,
            updatedByName: updatedBy?.name ?? null,
        };
    }
    async saveSalaryStructure(organizationId, userId, payload) {
        const types = await this.ensureAllowanceTypes(organizationId);
        const activeIds = new Set(types.filter((t) => t.isActive).map((t) => t.id));
        for (const id of [
            payload.remainderAllowanceTypeId,
            ...payload.items.map((i) => i.allowanceTypeId),
        ]) {
            if (!activeIds.has(id)) {
                throw new common_1.BadRequestException('An allowance in the structure is missing or hidden — refresh and pick again');
            }
        }
        const rule = {
            basicPercent: payload.basicPercent,
            items: payload.items.map((i) => ({
                allowanceTypeId: i.allowanceTypeId,
                mode: i.mode,
                value: i.value,
            })),
            remainderAllowanceTypeId: payload.remainderAllowanceTypeId,
        };
        if ((0, payroll_line_calc_util_1.minGrossForSalaryStructure)(rule) === null) {
            throw new common_1.BadRequestException('Percentages add up to more than 100% of gross — lower basic or allowance percents');
        }
        const profiles = await this.prisma.employeeSalaryProfile.findMany({
            where: { organizationId },
            include: { employee: { select: { name: true } } },
        });
        if (payload.enabled) {
            const tooLow = [];
            for (const p of profiles) {
                const b = this.computeBreakdown(p, types, rule);
                if (b.remainderBdt < 0)
                    tooLow.push(`${p.employee.name} (${b.grossBdt})`);
            }
            if (tooLow.length) {
                throw new common_1.BadRequestException(`Gross is too low for this structure for ${tooLow.length} employee(s): ${tooLow
                    .slice(0, 5)
                    .join(', ')}${tooLow.length > 5 ? '…' : ''}. Lower fixed amounts or raise their gross.`);
            }
        }
        const json = { enabled: payload.enabled, ...rule };
        await this.prisma.payrollOrgSettings.upsert({
            where: { organizationId },
            create: {
                organizationId,
                salaryStructureJson: json,
                salaryStructureUpdatedAt: new Date(),
                salaryStructureUpdatedByUserId: userId,
            },
            update: {
                salaryStructureJson: json,
                salaryStructureUpdatedAt: new Date(),
                salaryStructureUpdatedByUserId: userId,
            },
        });
        return {
            structure: await this.getSalaryStructure(organizationId),
            profilesAffected: payload.enabled ? profiles.length : 0,
        };
    }
    // ── Employee self-service salary (gross only, structure mode) ─────────────
    async selfServiceSalaryContext(organizationId, employeeId) {
        const [types, rule, profile] = await Promise.all([
            this.ensureAllowanceTypes(organizationId),
            this.activeSalaryStructure(organizationId),
            this.prisma.employeeSalaryProfile.findFirst({
                where: { organizationId, employeeId },
                orderBy: { effectiveFrom: 'desc' },
            }),
        ]);
        const blockedReason = !profile
            ? 'HR has not set up your salary yet — ask HR'
            : !rule
                ? 'Salary structure is off — ask HR to change your salary'
                : null;
        const grossBdt = profile ? this.computeBreakdown(profile, types, rule).grossBdt : null;
        return { types, rule, profile, grossBdt, blockedReason };
    }
    async getSelfServiceSalary(organizationId, employeeId) {
        const { grossBdt, blockedReason } = await this.selfServiceSalaryContext(organizationId, employeeId);
        return { grossBdt, blockedReason };
    }
    async selfServiceSalaryBlockedReason(organizationId, employeeId, grossBdt) {
        const { rule, blockedReason } = await this.selfServiceSalaryContext(organizationId, employeeId);
        if (blockedReason || !rule)
            return blockedReason;
        if ((0, payroll_line_calc_util_1.applySalaryStructure)(grossBdt, rule).remainderBdt < 0) {
            const min = (0, payroll_line_calc_util_1.minGrossForSalaryStructure)(rule);
            return `Gross ${grossBdt} is too low for the salary structure${min ? ` — minimum is ${min}` : ''}`;
        }
        return null;
    }
    /** Updates the employee's current salary profile with a new gross. */
    async setGrossFromSelfService(organizationId, employeeId, grossBdt) {
        const { types, rule, profile, grossBdt: from, blockedReason } = await this.selfServiceSalaryContext(organizationId, employeeId);
        if (blockedReason || !rule || !profile) {
            throw new common_1.BadRequestException(blockedReason ?? 'Salary cannot be changed right now');
        }
        const saved = await this.upsertStructuredProfile(organizationId, {
            employeeId,
            basicBdt: 0,
            grossBdt,
            expectedWorkingDays: profile.expectedWorkingDays,
            latePenaltyBdt: profile.latePenaltyBdt,
            effectiveFrom: profile.effectiveFrom,
            effectiveTo: profile.effectiveTo,
            notes: profile.notes,
        }, types, rule);
        return { from, to: saved.grossBdt };
    }
    async assertNotInStructure(organizationId, allowanceTypeId) {
        const { stored } = await this.loadStoredStructure(organizationId);
        if (!stored?.enabled)
            return;
        if (stored.remainderAllowanceTypeId === allowanceTypeId ||
            stored.items.some((i) => i.allowanceTypeId === allowanceTypeId)) {
            throw new common_1.BadRequestException('This allowance is used in the salary structure — remove it there first');
        }
    }
    async deleteAllowanceType(organizationId, id) {
        const existing = await this.prisma.payrollAllowanceType.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.BadRequestException('Allowance type not found');
        await this.assertNotInStructure(organizationId, id);
        // Soft-deactivate (keeps historical profile JSON keys meaningful)
        await this.prisma.payrollAllowanceType.update({
            where: { id },
            data: { isActive: false },
        });
    }
    /**
     * Resolve named allowance lines for a profile.
     * Prefers allowancesJson; falls back to legacy columns mapped onto seeded types.
     * Percent modes resolve against basicBdt / contractualGrossBdt.
     */
    resolveAllowances(profile, types, bases) {
        const json = parseAllowancesJson(profile.allowancesJson);
        const hasJson = Object.keys(json).length > 0;
        const legacyByCode = {
            house_rent: profile.houseRentBdt,
            medical: profile.medicalBdt,
            conveyance: profile.conveyanceBdt,
            lunch: profile.lunchBdt,
            other: profile.otherAllowanceBdt,
        };
        const resolveEntry = (entry, legacyAmount) => {
            if (!entry) {
                return {
                    allowanceTypeId: '',
                    amountBdt: Math.max(0, legacyAmount),
                    mode: 'fixed',
                    rawAmount: Math.max(0, legacyAmount),
                };
            }
            if (entry.mode === 'percent_basic') {
                const pct = entry.percent ?? 0;
                const amount = (0, payroll_line_calc_util_1.roundMoney)((bases.basicBdt * pct) / 100);
                return {
                    allowanceTypeId: '',
                    amountBdt: amount,
                    mode: 'percent_basic',
                    percent: pct,
                    rawAmount: amount,
                };
            }
            if (entry.mode === 'percent_gross') {
                const pct = entry.percent ?? 0;
                const amount = (0, payroll_line_calc_util_1.roundMoney)((bases.grossBdt * pct) / 100);
                return {
                    allowanceTypeId: '',
                    amountBdt: amount,
                    mode: 'percent_gross',
                    percent: pct,
                    rawAmount: amount,
                };
            }
            return {
                allowanceTypeId: '',
                amountBdt: Math.max(0, entry.amountBdt),
                mode: 'fixed',
                rawAmount: Math.max(0, entry.amountBdt),
            };
        };
        const byTypeId = {};
        const lines = [];
        for (const t of types.filter((x) => x.isActive)) {
            let resolved;
            if (hasJson && json[t.id] !== undefined) {
                const r = resolveEntry(json[t.id], 0);
                resolved = {
                    allowanceTypeId: t.id,
                    name: t.name,
                    amountBdt: r.amountBdt,
                    mode: r.mode,
                    ...(r.percent !== undefined ? { percent: r.percent } : {}),
                };
            }
            else if (!hasJson && t.code && legacyByCode[t.code] !== undefined) {
                resolved = {
                    allowanceTypeId: t.id,
                    name: t.name,
                    amountBdt: Math.max(0, legacyByCode[t.code] ?? 0),
                    mode: 'fixed',
                };
            }
            else if (hasJson) {
                const r = resolveEntry(json[t.id], 0);
                resolved = {
                    allowanceTypeId: t.id,
                    name: t.name,
                    amountBdt: r.amountBdt,
                    mode: r.mode,
                    ...(r.percent !== undefined ? { percent: r.percent } : {}),
                };
            }
            else {
                resolved = {
                    allowanceTypeId: t.id,
                    name: t.name,
                    amountBdt: 0,
                    mode: 'fixed',
                };
            }
            byTypeId[t.id] = resolved.amountBdt;
            if (resolved.amountBdt > 0 || hasJson) {
                lines.push(resolved);
            }
        }
        // Include orphan JSON keys (type deactivated) so totals stay honest
        if (hasJson) {
            const activeIds = new Set(types.filter((t) => t.isActive).map((t) => t.id));
            for (const [typeId, entry] of Object.entries(json)) {
                if (activeIds.has(typeId))
                    continue;
                const inactive = types.find((t) => t.id === typeId);
                const r = resolveEntry(entry, 0);
                if (r.amountBdt > 0) {
                    lines.push({
                        allowanceTypeId: typeId,
                        name: inactive?.name ?? 'Inactive allowance',
                        amountBdt: r.amountBdt,
                        mode: r.mode,
                        ...(r.percent !== undefined ? { percent: r.percent } : {}),
                    });
                    byTypeId[typeId] = r.amountBdt;
                }
            }
        }
        const total = (0, payroll_line_calc_util_1.roundMoney)(lines.reduce((s, l) => s + l.amountBdt, 0));
        return { lines, total, byTypeId };
    }
    resolveBasicAndGross(row) {
        return (0, payroll_line_calc_util_1.resolveBasicFromGross)(row);
    }
    /**
     * Basic + allowance lines for a profile. With an active org structure the
     * split is always derived from the profile's gross (legacy profiles without a
     * contractual gross use basic + allowances as their gross, so totals hold).
     */
    computeBreakdown(row, types, rule) {
        const { basicBdt, contractualGrossBdt } = this.resolveBasicAndGross(row);
        const resolved = this.resolveAllowances(row, types, {
            basicBdt,
            grossBdt: contractualGrossBdt > 0 ? contractualGrossBdt : basicBdt,
        });
        const legacyGross = contractualGrossBdt > 0
            ? contractualGrossBdt
            : (0, payroll_line_calc_util_1.roundMoney)(basicBdt + resolved.total);
        if (!rule) {
            return {
                basicBdt,
                grossBdt: legacyGross,
                lines: resolved.lines,
                total: resolved.total,
                byTypeId: resolved.byTypeId,
                structured: false,
                remainderBdt: 0,
            };
        }
        const split = (0, payroll_line_calc_util_1.applySalaryStructure)(legacyGross, rule);
        const nameOf = (id) => types.find((t) => t.id === id)?.name ?? 'Allowance';
        const lines = split.allowances.map((a) => ({
            allowanceTypeId: a.allowanceTypeId,
            name: nameOf(a.allowanceTypeId),
            amountBdt: a.amountBdt,
            mode: a.mode,
            ...(a.percent !== undefined ? { percent: a.percent } : {}),
        }));
        return {
            basicBdt: split.basicBdt,
            grossBdt: split.grossBdt,
            lines,
            total: split.allowancesTotalBdt,
            byTypeId: Object.fromEntries(lines.map((l) => [l.allowanceTypeId, l.amountBdt])),
            structured: true,
            remainderBdt: split.remainderBdt,
        };
    }
    mapProfile(row, types, rule = null) {
        const b = this.computeBreakdown(row, types, rule);
        return {
            id: row.id,
            employeeId: row.employeeId,
            employeeName: row.employee.name,
            employeeCode: row.employee.employeeCode,
            department: row.employee.department,
            basicBdt: b.basicBdt,
            basicPercent: rule ? rule.basicPercent : row.basicPercent ?? null,
            houseRentBdt: row.houseRentBdt,
            medicalBdt: row.medicalBdt,
            conveyanceBdt: row.conveyanceBdt,
            lunchBdt: row.lunchBdt,
            otherAllowanceBdt: row.otherAllowanceBdt,
            allowances: b.lines,
            allowancesTotalBdt: b.total,
            grossBdt: b.grossBdt,
            expectedWorkingDays: row.expectedWorkingDays,
            latePenaltyBdt: row.latePenaltyBdt,
            effectiveFrom: row.effectiveFrom,
            effectiveTo: row.effectiveTo,
            notes: row.notes,
            structured: b.structured,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    mapLine(row) {
        return {
            id: row.id,
            employeeId: row.employeeId,
            userId: row.userId,
            employeeName: row.employeeName,
            employeeCode: row.employeeCode,
            department: row.department,
            basicBdt: row.basicBdt,
            allowancesBdt: row.allowancesBdt,
            incentiveBdt: row.incentiveBdt,
            attendanceBonusBdt: row.attendanceBonusBdt,
            specialBonusBdt: row.specialBonusBdt,
            absentDays: row.absentDays,
            notEmployedDays: row.notEmployedDays ?? 0,
            unpaidLeaveDays: row.unpaidLeaveDays,
            lateCount: row.lateCount,
            earlyLeaveCount: row.earlyLeaveCount,
            expectedWorkingDays: row.expectedWorkingDays,
            absentDeductionBdt: row.absentDeductionBdt,
            notEmployedDeductionBdt: row.notEmployedDeductionBdt ?? 0,
            unpaidLeaveDeductionBdt: row.unpaidLeaveDeductionBdt,
            latePenaltyBdt: row.latePenaltyBdt,
            earlyLeaveDeductionBdt: row.earlyLeaveDeductionBdt ?? 0,
            overtimeMinutes: row.overtimeMinutes ?? 0,
            overtimePayBdt: row.overtimePayBdt ?? 0,
            productPurchaseDeductionBdt: row.productPurchaseDeductionBdt ?? 0,
            otherEarningsBdt: row.otherEarningsBdt ?? 0,
            otherDeductionsBdt: row.otherDeductionsBdt ?? 0,
            payItems: parseLinePayItems(row.payItems),
            grossBdt: row.grossBdt,
            deductionsBdt: row.deductionsBdt,
            netBdt: row.netBdt,
            breakdown: row.breakdown && typeof row.breakdown === 'object'
                ? row.breakdown
                : null,
        };
    }
    mapPeriod(row, withLines = false) {
        const covered = storedPeriodRange(row);
        return {
            id: row.id,
            yearMonth: row.yearMonth,
            periodFrom: covered.from,
            periodTo: covered.to,
            status: row.status,
            totalGrossBdt: row.totalGrossBdt,
            totalDeductionsBdt: row.totalDeductionsBdt,
            totalIncentiveBdt: row.totalIncentiveBdt,
            totalNetBdt: row.totalNetBdt,
            lineCount: row.lineCount,
            calculatedAt: row.calculatedAt.toISOString(),
            generatedByUserId: row.generatedByUserId ?? null,
            generatedByName: row.generatedByName ?? null,
            approvedAt: row.approvedAt?.toISOString() ?? null,
            approvedByName: row.approvedByName,
            paidAt: row.paidAt?.toISOString() ?? null,
            paidByName: row.paidByName,
            notes: row.notes,
            lines: withLines && row.lines ? row.lines.map((l) => this.mapLine(l)) : undefined,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async listProfiles(organizationId, query = {}) {
        const types = await this.ensureAllowanceTypes(organizationId);
        const q = query.q?.trim();
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));
        const paginate = query.page != null || query.pageSize != null || Boolean(q);
        const where = {
            organizationId,
            ...(query.employeeId ? { employeeId: query.employeeId } : {}),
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
                                employeeCode: { contains: q, mode: 'insensitive' },
                            },
                        },
                        {
                            employee: {
                                department: { contains: q, mode: 'insensitive' },
                            },
                        },
                    ],
                }
                : {}),
        };
        const dir = query.sortDesc ? 'desc' : 'asc';
        const sortByAllowances = query.sortBy === 'allowances';
        const profileInclude = {
            employee: {
                select: { name: true, employeeCode: true, department: true },
            },
        };
        const orderBy = query.sortBy === 'employee'
            ? [{ employee: { name: dir } }, { effectiveFrom: 'desc' }]
            : query.sortBy === 'basic'
                ? [{ basicBdt: dir }, { employee: { name: 'asc' } }]
                : query.sortBy === 'gross'
                    ? [{ grossBdt: dir }, { employee: { name: 'asc' } }]
                    : query.sortBy === 'from'
                        ? [{ effectiveFrom: dir }, { employee: { name: 'asc' } }]
                        : [
                            { employee: { name: 'asc' } },
                            { effectiveFrom: 'desc' },
                        ];
        // Allowances total is computed from JSON — sort in memory, then page.
        if (sortByAllowances) {
            const [total, rows] = await Promise.all([
                this.prisma.employeeSalaryProfile.count({ where }),
                this.prisma.employeeSalaryProfile.findMany({
                    where,
                    include: profileInclude,
                    orderBy: [
                        { employee: { name: 'asc' } },
                        { effectiveFrom: 'desc' },
                    ],
                }),
            ]);
            const rule = await this.activeSalaryStructure(organizationId);
            const sign = query.sortDesc ? -1 : 1;
            const sorted = rows
                .map((r) => this.mapProfile(r, types, rule))
                .sort((a, b) => sign * (a.allowancesTotalBdt - b.allowancesTotalBdt) ||
                a.employeeName.localeCompare(b.employeeName));
            if (!paginate)
                return sorted;
            const start = (page - 1) * pageSize;
            return {
                items: sorted.slice(start, start + pageSize),
                total,
                page,
                pageSize,
            };
        }
        const [total, rows] = await Promise.all([
            this.prisma.employeeSalaryProfile.count({ where }),
            this.prisma.employeeSalaryProfile.findMany({
                where,
                include: profileInclude,
                orderBy,
                ...(paginate
                    ? { skip: (page - 1) * pageSize, take: pageSize }
                    : {}),
            }),
        ]);
        const rule = await this.activeSalaryStructure(organizationId);
        const items = rows.map((r) => this.mapProfile(r, types, rule));
        if (!paginate)
            return items;
        return { items, total, page, pageSize };
    }
    async listPeriodLines(organizationId, query) {
        const period = await this.prisma.payrollPeriod.findUnique({
            where: {
                organizationId_yearMonth: {
                    organizationId,
                    yearMonth: query.yearMonth,
                },
            },
            select: { id: true },
        });
        if (!period)
            throw new common_1.NotFoundException('Payroll period not found');
        const q = query.q?.trim();
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 25));
        const where = {
            organizationId,
            periodId: period.id,
            ...(q
                ? {
                    OR: [
                        { employeeName: { contains: q, mode: 'insensitive' } },
                        { employeeCode: { contains: q, mode: 'insensitive' } },
                        { department: { contains: q, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const dir = query.sortDesc ? 'desc' : 'asc';
        const orderBy = query.sortBy === 'basic'
            ? [{ basicBdt: dir }, { employeeName: 'asc' }]
            : query.sortBy === 'allowances'
                ? [{ allowancesBdt: dir }, { employeeName: 'asc' }]
                : query.sortBy === 'deductions'
                    ? [{ deductionsBdt: dir }, { employeeName: 'asc' }]
                    : query.sortBy === 'net'
                        ? [{ netBdt: dir }, { employeeName: 'asc' }]
                        : [{ employeeName: dir }];
        const [total, rows] = await Promise.all([
            this.prisma.payrollLine.count({ where }),
            this.prisma.payrollLine.findMany({
                where,
                orderBy,
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((l) => this.mapLine(l)),
            total,
            page,
            pageSize,
        };
    }
    /** Removes one salary version. Past payslips keep their saved amounts. */
    async deleteProfile(organizationId, id) {
        const existing = await this.prisma.employeeSalaryProfile.findFirst({
            where: { id, organizationId },
            select: {
                id: true,
                employeeId: true,
                effectiveFrom: true,
                employee: { select: { name: true } },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Salary profile not found');
        await this.prisma.employeeSalaryProfile.delete({ where: { id: existing.id } });
        return { ok: true };
    }
    async upsertProfile(organizationId, payload) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: payload.employeeId, organizationId },
            select: {
                id: true,
                name: true,
                employeeCode: true,
                department: true,
            },
        });
        if (!emp)
            throw new common_1.BadRequestException('Employee not found');
        if (payload.effectiveTo && payload.effectiveTo < payload.effectiveFrom) {
            throw new common_1.BadRequestException('effectiveTo must be on/after effectiveFrom');
        }
        const types = await this.ensureAllowanceTypes(organizationId);
        const activeTypes = types.filter((t) => t.isActive);
        const activeIds = new Set(activeTypes.map((t) => t.id));
        const rule = await this.activeSalaryStructure(organizationId);
        if (rule) {
            return this.upsertStructuredProfile(organizationId, payload, types, rule);
        }
        const contractualGrossBdt = Math.max(0, payload.grossBdt ?? 0);
        const basicPercent = payload.basicPercent === null || payload.basicPercent === undefined
            ? null
            : payload.basicPercent;
        const derivedBasic = contractualGrossBdt > 0 && basicPercent != null
            ? (0, payroll_line_calc_util_1.roundMoney)((contractualGrossBdt * basicPercent) / 100)
            : payload.basicBdt;
        let allowancesJson = null;
        let houseRentBdt = payload.houseRentBdt ?? 0;
        let medicalBdt = payload.medicalBdt ?? 0;
        let conveyanceBdt = payload.conveyanceBdt ?? 0;
        let lunchBdt = payload.lunchBdt ?? 0;
        let otherAllowanceBdt = payload.otherAllowanceBdt ?? 0;
        if (payload.allowances && payload.allowances.length > 0) {
            allowancesJson = {};
            for (const a of payload.allowances) {
                if (!activeIds.has(a.allowanceTypeId)) {
                    throw new common_1.BadRequestException(`Unknown or inactive allowance type: ${a.allowanceTypeId}`);
                }
                const mode = a.mode ?? 'fixed';
                if (mode === 'percent_basic' || mode === 'percent_gross') {
                    allowancesJson[a.allowanceTypeId] = {
                        mode,
                        amountBdt: 0,
                        percent: a.percent ?? 0,
                    };
                }
                else {
                    allowancesJson[a.allowanceTypeId] = {
                        mode: 'fixed',
                        amountBdt: Math.max(0, a.amountBdt ?? 0),
                    };
                }
            }
            // Keep legacy columns synced with resolved fixed amounts (compat / reports)
            const resolvedPreview = this.resolveAllowances({
                houseRentBdt,
                medicalBdt,
                conveyanceBdt,
                lunchBdt,
                otherAllowanceBdt,
                allowancesJson,
            }, activeTypes, {
                basicBdt: derivedBasic,
                grossBdt: contractualGrossBdt > 0 ? contractualGrossBdt : derivedBasic,
            });
            const byCode = Object.fromEntries(activeTypes.filter((t) => t.code).map((t) => [t.code, t.id]));
            houseRentBdt = resolvedPreview.byTypeId[byCode['house_rent'] ?? ''] ?? 0;
            medicalBdt = resolvedPreview.byTypeId[byCode['medical'] ?? ''] ?? 0;
            conveyanceBdt =
                resolvedPreview.byTypeId[byCode['conveyance'] ?? ''] ?? 0;
            lunchBdt = resolvedPreview.byTypeId[byCode['lunch'] ?? ''] ?? 0;
            otherAllowanceBdt = resolvedPreview.byTypeId[byCode['other'] ?? ''] ?? 0;
        }
        else {
            // Legacy payload → build JSON from seeded codes
            allowancesJson = {};
            for (const t of activeTypes) {
                if (t.code === 'house_rent')
                    allowancesJson[t.id] = { mode: 'fixed', amountBdt: houseRentBdt };
                else if (t.code === 'medical')
                    allowancesJson[t.id] = { mode: 'fixed', amountBdt: medicalBdt };
                else if (t.code === 'conveyance')
                    allowancesJson[t.id] = { mode: 'fixed', amountBdt: conveyanceBdt };
                else if (t.code === 'lunch')
                    allowancesJson[t.id] = { mode: 'fixed', amountBdt: lunchBdt };
                else if (t.code === 'other')
                    allowancesJson[t.id] = {
                        mode: 'fixed',
                        amountBdt: otherAllowanceBdt,
                    };
            }
        }
        const data = {
            basicBdt: derivedBasic,
            grossBdt: contractualGrossBdt,
            basicPercent,
            houseRentBdt,
            medicalBdt,
            conveyanceBdt,
            lunchBdt,
            otherAllowanceBdt,
            allowancesJson,
            expectedWorkingDays: payload.expectedWorkingDays ?? null,
            latePenaltyBdt: payload.latePenaltyBdt ?? 0,
            effectiveTo: payload.effectiveTo ?? null,
            notes: payload.notes?.trim() || null,
        };
        const row = await this.prisma.employeeSalaryProfile.upsert({
            where: {
                organizationId_employeeId_effectiveFrom: {
                    organizationId,
                    employeeId: payload.employeeId,
                    effectiveFrom: payload.effectiveFrom,
                },
            },
            create: {
                organizationId,
                employeeId: payload.employeeId,
                effectiveFrom: payload.effectiveFrom,
                ...data,
            },
            update: data,
            include: {
                employee: {
                    select: { name: true, employeeCode: true, department: true },
                },
            },
        });
        return this.mapProfile(row, types);
    }
    /**
     * Structure mode: HR sends gross only; basic/allowances come from the org
     * structure. Resolved amounts are also stored as fixed values so turning the
     * structure off later keeps each employee's last split.
     */
    async upsertStructuredProfile(organizationId, payload, types, rule) {
        const gross = Math.round(payload.grossBdt ?? 0);
        if (gross <= 0) {
            throw new common_1.BadRequestException('Enter the gross salary — the structure splits it');
        }
        const split = (0, payroll_line_calc_util_1.applySalaryStructure)(gross, rule);
        if (split.remainderBdt < 0) {
            const min = (0, payroll_line_calc_util_1.minGrossForSalaryStructure)(rule);
            throw new common_1.BadRequestException(`Gross ${gross} is too low for the salary structure${min ? ` — minimum is ${min}` : ''}`);
        }
        const byId = Object.fromEntries(split.allowances.map((a) => [a.allowanceTypeId, a.amountBdt]));
        const idOf = (code) => types.find((t) => t.code === code)?.id ?? '';
        const data = {
            basicBdt: split.basicBdt,
            grossBdt: split.grossBdt,
            basicPercent: null,
            houseRentBdt: byId[idOf('house_rent')] ?? 0,
            medicalBdt: byId[idOf('medical')] ?? 0,
            conveyanceBdt: byId[idOf('conveyance')] ?? 0,
            lunchBdt: byId[idOf('lunch')] ?? 0,
            otherAllowanceBdt: byId[idOf('other')] ?? 0,
            allowancesJson: Object.fromEntries(split.allowances.map((a) => [a.allowanceTypeId, { mode: 'fixed', amountBdt: a.amountBdt }])),
            expectedWorkingDays: payload.expectedWorkingDays ?? null,
            latePenaltyBdt: payload.latePenaltyBdt ?? 0,
            effectiveTo: payload.effectiveTo ?? null,
            notes: payload.notes?.trim() || null,
        };
        const row = await this.prisma.employeeSalaryProfile.upsert({
            where: {
                organizationId_employeeId_effectiveFrom: {
                    organizationId,
                    employeeId: payload.employeeId,
                    effectiveFrom: payload.effectiveFrom,
                },
            },
            create: {
                organizationId,
                employeeId: payload.employeeId,
                effectiveFrom: payload.effectiveFrom,
                ...data,
            },
            update: data,
            include: {
                employee: { select: { name: true, employeeCode: true, department: true } },
            },
        });
        return this.mapProfile(row, types, rule);
    }
    async seedProfilesFromTemplate(organizationId) {
        const types = await this.ensureAllowanceTypes(organizationId);
        const settings = await this.prisma.incentiveOrgSettings.findUnique({
            where: { organizationId },
            select: { salaryTemplate: true },
        });
        const tpl = (settings?.salaryTemplate ?? null);
        const pickMoney = (v, fallback) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
        const employees = await this.prisma.attendanceEmployee.findMany({
            where: { organizationId, isActive: true },
            select: { id: true },
        });
        const existing = await this.prisma.employeeSalaryProfile.findMany({
            where: { organizationId },
            select: {
                employeeId: true,
                basicBdt: true,
                notes: true,
                id: true,
                allowancesJson: true,
            },
        });
        const have = new Map(existing.map((e) => [e.employeeId, e]));
        const from = `${new Date().getUTCFullYear()}-01-01`;
        const houseRentBdt = pickMoney(tpl?.houseRentBdt, 4200);
        const medicalBdt = pickMoney(tpl?.medicalBdt, 2800);
        const conveyanceBdt = pickMoney(tpl?.conveyanceBdt, 1400);
        const lunchBdt = pickMoney(tpl?.lunchBdt, 1000);
        const otherAllowanceBdt = 0;
        const allowancesJson = {};
        for (const t of types.filter((x) => x.isActive)) {
            if (t.code === 'house_rent')
                allowancesJson[t.id] = houseRentBdt;
            else if (t.code === 'medical')
                allowancesJson[t.id] = medicalBdt;
            else if (t.code === 'conveyance')
                allowancesJson[t.id] = conveyanceBdt;
            else if (t.code === 'lunch')
                allowancesJson[t.id] = lunchBdt;
            else if (t.code === 'other')
                allowancesJson[t.id] = otherAllowanceBdt;
        }
        const defaults = {
            basicBdt: pickMoney(tpl?.basicBdt, 5600),
            houseRentBdt,
            medicalBdt,
            conveyanceBdt,
            lunchBdt,
            otherAllowanceBdt,
            allowancesJson,
            expectedWorkingDays: null,
            latePenaltyBdt: 0,
            notes: 'Seeded from org incentive salary template',
        };
        let created = 0;
        for (const emp of employees) {
            const prior = have.get(emp.id);
            if (prior) {
                // Repair accidental zero seeds from empty org templates
                if (prior.basicBdt === 0 &&
                    (prior.notes ?? '').startsWith('Seeded from org incentive')) {
                    await this.prisma.employeeSalaryProfile.update({
                        where: { id: prior.id },
                        data: defaults,
                    });
                    created += 1;
                }
                else if (!prior.allowancesJson) {
                    // Backfill JSON from legacy columns without changing amounts
                    const row = await this.prisma.employeeSalaryProfile.findUnique({
                        where: { id: prior.id },
                    });
                    if (row) {
                        const json = {};
                        for (const t of types.filter((x) => x.isActive)) {
                            if (t.code === 'house_rent')
                                json[t.id] = row.houseRentBdt;
                            else if (t.code === 'medical')
                                json[t.id] = row.medicalBdt;
                            else if (t.code === 'conveyance')
                                json[t.id] = row.conveyanceBdt;
                            else if (t.code === 'lunch')
                                json[t.id] = row.lunchBdt;
                            else if (t.code === 'other')
                                json[t.id] = row.otherAllowanceBdt;
                        }
                        await this.prisma.employeeSalaryProfile.update({
                            where: { id: prior.id },
                            data: { allowancesJson: json },
                        });
                    }
                }
                continue;
            }
            await this.prisma.employeeSalaryProfile.create({
                data: {
                    organizationId,
                    employeeId: emp.id,
                    effectiveFrom: from,
                    ...defaults,
                },
            });
            created += 1;
        }
        return { created };
    }
    async resolveProfileForMonth(organizationId, employeeId, range) {
        const rows = await this.prisma.employeeSalaryProfile.findMany({
            where: {
                organizationId,
                employeeId,
                effectiveFrom: { lte: range.to },
                OR: [{ effectiveTo: null }, { effectiveTo: { gte: range.from } }],
            },
            orderBy: { effectiveFrom: 'desc' },
            take: 1,
        });
        return rows[0] ?? null;
    }
    async unpaidLeaveDaysByEmployee(organizationId, from, to, isRestDay, holidays) {
        const requests = await this.prisma.leaveRequest.findMany({
            where: {
                organizationId,
                status: 'approved',
                fromDate: { lte: to },
                toDate: { gte: from },
                leaveType: { isPaid: false },
            },
            select: {
                employeeId: true,
                fromDate: true,
                toDate: true,
                selectedDates: true,
                dayPart: true,
                days: true,
            },
        });
        const map = new Map();
        for (const req of requests) {
            const picked = (0, leave_util_1.normalizeSelectedDates)(req.selectedDates);
            const span = picked.length > 0
                ? picked
                : (0, attendance_daily_util_1.eachDateInclusive)(req.fromDate < from ? from : req.fromDate, req.toDate > to ? to : req.toDate);
            let days = 0;
            for (const d of span) {
                if (d < from || d > to)
                    continue;
                if (holidays.has(d))
                    continue;
                if (isRestDay(req.employeeId, d))
                    continue;
                if (req.dayPart === 'am' || req.dayPart === 'pm')
                    days += 0.5;
                else
                    days += 1;
            }
            map.set(req.employeeId, (map.get(req.employeeId) ?? 0) + days);
        }
        return map;
    }
    async incentiveByEmployee(organizationId, yearMonth, employees) {
        const run = await this.prisma.incentivePeriodRun.findUnique({
            where: {
                organizationId_yearMonth: { organizationId, yearMonth },
            },
            include: { lines: true },
        });
        const out = new Map();
        if (!run || (run.status !== 'approved' && run.status !== 'paid')) {
            return out;
        }
        const byUser = new Map(employees.filter((e) => e.userId).map((e) => [e.userId, e.id]));
        const byName = new Map(employees.map((e) => [e.name.trim().toLowerCase(), e.id]));
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: { organizationId, isActive: true },
            select: { id: true, userId: true, agentName: true },
        });
        const assignmentEmp = new Map();
        for (const a of assignments) {
            if (a.userId && byUser.has(a.userId)) {
                assignmentEmp.set(a.id, byUser.get(a.userId));
            }
            else if (a.agentName) {
                const empId = byName.get(a.agentName.trim().toLowerCase());
                if (empId)
                    assignmentEmp.set(a.id, empId);
            }
        }
        const seenBonus = new Set();
        for (const line of run.lines) {
            const empId = (line.assignmentId && assignmentEmp.get(line.assignmentId)) ||
                byName.get(line.agentName.trim().toLowerCase()) ||
                null;
            if (!empId)
                continue;
            const cur = out.get(empId) ?? {
                incentiveBdt: 0,
                attendanceBonusBdt: 0,
                specialBonusBdt: 0,
                details: [],
            };
            cur.incentiveBdt += line.incentiveBdt;
            cur.specialBonusBdt += line.specialBonusBdt;
            let attendanceBonusForLine = 0;
            if (line.attendanceBonusBdt > 0 && !seenBonus.has(empId)) {
                cur.attendanceBonusBdt += line.attendanceBonusBdt;
                attendanceBonusForLine = line.attendanceBonusBdt;
                seenBonus.add(empId);
            }
            if (line.incentiveBdt > 0 ||
                line.specialBonusBdt > 0 ||
                attendanceBonusForLine > 0) {
                cur.details.push({
                    planName: line.planName,
                    teamName: line.teamName,
                    metricType: line.metricType,
                    actualValue: line.actualValue,
                    matchedSlabLabel: line.matchedSlabLabel,
                    incentiveBdt: line.incentiveBdt,
                    specialBonusBdt: line.specialBonusBdt,
                    attendanceBonusBdt: attendanceBonusForLine,
                });
            }
            out.set(empId, cur);
        }
        return out;
    }
    async listPeriods(organizationId) {
        const rows = await this.prisma.payrollPeriod.findMany({
            where: { organizationId },
            orderBy: { yearMonth: 'desc' },
            take: 36,
        });
        return rows.map((r) => this.mapPeriod(r));
    }
    async getCurrentPeriodSnapshot(organizationId) {
        const settings = await this.getSettings(organizationId);
        const yearMonth = (0, types_1.payrollYearMonthForDate)((0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE), settings.payCycleStartDay);
        const row = await this.prisma.payrollPeriod.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth } },
        });
        if (!row) {
            return {
                yearMonth,
                generated: false,
                status: null,
                lineCount: 0,
                totalNetBdt: 0,
            };
        }
        const mapped = this.mapPeriod(row);
        return {
            yearMonth,
            generated: true,
            status: mapped.status,
            lineCount: mapped.lineCount,
            totalNetBdt: mapped.totalNetBdt,
        };
    }
    async getPeriod(organizationId, yearMonth) {
        const row = await this.prisma.payrollPeriod.findUnique({
            where: {
                organizationId_yearMonth: { organizationId, yearMonth },
            },
            include: {
                lines: { orderBy: { employeeName: 'asc' } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Payroll period not found');
        return this.mapPeriod(row, true);
    }
    async generatePeriod(organizationId, payload, actor) {
        const yearMonth = payload.yearMonth;
        const existing = await this.prisma.payrollPeriod.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth } },
        });
        if (existing && existing.status !== 'draft') {
            throw new common_1.BadRequestException(`Period is ${existing.status} — unlock is not allowed; create notes only on draft`);
        }
        if (existing && !payload.force) {
            throw new common_1.BadRequestException('Draft period already exists — pass force=true to regenerate');
        }
        const settings = await this.getSettings(organizationId);
        const range = await this.coveredRange(organizationId, yearMonth, settings);
        const { from, to } = range;
        const orgExpectedWorkingDays = settings.workingDaysMode === 'calendar'
            ? range.days
            : settings.fixedWorkingDays || 26;
        const [employees, off] = await Promise.all([
            this.prisma.attendanceEmployee.findMany({
                where: { organizationId, ...(0, attendance_service_1.employedDuringRangeWhere)(from, to) },
                orderBy: { name: 'asc' },
            }),
            this.leave.getAttendanceOffDays(organizationId, from, to),
        ]);
        const dailyRaw = await this.attendance.listDaily(organizationId, {
            from,
            to,
        });
        const daily = Array.isArray(dailyRaw) ? dailyRaw : dailyRaw.items;
        const isRestDay = await (0, roster_schedule_1.loadRestDayCheck)(this.prisma, organizationId, from, to, employees.map((e) => e.id));
        const unpaidMap = await this.unpaidLeaveDaysByEmployee(organizationId, from, to, isRestDay, off.holidays);
        const incentiveMap = await this.incentiveByEmployee(organizationId, yearMonth, employees.map((e) => ({ id: e.id, userId: e.userId, name: e.name })));
        const allowanceTypes = await this.ensureAllowanceTypes(organizationId);
        const salaryStructure = await this.activeSalaryStructure(organizationId);
        const payItemSetup = await this.loadPayItemsForMonth(organizationId, yearMonth);
        const loanInstalments = await this.loans.instalmentsForMonth(organizationId, yearMonth);
        const loanTypeId = await this.loanPayItemTypeIds(organizationId);
        const approvedPpcRows = await this.prisma.staffProductPurchase.findMany({
            where: {
                organizationId,
                yearMonth,
                status: 'approved',
            },
            select: { employeeId: true },
        });
        const ppcEmployeesMissingProfile = [];
        for (const empId of new Set(approvedPpcRows.map((p) => p.employeeId))) {
            const profile = await this.resolveProfileForMonth(organizationId, empId, range);
            if (!profile)
                ppcEmployeesMissingProfile.push(empId);
        }
        if (ppcEmployeesMissingProfile.length > 0) {
            const names = await this.prisma.attendanceEmployee.findMany({
                where: {
                    organizationId,
                    id: { in: ppcEmployeesMissingProfile },
                },
                select: { name: true },
                orderBy: { name: 'asc' },
            });
            throw new common_1.BadRequestException(`Cannot generate payroll: approved staff product purchases exist for employees without salary profiles: ${names.map((n) => n.name).join(', ')}`);
        }
        const ppcRows = await this.prisma.staffProductPurchase.findMany({
            where: {
                organizationId,
                yearMonth,
                // On regenerate include previously deducted so they re-apply atomically in the txn.
                status: existing ? { in: ['approved', 'deducted'] } : 'approved',
                employee: (0, attendance_service_1.employedDuringRangeWhere)(from, to),
            },
            select: { id: true, employeeId: true, totalBdt: true },
        });
        const ppcByEmployee = new Map();
        for (const p of ppcRows) {
            const cur = ppcByEmployee.get(p.employeeId) ?? { total: 0, ids: [] };
            cur.total += p.totalBdt;
            cur.ids.push(p.id);
            ppcByEmployee.set(p.employeeId, cur);
        }
        const deductedPurchaseIds = [];
        const ppcIdsForUnlock = ppcRows.map((p) => p.id);
        const lineData = [];
        for (const emp of employees) {
            const profile = await this.resolveProfileForMonth(organizationId, emp.id, range);
            if (!profile)
                continue;
            const rows = daily.filter((r) => r.employeeId === emp.id);
            const absentDays = rows.filter((r) => r.status === 'absent').length +
                rows.filter((r) => r.halfDayAbsent).length * 0.5;
            const lateCount = rows.filter((r) => r.isLate && !r.lateConsidered).length;
            const earlyLeaveCount = rows.filter((r) => r.isEarlyLeave).length;
            const unpaidLeaveDays = unpaidMap.get(emp.id) ?? 0;
            const resolved = this.computeBreakdown(profile, allowanceTypes, salaryStructure);
            if (resolved.remainderBdt < 0) {
                throw new common_1.BadRequestException(`${emp.name}: gross ${resolved.grossBdt} is too low for the salary structure — update their gross or the structure`);
            }
            const basicBdt = resolved.basicBdt;
            const allowancesBdt = resolved.total;
            const expectedWorkingDays = profileDaysOr(profile.expectedWorkingDays, orgExpectedWorkingDays);
            const notEmployedDays = Math.min(expectedWorkingDays, (0, payroll_line_calc_util_1.countNotEmployedDays)({
                from,
                to,
                joiningDate: emp.joiningDate,
                lastWorkingDate: emp.lastWorkingDate,
                calendarMode: settings.workingDaysMode === 'calendar',
                isRestDay: (ymd) => isRestDay(emp.id, ymd),
                holidays: off.holidays,
            }));
            const inc = incentiveMap.get(emp.id) ?? {
                incentiveBdt: 0,
                attendanceBonusBdt: 0,
                specialBonusBdt: 0,
                details: [],
            };
            const ppc = ppcByEmployee.get(emp.id);
            if (ppc?.ids.length)
                deductedPurchaseIds.push(...ppc.ids);
            const baseCalc = (0, payroll_line_calc_util_1.calcPayrollLineAmounts)({
                basicBdt,
                allowancesBdt,
                expectedWorkingDays,
                latePenaltyFlatBdt: profile.latePenaltyBdt,
                absentDays,
                notEmployedDays,
                unpaidLeaveDays,
                lateCount,
                earlyLeaveCount,
                overtimeMinutesByDay: rows.map((r) => r.overtimeMinutes ?? 0),
                incentiveBdt: inc.incentiveBdt,
                attendanceBonusBdt: inc.attendanceBonusBdt,
                specialBonusBdt: inc.specialBonusBdt,
                productPurchaseDeductionBdt: ppc?.total ?? 0,
            }, {
                deductionBase: settings.deductionBase,
                lwpDeductionBase: settings.lwpDeductionBase === 'gross' ? 'gross' : 'basic',
                lateEveryDays: settings.lateEveryDays,
                lateDeductDays: settings.lateDeductDays,
                earlyLeaveEveryDays: settings.earlyLeaveEveryDays,
                earlyLeaveDeductDays: settings.earlyLeaveDeductDays,
                overtimeEnabled: settings.overtimeEnabled,
                overtimeGraceMinutes: settings.overtimeGraceMinutes,
                overtimeHoursPerDay: settings.overtimeHoursPerDay,
                overtimeMultiplier: settings.overtimeMultiplier,
            });
            const payItems = [
                ...(0, payroll_line_calc_util_1.calcPayItems)({
                    rules: payItemSetup.rules,
                    manualBdt: payItemSetup.manualByEmployee.get(emp.id) ?? {},
                    basicBdt,
                    allowancesBdt,
                    earningsBeforeItemsBdt: baseCalc.grossBdt,
                }),
                ...(loanInstalments.get(emp.id) ?? []).map((l) => ({
                    typeId: loanTypeId[l.kind],
                    name: l.kind === 'advance' ? 'Advance' : 'Loan',
                    kind: 'deduction',
                    amountBdt: l.amountBdt,
                    loanId: l.loanId,
                })),
            ];
            const lineCalc = (0, payroll_line_calc_util_1.withPayItems)(baseCalc, payItems);
            lineData.push({
                organizationId,
                employeeId: emp.id,
                userId: emp.userId,
                employeeName: emp.name,
                employeeCode: emp.employeeCode,
                department: emp.department,
                basicBdt,
                allowancesBdt,
                incentiveBdt: (0, payroll_line_calc_util_1.roundMoney)(inc.incentiveBdt),
                attendanceBonusBdt: (0, payroll_line_calc_util_1.roundMoney)(inc.attendanceBonusBdt),
                specialBonusBdt: (0, payroll_line_calc_util_1.roundMoney)(inc.specialBonusBdt),
                absentDays,
                notEmployedDays,
                unpaidLeaveDays,
                lateCount,
                earlyLeaveCount,
                expectedWorkingDays,
                absentDeductionBdt: lineCalc.absentDeductionBdt,
                notEmployedDeductionBdt: lineCalc.notEmployedDeductionBdt,
                unpaidLeaveDeductionBdt: lineCalc.unpaidLeaveDeductionBdt,
                latePenaltyBdt: lineCalc.latePenaltyBdt,
                earlyLeaveDeductionBdt: lineCalc.earlyLeaveDeductionBdt,
                overtimeMinutes: lineCalc.overtimeMinutes,
                overtimePayBdt: lineCalc.overtimePayBdt,
                productPurchaseDeductionBdt: lineCalc.productPurchaseDeductionBdt,
                otherEarningsBdt: lineCalc.otherEarningsBdt,
                otherDeductionsBdt: lineCalc.otherDeductionsBdt,
                payItems,
                grossBdt: lineCalc.grossBdt,
                deductionsBdt: lineCalc.deductionsBdt,
                netBdt: lineCalc.netBdt,
                breakdown: {
                    yearMonth,
                    from,
                    to,
                    dayRate: (0, payroll_line_calc_util_1.roundMoney)(lineCalc.dayRate),
                    joiningDate: emp.joiningDate ?? null,
                    lastWorkingDate: emp.lastWorkingDate ?? null,
                    notEmployedDays,
                    halfDayAbsentDays: rows.filter((r) => r.halfDayAbsent).length,
                    deductionBase: settings.deductionBase,
                    deductionPoolBdt: lineCalc.deductionPoolBdt,
                    workingDaysMode: settings.workingDaysMode,
                    orgExpectedWorkingDays,
                    expectedWorkingDays,
                    lateEveryDays: settings.lateEveryDays,
                    lateDeductDays: settings.lateDeductDays,
                    latePenaltyMode: profile.latePenaltyBdt > 0 ? 'flat_per_late' : 'org_chunks',
                    earlyLeaveEveryDays: settings.earlyLeaveEveryDays,
                    earlyLeaveDeductDays: settings.earlyLeaveDeductDays,
                    earlyLeaveDeductionBdt: lineCalc.earlyLeaveDeductionBdt,
                    overtimeEnabled: settings.overtimeEnabled,
                    overtimeGraceMinutes: settings.overtimeGraceMinutes,
                    overtimeHoursPerDay: settings.overtimeHoursPerDay,
                    overtimeMultiplier: settings.overtimeMultiplier,
                    overtimeMinutes: lineCalc.overtimeMinutes,
                    overtimePayBdt: lineCalc.overtimePayBdt,
                    allowanceByType: resolved.byTypeId,
                    allowances: resolved.lines.map((l) => ({
                        allowanceTypeId: l.allowanceTypeId,
                        name: l.name,
                        amountBdt: l.amountBdt,
                        mode: l.mode,
                        percent: l.percent,
                    })),
                    productPurchaseIds: ppc?.ids ?? [],
                    profileId: profile.id,
                    presentDays: rows.filter((r) => r.status === 'present').length,
                    leaveDays: rows.filter((r) => r.status === 'leave').length,
                    holidayDays: rows.filter((r) => r.status === 'holiday').length,
                    weekendDays: rows.filter((r) => r.status === 'weekend').length,
                    noShiftDays: rows.filter((r) => r.status === 'no_shift').length,
                    incentiveImported: Boolean(incentiveMap.has(emp.id)),
                    ...(inc.details.length ? { incentiveDetails: inc.details } : {}),
                },
            });
        }
        if (lineData.length === 0) {
            throw new common_1.BadRequestException('No salary profiles for active employees — seed or create profiles first');
        }
        const totals = lineData.reduce((acc, l) => {
            acc.gross += l.grossBdt;
            acc.ded += l.deductionsBdt;
            acc.inc +=
                l.incentiveBdt + l.attendanceBonusBdt + l.specialBonusBdt;
            acc.net += l.netBdt;
            return acc;
        }, { gross: 0, ded: 0, inc: 0, net: 0 });
        const period = await this.prisma.$transaction(async (tx) => {
            if (existing) {
                if (ppcIdsForUnlock.length > 0) {
                    await tx.staffProductPurchase.updateMany({
                        where: {
                            organizationId,
                            id: { in: ppcIdsForUnlock },
                            status: 'deducted',
                        },
                        data: { status: 'approved' },
                    });
                }
                await tx.payrollLine.deleteMany({ where: { periodId: existing.id } });
                await tx.payrollPeriod.delete({ where: { id: existing.id } });
            }
            const created = await tx.payrollPeriod.create({
                data: {
                    organizationId,
                    yearMonth,
                    periodFrom: from,
                    periodTo: to,
                    status: 'draft',
                    totalGrossBdt: (0, payroll_line_calc_util_1.roundMoney)(totals.gross),
                    totalDeductionsBdt: (0, payroll_line_calc_util_1.roundMoney)(totals.ded),
                    totalIncentiveBdt: (0, payroll_line_calc_util_1.roundMoney)(totals.inc),
                    totalNetBdt: (0, payroll_line_calc_util_1.roundMoney)(totals.net),
                    lineCount: lineData.length,
                    calculatedAt: new Date(),
                    generatedByUserId: actor?.userId ?? null,
                    generatedByName: actor?.name ?? null,
                    notes: payload.notes?.trim() || null,
                    lines: { create: lineData },
                },
                include: { lines: { orderBy: { employeeName: 'asc' } } },
            });
            if (deductedPurchaseIds.length > 0) {
                await tx.staffProductPurchase.updateMany({
                    where: {
                        organizationId,
                        id: { in: deductedPurchaseIds },
                        status: 'approved',
                    },
                    data: { status: 'deducted' },
                });
            }
            await this.activity.record({
                organizationId,
                entityType: 'period',
                entityId: created.id,
                yearMonth,
                action: existing ? 'regenerated' : 'generated',
                label: `${yearMonth} payroll ${existing ? 'regenerated' : 'generated'}`,
                description: `${lineData.length} employees · Gross Tk ${(0, payroll_line_calc_util_1.roundMoney)(totals.gross)} · Net Tk ${(0, payroll_line_calc_util_1.roundMoney)(totals.net)}${existing ? `\nNet before: Tk ${(0, payroll_line_calc_util_1.roundMoney)(existing.totalNetBdt)}` : ''}`,
                actorUserId: actor?.userId,
            }, tx);
            return created;
        });
        return this.mapPeriod(period, true);
    }
    /** Loan instalments land in the org's "Loan" / "Advance" pay item columns. */
    async loanPayItemTypeIds(organizationId) {
        await this.ensurePayItemTypes(organizationId);
        const rows = await this.prisma.payrollPayItemType.findMany({
            where: { organizationId, kind: 'deduction', code: { in: ['loan', 'advance'] } },
            select: { id: true, code: true },
        });
        const byCode = new Map(rows.map((r) => [r.code, r.id]));
        return {
            loan: byCode.get('loan') ?? 'loan',
            advance: byCode.get('advance') ?? 'advance',
        };
    }
    async approvePeriod(organizationId, yearMonth, actor) {
        const row = await this.prisma.payrollPeriod.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth } },
        });
        if (!row)
            throw new common_1.NotFoundException('Payroll period not found');
        if (row.status !== 'draft') {
            throw new common_1.BadRequestException('Only draft periods can be approved');
        }
        const settings = await this.getSettings(organizationId);
        if (settings.payrollRequireSeparateApprover &&
            row.generatedByUserId &&
            row.generatedByUserId === actor.userId) {
            throw new common_1.ForbiddenException('You generated this payroll, so someone else must approve it. (Turn off "Payroll needs a second approver" under Payroll → Rules if your team has one HR person.)');
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.payrollPeriod.update({
                where: { id: row.id },
                data: {
                    status: 'approved',
                    approvedAt: new Date(),
                    approvedByUserId: actor.userId,
                    approvedByName: actor.name,
                },
                include: { lines: { orderBy: { employeeName: 'asc' } } },
            });
            const loanItems = saved.lines.flatMap((l) => parseLinePayItems(l.payItems)
                .filter((p) => Boolean(p.loanId))
                .map((p) => ({ loanId: p.loanId, amountBdt: p.amountBdt })));
            await this.loans.recordPayrollRepayments(tx, organizationId, { id: saved.id, yearMonth }, loanItems);
            await this.activity.record({
                organizationId,
                entityType: 'period',
                entityId: saved.id,
                yearMonth,
                action: 'approved',
                label: `${yearMonth} payroll approved`,
                description: `${saved.lineCount} employees · Net Tk ${(0, payroll_line_calc_util_1.roundMoney)(saved.totalNetBdt)}${row.generatedByName ? ` · Generated by ${row.generatedByName}` : ''}${loanItems.length ? ` · ${loanItems.length} loan instalment(s) booked` : ''}`,
                actorUserId: actor.userId,
            }, tx);
            return saved;
        });
        return this.mapPeriod(updated, true);
    }
    async markPaid(organizationId, yearMonth, actor) {
        const row = await this.prisma.payrollPeriod.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth } },
        });
        if (!row)
            throw new common_1.NotFoundException('Payroll period not found');
        if (row.status !== 'approved') {
            throw new common_1.BadRequestException('Only approved periods can be marked paid');
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.payrollPeriod.update({
                where: { id: row.id },
                data: {
                    status: 'paid',
                    paidAt: new Date(),
                    paidByUserId: actor.userId,
                    paidByName: actor.name,
                },
                include: { lines: { orderBy: { employeeName: 'asc' } } },
            });
            await this.activity.record({
                organizationId,
                entityType: 'period',
                entityId: saved.id,
                yearMonth,
                action: 'paid',
                label: `${yearMonth} payroll marked paid`,
                description: `Net Tk ${(0, payroll_line_calc_util_1.roundMoney)(saved.totalNetBdt)}`,
                actorUserId: actor.userId,
            }, tx);
            return saved;
        });
        return this.mapPeriod(updated, true);
    }
    async myPayslips(organizationId, userId) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
            select: { id: true },
        });
        if (!emp)
            return [];
        const lines = await this.prisma.payrollLine.findMany({
            where: {
                organizationId,
                employeeId: emp.id,
                period: { status: { in: ['approved', 'paid'] } },
            },
            include: { period: { select: { yearMonth: true, status: true } } },
            orderBy: { period: { yearMonth: 'desc' } },
            take: 24,
        });
        return lines.map((l) => ({
            ...this.mapLine(l),
            breakdown: {
                ...(l.breakdown && typeof l.breakdown === 'object'
                    ? l.breakdown
                    : {}),
                yearMonth: l.period.yearMonth,
                periodStatus: l.period.status,
            },
        }));
    }
    /** Salary sheet workbook in the org's own layout; columns follow its allowances and pay items. */
    async exportSalarySheet(organizationId, yearMonth, actorUserId) {
        const period = await this.getPeriod(organizationId, yearMonth);
        const lines = period.lines ?? [];
        const [org, settings, allowanceTypes, payItemTypes, employees] = await Promise.all([
            this.prisma.organization.findUnique({
                where: { id: organizationId },
                select: { name: true },
            }),
            this.getSettings(organizationId),
            this.listAllowanceTypes(organizationId, { includeInactive: true }),
            this.listPayItemTypes(organizationId, { includeInactive: true }),
            this.prisma.attendanceEmployee.findMany({
                where: { organizationId, id: { in: lines.map((l) => l.employeeId) } },
                select: {
                    id: true,
                    designation: true,
                    joiningDate: true,
                    paymentMethod: true,
                    bankName: true,
                    bankBranch: true,
                    bankRoutingNumber: true,
                    bankAccount: true,
                },
            }),
        ]);
        const columnType = (t) => ({
            id: t.id,
            name: t.name,
            isActive: t.isActive,
        });
        await this.activity.record({
            organizationId,
            entityType: 'period',
            entityId: period.id,
            yearMonth,
            action: 'salary_sheet_downloaded',
            label: `${yearMonth} salary sheet downloaded`,
            actorUserId,
        });
        return (0, payroll_salary_sheet_util_1.buildSalarySheetXlsx)({
            organizationName: org?.name ?? 'Salary Sheet',
            period,
            lines,
            employees: new Map(employees.map((e) => [
                e.id,
                {
                    designation: e.designation,
                    joiningDate: e.joiningDate,
                    // Salary sheet Bank Account column = account / wallet number only.
                    bankAccount: e.bankAccount?.trim() || null,
                },
            ])),
            allowanceTypes: allowanceTypes.map(columnType),
            earningItemTypes: payItemTypes.filter((t) => t.kind === 'earning').map(columnType),
            deductionItemTypes: payItemTypes.filter((t) => t.kind === 'deduction').map(columnType),
            signatures: settings.salarySheetSignatures,
        });
    }
    /**
     * Payment file: one sheet per method (bank BEFTN list, bKash, Nagad, Rocket, cash).
     * Only after approval, so the amounts sent to the bank cannot change afterwards.
     */
    async exportBankAdvice(organizationId, yearMonth, actorUserId) {
        const period = await this.getPeriod(organizationId, yearMonth);
        if (period.status === 'draft') {
            throw new common_1.BadRequestException('Approve this payroll first. Payment files are only made from approved amounts.');
        }
        const lines = (period.lines ?? []).filter((l) => l.netBdt > 0);
        const [org, employees] = await Promise.all([
            this.prisma.organization.findUnique({
                where: { id: organizationId },
                select: { name: true },
            }),
            this.prisma.attendanceEmployee.findMany({
                where: { organizationId, id: { in: lines.map((l) => l.employeeId) } },
                select: {
                    id: true,
                    paymentMethod: true,
                    bankName: true,
                    bankBranch: true,
                    bankRoutingNumber: true,
                    bankAccount: true,
                },
            }),
        ]);
        const byId = new Map(employees.map((e) => [e.id, e]));
        await this.activity.record({
            organizationId,
            entityType: 'period',
            entityId: period.id,
            yearMonth,
            action: 'bank_file_downloaded',
            label: `${yearMonth} payment file downloaded`,
            description: `${lines.length} employees · Net Tk ${(0, payroll_line_calc_util_1.roundMoney)(period.totalNetBdt)}`,
            actorUserId,
        });
        return (0, payroll_bank_file_util_1.buildBankAdviceXlsx)({
            organizationName: org?.name ?? 'Payroll',
            period,
            rows: lines.map((l) => {
                const e = byId.get(l.employeeId);
                return {
                    employeeCode: l.employeeCode ?? '',
                    employeeName: l.employeeName,
                    netBdt: l.netBdt,
                    paymentMethod: e?.paymentMethod ?? null,
                    bankName: e?.bankName ?? null,
                    bankBranch: e?.bankBranch ?? null,
                    bankRoutingNumber: e?.bankRoutingNumber ?? null,
                    bankAccount: e?.bankAccount ?? null,
                };
            }),
        });
    }
    exportPeriodCsv(period) {
        const lines = period.lines ?? [];
        const header = [
            'employee',
            'code',
            'department',
            'basic',
            'allowances',
            'incentive',
            'attendanceBonus',
            'specialBonus',
            'overtimePay',
            'absentDays',
            'notEmployedDays',
            'unpaidLeaveDays',
            'lateCount',
            'earlyLeaveCount',
            'overtimeMinutes',
            'absentDeduction',
            'notEmployedDeduction',
            'unpaidLeaveDeduction',
            'latePenalty',
            'earlyLeaveDeduction',
            'productPurchaseDeduction',
            'otherEarnings',
            'otherDeductions',
            'gross',
            'deductions',
            'net',
        ].join(',');
        const esc = (v) => {
            const raw = v == null ? '' : String(v);
            return /[",\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
        };
        return [
            header,
            ...lines.map((l) => [
                l.employeeName,
                l.employeeCode,
                l.department,
                l.basicBdt,
                l.allowancesBdt,
                l.incentiveBdt,
                l.attendanceBonusBdt,
                l.specialBonusBdt,
                l.overtimePayBdt ?? 0,
                l.absentDays,
                l.notEmployedDays ?? 0,
                l.unpaidLeaveDays,
                l.lateCount,
                l.earlyLeaveCount,
                l.overtimeMinutes ?? 0,
                l.absentDeductionBdt,
                l.notEmployedDeductionBdt ?? 0,
                l.unpaidLeaveDeductionBdt,
                l.latePenaltyBdt,
                l.earlyLeaveDeductionBdt ?? 0,
                l.productPurchaseDeductionBdt ?? 0,
                l.otherEarningsBdt ?? 0,
                l.otherDeductionsBdt ?? 0,
                l.grossBdt,
                l.deductionsBdt,
                l.netBdt,
            ]
                .map(esc)
                .join(',')),
        ].join('\n');
    }
};
exports.PayrollService = PayrollService;
exports.PayrollService = PayrollService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        attendance_service_1.AttendanceService,
        leave_service_1.LeaveService,
        payroll_activity_service_1.PayrollActivityService,
        payroll_loan_service_1.PayrollLoanService])
], PayrollService);
