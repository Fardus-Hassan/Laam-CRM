"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollLoanService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const payroll_activity_service_1 = require("./payroll-activity.service");
const payroll_line_calc_util_1 = require("./payroll-line-calc.util");
const KIND_LABEL = {
    loan: 'Loan',
    advance: 'Advance',
};
function repaidBdt(rows) {
    return (0, payroll_line_calc_util_1.roundMoney)(rows.reduce((sum, r) => sum + r.amountBdt, 0));
}
let PayrollLoanService = class PayrollLoanService {
    constructor(prisma, activity) {
        this.prisma = prisma;
        this.activity = activity;
        this.include = {
            repayments: true,
            employee: { select: { name: true, employeeCode: true } },
        };
    }
    map(row) {
        const repaid = repaidBdt(row.repayments);
        const outstanding = (0, payroll_line_calc_util_1.roundMoney)(Math.max(0, row.principalBdt - repaid));
        return {
            id: row.id,
            employeeId: row.employeeId,
            employeeName: row.employee.name,
            employeeCode: row.employee.employeeCode,
            kind: row.kind === 'advance' ? 'advance' : 'loan',
            principalBdt: row.principalBdt,
            instalmentBdt: row.instalmentBdt,
            startYearMonth: row.startYearMonth,
            status: (['active', 'closed', 'cancelled'].includes(row.status)
                ? row.status
                : 'active'),
            repaidBdt: repaid,
            outstandingBdt: outstanding,
            instalmentsLeft: row.status === 'active' && row.instalmentBdt > 0
                ? Math.ceil(outstanding / row.instalmentBdt)
                : 0,
            note: row.note,
            createdByName: row.createdByName,
            createdAt: row.createdAt.toISOString(),
            repayments: [...row.repayments]
                .sort((a, b) => b.yearMonth.localeCompare(a.yearMonth))
                .map((r) => ({
                id: r.id,
                yearMonth: r.yearMonth,
                amountBdt: r.amountBdt,
                source: r.source === 'cash' ? 'cash' : 'payroll',
                note: r.note,
                createdAt: r.createdAt.toISOString(),
            })),
        };
    }
    async load(organizationId, id) {
        const row = await this.prisma.employeeLoan.findFirst({
            where: { id, organizationId },
            include: this.include,
        });
        if (!row)
            throw new common_1.NotFoundException('Loan not found');
        return row;
    }
    async list(organizationId, filters = {}) {
        const rows = await this.prisma.employeeLoan.findMany({
            where: {
                organizationId,
                ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {}),
                ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
            },
            include: this.include,
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            take: 500,
        });
        return rows.map((r) => this.map(r));
    }
    async create(organizationId, actorUserId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: payload.employeeId, organizationId },
            select: { id: true, name: true },
        });
        if (!employee)
            throw new common_1.BadRequestException('Employee not found');
        const locked = await this.prisma.payrollPeriod.findFirst({
            where: {
                organizationId,
                yearMonth: payload.startYearMonth,
                status: { not: 'draft' },
            },
            select: { status: true },
        });
        if (locked) {
            throw new common_1.BadRequestException(`${payload.startYearMonth} payroll is already ${locked.status}. Start the deduction from a later month.`);
        }
        const createdByName = await this.activity.actorName(actorUserId);
        const row = await this.prisma.$transaction(async (tx) => {
            const created = await tx.employeeLoan.create({
                data: {
                    organizationId,
                    employeeId: employee.id,
                    kind: payload.kind,
                    principalBdt: (0, payroll_line_calc_util_1.roundMoney)(payload.principalBdt),
                    instalmentBdt: (0, payroll_line_calc_util_1.roundMoney)(payload.instalmentBdt),
                    startYearMonth: payload.startYearMonth,
                    note: payload.note?.trim() || null,
                    createdByUserId: actorUserId,
                    createdByName,
                },
                include: this.include,
            });
            await this.activity.record({
                organizationId,
                entityType: 'loan',
                entityId: created.id,
                yearMonth: payload.startYearMonth,
                action: 'created',
                label: `${KIND_LABEL[payload.kind]} given: ${employee.name}, Tk ${(0, payroll_line_calc_util_1.roundMoney)(payload.principalBdt)}`,
                description: `Tk ${(0, payroll_line_calc_util_1.roundMoney)(payload.instalmentBdt)} a month from ${payload.startYearMonth}${payload.note?.trim() ? `\n${payload.note.trim()}` : ''}`,
                actorUserId,
            }, tx);
            return created;
        });
        return this.map(row);
    }
    async update(organizationId, id, actorUserId, payload) {
        const row = await this.load(organizationId, id);
        const current = this.map(row);
        const data = {};
        const notes = [];
        if (payload.instalmentBdt !== undefined) {
            if (current.status !== 'active') {
                throw new common_1.BadRequestException('Only an active loan can change its instalment');
            }
            const next = (0, payroll_line_calc_util_1.roundMoney)(payload.instalmentBdt);
            if (next !== row.instalmentBdt) {
                data.instalmentBdt = next;
                notes.push(`Instalment: Tk ${row.instalmentBdt} → Tk ${next}`);
            }
        }
        if (payload.note !== undefined) {
            data.note = payload.note?.trim() || null;
        }
        if (payload.status && payload.status !== current.status) {
            if (payload.status === 'cancelled' && row.repayments.length > 0) {
                throw new common_1.BadRequestException('This loan already has repayments. Close it instead of cancelling.');
            }
            if (payload.status === 'active' && current.outstandingBdt <= 0) {
                throw new common_1.BadRequestException('Nothing is left to repay on this loan');
            }
            data.status = payload.status;
            data.closedAt = payload.status === 'active' ? null : new Date();
            notes.push(payload.status === 'closed'
                ? `Closed with Tk ${current.outstandingBdt} not repaid`
                : `Status: ${current.status} → ${payload.status}`);
        }
        if (Object.keys(data).length === 0)
            return current;
        const updated = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.employeeLoan.update({
                where: { id },
                data,
                include: this.include,
            });
            if (notes.length) {
                await this.activity.record({
                    organizationId,
                    entityType: 'loan',
                    entityId: id,
                    action: payload.status ? `status_${payload.status}` : 'updated',
                    label: `${KIND_LABEL[current.kind]} changed: ${current.employeeName}`,
                    description: notes.join('\n'),
                    actorUserId,
                }, tx);
            }
            return saved;
        });
        return this.map(updated);
    }
    async addCashRepayment(organizationId, id, actorUserId, payload) {
        const row = await this.load(organizationId, id);
        const current = this.map(row);
        if (current.status !== 'active') {
            throw new common_1.BadRequestException('Only an active loan takes repayments');
        }
        const amount = (0, payroll_line_calc_util_1.roundMoney)(payload.amountBdt);
        if (amount > current.outstandingBdt) {
            throw new common_1.BadRequestException(`Only Tk ${current.outstandingBdt} is left to repay`);
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            await tx.employeeLoanRepayment.create({
                data: {
                    organizationId,
                    loanId: id,
                    yearMonth: payload.yearMonth,
                    amountBdt: amount,
                    source: 'cash',
                    note: payload.note?.trim() || null,
                    createdByUserId: actorUserId,
                },
            });
            const closes = (0, payroll_line_calc_util_1.roundMoney)(current.outstandingBdt - amount) <= 0;
            if (closes) {
                await tx.employeeLoan.update({
                    where: { id },
                    data: { status: 'closed', closedAt: new Date() },
                });
            }
            await this.activity.record({
                organizationId,
                entityType: 'loan',
                entityId: id,
                yearMonth: payload.yearMonth,
                action: 'cash_repayment',
                label: `Cash repayment Tk ${amount}: ${current.employeeName}`,
                description: closes ? 'Fully repaid, loan closed' : (payload.note?.trim() ?? null),
                actorUserId,
            }, tx);
            return tx.employeeLoan.findUniqueOrThrow({ where: { id }, include: this.include });
        });
        return this.map(updated);
    }
    /**
     * What each active loan takes from this month's pay: the instalment, or what is
     * left if less. Payroll repayments for this same month are ignored so a draft can
     * be regenerated without counting itself.
     */
    async instalmentsForMonth(organizationId, yearMonth) {
        const loans = await this.prisma.employeeLoan.findMany({
            where: { organizationId, status: 'active', startYearMonth: { lte: yearMonth } },
            include: { repayments: { select: { amountBdt: true, yearMonth: true, source: true } } },
            orderBy: { createdAt: 'asc' },
        });
        const out = new Map();
        for (const loan of loans) {
            const repaid = repaidBdt(loan.repayments.filter((r) => !(r.source === 'payroll' && r.yearMonth === yearMonth)));
            const amountBdt = (0, payroll_line_calc_util_1.roundMoney)(Math.min(loan.instalmentBdt, Math.max(0, loan.principalBdt - repaid)));
            if (amountBdt <= 0)
                continue;
            const list = out.get(loan.employeeId) ?? [];
            list.push({
                loanId: loan.id,
                kind: loan.kind === 'advance' ? 'advance' : 'loan',
                amountBdt,
            });
            out.set(loan.employeeId, list);
        }
        return out;
    }
    /** On approve: book each instalment on the payslips as a repayment, closing paid-off loans. */
    async recordPayrollRepayments(tx, organizationId, period, items) {
        if (items.length === 0)
            return;
        const loanIds = [...new Set(items.map((i) => i.loanId))];
        await tx.employeeLoanRepayment.deleteMany({
            where: {
                organizationId,
                loanId: { in: loanIds },
                yearMonth: period.yearMonth,
                source: 'payroll',
            },
        });
        await tx.employeeLoanRepayment.createMany({
            data: items.map((i) => ({
                organizationId,
                loanId: i.loanId,
                yearMonth: period.yearMonth,
                amountBdt: (0, payroll_line_calc_util_1.roundMoney)(i.amountBdt),
                source: 'payroll',
                periodId: period.id,
            })),
        });
        const loans = await tx.employeeLoan.findMany({
            where: { organizationId, id: { in: loanIds }, status: 'active' },
            include: { repayments: { select: { amountBdt: true } } },
        });
        const paidOff = loans
            .filter((l) => (0, payroll_line_calc_util_1.roundMoney)(l.principalBdt - repaidBdt(l.repayments)) <= 0)
            .map((l) => l.id);
        if (paidOff.length) {
            await tx.employeeLoan.updateMany({
                where: { id: { in: paidOff } },
                data: { status: 'closed', closedAt: new Date() },
            });
        }
    }
};
exports.PayrollLoanService = PayrollLoanService;
exports.PayrollLoanService = PayrollLoanService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        payroll_activity_service_1.PayrollActivityService])
], PayrollLoanService);
