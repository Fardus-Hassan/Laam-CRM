"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutomationsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const automations_service_1 = require("./automations.service");
class UpsertAutomationsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertAutomationsDto.prototype, "autoSmsOnStatusChange", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpsertAutomationsDto.prototype, "statusSmsMap", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertAutomationsDto.prototype, "autoFollowupOnStatusChange", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpsertAutomationsDto.prototype, "statusFollowupMap", void 0);
let AutomationsController = class AutomationsController {
    constructor(automations) {
        this.automations = automations;
    }
    get(user) {
        this.automations.requireOrg(user.organizationId);
        return this.automations.getSettings(user.organizationId);
    }
    put(user, body) {
        this.automations.requireOrg(user.organizationId);
        return this.automations.updateSettings(user.organizationId, body);
    }
};
exports.AutomationsController = AutomationsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get SMS + follow-up automation settings' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AutomationsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Put)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update SMS and/or follow-up automation settings' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertAutomationsDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AutomationsController.prototype, "put", null);
exports.AutomationsController = AutomationsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Automations'),
    (0, common_1.Controller)('crm/settings/automations'),
    tslib_1.__metadata("design:paramtypes", [automations_service_1.AutomationsService])
], AutomationsController);
