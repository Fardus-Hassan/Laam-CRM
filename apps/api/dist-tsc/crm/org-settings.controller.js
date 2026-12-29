"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgSettingsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const org_settings_service_1 = require("./org-settings.service");
class UpdateOrgProfileDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "website", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "timezone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "currency", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "orderPrefix", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrgProfileDto.prototype, "defaultCourier", void 0);
let OrgSettingsController = class OrgSettingsController {
    constructor(settings) {
        this.settings = settings;
    }
    getSetupGaps(user) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return this.settings.getSetupGaps(user.organizationId);
    }
    getSettings(user) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return this.settings.getSettings(user.organizationId);
    }
    updateProfile(user, body) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return this.settings.updateProfile(user.organizationId, body);
    }
    updateIntegration() {
        throw new common_1.BadRequestException('Connect couriers and SMS from Settings → Integrations');
    }
    disconnectIntegration(_provider) {
        throw new common_1.BadRequestException('Disconnect integrations from Settings → Integrations');
    }
};
exports.OrgSettingsController = OrgSettingsController;
tslib_1.__decorate([
    (0, common_1.Get)('setup-gaps'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Dashboard setup gaps (no secrets — flags and settings links only)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgSettingsController.prototype, "getSetupGaps", null);
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view', 'brand.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Organization profile and integration summary' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgSettingsController.prototype, "getSettings", null);
tslib_1.__decorate([
    (0, common_1.Patch)('profile'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update organization profile and order defaults' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpdateOrgProfileDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgSettingsController.prototype, "updateProfile", null);
tslib_1.__decorate([
    (0, common_1.Put)('integrations'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", []),
    tslib_1.__metadata("design:returntype", void 0)
], OrgSettingsController.prototype, "updateIntegration", null);
tslib_1.__decorate([
    (0, common_1.Delete)('integrations/:provider'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, common_1.Param)('provider')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgSettingsController.prototype, "disconnectIntegration", null);
exports.OrgSettingsController = OrgSettingsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Organization settings'),
    (0, common_1.Controller)('crm/settings'),
    tslib_1.__metadata("design:paramtypes", [org_settings_service_1.OrgSettingsService])
], OrgSettingsController);
