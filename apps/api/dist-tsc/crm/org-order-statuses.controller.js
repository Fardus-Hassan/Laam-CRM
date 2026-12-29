"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgOrderStatusesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const DISPLAY_MODES = ['sidebar', 'nested_tab', 'filter_only', 'sidebar_and_tab'];
const GROUPS = [
    'intake',
    'confirm',
    'fulfillment',
    'delivery',
    'returns',
    'terminal',
    'special',
];
class UpsertOrderStatusDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.Matches)(/^[a-z][a-z0-9_]*$/),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "labelBn", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "color", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(GROUPS),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "group", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "parentSlug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(DISPLAY_MODES),
    tslib_1.__metadata("design:type", String)
], UpsertOrderStatusDto.prototype, "displayMode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderStatusDto.prototype, "showInSidebar", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderStatusDto.prototype, "showInNestedTabs", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    tslib_1.__metadata("design:type", Number)
], UpsertOrderStatusDto.prototype, "sidebarOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderStatusDto.prototype, "isTerminal", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderStatusDto.prototype, "isDefault", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpsertOrderStatusDto.prototype, "allowedTransitions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpsertOrderStatusDto.prototype, "bulkActions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderStatusDto.prototype, "showInGroupByStatus", void 0);
class ReplaceManyDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => UpsertOrderStatusDto),
    tslib_1.__metadata("design:type", Array)
], ReplaceManyDto.prototype, "statuses", void 0);
let OrgOrderStatusesController = class OrgOrderStatusesController {
    constructor(statuses) {
        this.statuses = statuses;
    }
    list(user) {
        this.statuses.requireOrg(user.organizationId);
        return this.statuses.list(user.organizationId);
    }
    upsert(user, body) {
        this.statuses.requireOrg(user.organizationId);
        return this.statuses.upsert(user.organizationId, body);
    }
    replaceMany(user, body) {
        this.statuses.requireOrg(user.organizationId);
        return this.statuses.replaceMany(user.organizationId, body.statuses);
    }
    remove(user, id) {
        this.statuses.requireOrg(user.organizationId);
        return this.statuses.remove(user.organizationId, id);
    }
};
exports.OrgOrderStatusesController = OrgOrderStatusesController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderStatusesController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertOrderStatusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderStatusesController.prototype, "upsert", null);
tslib_1.__decorate([
    (0, common_1.Post)('replace'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ReplaceManyDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderStatusesController.prototype, "replaceMany", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderStatusesController.prototype, "remove", null);
exports.OrgOrderStatusesController = OrgOrderStatusesController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/settings/order-statuses'),
    tslib_1.__metadata("design:paramtypes", [org_order_statuses_service_1.OrgOrderStatusesService])
], OrgOrderStatusesController);
