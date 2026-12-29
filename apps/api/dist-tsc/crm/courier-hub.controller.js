"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierHubController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const courier_hub_service_1 = require("./courier-hub.service");
class CourierSubmitDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CourierSubmitDto.prototype, "orderIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CourierSubmitDto.prototype, "provider", void 0);
class CourierSettleDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CourierSettleDto.prototype, "orderId", void 0);
let CourierHubController = class CourierHubController {
    constructor(hub) {
        this.hub = hub;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    floor(user) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.getFloorSnapshot(user.organizationId);
    }
    overview(user) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.getOverview(user.organizationId, user.userId);
    }
    ready(user, page, pageSize, search) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.listReadyToSubmit(user.organizationId, {
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
            search,
        });
    }
    async readyCount(user) {
        this.hub.requireOrg(user.organizationId);
        const count = await this.hub.readyCount(user.organizationId);
        return { count };
    }
    submit(user, body) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.submitOrders(user.organizationId, body.orderIds ?? [], body.provider, this.actor(user));
    }
    markRead(user, eventId) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.markInboxRead(user.organizationId, eventId, user.userId);
    }
    settle(user, body) {
        this.hub.requireOrg(user.organizationId);
        return this.hub.settleCod(user.organizationId, body.orderId, this.actor(user));
    }
};
exports.CourierHubController = CourierHubController;
tslib_1.__decorate([
    (0, common_1.Get)('floor'),
    (0, decorators_1.RequirePermissions)('courier.view', 'courier.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Dashboard courier floor counts (same stats as hub overview)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "floor", null);
tslib_1.__decorate([
    (0, common_1.Get)('overview'),
    (0, decorators_1.RequirePermissions)('courier.view', 'courier.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Courier hub overview (accounts, inbox, stats)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "overview", null);
tslib_1.__decorate([
    (0, common_1.Get)('ready'),
    (0, decorators_1.RequirePermissions)('courier.view', 'courier.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Paginated ready-to-submit courier queue' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('page')),
    tslib_1.__param(2, (0, common_1.Query)('pageSize')),
    tslib_1.__param(3, (0, common_1.Query)('search')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "ready", null);
tslib_1.__decorate([
    (0, common_1.Get)('ready-count'),
    (0, decorators_1.RequirePermissions)('courier.view', 'courier.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Count of orders ready to submit to courier' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CourierHubController.prototype, "readyCount", null);
tslib_1.__decorate([
    (0, common_1.Post)('submit'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk book selected orders with Pathao or Carrybee' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CourierSubmitDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "submit", null);
tslib_1.__decorate([
    (0, common_1.Post)('inbox/:eventId/read'),
    (0, decorators_1.RequirePermissions)('courier.view', 'courier.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark courier inbox event as read for the current user' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('eventId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "markRead", null);
tslib_1.__decorate([
    (0, common_1.Post)('settle-cod'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark delivered courier order COD as paid' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CourierSettleDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierHubController.prototype, "settle", null);
exports.CourierHubController = CourierHubController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Courier Hub'),
    (0, common_1.Controller)('crm/courier'),
    tslib_1.__metadata("design:paramtypes", [courier_hub_service_1.CourierHubService])
], CourierHubController);
