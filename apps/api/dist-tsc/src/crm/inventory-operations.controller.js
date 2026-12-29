"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryOperationsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const inventory_operations_service_1 = require("./inventory-operations.service");
const object_storage_service_1 = require("./object-storage.service");
class PurchaseLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PurchaseLineDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PurchaseLineDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.000001),
    tslib_1.__metadata("design:type", Number)
], PurchaseLineDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], PurchaseLineDto.prototype, "unitCost", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PurchaseLineDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], PurchaseLineDto.prototype, "uomCode", void 0);
class PurchaseAttachmentDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(255),
    tslib_1.__metadata("design:type", String)
], PurchaseAttachmentDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PurchaseAttachmentDto.prototype, "url", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PurchaseAttachmentDto.prototype, "key", void 0);
class CreatePurchaseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "supplierId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "purchaseNumber", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['unpaid', 'partial', 'paid']),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "paymentStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "purchaseDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "dueDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseAttachmentDto),
    tslib_1.__metadata("design:type", Array)
], CreatePurchaseDto.prototype, "attachments", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseLineDto),
    tslib_1.__metadata("design:type", Array)
], CreatePurchaseDto.prototype, "lines", void 0);
class ApprovePurchaseLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ApprovePurchaseLineDto.prototype, "lineId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ApprovePurchaseLineDto.prototype, "unitCost", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ApprovePurchaseLineDto.prototype, "lineTotal", void 0);
class ApprovePurchaseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['full', 'per_unit']),
    tslib_1.__metadata("design:type", String)
], ApprovePurchaseDto.prototype, "paymentMode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['unpaid', 'partial', 'paid']),
    tslib_1.__metadata("design:type", String)
], ApprovePurchaseDto.prototype, "paymentStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ApprovePurchaseDto.prototype, "billTotal", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ApprovePurchaseLineDto),
    tslib_1.__metadata("design:type", Array)
], ApprovePurchaseDto.prototype, "lines", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseAttachmentDto),
    tslib_1.__metadata("design:type", Array)
], ApprovePurchaseDto.prototype, "attachments", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    tslib_1.__metadata("design:type", String)
], ApprovePurchaseDto.prototype, "notes", void 0);
class CreateSupplierDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "contactPerson", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== '' && value != null),
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'inactive']),
    tslib_1.__metadata("design:type", String)
], CreateSupplierDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateSupplierDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(200),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateSupplierDto.prototype, "suppliedProductIds", void 0);
class UpdateSupplierDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "contactPerson", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== '' && value != null),
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'inactive']),
    tslib_1.__metadata("design:type", String)
], UpdateSupplierDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateSupplierDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(200),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateSupplierDto.prototype, "suppliedProductIds", void 0);
class UpdatePurchasePaymentDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['unpaid', 'partial', 'paid']),
    tslib_1.__metadata("design:type", String)
], UpdatePurchasePaymentDto.prototype, "paymentStatus", void 0);
class UpdatePurchaseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdatePurchaseDto.prototype, "supplierId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], UpdatePurchaseDto.prototype, "purchaseNumber", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['unpaid', 'partial', 'paid']),
    tslib_1.__metadata("design:type", String)
], UpdatePurchaseDto.prototype, "paymentStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdatePurchaseDto.prototype, "purchaseDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdatePurchaseDto.prototype, "dueDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    tslib_1.__metadata("design:type", Object)
], UpdatePurchaseDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseLineDto),
    tslib_1.__metadata("design:type", Array)
], UpdatePurchaseDto.prototype, "lines", void 0);
class ReceivePurchaseLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ReceivePurchaseLineDto.prototype, "lineId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], ReceivePurchaseLineDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ReceivePurchaseLineDto.prototype, "expiresAt", void 0);
class ReceivePurchaseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ReceivePurchaseDto.prototype, "warehouseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ReceivePurchaseLineDto),
    tslib_1.__metadata("design:type", Array)
], ReceivePurchaseDto.prototype, "lines", void 0);
class MixerRecipeInputDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], MixerRecipeInputDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], MixerRecipeInputDto.prototype, "productName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], MixerRecipeInputDto.prototype, "sku", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.0001),
    tslib_1.__metadata("design:type", Number)
], MixerRecipeInputDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], MixerRecipeInputDto.prototype, "unit", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], MixerRecipeInputDto.prototype, "uomId", void 0);
class CreateMixerRecipeDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateMixerRecipeDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateMixerRecipeDto.prototype, "outputProductId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], CreateMixerRecipeDto.prototype, "outputQty", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'draft']),
    tslib_1.__metadata("design:type", String)
], CreateMixerRecipeDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => MixerRecipeInputDto),
    tslib_1.__metadata("design:type", Array)
], CreateMixerRecipeDto.prototype, "inputs", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductionOutputLineDto),
    tslib_1.__metadata("design:type", Array)
], CreateMixerRecipeDto.prototype, "outputs", void 0);
class UpdateMixerRecipeDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateMixerRecipeDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateMixerRecipeDto.prototype, "outputProductId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], UpdateMixerRecipeDto.prototype, "outputQty", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'draft']),
    tslib_1.__metadata("design:type", String)
], UpdateMixerRecipeDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => MixerRecipeInputDto),
    tslib_1.__metadata("design:type", Array)
], UpdateMixerRecipeDto.prototype, "inputs", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductionOutputLineDto),
    tslib_1.__metadata("design:type", Array)
], UpdateMixerRecipeDto.prototype, "outputs", void 0);
class IssueStoreMaterialLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], IssueStoreMaterialLineDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], IssueStoreMaterialLineDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.0001),
    tslib_1.__metadata("design:type", Number)
], IssueStoreMaterialLineDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], IssueStoreMaterialLineDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], IssueStoreMaterialLineDto.prototype, "uomCode", void 0);
class IssueStoreMaterialsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => IssueStoreMaterialLineDto),
    tslib_1.__metadata("design:type", Array)
], IssueStoreMaterialsDto.prototype, "lines", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], IssueStoreMaterialsDto.prototype, "note", void 0);
class CreateAdjustmentDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateAdjustmentDto.prototype, "delta", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)([
        'damage',
        'expiry',
        'count_correction',
        'gift_sample',
        'theft_loss',
        'return_in',
        'other',
    ]),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "reason", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "uomCode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreateAdjustmentDto.prototype, "note", void 0);
class PurchaseReturnLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PurchaseReturnLineDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], PurchaseReturnLineDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.000001),
    tslib_1.__metadata("design:type", Number)
], PurchaseReturnLineDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], PurchaseReturnLineDto.prototype, "unitCost", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PurchaseReturnLineDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], PurchaseReturnLineDto.prototype, "uomCode", void 0);
class ApprovePurchaseReturnDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ApprovePurchaseReturnDto.prototype, "refundAmount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['payable', 'cash', 'bank', 'bkash', 'nagad']),
    tslib_1.__metadata("design:type", String)
], ApprovePurchaseReturnDto.prototype, "settlement", void 0);
class CreatePurchaseReturnDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "returnNumber", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "purchaseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "purchaseNumber", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "supplierName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "returnDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreatePurchaseReturnDto.prototype, "reason", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseReturnLineDto),
    tslib_1.__metadata("design:type", Array)
], CreatePurchaseReturnDto.prototype, "lines", void 0);
class ProductionRawMaterialDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ProductionRawMaterialDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ProductionRawMaterialDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ProductionRawMaterialDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.0001),
    tslib_1.__metadata("design:type", Number)
], ProductionRawMaterialDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], ProductionRawMaterialDto.prototype, "unit", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ProductionRawMaterialDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ProductionRawMaterialDto.prototype, "totalCost", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ProductionRawMaterialDto.prototype, "costPerKg", void 0);
class ProductionOutputLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ProductionOutputLineDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ProductionOutputLineDto.prototype, "variantLabel", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.0001),
    tslib_1.__metadata("design:type", Number)
], ProductionOutputLineDto.prototype, "gramsPerUnit", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ProductionOutputLineDto.prototype, "units", void 0);
class RunProductionDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], RunProductionDto.prototype, "outputProductId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], RunProductionDto.prototype, "recipeId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], RunProductionDto.prototype, "warehouseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductionRawMaterialDto),
    tslib_1.__metadata("design:type", Array)
], RunProductionDto.prototype, "rawMaterials", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductionOutputLineDto),
    tslib_1.__metadata("design:type", Array)
], RunProductionDto.prototype, "outputs", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    tslib_1.__metadata("design:type", String)
], RunProductionDto.prototype, "note", void 0);
let InventoryOperationsController = class InventoryOperationsController {
    constructor(operations, catalog, storage) {
        this.operations = operations;
        this.catalog = catalog;
        this.storage = storage;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    listSuppliers(user, search, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listSuppliers(user.organizationId, {
            search,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    createSupplier(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            name: body.name,
            contactPerson: body.contactPerson,
            phone: body.phone,
            email: body.email,
            address: body.address,
            status: body.status ?? 'active',
            tags: body.tags,
            suppliedProductIds: body.suppliedProductIds,
        };
        return this.operations.createSupplier(user.organizationId, payload);
    }
    updateSupplier(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            name: body.name,
            contactPerson: body.contactPerson,
            phone: body.phone,
            email: body.email,
            address: body.address,
            status: body.status,
            tags: body.tags,
            suppliedProductIds: body.suppliedProductIds,
        };
        return this.operations.updateSupplier(user.organizationId, id, payload);
    }
    async deleteSupplier(user, id) {
        this.catalog.requireOrg(user.organizationId);
        await this.operations.deleteSupplier(user.organizationId, id);
        return { ok: true };
    }
    listPurchases(user, search, pageRaw, pageSizeRaw, stockStatus) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listPurchases(user.organizationId, {
            search,
            stockStatus,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    getPurchase(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.getPurchase(user.organizationId, id);
    }
    createPurchase(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            supplierId: body.supplierId,
            purchaseNumber: body.purchaseNumber,
            paymentStatus: body.paymentStatus ?? 'unpaid',
            purchaseDate: body.purchaseDate,
            dueDate: body.dueDate,
            notes: body.notes,
            attachments: body.attachments,
            lines: body.lines,
        };
        return this.operations.createPurchase(user.organizationId, payload, this.actor(user));
    }
    async uploadPurchaseAttachmentFile(user, file) {
        this.catalog.requireOrg(user.organizationId);
        return this.storage.uploadPurchaseAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            size: file.size,
            originalname: file.originalname,
        });
    }
    async appendPurchaseAttachment(user, id, file) {
        this.catalog.requireOrg(user.organizationId);
        const uploaded = await this.storage.uploadPurchaseAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            size: file.size,
            originalname: file.originalname,
        });
        return this.operations.appendPurchaseAttachment(user.organizationId, id, uploaded);
    }
    updatePurchase(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            supplierId: body.supplierId,
            purchaseNumber: body.purchaseNumber,
            paymentStatus: body.paymentStatus,
            purchaseDate: body.purchaseDate,
            dueDate: body.dueDate,
            notes: body.notes,
            lines: body.lines,
        };
        return this.operations.updatePurchase(user.organizationId, id, payload);
    }
    updatePurchasePayment(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.updatePurchasePayment(user.organizationId, id, body.paymentStatus);
    }
    cancelPurchase(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.cancelPurchase(user.organizationId, id);
    }
    receivePurchase(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        // Warehouse pickers are hidden — always post into org default warehouse.
        const payload = {
            lines: body.lines,
        };
        return this.operations.receivePurchase(user.organizationId, id, payload, this.actor(user));
    }
    /**
     * Approve purchase: set costs (full bill or per-unit), payment status,
     * optional attachments, then post remaining qty into RM/PM Store.
     */
    approvePurchase(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            paymentMode: body.paymentMode,
            paymentStatus: body.paymentStatus ?? 'paid',
            billTotal: body.billTotal,
            lines: body.lines,
            attachments: body.attachments,
            notes: body.notes,
        };
        return this.operations.approvePurchase(user.organizationId, id, payload, this.actor(user));
    }
    listAdjustments(user, search, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listAdjustments(user.organizationId, {
            search,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    createAdjustment(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.createAdjustment(user.organizationId, body, this.actor(user));
    }
    listAdjustmentRequests(user, status, search, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listAdjustmentRequests(user.organizationId, {
            status,
            search,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    approveAdjustmentRequest(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.approveAdjustmentRequest(user.organizationId, id, this.actor(user));
    }
    rejectAdjustmentRequest(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.rejectAdjustmentRequest(user.organizationId, id, this.actor(user));
    }
    /** Issue RM/PM from Store to production (counts as daily issue out). */
    issueStoreMaterials(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            lines: body.lines,
            note: body.note,
        };
        return this.operations.issueStoreMaterials(user.organizationId, payload, this.actor(user));
    }
    listPurchaseReturns(user, search, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listPurchaseReturns(user.organizationId, {
            search,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    getPurchaseReturn(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.getPurchaseReturn(user.organizationId, id);
    }
    createPurchaseReturn(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            returnNumber: body.returnNumber,
            purchaseId: body.purchaseId,
            purchaseNumber: body.purchaseNumber,
            supplierName: body.supplierName,
            returnDate: body.returnDate,
            reason: body.reason,
            lines: body.lines,
        };
        return this.operations.createPurchaseReturn(user.organizationId, payload, this.actor(user));
    }
    approvePurchaseReturn(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.approvePurchaseReturn(user.organizationId, id, {
            refundAmount: body.refundAmount,
            settlement: body.settlement ?? 'payable',
        }, this.actor(user));
    }
    rejectPurchaseReturn(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.rejectPurchaseReturn(user.organizationId, id);
    }
    async completePurchaseReturn(user, id) {
        this.catalog.requireOrg(user.organizationId);
        await this.operations.completePurchaseReturn(user.organizationId, id, this.actor(user));
        return { ok: true };
    }
    listMixerRecipes(user, search, pageRaw, pageSizeRaw) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listMixerRecipes(user.organizationId, {
            search,
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 25)),
        });
    }
    createMixerRecipe(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            name: body.name,
            outputProductId: body.outputProductId,
            outputQty: body.outputQty,
            status: body.status ?? 'draft',
            inputs: body.inputs,
            outputs: body.outputs,
        };
        return this.operations.createMixerRecipe(user.organizationId, payload);
    }
    updateMixerRecipe(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            name: body.name,
            outputProductId: body.outputProductId,
            outputQty: body.outputQty,
            status: body.status,
            inputs: body.inputs,
            outputs: body.outputs,
        };
        return this.operations.updateMixerRecipe(user.organizationId, id, payload);
    }
    async deleteMixerRecipe(user, id) {
        this.catalog.requireOrg(user.organizationId);
        await this.operations.deleteMixerRecipe(user.organizationId, id);
        return { ok: true };
    }
    listProductionRuns(user, pageRaw, pageSizeRaw, status) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.listProductionRuns(user.organizationId, {
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 25)),
            status,
        });
    }
    getProductionFloor(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.getProductionFloor(user.organizationId);
    }
    submitProductionRun(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.submitProductionRun(user.organizationId, body, this.actor(user));
    }
    approveProductionRun(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.approveProductionRun(user.organizationId, id, this.actor(user));
    }
    rejectProductionRun(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.rejectProductionRun(user.organizationId, id, this.actor(user));
    }
    previewProduction(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.previewProduction(user.organizationId, body);
    }
    runProduction(user, body) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.runProduction(user.organizationId, body, this.actor(user));
    }
    voidProduction(user, id) {
        this.catalog.requireOrg(user.organizationId);
        return this.operations.voidProduction(user.organizationId, id, this.actor(user));
    }
};
exports.InventoryOperationsController = InventoryOperationsController;
tslib_1.__decorate([
    (0, common_1.Get)('suppliers'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listSuppliers", null);
tslib_1.__decorate([
    (0, common_1.Post)('suppliers'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateSupplierDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "createSupplier", null);
tslib_1.__decorate([
    (0, common_1.Patch)('suppliers/:id'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateSupplierDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "updateSupplier", null);
tslib_1.__decorate([
    (0, common_1.Delete)('suppliers/:id'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryOperationsController.prototype, "deleteSupplier", null);
tslib_1.__decorate([
    (0, common_1.Get)('purchases'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__param(4, (0, common_1.Query)('stockStatus')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listPurchases", null);
tslib_1.__decorate([
    (0, common_1.Get)('purchases/:id'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "getPurchase", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreatePurchaseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "createPurchase", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases/attachments'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryOperationsController.prototype, "uploadPurchaseAttachmentFile", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases/:id/attachments'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryOperationsController.prototype, "appendPurchaseAttachment", null);
tslib_1.__decorate([
    (0, common_1.Patch)('purchases/:id'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdatePurchaseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "updatePurchase", null);
tslib_1.__decorate([
    (0, common_1.Patch)('purchases/:id/payment-status'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdatePurchasePaymentDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "updatePurchasePayment", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases/:id/cancel'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "cancelPurchase", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases/:id/receive'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, ReceivePurchaseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "receivePurchase", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchases/:id/approve'),
    (0, decorators_1.RequirePermissions)('inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, ApprovePurchaseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "approvePurchase", null);
tslib_1.__decorate([
    (0, common_1.Get)('adjustments'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listAdjustments", null);
tslib_1.__decorate([
    (0, common_1.Post)('adjustments'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateAdjustmentDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "createAdjustment", null);
tslib_1.__decorate([
    (0, common_1.Get)('adjustment-requests'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.adjust', 'inventory.purchase', 'inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('search')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listAdjustmentRequests", null);
tslib_1.__decorate([
    (0, common_1.Post)('adjustment-requests/:id/approve'),
    (0, decorators_1.RequirePermissions)('inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "approveAdjustmentRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('adjustment-requests/:id/reject'),
    (0, decorators_1.RequirePermissions)('inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "rejectAdjustmentRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('store/issue-materials'),
    (0, decorators_1.RequirePermissions)('inventory.mixer', 'inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, IssueStoreMaterialsDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "issueStoreMaterials", null);
tslib_1.__decorate([
    (0, common_1.Get)('purchase-returns'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listPurchaseReturns", null);
tslib_1.__decorate([
    (0, common_1.Get)('purchase-returns/:id'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "getPurchaseReturn", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchase-returns'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreatePurchaseReturnDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "createPurchaseReturn", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchase-returns/:id/approve'),
    (0, decorators_1.RequirePermissions)('inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, ApprovePurchaseReturnDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "approvePurchaseReturn", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchase-returns/:id/reject'),
    (0, decorators_1.RequirePermissions)('inventory.approve'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "rejectPurchaseReturn", null);
tslib_1.__decorate([
    (0, common_1.Post)('purchase-returns/:id/complete'),
    (0, decorators_1.RequirePermissions)('inventory.purchase'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryOperationsController.prototype, "completePurchaseReturn", null);
tslib_1.__decorate([
    (0, common_1.Get)('mixer'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listMixerRecipes", null);
tslib_1.__decorate([
    (0, common_1.Post)('mixer'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateMixerRecipeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "createMixerRecipe", null);
tslib_1.__decorate([
    (0, common_1.Patch)('mixer/:id'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateMixerRecipeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "updateMixerRecipe", null);
tslib_1.__decorate([
    (0, common_1.Delete)('mixer/:id'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryOperationsController.prototype, "deleteMixerRecipe", null);
tslib_1.__decorate([
    (0, common_1.Get)('mixer/runs'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('page')),
    tslib_1.__param(2, (0, common_1.Query)('pageSize')),
    tslib_1.__param(3, (0, common_1.Query)('status')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "listProductionRuns", null);
tslib_1.__decorate([
    (0, common_1.Get)('production/floor'),
    (0, decorators_1.RequirePermissions)('inventory.view', 'inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "getProductionFloor", null);
tslib_1.__decorate([
    (0, common_1.Post)('production/runs'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RunProductionDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "submitProductionRun", null);
tslib_1.__decorate([
    (0, common_1.Post)('production/runs/:id/approve'),
    (0, decorators_1.RequirePermissions)('inventory.approve', 'inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "approveProductionRun", null);
tslib_1.__decorate([
    (0, common_1.Post)('production/runs/:id/reject'),
    (0, decorators_1.RequirePermissions)('inventory.approve', 'inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "rejectProductionRun", null);
tslib_1.__decorate([
    (0, common_1.Post)('mixer/preview'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RunProductionDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "previewProduction", null);
tslib_1.__decorate([
    (0, common_1.Post)('mixer/run'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RunProductionDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "runProduction", null);
tslib_1.__decorate([
    (0, common_1.Post)('mixer/runs/:id/void'),
    (0, decorators_1.RequirePermissions)('inventory.mixer'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryOperationsController.prototype, "voidProduction", null);
exports.InventoryOperationsController = InventoryOperationsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/inventory'),
    tslib_1.__metadata("design:paramtypes", [inventory_operations_service_1.InventoryOperationsService,
        inventory_catalog_service_1.InventoryCatalogService,
        object_storage_service_1.ObjectStorageService])
], InventoryOperationsController);
