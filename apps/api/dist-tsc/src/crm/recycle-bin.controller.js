"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecycleBinController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const orders_service_1 = require("./orders.service");
class RecycleListQueryDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['order', 'customer', 'product', 'brand', 'category', 'lead', 'contact']),
    tslib_1.__metadata("design:type", String)
], RecycleListQueryDto.prototype, "entityType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], RecycleListQueryDto.prototype, "search", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], RecycleListQueryDto.prototype, "page", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(100),
    tslib_1.__metadata("design:type", Number)
], RecycleListQueryDto.prototype, "pageSize", void 0);
class RecycleBulkDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(200),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], RecycleBulkDto.prototype, "ids", void 0);
let RecycleBinController = class RecycleBinController {
    constructor(catalog, orders) {
        this.catalog = catalog;
        this.orders = orders;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    purgeAt(deletedAt) {
        const at = new Date(deletedAt);
        at.setDate(at.getDate() + types_1.RECYCLE_BIN_RETENTION_DAYS);
        return at.toISOString();
    }
    retentionCutoff() {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - types_1.RECYCLE_BIN_RETENTION_DAYS);
        return cutoff;
    }
    async list(user, query) {
        this.catalog.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
        // Default / order view: SQL-paginated soft-deleted orders (high volume).
        if (!query.entityType || query.entityType === 'order') {
            const deletedOrders = await this.orders.listDeletedForRecycleBin(orgId, {
                search: query.search,
                page,
                pageSize,
            });
            const items = deletedOrders.rows.map((order) => {
                const deletedAt = order.deletedAt;
                return {
                    id: `order:${order.id}`,
                    entityType: 'order',
                    entityId: order.id,
                    title: `#${order.orderNumber} · ${order.customerName}`,
                    subtitle: `${order.customerPhone} · ${order.status}`,
                    deletedBy: order.createdByName ?? 'Unknown',
                    deletedAt: deletedAt.toISOString(),
                    purgeAt: this.purgeAt(deletedAt),
                };
            });
            return {
                items,
                total: deletedOrders.total,
                page: deletedOrders.page,
                pageSize: deletedOrders.pageSize,
            };
        }
        // Catalog entity filters (product/brand/…) — small sets, page in memory.
        const catalogItems = await this.catalog.listRecycleBin(orgId, {
            entityType: query.entityType,
            search: query.search,
        });
        const cutoff = this.retentionCutoff().getTime();
        const items = catalogItems
            .filter((item) => new Date(item.deletedAt).getTime() >= cutoff)
            .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
        const start = (page - 1) * pageSize;
        return {
            items: items.slice(start, start + pageSize),
            total: items.length,
            page,
            pageSize,
        };
    }
    async bulkRestore(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const actor = this.actor(user);
        let restored = 0;
        let failed = 0;
        const orderIds = [];
        const otherIds = [];
        for (const id of body.ids) {
            if (id.startsWith('order:'))
                orderIds.push(id.slice(6));
            else
                otherIds.push(id);
        }
        if (orderIds.length) {
            const result = await this.orders.bulkRestoreDeleted(orgId, orderIds, actor);
            restored += result.restored;
            failed += result.failed;
        }
        for (const id of otherIds) {
            try {
                await this.catalog.restoreRecycleItem(orgId, id, actor);
                restored += 1;
            }
            catch {
                failed += 1;
            }
        }
        return { restored, failed };
    }
    async bulkPurge(user, body) {
        this.catalog.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const actor = this.actor(user);
        let purged = 0;
        let failed = 0;
        const orderIds = [];
        const otherIds = [];
        for (const id of body.ids) {
            if (id.startsWith('order:'))
                orderIds.push(id.slice(6));
            else
                otherIds.push(id);
        }
        if (orderIds.length) {
            const result = await this.orders.bulkPurgeDeleted(orgId, orderIds);
            purged += result.purged;
            failed += result.failed;
        }
        for (const id of otherIds) {
            try {
                await this.catalog.purgeRecycleItem(orgId, id, actor);
                purged += 1;
            }
            catch {
                failed += 1;
            }
        }
        return { purged, failed };
    }
    async restore(user, id) {
        this.catalog.requireOrg(user.organizationId);
        if (id.startsWith('order:')) {
            await this.orders.restoreDeleted(user.organizationId, id.slice(6), this.actor(user));
            return { ok: true };
        }
        await this.catalog.restoreRecycleItem(user.organizationId, id, this.actor(user));
        return { ok: true };
    }
    async purge(user, id) {
        this.catalog.requireOrg(user.organizationId);
        if (id.startsWith('order:')) {
            await this.orders.purgeDeleted(user.organizationId, id.slice(6));
            return { ok: true };
        }
        await this.catalog.purgeRecycleItem(user.organizationId, id, this.actor(user));
        return { ok: true };
    }
};
exports.RecycleBinController = RecycleBinController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('recycle.view', 'recycle.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RecycleListQueryDto]),
    tslib_1.__metadata("design:returntype", Promise)
], RecycleBinController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk-restore'),
    (0, decorators_1.RequirePermissions)('recycle.manage', 'inventory.delete', 'orders.cancel'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RecycleBulkDto]),
    tslib_1.__metadata("design:returntype", Promise)
], RecycleBinController.prototype, "bulkRestore", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk-purge'),
    (0, decorators_1.RequirePermissions)('recycle.manage', 'inventory.delete', 'orders.cancel'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RecycleBulkDto]),
    tslib_1.__metadata("design:returntype", Promise)
], RecycleBinController.prototype, "bulkPurge", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/restore'),
    (0, decorators_1.RequirePermissions)('recycle.manage', 'inventory.delete', 'orders.cancel'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RecycleBinController.prototype, "restore", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('recycle.manage', 'inventory.delete', 'orders.cancel'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RecycleBinController.prototype, "purge", null);
exports.RecycleBinController = RecycleBinController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/recycle-bin'),
    tslib_1.__metadata("design:paramtypes", [inventory_catalog_service_1.InventoryCatalogService,
        orders_service_1.OrdersService])
], RecycleBinController);
