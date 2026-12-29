"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductBrandsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
class CreateBrandDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateBrandDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateBrandDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateBrandDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreateBrandDto.prototype, "isActive", void 0);
class UpdateBrandDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateBrandDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateBrandDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateBrandDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateBrandDto.prototype, "isActive", void 0);
let ProductBrandsController = class ProductBrandsController {
    constructor(catalog) {
        this.catalog = catalog;
    }
    list(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.listBrands(user.organizationId);
    }
    create(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.createBrand(user.organizationId, body);
    }
    update(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.updateBrand(user.organizationId, id, body);
    }
    async remove(user, id) {
        this.catalog.requireOrg(user.organizationId);
        await this.catalog.deleteBrand(user.organizationId, id, (0, actor_util_1.actorFromUser)(user));
        return { ok: true };
    }
};
exports.ProductBrandsController = ProductBrandsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductBrandsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('inventory.create', 'inventory.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateBrandDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductBrandsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('inventory.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateBrandDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductBrandsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('inventory.delete'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], ProductBrandsController.prototype, "remove", null);
exports.ProductBrandsController = ProductBrandsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/inventory/brands'),
    tslib_1.__metadata("design:paramtypes", [inventory_catalog_service_1.InventoryCatalogService])
], ProductBrandsController);
