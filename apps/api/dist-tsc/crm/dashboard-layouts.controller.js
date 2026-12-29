"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardLayoutsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const dashboard_layout_service_1 = require("./dashboard-layout.service");
let DashboardLayoutsController = class DashboardLayoutsController {
    constructor(layouts) {
        this.layouts = layouts;
    }
    getLayout(user, roleId, role, template) {
        this.layouts.requireOrg(user.organizationId);
        return this.layouts.getLayout(user.organizationId, {
            roleId,
            role,
            template,
        });
    }
    updateLayout(user, body) {
        this.layouts.requireOrg(user.organizationId);
        return this.layouts.updateLayout(user.organizationId, body);
    }
    resetLayout(user, roleId, role, template) {
        this.layouts.requireOrg(user.organizationId);
        return this.layouts.resetLayout(user.organizationId, {
            roleId,
            role,
            template,
        });
    }
};
exports.DashboardLayoutsController = DashboardLayoutsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('dashboard.view', 'settings.manage', 'settings.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get org dashboard layout for Org Admin / custom role id (preferred)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('roleId')),
    tslib_1.__param(2, (0, common_1.Query)('role')),
    tslib_1.__param(3, (0, common_1.Query)('template')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], DashboardLayoutsController.prototype, "getLayout", null);
tslib_1.__decorate([
    (0, common_1.Put)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Save org dashboard layout for Org Admin or a custom role',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], DashboardLayoutsController.prototype, "updateLayout", null);
tslib_1.__decorate([
    (0, common_1.Delete)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Reset org dashboard layout to system default' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('roleId')),
    tslib_1.__param(2, (0, common_1.Query)('role')),
    tslib_1.__param(3, (0, common_1.Query)('template')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], DashboardLayoutsController.prototype, "resetLayout", null);
exports.DashboardLayoutsController = DashboardLayoutsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Dashboard layouts'),
    (0, common_1.Controller)('crm/dashboard-layouts'),
    tslib_1.__metadata("design:paramtypes", [dashboard_layout_service_1.DashboardLayoutService])
], DashboardLayoutsController);
