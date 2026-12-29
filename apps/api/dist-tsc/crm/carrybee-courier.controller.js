"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CarrybeeCourierController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const decorators_1 = require("../common/decorators");
const carrybee_courier_service_1 = require("./carrybee-courier.service");
let CarrybeeCourierController = class CarrybeeCourierController {
    constructor(carrybee) {
        this.carrybee = carrybee;
    }
    listStores(user) {
        return this.carrybee.listStores(user.organizationId);
    }
    listCities(user) {
        return this.carrybee.listCities(user.organizationId);
    }
    listZones(user, cityId) {
        return this.carrybee.listZones(user.organizationId, cityId);
    }
    listAreas(user, cityId, zoneId) {
        return this.carrybee.listAreas(user.organizationId, cityId, zoneId);
    }
};
exports.CarrybeeCourierController = CarrybeeCourierController;
tslib_1.__decorate([
    (0, common_1.Get)('stores'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CarrybeeCourierController.prototype, "listStores", null);
tslib_1.__decorate([
    (0, common_1.Get)('cities'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CarrybeeCourierController.prototype, "listCities", null);
tslib_1.__decorate([
    (0, common_1.Get)('cities/:cityId/zones'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('cityId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CarrybeeCourierController.prototype, "listZones", null);
tslib_1.__decorate([
    (0, common_1.Get)('cities/:cityId/zones/:zoneId/areas'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('cityId')),
    tslib_1.__param(2, (0, common_1.Param)('zoneId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CarrybeeCourierController.prototype, "listAreas", null);
exports.CarrybeeCourierController = CarrybeeCourierController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/couriers/carrybee'),
    tslib_1.__metadata("design:paramtypes", [carrybee_courier_service_1.CarrybeeCourierService])
], CarrybeeCourierController);
