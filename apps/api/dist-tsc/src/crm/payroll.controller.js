"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const payroll_activity_service_1 = require("./payroll-activity.service");
const payroll_loan_service_1 = require("./payroll-loan.service");
const payroll_pay_item_import_service_1 = require("./payroll-pay-item-import.service");
const payroll_service_1 = require("./payroll.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
function requireYearMonth(value) {
    if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
        throw new common_1.BadRequestException('yearMonth must be YYYY-MM');
    }
    return value;
}
function sendXlsx(res, filename, file) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file);
}
let PayrollController = class PayrollController {
    constructor(payroll, activity, loans, payItemImport) {
        this.payroll = payroll;
        this.activity = activity;
        this.loans = loans;
        this.payItemImport = payItemImport;
    }
    getSettings(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.getSettings(user.organizationId);
    }
    updateSettings(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.updateSettings(user.organizationId, parseBody(types_1.updatePayrollOrgSettingsPayloadSchema, body), user.userId);
    }
    getSalaryStructure(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.getSalaryStructure(user.organizationId);
    }
    saveSalaryStructure(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.saveSalaryStructure(user.organizationId, user.userId, parseBody(types_1.salaryStructurePayloadSchema, body));
    }
    listAllowanceTypes(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.listAllowanceTypes(user.organizationId, {
            includeInactive: true,
        });
    }
    createAllowanceType(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.createAllowanceType(user.organizationId, parseBody(types_1.createPayrollAllowanceTypePayloadSchema, body));
    }
    updateAllowanceType(user, id, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.updateAllowanceType(user.organizationId, id, parseBody(types_1.updatePayrollAllowanceTypePayloadSchema, body));
    }
    deactivateAllowanceType(user, id) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.deleteAllowanceType(user.organizationId, id).then(() => ({
            ok: true,
        }));
    }
    listPayItemTypes(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.listPayItemTypes(user.organizationId, {
            includeInactive: true,
        });
    }
    createPayItemType(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.createPayItemType(user.organizationId, parseBody(types_1.createPayrollPayItemTypePayloadSchema, body), user.userId);
    }
    updatePayItemType(user, id, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.updatePayItemType(user.organizationId, id, parseBody(types_1.updatePayrollPayItemTypePayloadSchema, body), user.userId);
    }
    listPayItemEntries(user, yearMonth) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.listPayItemEntries(user.organizationId, yearMonth ?? '');
    }
    savePayItemEntries(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.savePayItemEntries(user.organizationId, user.userId ?? null, parseBody(types_1.savePayrollPayItemEntriesPayloadSchema, body));
    }
    listProfiles(user, employeeId, q, page, pageSize, sortBy, sortDesc) {
        this.payroll.requireOrg(user.organizationId);
        const query = types_1.listPayrollProfilesQuerySchema.parse({
            employeeId: employeeId || undefined,
            q: q || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
            sortBy: sortBy || undefined,
            sortDesc: sortDesc || undefined,
        });
        return this.payroll.listProfiles(user.organizationId, {
            ...query,
            page: query.page ?? 1,
            pageSize: query.pageSize ?? 50,
        });
    }
    upsertProfile(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.upsertProfile(user.organizationId, parseBody(types_1.upsertEmployeeSalaryProfilePayloadSchema, body));
    }
    deleteProfile(user, id) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.deleteProfile(user.organizationId, id);
    }
    seedProfiles(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.seedProfilesFromTemplate(user.organizationId);
    }
    listPeriods(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.listPeriods(user.organizationId);
    }
    currentPeriod(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.getCurrentPeriodSnapshot(user.organizationId);
    }
    listPeriodLines(user, yearMonth, q, page, pageSize, sortBy, sortDesc) {
        this.payroll.requireOrg(user.organizationId);
        const query = types_1.listPayrollLinesQuerySchema.parse({
            yearMonth,
            q: q || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
            sortBy: sortBy || undefined,
            sortDesc: sortDesc || undefined,
        });
        return this.payroll.listPeriodLines(user.organizationId, query);
    }
    getPeriod(user, yearMonth) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.getPeriod(user.organizationId, yearMonth);
    }
    generate(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.generatePeriod(user.organizationId, parseBody(types_1.generatePayrollPeriodPayloadSchema, body), { userId: user.userId, name: user.name || user.email || user.userId });
    }
    approve(user, yearMonth) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.approvePeriod(user.organizationId, yearMonth, {
            userId: user.userId,
            name: user.name || user.email || user.userId,
        });
    }
    markPaid(user, yearMonth) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.markPaid(user.organizationId, yearMonth, {
            userId: user.userId,
            name: user.name || user.email || user.userId,
        });
    }
    async exportCsv(user, yearMonth, res) {
        this.payroll.requireOrg(user.organizationId);
        const period = await this.payroll.getPeriod(user.organizationId, yearMonth);
        const csv = this.payroll.exportPeriodCsv(period);
        res.setHeader('Content-Disposition', `attachment; filename="payroll-${yearMonth}.csv"`);
        res.send(csv);
    }
    async exportSalarySheet(user, yearMonth, res) {
        this.payroll.requireOrg(user.organizationId);
        const file = await this.payroll.exportSalarySheet(user.organizationId, yearMonth, user.userId);
        sendXlsx(res, `salary-sheet-${yearMonth}.xlsx`, file);
    }
    async exportPaymentAdvice(user, yearMonth, res) {
        this.payroll.requireOrg(user.organizationId);
        const file = await this.payroll.exportBankAdvice(user.organizationId, yearMonth, user.userId);
        sendXlsx(res, `payment-advice-${yearMonth}.xlsx`, file);
    }
    listActivities(user, query) {
        this.payroll.requireOrg(user.organizationId);
        return this.activity.list(user.organizationId, parseBody(types_1.listPayrollActivitiesQuerySchema, query));
    }
    async payItemTemplate(user, yearMonth, res) {
        this.payroll.requireOrg(user.organizationId);
        const ym = requireYearMonth(yearMonth);
        const file = await this.payItemImport.template(user.organizationId, ym);
        sendXlsx(res, `monthly-amounts-${ym}.xlsx`, file);
    }
    importPayItems(user, yearMonth, dryRun, file) {
        this.payroll.requireOrg(user.organizationId);
        return this.payItemImport.import(user.organizationId, user.userId, requireYearMonth(yearMonth), file.buffer, dryRun === '1' || dryRun === 'true');
    }
    listLoans(user, status, employeeId) {
        this.payroll.requireOrg(user.organizationId);
        return this.loans.list(user.organizationId, { status, employeeId });
    }
    createLoan(user, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.loans.create(user.organizationId, user.userId, parseBody(types_1.createEmployeeLoanPayloadSchema, body));
    }
    updateLoan(user, id, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.loans.update(user.organizationId, id, user.userId, parseBody(types_1.updateEmployeeLoanPayloadSchema, body));
    }
    addLoanRepayment(user, id, body) {
        this.payroll.requireOrg(user.organizationId);
        return this.loans.addCashRepayment(user.organizationId, id, user.userId, parseBody(types_1.addLoanCashRepaymentPayloadSchema, body));
    }
    myPayslips(user) {
        this.payroll.requireOrg(user.organizationId);
        return this.payroll.myPayslips(user.organizationId, user.userId);
    }
};
exports.PayrollController = PayrollController;
tslib_1.__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "getSettings", null);
tslib_1.__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "updateSettings", null);
tslib_1.__decorate([
    (0, common_1.Get)('salary-structure'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "getSalaryStructure", null);
tslib_1.__decorate([
    (0, common_1.Put)('salary-structure'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "saveSalaryStructure", null);
tslib_1.__decorate([
    (0, common_1.Get)('allowance-types'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listAllowanceTypes", null);
tslib_1.__decorate([
    (0, common_1.Post)('allowance-types'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "createAllowanceType", null);
tslib_1.__decorate([
    (0, common_1.Patch)('allowance-types/:id'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "updateAllowanceType", null);
tslib_1.__decorate([
    (0, common_1.Patch)('allowance-types/:id/deactivate'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "deactivateAllowanceType", null);
tslib_1.__decorate([
    (0, common_1.Get)('pay-item-types'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listPayItemTypes", null);
tslib_1.__decorate([
    (0, common_1.Post)('pay-item-types'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "createPayItemType", null);
tslib_1.__decorate([
    (0, common_1.Patch)('pay-item-types/:id'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "updatePayItemType", null);
tslib_1.__decorate([
    (0, common_1.Get)('pay-items/entries'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listPayItemEntries", null);
tslib_1.__decorate([
    (0, common_1.Put)('pay-items/entries'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "savePayItemEntries", null);
tslib_1.__decorate([
    (0, common_1.Get)('profiles'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('employeeId')),
    tslib_1.__param(2, (0, common_1.Query)('q')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__param(5, (0, common_1.Query)('sortBy')),
    tslib_1.__param(6, (0, common_1.Query)('sortDesc')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listProfiles", null);
tslib_1.__decorate([
    (0, common_1.Put)('profiles'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "upsertProfile", null);
tslib_1.__decorate([
    (0, common_1.Delete)('profiles/:id'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "deleteProfile", null);
tslib_1.__decorate([
    (0, common_1.Post)('profiles/seed-from-template'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "seedProfiles", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listPeriods", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/current'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "currentPeriod", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth/lines'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('q')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__param(5, (0, common_1.Query)('sortBy')),
    tslib_1.__param(6, (0, common_1.Query)('sortDesc')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listPeriodLines", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "getPeriod", null);
tslib_1.__decorate([
    (0, common_1.Post)('periods/generate'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "generate", null);
tslib_1.__decorate([
    (0, common_1.Patch)('periods/:yearMonth/approve'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "approve", null);
tslib_1.__decorate([
    (0, common_1.Patch)('periods/:yearMonth/paid'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "markPaid", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth/export'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    (0, common_1.Header)('Content-Type', 'text/csv; charset=utf-8'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PayrollController.prototype, "exportCsv", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth/salary-sheet.xlsx'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PayrollController.prototype, "exportSalarySheet", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth/payment-advice.xlsx'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PayrollController.prototype, "exportPaymentAdvice", null);
tslib_1.__decorate([
    (0, common_1.Get)('activities'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listActivities", null);
tslib_1.__decorate([
    (0, common_1.Get)('pay-items/template.xlsx'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PayrollController.prototype, "payItemTemplate", null);
tslib_1.__decorate([
    (0, common_1.Post)('pay-items/import'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 2 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('dryRun')),
    tslib_1.__param(3, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 })],
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "importPayItems", null);
tslib_1.__decorate([
    (0, common_1.Get)('loans'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('employeeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "listLoans", null);
tslib_1.__decorate([
    (0, common_1.Post)('loans'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "createLoan", null);
tslib_1.__decorate([
    (0, common_1.Patch)('loans/:id'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "updateLoan", null);
tslib_1.__decorate([
    (0, common_1.Post)('loans/:id/repayments'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "addLoanRepayment", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/payslips'),
    (0, decorators_1.RequirePermissions)('payroll.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PayrollController.prototype, "myPayslips", null);
exports.PayrollController = PayrollController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Payroll'),
    (0, common_1.Controller)('crm/payroll'),
    tslib_1.__metadata("design:paramtypes", [payroll_service_1.PayrollService,
        payroll_activity_service_1.PayrollActivityService,
        payroll_loan_service_1.PayrollLoanService,
        payroll_pay_item_import_service_1.PayrollPayItemImportService])
], PayrollController);
