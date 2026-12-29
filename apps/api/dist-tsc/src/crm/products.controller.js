"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const object_storage_service_1 = require("./object-storage.service");
class VariantDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "sku", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "barcode", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1_000_000_000),
    tslib_1.__metadata("design:type", Number)
], VariantDto.prototype, "salePrice", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1_000_000_000),
    tslib_1.__metadata("design:type", Number)
], VariantDto.prototype, "costPrice", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1_000_000_000),
    tslib_1.__metadata("design:type", Number)
], VariantDto.prototype, "stock", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1_000_000),
    tslib_1.__metadata("design:type", Number)
], VariantDto.prototype, "reorderLevel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.01),
    (0, class_validator_1.Max)(1000),
    tslib_1.__metadata("design:type", Number)
], VariantDto.prototype, "weightKg", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "baseUomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], VariantDto.prototype, "baseUomCode", void 0);
class StockAdjustmentDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(-1_000_000),
    (0, class_validator_1.Max)(1_000_000),
    tslib_1.__metadata("design:type", Number)
], StockAdjustmentDto.prototype, "delta", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], StockAdjustmentDto.prototype, "reason", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], StockAdjustmentDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], StockAdjustmentDto.prototype, "note", void 0);
class CreateProductDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "sku", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "category", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "categoryId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "brandId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "imageUrl", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'inactive', 'discontinued']),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], CreateProductDto.prototype, "reorderLevel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => VariantDto),
    tslib_1.__metadata("design:type", Array)
], CreateProductDto.prototype, "variants", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "supplierName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    tslib_1.__metadata("design:type", String)
], CreateProductDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateProductDto.prototype, "tags", void 0);
class UpdateProductDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "sku", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "category", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateProductDto.prototype, "categoryId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateProductDto.prototype, "brandId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "imageUrl", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'inactive', 'discontinued']),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpdateProductDto.prototype, "reorderLevel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => VariantDto),
    tslib_1.__metadata("design:type", Array)
], UpdateProductDto.prototype, "variants", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "supplierName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    tslib_1.__metadata("design:type", String)
], UpdateProductDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateProductDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => StockAdjustmentDto),
    tslib_1.__metadata("design:type", StockAdjustmentDto)
], UpdateProductDto.prototype, "stockAdjustment", void 0);
class BulkProductDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkProductDto.prototype, "productIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'inactive', 'discontinued']),
    tslib_1.__metadata("design:type", String)
], BulkProductDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkProductDto.prototype, "category", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    tslib_1.__metadata("design:type", Number)
], BulkProductDto.prototype, "stockDelta", void 0);
let ProductsController = class ProductsController {
    constructor(catalog, storage) {
        this.catalog = catalog;
        this.storage = storage;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    mapVariants(variants) {
        return variants.map((v) => ({
            id: v.id ?? `tmp-${v.sku}`,
            label: v.label,
            sku: v.sku,
            barcode: v.barcode?.trim() || undefined,
            baseUomId: v.baseUomId,
            baseUomCode: v.baseUomCode?.trim() || undefined,
            salePrice: v.salePrice,
            costPrice: v.costPrice,
            stock: v.stock ?? 0,
            reorderLevel: v.reorderLevel ?? 5,
            weightKg: v.weightKg != null && Number(v.weightKg) > 0 ? Number(v.weightKg) : 0.5,
        }));
    }
    list(user, filter, category, brandId, search, catalogRaw, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        const page = Math.max(1, Number(pageRaw) || 1);
        const pageSize = Math.min(1000, Math.max(1, Number(pageSizeRaw) || 20));
        const catalog = catalogRaw === 'sellable' || catalogRaw === 'materials' || catalogRaw === 'all'
            ? catalogRaw
            : undefined;
        return this.catalog.listProducts(user.organizationId, {
            filter,
            category,
            brandId,
            search,
            catalog,
            page,
            pageSize,
        });
    }
    bulk(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.bulkProductAction(user.organizationId, body, this.actor(user));
    }
    repairWarehouseStock(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.repairOrgWarehouseStockGaps(user.organizationId, this.actor(user));
    }
    listMovements(user, id, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        const page = Math.max(1, Number(pageRaw) || 1);
        const pageSize = Math.min(1000, Math.max(1, Number(pageSizeRaw) || 20));
        return this.catalog.listStockMovements(user.organizationId, id, { page, pageSize });
    }
    listActivities(user, id, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        const page = Math.max(1, Number(pageRaw) || 1);
        const pageSize = Math.min(1000, Math.max(1, Number(pageSizeRaw) || 10));
        return this.catalog.listProductActivities(user.organizationId, id, { page, pageSize });
    }
    adjustStock(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.adjustStock(user.organizationId, id, {
            variantId: body.variantId,
            delta: body.delta,
            reason: body.reason,
            note: body.note,
        }, this.actor(user));
    }
    async uploadImage(user, id, file) {
        this.catalog.requireOrg(user.organizationId);
        await this.catalog.getProduct(user.organizationId, id);
        const uploaded = await this.storage.uploadProductImage(user.organizationId, id, file);
        return this.catalog.updateProduct(user.organizationId, id, { imageUrl: uploaded.url, imageKey: uploaded.key }, this.actor(user));
    }
    restore(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.restoreProduct(user.organizationId, id, this.actor(user));
    }
    getOne(user, id, includeDeleted) {
        this.catalog.requireOrg(user.organizationId);
        const withDeleted = includeDeleted === 'true' || includeDeleted === '1';
        return this.catalog.getProduct(user.organizationId, id, {
            includeDeleted: withDeleted,
        });
    }
    create(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.createProduct(user.organizationId, {
            ...body,
            // CreateProductPayload has zod defaults for these, so they are
            // required on the type; mirror the defaults here.
            status: body.status ?? 'active',
            reorderLevel: body.reorderLevel ?? 5,
            variants: this.mapVariants(body.variants),
        }, this.actor(user));
    }
    update(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.catalog.updateProduct(user.organizationId, id, {
            ...body,
            variants: body.variants ? this.mapVariants(body.variants) : undefined,
        }, this.actor(user));
    }
    async remove(user, id, hard) {
        this.catalog.requireOrg(user.organizationId);
        if (hard === 'true' || hard === '1') {
            await this.catalog.hardDeleteProduct(user.organizationId, id, this.actor(user));
        }
        else {
            await this.catalog.softDeleteProduct(user.organizationId, id, this.actor(user));
        }
        return { ok: true };
    }
};
exports.ProductsController = ProductsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('filter')),
    tslib_1.__param(2, (0, common_1.Query)('category')),
    tslib_1.__param(3, (0, common_1.Query)('brandId')),
    tslib_1.__param(4, (0, common_1.Query)('search')),
    tslib_1.__param(5, (0, common_1.Query)('catalog')),
    tslib_1.__param(6, (0, common_1.Query)('page')),
    tslib_1.__param(7, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('inventory.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkProductDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "bulk", null);
tslib_1.__decorate([
    (0, common_1.Post)('repair-warehouse-stock'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "repairWarehouseStock", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/stock-movements'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "listMovements", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/activities'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "listActivities", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/stock-adjust'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, StockAdjustmentDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "adjustStock", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/image'),
    (0, decorators_1.RequirePermissions)('inventory.edit'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 2 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 })],
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], ProductsController.prototype, "uploadImage", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/restore'),
    (0, decorators_1.RequirePermissions)('inventory.delete'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "restore", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.delete', 'recycle.view', 'recycle.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('includeDeleted')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "getOne", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('inventory.create'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateProductDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('inventory.edit'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateProductDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ProductsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('inventory.delete'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('hard')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], ProductsController.prototype, "remove", null);
exports.ProductsController = ProductsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/inventory/products'),
    tslib_1.__metadata("design:paramtypes", [inventory_catalog_service_1.InventoryCatalogService,
        object_storage_service_1.ObjectStorageService])
], ProductsController);
