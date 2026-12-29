"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const billing_service_1 = require("../crm/billing.service");
const platform_service_1 = require("./platform.service");
function parseCreateTenantBody(body) {
    const name = body.name?.trim();
    const slug = body.slug?.trim();
    const plan = body.plan;
    const ownerName = body.owner?.name?.trim();
    const ownerEmail = body.owner?.email?.trim();
    if (!name || !slug) {
        throw new common_1.BadRequestException('name and slug are required');
    }
    if (!['Starter', 'Pro', 'Enterprise'].includes(plan ?? '')) {
        throw new common_1.BadRequestException('Invalid plan');
    }
    if (!ownerName || !ownerEmail) {
        throw new common_1.BadRequestException('Owner name and email are required');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
        throw new common_1.BadRequestException('Invalid owner email');
    }
    const additionalAdmins = (body.additionalAdmins ?? [])
        .map((admin) => ({
        name: admin.name?.trim() ?? '',
        email: admin.email?.trim() ?? '',
    }))
        .filter((admin) => admin.name && admin.email);
    for (const admin of additionalAdmins) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email)) {
            throw new common_1.BadRequestException(`Invalid admin email: ${admin.email}`);
        }
    }
    return {
        name,
        slug,
        plan: plan,
        owner: {
            name: ownerName,
            email: ownerEmail,
            phone: body.owner?.phone?.trim() || undefined,
        },
        additionalAdmins,
    };
}
class AddTenantAdminDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], AddTenantAdminDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], AddTenantAdminDto.prototype, "email", void 0);
let PlatformController = class PlatformController {
    constructor(platform, billing) {
        this.platform = platform;
        this.billing = billing;
    }
    listBilling(user) {
        this.platform.assertSuperAdmin(user);
        return this.billing.listPlatformBilling();
    }
    listTenants(user) {
        this.platform.assertSuperAdmin(user);
        return this.platform.listTenants();
    }
    getTenant(user, id) {
        this.platform.assertSuperAdmin(user);
        return this.platform.getTenant(id);
    }
    getTenantOwner(user, id) {
        this.platform.assertSuperAdmin(user);
        return this.platform.getTenantOwner(id);
    }
    createTenant(user, body) {
        this.platform.assertSuperAdmin(user);
        return this.platform.createTenant(parseCreateTenantBody(body));
    }
    updateStatus(user, id, body) {
        this.platform.assertSuperAdmin(user);
        return this.platform.updateTenantStatus(id, body.status);
    }
    deleteTenant(user, id) {
        this.platform.assertSuperAdmin(user);
        return this.platform.deleteTenant(id);
    }
    addAdmin(user, id, body) {
        this.platform.assertSuperAdmin(user);
        return this.platform.addTenantAdmin(id, body);
    }
    setAdminStatus(user, id, userId, body) {
        this.platform.assertSuperAdmin(user);
        return this.platform.setTenantAdminStatus(id, userId, body.status);
    }
};
exports.PlatformController = PlatformController;
tslib_1.__decorate([
    (0, common_1.Get)('billing'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "listBilling", null);
tslib_1.__decorate([
    (0, common_1.Get)('tenants'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "listTenants", null);
tslib_1.__decorate([
    (0, common_1.Get)('tenants/:id'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "getTenant", null);
tslib_1.__decorate([
    (0, common_1.Get)('tenants/:id/owner'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "getTenantOwner", null);
tslib_1.__decorate([
    (0, common_1.Post)('tenants'),
    (0, common_1.UsePipes)(new common_1.ValidationPipe({ whitelist: false, transform: false })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "createTenant", null);
tslib_1.__decorate([
    (0, common_1.Patch)('tenants/:id/status'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "updateStatus", null);
tslib_1.__decorate([
    (0, common_1.Delete)('tenants/:id'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "deleteTenant", null);
tslib_1.__decorate([
    (0, common_1.Post)('tenants/:id/admins'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, AddTenantAdminDto]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "addAdmin", null);
tslib_1.__decorate([
    (0, common_1.Patch)('tenants/:id/admins/:userId/status'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Param)('userId')),
    tslib_1.__param(3, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PlatformController.prototype, "setAdminStatus", null);
exports.PlatformController = PlatformController = tslib_1.__decorate([
    (0, common_1.Controller)('platform'),
    (0, decorators_1.Roles)('super_admin'),
    tslib_1.__metadata("design:paramtypes", [platform_service_1.PlatformService,
        billing_service_1.BillingService])
], PlatformController);
