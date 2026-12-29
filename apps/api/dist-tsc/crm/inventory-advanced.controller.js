"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryAdvancedController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const inventory_advanced_service_1 = require("./inventory-advanced.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const inventory_uom_service_1 = require("./inventory-uom.service");
const UOM_DIMENSIONS = ['count', 'mass', 'volume', 'length', 'area', 'other'];
class CreateWarehouseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], CreateWarehouseDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateWarehouseDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreateWarehouseDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreateWarehouseDto.prototype, "isDefault", void 0);
class UpdateWarehouseDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], UpdateWarehouseDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateWarehouseDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], UpdateWarehouseDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateWarehouseDto.prototype, "isDefault", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateWarehouseDto.prototype, "isActive", void 0);
class TransferStockDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "fromWarehouseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "toWarehouseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.000001),
    tslib_1.__metadata("design:type", Number)
], TransferStockDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "uomId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "uomCode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], TransferStockDto.prototype, "note", void 0);
class CreateUnitDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], CreateUnitDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateUnitDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(UOM_DIMENSIONS),
    tslib_1.__metadata("design:type", String)
], CreateUnitDto.prototype, "dimension", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.000001),
    tslib_1.__metadata("design:type", Number)
], CreateUnitDto.prototype, "factorToDimensionBase", void 0);
class UpdateUnitDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(32),
    tslib_1.__metadata("design:type", String)
], UpdateUnitDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateUnitDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(UOM_DIMENSIONS),
    tslib_1.__metadata("design:type", String)
], UpdateUnitDto.prototype, "dimension", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.000001),
    tslib_1.__metadata("design:type", Number)
], UpdateUnitDto.prototype, "factorToDimensionBase", void 0);
class UpdateLotDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateLotDto.prototype, "expiresAt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['active', 'quarantined', 'expired', 'depleted']),
    tslib_1.__metadata("design:type", String)
], UpdateLotDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", Object)
], UpdateLotDto.prototype, "barcode", void 0);
let InventoryAdvancedController = class InventoryAdvancedController {
    constructor(advanced, catalog, uom) {
        this.advanced = advanced;
        this.catalog = catalog;
        this.uom = uom;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    listUnits(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.uom.listUnits(user.organizationId);
    }
    createUnit(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            code: body.code,
            name: body.name,
            dimension: body.dimension ?? 'count',
            factorToDimensionBase: body.factorToDimensionBase ?? 1,
        };
        return this.uom.createUnit(user.organizationId, payload);
    }
    updateUnit(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            code: body.code,
            name: body.name,
            dimension: body.dimension,
            factorToDimensionBase: body.factorToDimensionBase,
        };
        return this.uom.updateUnit(user.organizationId, id, payload);
    }
    async deleteUnit(user, id) {
        this.catalog.requireOrg(user.organizationId);
        await this.uom.deleteUnit(user.organizationId, id);
        return { ok: true };
    }
    listStockMovements(user, pageRaw, pageSizeRaw, productId, variantId, warehouseId, reason, search, dateFrom, dateTo, direction) {
        this.catalog.requireOrg(user.organizationId);
        return this.advanced.listOrgStockMovements(user.organizationId, {
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
            productId,
            variantId,
            warehouseId,
            reason,
            search,
            dateFrom,
            dateTo,
            direction,
        });
    }
    listWarehouses(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.advanced.listWarehouses(user.organizationId);
    }
    createWarehouse(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            code: body.code,
            name: body.name,
            address: body.address,
            isDefault: body.isDefault,
        };
        return this.advanced.createWarehouse(user.organizationId, payload);
    }
    updateWarehouse(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            code: body.code,
            name: body.name,
            address: body.address,
            isDefault: body.isDefault,
            isActive: body.isActive,
        };
        return this.advanced.updateWarehouse(user.organizationId, id, payload);
    }
    async transferStock(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            fromWarehouseId: body.fromWarehouseId,
            toWarehouseId: body.toWarehouseId,
            productId: body.productId,
            variantId: body.variantId,
            quantity: body.quantity,
            uomId: body.uomId,
            uomCode: body.uomCode,
            note: body.note,
        };
        await this.advanced.transferStock(user.organizationId, payload, this.actor(user));
        return { ok: true };
    }
    listLots(user, expiringWithinDaysRaw, status, search, pageRaw, pageSizeRaw, fefoRaw) {
        this.catalog.requireOrg(user.organizationId);
        const expiringWithinDays = expiringWithinDaysRaw
            ? Math.max(1, Number(expiringWithinDaysRaw) || 60)
            : undefined;
        return this.advanced.listLots(user.organizationId, {
            expiringWithinDays,
            status,
            search,
            fefo: fefoRaw === '1' || fefoRaw === 'true',
            page: Math.max(1, Number(pageRaw) || 1),
            pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
        });
    }
    updateLot(user, id, body) {
        this.catalog.requireOrg(user.organizationId);
        const payload = {
            expiresAt: body.expiresAt,
            status: body.status,
            barcode: body.barcode,
        };
        return this.advanced.updateLot(user.organizationId, id, payload);
    }
    getReconciliation(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.advanced.getReconciliation(user.organizationId);
    }
    postReconciliationAdjust(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.advanced.postReconciliationAdjust(user.organizationId, this.actor(user));
    }
};
exports.InventoryAdvancedController = InventoryAdvancedController;
tslib_1.__decorate([
    (0, common_1.Get)('units'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "listUnits", null);
tslib_1.__decorate([
    (0, common_1.Post)('units'),
    (0, decorators_1.RequirePermissions)('inventory.edit', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateUnitDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "createUnit", null);
tslib_1.__decorate([
    (0, common_1.Patch)('units/:id'),
    (0, decorators_1.RequirePermissions)('inventory.edit', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateUnitDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "updateUnit", null);
tslib_1.__decorate([
    (0, common_1.Delete)('units/:id'),
    (0, decorators_1.RequirePermissions)('inventory.edit', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryAdvancedController.prototype, "deleteUnit", null);
tslib_1.__decorate([
    (0, common_1.Get)('stock-movements'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('page')),
    tslib_1.__param(2, (0, common_1.Query)('pageSize')),
    tslib_1.__param(3, (0, common_1.Query)('productId')),
    tslib_1.__param(4, (0, common_1.Query)('variantId')),
    tslib_1.__param(5, (0, common_1.Query)('warehouseId')),
    tslib_1.__param(6, (0, common_1.Query)('reason')),
    tslib_1.__param(7, (0, common_1.Query)('search')),
    tslib_1.__param(8, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(9, (0, common_1.Query)('dateTo')),
    tslib_1.__param(10, (0, common_1.Query)('direction')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "listStockMovements", null);
tslib_1.__decorate([
    (0, common_1.Get)('warehouses'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "listWarehouses", null);
tslib_1.__decorate([
    (0, common_1.Post)('warehouses'),
    (0, decorators_1.RequirePermissions)('inventory.warehouses'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateWarehouseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "createWarehouse", null);
tslib_1.__decorate([
    (0, common_1.Patch)('warehouses/:id'),
    (0, decorators_1.RequirePermissions)('inventory.warehouses'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateWarehouseDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "updateWarehouse", null);
tslib_1.__decorate([
    (0, common_1.Post)('warehouses/transfer'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, TransferStockDto]),
    tslib_1.__metadata("design:returntype", Promise)
], InventoryAdvancedController.prototype, "transferStock", null);
tslib_1.__decorate([
    (0, common_1.Get)('lots'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('expiringWithinDays')),
    tslib_1.__param(2, (0, common_1.Query)('status')),
    tslib_1.__param(3, (0, common_1.Query)('search')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__param(6, (0, common_1.Query)('fefo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "listLots", null);
tslib_1.__decorate([
    (0, common_1.Patch)('lots/:id'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateLotDto]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "updateLot", null);
tslib_1.__decorate([
    (0, common_1.Get)('reconciliation'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "getReconciliation", null);
tslib_1.__decorate([
    (0, common_1.Post)('reconciliation/adjust'),
    (0, decorators_1.RequirePermissions)('inventory.adjust'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryAdvancedController.prototype, "postReconciliationAdjust", null);
exports.InventoryAdvancedController = InventoryAdvancedController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/inventory'),
    tslib_1.__metadata("design:paramtypes", [inventory_advanced_service_1.InventoryAdvancedService,
        inventory_catalog_service_1.InventoryCatalogService,
        inventory_uom_service_1.InventoryUomService])
], InventoryAdvancedController);
