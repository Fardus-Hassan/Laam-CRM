"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierPhoneHistoryController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const decorators_1 = require("../common/decorators");
const courier_phone_history_service_1 = require("./courier-phone-history.service");
let CourierPhoneHistoryController = class CourierPhoneHistoryController {
    constructor(history) {
        this.history = history;
    }
    check(user, phone, refresh) {
        return this.history.check(user.organizationId, phone ?? '', {
            refresh: refresh === '1' || refresh === 'true',
        });
    }
    refresh(user, phone) {
        return this.history.check(user.organizationId, phone ?? '', { refresh: true });
    }
};
exports.CourierPhoneHistoryController = CourierPhoneHistoryController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'customers.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('phone')),
    tslib_1.__param(2, (0, common_1.Query)('refresh')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierPhoneHistoryController.prototype, "check", null);
tslib_1.__decorate([
    (0, common_1.Post)('refresh'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'customers.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('phone')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierPhoneHistoryController.prototype, "refresh", null);
exports.CourierPhoneHistoryController = CourierPhoneHistoryController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/courier-history'),
    tslib_1.__metadata("design:paramtypes", [courier_phone_history_service_1.CourierPhoneHistoryService])
], CourierPhoneHistoryController);
