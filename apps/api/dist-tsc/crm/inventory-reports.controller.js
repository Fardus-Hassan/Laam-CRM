"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryReportsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const decorators_1 = require("../common/decorators");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const inventory_reports_service_1 = require("./inventory-reports.service");
let InventoryReportsController = class InventoryReportsController {
    constructor(reports, catalog) {
        this.reports = reports;
        this.catalog = catalog;
    }
    getReports(user, dateFrom, dateTo) {
        this.catalog.requireOrg(user.organizationId);
        const query = {
            ...(dateFrom ? { dateFrom } : {}),
            ...(dateTo ? { dateTo } : {}),
        };
        return this.reports.getDashboard(user.organizationId, query);
    }
    getOpsSummary(user) {
        this.catalog.requireOrg(user.organizationId);
        return this.reports.getOpsSummary(user.organizationId);
    }
    getStoreLedger(user, date, kind) {
        this.catalog.requireOrg(user.organizationId);
        const resolvedKind = kind === 'fg' ? 'fg' : 'rm_pm';
        return this.reports.getStoreLedger(user.organizationId, {
            kind: resolvedKind,
            ...(date ? { date } : {}),
        });
    }
};
exports.InventoryReportsController = InventoryReportsController;
tslib_1.__decorate([
    (0, common_1.Get)('reports'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(2, (0, common_1.Query)('dateTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryReportsController.prototype, "getReports", null);
tslib_1.__decorate([
    (0, common_1.Get)('ops-summary'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryReportsController.prototype, "getOpsSummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('store-ledger'),
    (0, decorators_1.RequirePermissions)('inventory.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('date')),
    tslib_1.__param(2, (0, common_1.Query)('kind')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], InventoryReportsController.prototype, "getStoreLedger", null);
exports.InventoryReportsController = InventoryReportsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/inventory'),
    tslib_1.__metadata("design:paramtypes", [inventory_reports_service_1.InventoryReportsService,
        inventory_catalog_service_1.InventoryCatalogService])
], InventoryReportsController);
