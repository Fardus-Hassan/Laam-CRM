"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const support_service_1 = require("./support.service");
class CreateTicketDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(3),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "subject", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(3),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "body", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['low', 'medium', 'high', 'urgent']),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "priority", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "customerName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "customerMobile", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateTicketDto.prototype, "orderNumber", void 0);
class ReplyTicketDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ReplyTicketDto.prototype, "body", void 0);
class UpdateTicketStatusDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['open', 'pending', 'resolved', 'closed']),
    tslib_1.__metadata("design:type", String)
], UpdateTicketStatusDto.prototype, "status", void 0);
let SupportController = class SupportController {
    constructor(support) {
        this.support = support;
    }
    list(user, status, search, page = '1', pageSize = '20') {
        this.support.requireOrg(user.organizationId);
        return this.support.list(user.organizationId, {
            status: status,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
        });
    }
    get(user, id) {
        this.support.requireOrg(user.organizationId);
        return this.support.getById(user.organizationId, id);
    }
    create(user, body) {
        this.support.requireOrg(user.organizationId);
        return this.support.create(user.organizationId, body, (0, actor_util_1.actorFromUser)(user));
    }
    reply(user, id, body) {
        this.support.requireOrg(user.organizationId);
        return this.support.reply(user.organizationId, id, body.body, (0, actor_util_1.actorFromUser)(user));
    }
    updateStatus(user, id, body) {
        this.support.requireOrg(user.organizationId);
        return this.support.updateStatus(user.organizationId, id, body.status, (0, actor_util_1.actorFromUser)(user));
    }
};
exports.SupportController = SupportController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('support.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List support tickets' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('search')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SupportController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('support.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], SupportController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('support.create'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateTicketDto]),
    tslib_1.__metadata("design:returntype", void 0)
], SupportController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/reply'),
    (0, decorators_1.RequirePermissions)('support.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, ReplyTicketDto]),
    tslib_1.__metadata("design:returntype", void 0)
], SupportController.prototype, "reply", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/status'),
    (0, decorators_1.RequirePermissions)('support.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateTicketStatusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], SupportController.prototype, "updateStatus", null);
exports.SupportController = SupportController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Support'),
    (0, common_1.Controller)('crm/support/tickets'),
    tslib_1.__metadata("design:paramtypes", [support_service_1.SupportService])
], SupportController);
