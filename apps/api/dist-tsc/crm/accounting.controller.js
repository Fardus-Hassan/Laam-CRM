"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountingController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const accounting_service_1 = require("./accounting.service");
class CreateIncomeDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "date", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "category", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsPositive)(),
    tslib_1.__metadata("design:type", Number)
], CreateIncomeDto.prototype, "amount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "paymentMethod", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "accountName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "reference", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateIncomeDto.prototype, "relatedOrderId", void 0);
class CreateExpenseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "date", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "category", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsPositive)(),
    tslib_1.__metadata("design:type", Number)
], CreateExpenseDto.prototype, "amount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "paymentMethod", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "accountName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "reference", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateExpenseDto.prototype, "relatedSupplier", void 0);
class CreateAccountDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateAccountDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateAccountDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['asset', 'liability', 'equity', 'income', 'expense']),
    tslib_1.__metadata("design:type", String)
], CreateAccountDto.prototype, "type", void 0);
class SetActiveDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], SetActiveDto.prototype, "isActive", void 0);
let AccountingController = class AccountingController {
    constructor(accounting) {
        this.accounting = accounting;
    }
    overview(user) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.getOverview(user.organizationId);
    }
    listIncome(user, filter, search, page = '1', pageSize = '20', dateFrom, dateTo, tz) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listIncome(user.organizationId, {
            filter,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
            dateFrom,
            dateTo,
            tz,
        });
    }
    createIncome(user, body) {
        this.accounting.requireOrg(user.organizationId);
        const payload = { ...body };
        return this.accounting.createIncome(user.organizationId, payload, (0, actor_util_1.actorFromUser)(user).name);
    }
    listExpenses(user, filter, search, page = '1', pageSize = '20', dateFrom, dateTo, tz) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listExpenses(user.organizationId, {
            filter,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
            dateFrom,
            dateTo,
            tz,
        });
    }
    createExpense(user, body) {
        this.accounting.requireOrg(user.organizationId);
        const payload = { ...body };
        return this.accounting.createExpense(user.organizationId, payload, (0, actor_util_1.actorFromUser)(user).name);
    }
    listLedger(user, search, page = '1', pageSize = '20', dateFrom, dateTo, tz) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listLedger(user.organizationId, {
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
            dateFrom,
            dateTo,
            tz,
        });
    }
    receivables(user) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listReceivables(user.organizationId);
    }
    collectReceivable(user, id) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.markReceivableCollected(user.organizationId, id);
    }
    payables(user) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listPayables(user.organizationId);
    }
    payPayable(user, id) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.markPayablePaid(user.organizationId, id);
    }
    cashBank(user) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listCashBank(user.organizationId);
    }
    chart(user) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.listChartOfAccounts(user.organizationId);
    }
    createAccount(user, body) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.createAccount(user.organizationId, body);
    }
    patchAccount(user, id, body) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.setAccountActive(user.organizationId, id, body.isActive);
    }
    profitLoss(user, from, to) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.getProfitLoss(user.organizationId, from, to);
    }
    balanceSheet(user, asOf) {
        this.accounting.requireOrg(user.organizationId);
        return this.accounting.getBalanceSheet(user.organizationId, asOf);
    }
};
exports.AccountingController = AccountingController;
tslib_1.__decorate([
    (0, common_1.Get)('overview'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Accounting overview KPIs' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "overview", null);
tslib_1.__decorate([
    (0, common_1.Get)('income'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('filter')),
    tslib_1.__param(2, (0, common_1.Query)('search')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__param(5, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(6, (0, common_1.Query)('dateTo')),
    tslib_1.__param(7, (0, common_1.Query)('tz')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object, Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "listIncome", null);
tslib_1.__decorate([
    (0, common_1.Post)('income'),
    (0, decorators_1.RequirePermissions)('accounting.create'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateIncomeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "createIncome", null);
tslib_1.__decorate([
    (0, common_1.Get)('expenses'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('filter')),
    tslib_1.__param(2, (0, common_1.Query)('search')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__param(5, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(6, (0, common_1.Query)('dateTo')),
    tslib_1.__param(7, (0, common_1.Query)('tz')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object, Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "listExpenses", null);
tslib_1.__decorate([
    (0, common_1.Post)('expenses'),
    (0, decorators_1.RequirePermissions)('accounting.create'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateExpenseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "createExpense", null);
tslib_1.__decorate([
    (0, common_1.Get)('ledger'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__param(4, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(5, (0, common_1.Query)('dateTo')),
    tslib_1.__param(6, (0, common_1.Query)('tz')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object, Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "listLedger", null);
tslib_1.__decorate([
    (0, common_1.Get)('receivables'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "receivables", null);
tslib_1.__decorate([
    (0, common_1.Post)('receivables/:id/collect'),
    (0, decorators_1.RequirePermissions)('accounting.create', 'accounting.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "collectReceivable", null);
tslib_1.__decorate([
    (0, common_1.Get)('payables'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "payables", null);
tslib_1.__decorate([
    (0, common_1.Post)('payables/:id/pay'),
    (0, decorators_1.RequirePermissions)('accounting.create', 'accounting.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "payPayable", null);
tslib_1.__decorate([
    (0, common_1.Get)('cash-bank'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "cashBank", null);
tslib_1.__decorate([
    (0, common_1.Get)('chart-of-accounts'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "chart", null);
tslib_1.__decorate([
    (0, common_1.Post)('chart-of-accounts'),
    (0, decorators_1.RequirePermissions)('accounting.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateAccountDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "createAccount", null);
tslib_1.__decorate([
    (0, common_1.Patch)('chart-of-accounts/:id'),
    (0, decorators_1.RequirePermissions)('accounting.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, SetActiveDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "patchAccount", null);
tslib_1.__decorate([
    (0, common_1.Get)('reports/profit-loss'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "profitLoss", null);
tslib_1.__decorate([
    (0, common_1.Get)('reports/balance-sheet'),
    (0, decorators_1.RequirePermissions)('accounting.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('asOf')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AccountingController.prototype, "balanceSheet", null);
exports.AccountingController = AccountingController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Accounting'),
    (0, common_1.Controller)('crm/accounting'),
    tslib_1.__metadata("design:paramtypes", [accounting_service_1.AccountingService])
], AccountingController);
