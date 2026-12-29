"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerSmsController = exports.OrderSmsController = exports.SmsSettingsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const sms_followup_service_1 = require("./sms-followup.service");
const sms_service_1 = require("./sms.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
class SmsAutomationDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], SmsAutomationDto.prototype, "autoSmsOnStatusChange", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], SmsAutomationDto.prototype, "statusSmsMap", void 0);
let SmsSettingsController = class SmsSettingsController {
    constructor(sms, followups) {
        this.sms = sms;
        this.followups = followups;
    }
    get(user) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.getPublic(user.organizationId);
    }
    upsert(user, body) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.upsert(user.organizationId, parseBody(types_1.upsertSmsIntegrationPayloadSchema, body));
    }
    disconnect(user) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.disconnect(user.organizationId);
    }
    updateAutomation(user, body) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.updateStatusAutomation(user.organizationId, body);
    }
    test(user, body) {
        this.sms.requireOrg(user.organizationId);
        const parsed = parseBody(types_1.sendSmsTestPayloadSchema, body);
        return this.sms.testSend(user.organizationId, parsed.phone, parsed.message, (0, actor_util_1.actorFromUser)(user));
    }
    listTemplates(user) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.listTemplates(user.organizationId);
    }
    upsertTemplate(user, body) {
        this.sms.requireOrg(user.organizationId);
        return this.sms.upsertTemplate(user.organizationId, parseBody(types_1.upsertSmsTemplatePayloadSchema, body));
    }
    getFollowups(user) {
        this.sms.requireOrg(user.organizationId);
        return this.followups.getSettings(user.organizationId);
    }
    saveFollowups(user, body) {
        this.sms.requireOrg(user.organizationId);
        const parsed = types_1.upsertSmsFollowupPayloadSchema.safeParse(body);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid follow-up rules');
        }
        return this.followups.saveSettings(user.organizationId, parsed.data);
    }
};
exports.SmsSettingsController = SmsSettingsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get org SMS gateway settings (secrets masked)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Put)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Upsert org SMS custom gateway credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "upsert", null);
tslib_1.__decorate([
    (0, common_1.Delete)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disconnect SMS gateway' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "disconnect", null);
tslib_1.__decorate([
    (0, common_1.Put)('automation'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update auto SMS on status-change settings' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SmsAutomationDto]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "updateAutomation", null);
tslib_1.__decorate([
    (0, common_1.Post)('test'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Send a test SMS using saved gateway' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "test", null);
tslib_1.__decorate([
    (0, common_1.Get)('templates'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view', 'companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List SMS templates' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "listTemplates", null);
tslib_1.__decorate([
    (0, common_1.Put)('templates'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create or update SMS template' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "upsertTemplate", null);
tslib_1.__decorate([
    (0, common_1.Get)('followups'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Delayed SMS rules (any status, N days later)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "getFollowups", null);
tslib_1.__decorate([
    (0, common_1.Put)('followups'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Replace delayed SMS rules' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SmsSettingsController.prototype, "saveFollowups", null);
exports.SmsSettingsController = SmsSettingsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — SMS'),
    (0, common_1.Controller)('crm/settings/sms'),
    tslib_1.__metadata("design:paramtypes", [sms_service_1.SmsService,
        sms_followup_service_1.SmsFollowupService])
], SmsSettingsController);
let OrderSmsController = class OrderSmsController {
    constructor(sms) {
        this.sms = sms;
    }
    bulkSms(user, body) {
        this.sms.requireOrg(user.organizationId);
        const parsed = parseBody(types_1.sendBulkOrderSmsPayloadSchema, body);
        return this.sms.sendBulkToOrders(user.organizationId, parsed.orderIds, parsed.message, (0, actor_util_1.actorFromUser)(user));
    }
    sendOrderSms(user, id, body) {
        this.sms.requireOrg(user.organizationId);
        const parsed = parseBody(types_1.sendOrderSmsPayloadSchema, body);
        return this.sms.sendToOrder(user.organizationId, id, parsed.message, (0, actor_util_1.actorFromUser)(user));
    }
};
exports.OrderSmsController = OrderSmsController;
tslib_1.__decorate([
    (0, common_1.Post)('bulk/sms'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk send SMS to selected orders' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrderSmsController.prototype, "bulkSms", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/sms'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Send SMS to order customer phone' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrderSmsController.prototype, "sendOrderSms", null);
exports.OrderSmsController = OrderSmsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Orders SMS'),
    (0, common_1.Controller)('crm/orders'),
    tslib_1.__metadata("design:paramtypes", [sms_service_1.SmsService])
], OrderSmsController);
let CustomerSmsController = class CustomerSmsController {
    constructor(sms) {
        this.sms = sms;
    }
    sendCustomerSms(user, id, body) {
        this.sms.requireOrg(user.organizationId);
        const parsed = parseBody(types_1.sendCustomerSmsPayloadSchema, body);
        return this.sms.sendToCustomer(user.organizationId, id, parsed.message, (0, actor_util_1.actorFromUser)(user));
    }
};
exports.CustomerSmsController = CustomerSmsController;
tslib_1.__decorate([
    (0, common_1.Post)(':id/sms'),
    (0, decorators_1.RequirePermissions)('companies.view', 'companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Send SMS to a customer phone via the org gateway' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomerSmsController.prototype, "sendCustomerSms", null);
exports.CustomerSmsController = CustomerSmsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Customer SMS'),
    (0, common_1.Controller)('crm/customers'),
    tslib_1.__metadata("design:paramtypes", [sms_service_1.SmsService])
], CustomerSmsController);
