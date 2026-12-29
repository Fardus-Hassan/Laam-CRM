"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PathaoCourierController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const decorators_1 = require("../common/decorators");
const pathao_courier_service_1 = require("./pathao-courier.service");
let PathaoCourierController = class PathaoCourierController {
    constructor(pathao) {
        this.pathao = pathao;
    }
    listStores(user) {
        return this.pathao.listStores(user.organizationId);
    }
    listCities(user) {
        return this.pathao.listCities(user.organizationId);
    }
    listZones(user, cityId) {
        return this.pathao.listZones(user.organizationId, cityId);
    }
    listAreas(user, zoneId) {
        return this.pathao.listAreas(user.organizationId, zoneId);
    }
};
exports.PathaoCourierController = PathaoCourierController;
tslib_1.__decorate([
    (0, common_1.Get)('stores'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PathaoCourierController.prototype, "listStores", null);
tslib_1.__decorate([
    (0, common_1.Get)('cities'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], PathaoCourierController.prototype, "listCities", null);
tslib_1.__decorate([
    (0, common_1.Get)('cities/:cityId/zones'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('cityId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PathaoCourierController.prototype, "listZones", null);
tslib_1.__decorate([
    (0, common_1.Get)('zones/:zoneId/areas'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('zoneId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], PathaoCourierController.prototype, "listAreas", null);
exports.PathaoCourierController = PathaoCourierController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/couriers/pathao'),
    tslib_1.__metadata("design:paramtypes", [pathao_courier_service_1.PathaoCourierService])
], PathaoCourierController);
