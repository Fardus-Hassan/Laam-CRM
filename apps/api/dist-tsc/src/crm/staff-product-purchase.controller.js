"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StaffProductPurchaseController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const staff_product_purchase_service_1 = require("./staff-product-purchase.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
let StaffProductPurchaseController = class StaffProductPurchaseController {
    constructor(purchases) {
        this.purchases = purchases;
    }
    queue(user) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.getDraftQueue(user.organizationId);
    }
    list(user, yearMonth, employeeId, status, q, page, pageSize) {
        this.purchases.requireOrg(user.organizationId);
        const query = types_1.listStaffProductPurchasesQuerySchema.parse({
            yearMonth: yearMonth || undefined,
            employeeId: employeeId || undefined,
            status: status || undefined,
            q: q || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
        });
        return this.purchases.list(user.organizationId, {
            ...query,
            page: query.page ?? 1,
            pageSize: query.pageSize ?? 50,
        });
    }
    get(user, id) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.get(user.organizationId, id);
    }
    create(user, body) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.create(user.organizationId, parseBody(types_1.createStaffProductPurchasePayloadSchema, body), { userId: user.userId });
    }
    update(user, id, body) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.update(user.organizationId, id, parseBody(types_1.updateStaffProductPurchasePayloadSchema, body));
    }
    approve(user, id) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.approve(user.organizationId, id, {
            userId: user.userId,
        });
    }
    cancel(user, id) {
        this.purchases.requireOrg(user.organizationId);
        return this.purchases.cancel(user.organizationId, id);
    }
};
exports.StaffProductPurchaseController = StaffProductPurchaseController;
tslib_1.__decorate([
    (0, common_1.Get)('queue'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "queue", null);
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('employeeId')),
    tslib_1.__param(3, (0, common_1.Query)('status')),
    tslib_1.__param(4, (0, common_1.Query)('q')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('payroll.view', 'payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Put)(':id'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/approve'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "approve", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/cancel'),
    (0, decorators_1.RequirePermissions)('payroll.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffProductPurchaseController.prototype, "cancel", null);
exports.StaffProductPurchaseController = StaffProductPurchaseController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Staff product purchases'),
    (0, common_1.Controller)('crm/payroll/staff-purchases'),
    tslib_1.__metadata("design:paramtypes", [staff_product_purchase_service_1.StaffProductPurchaseService])
], StaffProductPurchaseController);
