"use strict";
var LateSmsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.LateSmsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const attendance_service_1 = require("./attendance.service");
const late_sms_util_1 = require("./late-sms.util");
const payroll_service_1 = require("./payroll.service");
const sms_service_1 = require("./sms.service");
const sms_followup_util_1 = require("./sms-followup.util");
const TICK_MS = 15 * 60_000;
const SEND_CAP = 40;
const STALE_CLAIM_MS = 15 * 60_000;
const NOT_LATE = 'Day is not late';
/**
 * Texts an employee once on a day that counts as late.
 * The taka figure is the payroll late rule for this month, not a separate cut.
 */
let LateSmsService = LateSmsService_1 = class LateSmsService {
    constructor(prisma, sms, payroll, attendance) {
        this.prisma = prisma;
        this.sms = sms;
        this.payroll = payroll;
        this.attendance = attendance;
        this.logger = new common_1.Logger(LateSmsService_1.name);
        this.timer = null;
        this.running = false;
    }
    onModuleInit() {
        if (process.env['NODE_ENV'] === 'test')
            return;
        this.timer = setInterval(() => void this.tick(), TICK_MS);
        if (typeof this.timer.unref === 'function')
            this.timer.unref();
        setTimeout(() => void this.tick(), 90_000).unref?.();
        this.logger.log('Late SMS check every 15 min');
    }
    onModuleDestroy() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    noteEmployees(organizationId, events) {
        const seen = new Set();
        for (const event of events) {
            if (!event.employeeId || !event.workDate)
                continue;
            const key = `${event.employeeId}:${event.workDate}`;
            if (seen.has(key))
                continue;
            seen.add(key);
            void this.consider(organizationId, event.employeeId, new Date(), event.workDate).catch((error) => {
                this.logger.warn(`Late SMS ${event.employeeId}: ${error instanceof Error ? error.message : String(error)}`);
            });
        }
    }
    async tick(now = new Date()) {
        if (this.running)
            return;
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        this.running = true;
        try {
            const configs = await this.prisma.payrollOrgSettings.findMany({
                where: {
                    lateSmsEnabled: true,
                    organization: { status: { not: 'suspended' } },
                },
                select: { organizationId: true },
            });
            const today = (0, attendance_daily_util_1.formatDateInTimeZone)(now, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
            const windowStart = new Date((0, sms_followup_util_1.dhakaDayStartUtc)(today).getTime() - 24 * 60 * 60_000);
            for (const config of configs) {
                try {
                    await this.runOrg(config.organizationId, today, windowStart, now);
                }
                catch (error) {
                    this.logger.error(`Late SMS org ${config.organizationId}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
        }
        finally {
            this.running = false;
        }
    }
    async runOrg(organizationId, today, windowStart, now) {
        const gateway = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
            select: { enabled: true, credentialsEnc: true },
        });
        if (!gateway?.enabled || !gateway.credentialsEnc)
            return;
        const yesterday = (0, attendance_daily_util_1.addDaysYmd)(today, -1);
        const [punches, done] = await Promise.all([
            this.prisma.attendancePunch.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    employeeId: { not: null },
                    punchedAt: { gte: windowStart, lte: now },
                },
                select: { employeeId: true, punchedAt: true },
                orderBy: { punchedAt: 'desc' },
                take: 500,
            }),
            this.prisma.attendanceLateSms.findMany({
                where: {
                    organizationId,
                    workDate: { in: [today, yesterday] },
                    status: { in: ['sent', 'skipped'] },
                },
                select: { employeeId: true, workDate: true, error: true },
            }),
        ]);
        const finished = new Set(done
            .filter((row) => row.error !== NOT_LATE)
            .map((row) => `${row.employeeId}:${row.workDate}`));
        const pending = [];
        const seen = new Set();
        for (const punch of punches) {
            if (!punch.employeeId)
                continue;
            const workDate = (0, attendance_daily_util_1.formatDateInTimeZone)(punch.punchedAt, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
            if (workDate !== today && workDate !== yesterday)
                continue;
            const key = `${punch.employeeId}:${workDate}`;
            if (finished.has(key) || seen.has(key))
                continue;
            seen.add(key);
            pending.push({ employeeId: punch.employeeId, workDate });
            if (pending.length >= SEND_CAP)
                break;
        }
        for (const item of pending) {
            await this.consider(organizationId, item.employeeId, now, item.workDate);
        }
    }
    async consider(organizationId, employeeId, now = new Date(), requestedWorkDate) {
        const settings = await this.payroll.getSettings(organizationId);
        if (!settings.lateSmsEnabled)
            return;
        const workDate = this.resolveWorkDate(now, requestedWorkDate);
        if (!workDate)
            return;
        const period = await this.payroll
            .periodForDate(organizationId, workDate)
            .catch(() => null);
        // The day already sits inside an approved run, so no new cut can apply.
        if (!period || workDate < period.from)
            return;
        const { from, yearMonth } = period;
        const existing = await this.prisma.attendanceLateSms.findUnique({
            where: {
                attendance_late_sms_once: {
                    organizationId,
                    employeeId,
                    workDate,
                },
            },
        });
        if (existing?.status === 'sent')
            return;
        if (existing?.status === 'skipped' && existing.error !== NOT_LATE)
            return;
        const freshClaim = existing?.status === 'sending' &&
            now.getTime() - existing.updatedAt.getTime() < STALE_CLAIM_MS;
        if (freshClaim)
            return;
        const raw = await this.attendance.listDaily(organizationId, {
            from,
            to: workDate,
            employeeId,
        });
        const rows = Array.isArray(raw) ? raw : raw.items;
        const dayRow = rows.find((row) => row.date === workDate);
        if (!dayRow?.isLate || dayRow.lateConsidered) {
            if (existing && existing.status !== 'skipped') {
                await this.prisma.attendanceLateSms.update({
                    where: { id: existing.id },
                    data: { status: 'skipped', error: NOT_LATE },
                });
            }
            return;
        }
        const gateway = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
            select: { enabled: true, credentialsEnc: true },
        });
        if (!gateway?.enabled || !gateway.credentialsEnc)
            return;
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId, isActive: true },
            select: { name: true, phone: true, employeeCode: true },
        });
        const localMobile = employee?.phone
            ? (0, sms_service_1.normalizeBdLocalMobile)(employee.phone)
            : null;
        // No row yet, so a phone added later the same day can still be texted.
        if (!employee || !localMobile)
            return;
        const lateCount = rows.filter((row) => row.isLate && !row.lateConsidered).length;
        const cut = await this.payroll.lateSalaryCut(organizationId, employeeId, yearMonth, lateCount);
        const policyLine = (0, late_sms_util_1.latePolicyLine)({
            lateEveryDays: settings.lateEveryDays,
            lateDeductDays: settings.lateDeductDays,
            deductionBase: settings.deductionBase,
            flatPerLateBdt: cut.flatPerLateBdt,
        });
        const cutApplies = cut.flatPerLateBdt > 0 ||
            (settings.lateEveryDays > 0 &&
                settings.lateDeductDays > 0 &&
                lateCount >= settings.lateEveryDays);
        const message = (0, late_sms_util_1.buildLateSms)({
            template: settings.lateSmsMessage,
            employeeName: employee.name,
            employeeId: employee.employeeCode?.trim() ?? '',
            date: workDate,
            lateMinutes: dayRow.lateMinutes,
            lateCount,
            policyLine,
            deductedBdt: cut.totalBdt,
            thisLateBdt: cut.thisLateBdt,
            hasSalary: cut.hasSalary,
            cutApplies,
        });
        const claimId = await this.claim(organizationId, employeeId, workDate, lateCount, cut.totalBdt, existing, now);
        if (!claimId)
            return;
        const already = await this.prisma.smsLog.findFirst({
            where: {
                organizationId,
                toPhone: `88${localMobile}`,
                status: 'sent',
                message,
                createdAt: { gte: new Date(now.getTime() - 48 * 60 * 60_000) },
            },
            select: { id: true },
        });
        if (already) {
            await this.prisma.attendanceLateSms.update({
                where: { id: claimId },
                data: { status: 'sent', error: null, sentAt: new Date() },
            });
            return;
        }
        try {
            await this.sms.sendPlain(organizationId, employee.phone, message, {
                name: 'Late SMS',
            });
            await this.prisma.attendanceLateSms.update({
                where: { id: claimId },
                data: { status: 'sent', error: null, sentAt: new Date() },
            });
        }
        catch (error) {
            const text = (error instanceof Error ? error.message : String(error)).slice(0, 500);
            const skipped = error instanceof common_1.BadRequestException && /invalid mobile/i.test(text);
            await this.prisma.attendanceLateSms.update({
                where: { id: claimId },
                data: { status: skipped ? 'skipped' : 'failed', error: text },
            });
            if (!skipped)
                this.logger.warn(`Late SMS ${employeeId}: ${text}`);
        }
    }
    /** Today, or yesterday if the server was down when the punch landed. Older days stay silent. */
    resolveWorkDate(now, requested) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(now, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const workDate = requested ?? today;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate))
            return null;
        if (workDate !== today && workDate !== (0, attendance_daily_util_1.addDaysYmd)(today, -1))
            return null;
        return workDate;
    }
    async claim(organizationId, employeeId, workDate, lateCount, deductedBdt, existing, now) {
        if (!existing) {
            try {
                const created = await this.prisma.attendanceLateSms.create({
                    data: {
                        organizationId,
                        employeeId,
                        workDate,
                        lateCount,
                        deductedBdt,
                        status: 'sending',
                    },
                });
                return created.id;
            }
            catch (error) {
                if (typeof error === 'object' &&
                    error !== null &&
                    'code' in error &&
                    error.code === 'P2002') {
                    return null;
                }
                throw error;
            }
        }
        const stale = existing.status === 'sending' &&
            now.getTime() - existing.updatedAt.getTime() >= STALE_CLAIM_MS;
        const reversible = existing.status === 'skipped' && existing.error === NOT_LATE;
        if (existing.status !== 'failed' && !stale && !reversible)
            return null;
        const taken = await this.prisma.attendanceLateSms.updateMany({
            where: { id: existing.id, status: existing.status },
            data: { status: 'sending', error: null, lateCount, deductedBdt },
        });
        return taken.count ? existing.id : null;
    }
};
exports.LateSmsService = LateSmsService;
exports.LateSmsService = LateSmsService = LateSmsService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        sms_service_1.SmsService,
        payroll_service_1.PayrollService,
        attendance_service_1.AttendanceService])
], LateSmsService);
