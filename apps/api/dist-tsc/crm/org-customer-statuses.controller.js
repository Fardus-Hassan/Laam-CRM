"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgCustomerStatusesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const customers_service_1 = require("./customers.service");
class UpsertCustomerStatusDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCustomerStatusDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertCustomerStatusDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCustomerStatusDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCustomerStatusDto.prototype, "color", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpsertCustomerStatusDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertCustomerStatusDto.prototype, "isActive", void 0);
class SetActiveDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], SetActiveDto.prototype, "isActive", void 0);
let OrgCustomerStatusesController = class OrgCustomerStatusesController {
    constructor(customers) {
        this.customers = customers;
    }
    list(user) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.listStatuses(user.organizationId);
    }
    upsert(user, body) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.upsertStatus(user.organizationId, body);
    }
    setActive(user, id, body) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.setStatusActive(user.organizationId, id, body.isActive);
    }
    async remove(user, id) {
        this.customers.requireOrg(user.organizationId);
        await this.customers.deleteStatus(user.organizationId, id);
        return { ok: true };
    }
};
exports.OrgCustomerStatusesController = OrgCustomerStatusesController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view', 'companies.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgCustomerStatusesController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'companies.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertCustomerStatusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgCustomerStatusesController.prototype, "upsert", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/active'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'companies.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, SetActiveDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgCustomerStatusesController.prototype, "setActive", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'companies.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrgCustomerStatusesController.prototype, "remove", null);
exports.OrgCustomerStatusesController = OrgCustomerStatusesController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/settings/customer-statuses'),
    tslib_1.__metadata("design:paramtypes", [customers_service_1.CustomersService])
], OrgCustomerStatusesController);
