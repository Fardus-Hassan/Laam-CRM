"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgCategoriesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
class UpsertCategoryDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCategoryDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['product', 'income', 'expense', 'knowledge']),
    tslib_1.__metadata("design:type", String)
], UpsertCategoryDto.prototype, "kind", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertCategoryDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCategoryDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCategoryDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpsertCategoryDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertCategoryDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertCategoryDto.prototype, "isSystem", void 0);
class SetActiveDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], SetActiveDto.prototype, "isActive", void 0);
let OrgCategoriesController = class OrgCategoriesController {
    constructor(catalog, permissions) {
        this.catalog = catalog;
        this.permissions = permissions;
    }
    async assertAny(userId, required) {
        const ok = await this.permissions.userHasPermission(userId, required, 'any');
        if (!ok) {
            throw new common_1.ForbiddenException('Insufficient permissions');
        }
    }
    async list(user, kind) {
        this.catalog.requireOrg(user.organizationId);
        if (kind === 'knowledge') {
            await this.assertAny(user.userId, [
                'knowledge.view',
                'knowledge.manage',
                'settings.view',
                'settings.manage',
            ]);
        }
        else {
            await this.assertAny(user.userId, [
                'settings.view',
                'settings.manage',
                'inventory.view',
            ]);
        }
        return this.catalog.listCategories(user.organizationId, kind);
    }
    async upsert(user, body) {
        this.catalog.requireOrg(user.organizationId);
        if (body.kind === 'knowledge') {
            await this.assertAny(user.userId, ['knowledge.manage', 'settings.manage']);
        }
        else {
            await this.assertAny(user.userId, [
                'settings.manage',
                'inventory.create',
                'inventory.edit',
            ]);
        }
        return this.catalog.upsertCategory(user.organizationId, {
            id: body.id,
            kind: body.kind,
            label: body.label,
            slug: body.slug ?? body.label,
            description: body.description,
            sortOrder: body.sortOrder ?? 0,
            isActive: body.isActive ?? true,
            isSystem: body.isSystem ?? false,
        });
    }
    async setActive(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const existing = await this.catalog.getCategory(user.organizationId, id);
        if (existing?.kind === 'knowledge') {
            await this.assertAny(user.userId, ['knowledge.manage', 'settings.manage']);
        }
        else {
            await this.assertAny(user.userId, ['settings.manage', 'inventory.edit']);
        }
        return this.catalog.setCategoryActive(user.organizationId, id, body.isActive);
    }
    async remove(user, id) {
        this.catalog.requireOrg(user.organizationId);
        const existing = await this.catalog.getCategory(user.organizationId, id);
        if (existing?.kind === 'knowledge') {
            await this.assertAny(user.userId, ['knowledge.manage', 'settings.manage']);
        }
        else {
            await this.assertAny(user.userId, ['settings.manage', 'inventory.delete']);
        }
        await this.catalog.deleteCategory(user.organizationId, id, (0, actor_util_1.actorFromUser)(user));
        return { ok: true };
    }
};
exports.OrgCategoriesController = OrgCategoriesController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view', 'inventory.view', 'knowledge.view', 'knowledge.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('kind')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrgCategoriesController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'inventory.create', 'inventory.edit', 'knowledge.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertCategoryDto]),
    tslib_1.__metadata("design:returntype", Promise)
], OrgCategoriesController.prototype, "upsert", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/active'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'inventory.edit', 'knowledge.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, SetActiveDto]),
    tslib_1.__metadata("design:returntype", Promise)
], OrgCategoriesController.prototype, "setActive", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'inventory.delete', 'knowledge.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrgCategoriesController.prototype, "remove", null);
exports.OrgCategoriesController = OrgCategoriesController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/settings/categories'),
    tslib_1.__metadata("design:paramtypes", [inventory_catalog_service_1.InventoryCatalogService,
        permission_resolver_service_1.PermissionResolverService])
], OrgCategoriesController);
