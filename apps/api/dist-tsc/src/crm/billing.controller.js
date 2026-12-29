"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BillingController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const billing_service_1 = require("./billing.service");
class RechargeDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(100),
    tslib_1.__metadata("design:type", Number)
], RechargeDto.prototype, "amountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], RechargeDto.prototype, "paymentMethodId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], RechargeDto.prototype, "note", void 0);
class CreateInvoiceDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], CreateInvoiceDto.prototype, "amountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateInvoiceDto.prototype, "periodLabel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['Starter', 'Pro', 'Enterprise']),
    tslib_1.__metadata("design:type", String)
], CreateInvoiceDto.prototype, "plan", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateInvoiceDto.prototype, "date", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateInvoiceDto.prototype, "dueDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['paid', 'pending', 'overdue', 'cancelled']),
    tslib_1.__metadata("design:type", String)
], CreateInvoiceDto.prototype, "status", void 0);
class PaymentMethodDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['bkash', 'nagad', 'bank', 'card']),
    tslib_1.__metadata("design:type", String)
], PaymentMethodDto.prototype, "type", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PaymentMethodDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PaymentMethodDto.prototype, "lastFour", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], PaymentMethodDto.prototype, "isDefault", void 0);
let BillingController = class BillingController {
    constructor(billing) {
        this.billing = billing;
    }
    overview(user) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.getOverview(user.organizationId);
    }
    invoices(user) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.listInvoices(user.organizationId);
    }
    plans() {
        return this.billing.listPlans();
    }
    recharge(user, body) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.recordCredits(user.organizationId, body);
    }
    createInvoice(user, body) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.createInvoice(user.organizationId, body);
    }
    markPaid(user, id) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.markInvoicePaid(user.organizationId, id);
    }
    addPaymentMethod(user, body) {
        this.billing.requireOrg(user.organizationId);
        return this.billing.addPaymentMethod(user.organizationId, body);
    }
};
exports.BillingController = BillingController;
tslib_1.__decorate([
    (0, common_1.Get)('overview'),
    (0, decorators_1.RequirePermissions)('billing.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Tenant SaaS billing overview' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "overview", null);
tslib_1.__decorate([
    (0, common_1.Get)('invoices'),
    (0, decorators_1.RequirePermissions)('billing.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "invoices", null);
tslib_1.__decorate([
    (0, common_1.Get)('plans'),
    (0, decorators_1.RequirePermissions)('billing.view', 'platform.view'),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", []),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "plans", null);
tslib_1.__decorate([
    (0, common_1.Post)('recharge'),
    (0, decorators_1.RequirePermissions)('billing.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Record SMS credit top-up (no gateway charge)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RechargeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "recharge", null);
tslib_1.__decorate([
    (0, common_1.Post)('invoices'),
    (0, decorators_1.RequirePermissions)('billing.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateInvoiceDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "createInvoice", null);
tslib_1.__decorate([
    (0, common_1.Patch)('invoices/:id/paid'),
    (0, decorators_1.RequirePermissions)('billing.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "markPaid", null);
tslib_1.__decorate([
    (0, common_1.Post)('payment-methods'),
    (0, decorators_1.RequirePermissions)('billing.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PaymentMethodDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BillingController.prototype, "addPaymentMethod", null);
exports.BillingController = BillingController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Billing'),
    (0, common_1.Controller)('crm/billing'),
    tslib_1.__metadata("design:paramtypes", [billing_service_1.BillingService])
], BillingController);
