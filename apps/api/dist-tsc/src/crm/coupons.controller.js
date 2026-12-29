"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CouponsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const coupons_service_1 = require("./coupons.service");
class CreateCouponDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateCouponDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateCouponDto.prototype, "type", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], CreateCouponDto.prototype, "value", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateCouponDto.prototype, "minOrderBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateCouponDto.prototype, "maxDiscountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateCouponDto.prototype, "usageLimit", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateCouponDto.prototype, "expiresAt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateCouponDto.prototype, "description", void 0);
class UpdateCouponDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateCouponDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateCouponDto.prototype, "type", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], UpdateCouponDto.prototype, "value", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCouponDto.prototype, "minOrderBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCouponDto.prototype, "maxDiscountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCouponDto.prototype, "usageLimit", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCouponDto.prototype, "expiresAt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCouponDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateCouponDto.prototype, "isActive", void 0);
class ValidateCouponDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ValidateCouponDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ValidateCouponDto.prototype, "orderSubtotal", void 0);
let CouponsController = class CouponsController {
    constructor(coupons) {
        this.coupons = coupons;
    }
    requireOrg(user) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return user.organizationId;
    }
    list(user) {
        return this.coupons.list(this.requireOrg(user));
    }
    validate(user, body) {
        return this.coupons.validate(this.requireOrg(user), body.code, body.orderSubtotal);
    }
    create(user, body) {
        return this.coupons.create(this.requireOrg(user), body);
    }
    update(user, id, body) {
        return this.coupons.update(this.requireOrg(user), id, body);
    }
    toggle(user, id) {
        return this.coupons.toggle(this.requireOrg(user), id);
    }
    async remove(user, id) {
        await this.coupons.remove(this.requireOrg(user), id);
    }
};
exports.CouponsController = CouponsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('coupons.view', 'orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'List coupons' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CouponsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)('validate'),
    (0, decorators_1.RequirePermissions)('coupons.view', 'orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Validate coupon for an order subtotal' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ValidateCouponDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CouponsController.prototype, "validate", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('coupons.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create coupon' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateCouponDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CouponsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('coupons.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update coupon' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateCouponDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CouponsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/toggle'),
    (0, decorators_1.RequirePermissions)('coupons.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Toggle coupon active' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CouponsController.prototype, "toggle", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('coupons.manage'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete coupon' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], CouponsController.prototype, "remove", null);
exports.CouponsController = CouponsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('coupons'),
    (0, common_1.Controller)('crm/coupons'),
    tslib_1.__metadata("design:paramtypes", [coupons_service_1.CouponsService])
], CouponsController);
