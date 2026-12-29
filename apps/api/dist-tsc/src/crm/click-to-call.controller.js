"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClickToCallController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const click_to_call_service_1 = require("./click-to-call.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
let ClickToCallController = class ClickToCallController {
    constructor(clickToCall) {
        this.clickToCall = clickToCall;
    }
    getSettings(user) {
        this.clickToCall.requireOrg(user.organizationId);
        return this.clickToCall.getPublic(user.organizationId, user.userId);
    }
    upsertSettings(user, body) {
        this.clickToCall.requireOrg(user.organizationId);
        return this.clickToCall.upsert(user.organizationId, parseBody(types_1.upsertClickToCallPayloadSchema, body), user.userId);
    }
    disconnect(user) {
        this.clickToCall.requireOrg(user.organizationId);
        return this.clickToCall.disconnect(user.organizationId, user.userId);
    }
    updateMyAgentEmail(user, body) {
        this.clickToCall.requireOrg(user.organizationId);
        const parsed = parseBody(types_1.updateMyDialerAgentEmailPayloadSchema, body);
        return this.clickToCall.updateMyDialerAgentEmail(user.organizationId, user.userId, parsed.dialerAgentEmail);
    }
    dial(user, body) {
        this.clickToCall.requireOrg(user.organizationId);
        return this.clickToCall.dial(user.organizationId, parseBody(types_1.clickToCallDialPayloadSchema, body), user.userId);
    }
    hangup(user) {
        this.clickToCall.requireOrg(user.organizationId);
        return this.clickToCall.hangup(user.organizationId, user.userId);
    }
};
exports.ClickToCallController = ClickToCallController;
tslib_1.__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get click-to-call settings (secrets masked)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "getSettings", null);
tslib_1.__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Save click-to-call dialer credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "upsertSettings", null);
tslib_1.__decorate([
    (0, common_1.Delete)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disconnect click-to-call' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "disconnect", null);
tslib_1.__decorate([
    (0, common_1.Put)('my-agent-email'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'orders.confirm', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Set dialer agent email for the logged-in user' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "updateMyAgentEmail", null);
tslib_1.__decorate([
    (0, common_1.Post)('dial'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'orders.confirm', 'companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Place a click-to-call to a customer phone' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "dial", null);
tslib_1.__decorate([
    (0, common_1.Post)('hangup'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'orders.confirm', 'companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Hang up the active dialer call for this agent' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ClickToCallController.prototype, "hangup", null);
exports.ClickToCallController = ClickToCallController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Click to call'),
    (0, common_1.Controller)('crm/click-to-call'),
    tslib_1.__metadata("design:paramtypes", [click_to_call_service_1.ClickToCallService])
], ClickToCallController);
