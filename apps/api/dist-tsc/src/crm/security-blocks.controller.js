"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityBlocksController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const security_blocks_service_1 = require("./security-blocks.service");
function parseCreateBody(body) {
    return types_1.createBlockedEntryPayloadSchema.parse(body);
}
let SecurityBlocksController = class SecurityBlocksController {
    constructor(security) {
        this.security = security;
    }
    list(user, type, search, page, pageSize) {
        this.security.requireOrg(user.organizationId);
        return this.security.list(user.organizationId, {
            type: type === 'ip' || type === 'mobile' ? type : undefined,
            search: search?.trim() || undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
        });
    }
    create(user, body) {
        this.security.requireOrg(user.organizationId);
        const payload = parseCreateBody(body);
        return this.security.create(user.organizationId, payload, (0, actor_util_1.actorFromUser)(user), payload.lastOrderId ? { lastOrderId: payload.lastOrderId } : undefined);
    }
    async remove(user, id) {
        this.security.requireOrg(user.organizationId);
        await this.security.remove(user.organizationId, id);
        return { ok: true };
    }
};
exports.SecurityBlocksController = SecurityBlocksController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('security.manage', 'orders.view', 'settings.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List blocked IPs and mobile numbers' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('type')),
    tslib_1.__param(2, (0, common_1.Query)('search')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], SecurityBlocksController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('security.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Block an IP or mobile number' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], SecurityBlocksController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('security.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Remove a block entry' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], SecurityBlocksController.prototype, "remove", null);
exports.SecurityBlocksController = SecurityBlocksController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Security blocks'),
    (0, common_1.Controller)('crm/security/blocked'),
    tslib_1.__metadata("design:paramtypes", [security_blocks_service_1.SecurityBlocksService])
], SecurityBlocksController);
