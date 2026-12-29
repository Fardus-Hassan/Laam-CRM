"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FollowupsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const followups_service_1 = require("./followups.service");
class BulkFollowupsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkFollowupsDto.prototype, "followupIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkFollowupsDto.prototype, "scheduleDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkFollowupsDto.prototype, "followupStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkFollowupsDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkFollowupsDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkFollowupsDto.prototype, "note", void 0);
let FollowupsController = class FollowupsController {
    constructor(followups, permissions) {
        this.followups = followups;
        this.permissions = permissions;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    async scope(user) {
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.followups.accessScope(user.organizationId, acl, user);
    }
    async list(user, queue = '1', filter, search, page = '1', pageSize = '20', part) {
        this.followups.requireOrg(user.organizationId);
        const q = Number(queue);
        return this.followups.list(user.organizationId, {
            queue: ([1, 2, 3].includes(q) ? q : 1),
            filter: filter,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
            ...(part === 'rows' || part === 'summary' ? { part } : {}),
        }, await this.scope(user));
    }
    async bulk(user, body) {
        this.followups.requireOrg(user.organizationId);
        const scope = await this.scope(user);
        if (scope) {
            await this.followups.assertAllInScope(user.organizationId, body.followupIds, scope);
        }
        return this.followups.bulkAction(user.organizationId, body, this.actor(user));
    }
    create(user, body) {
        this.followups.requireOrg(user.organizationId);
        if (!body?.customerId?.trim()) {
            throw new common_1.BadRequestException('customerId is required');
        }
        return this.followups.createForCustomer(user.organizationId, body, this.actor(user));
    }
    async get(user, id) {
        this.followups.requireOrg(user.organizationId);
        return this.followups.getById(user.organizationId, id, await this.scope(user));
    }
    async update(user, id, body) {
        this.followups.requireOrg(user.organizationId);
        const scope = await this.scope(user);
        if (scope)
            await this.followups.assertAllInScope(user.organizationId, [id], scope);
        return this.followups.update(user.organizationId, id, body, this.actor(user));
    }
};
exports.FollowupsController = FollowupsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('activities.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List follow-ups' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('queue')),
    tslib_1.__param(2, (0, common_1.Query)('filter')),
    tslib_1.__param(3, (0, common_1.Query)('search')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__param(6, (0, common_1.Query)('part')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, String, String, Object, Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], FollowupsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('activities.edit', 'activities.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk update follow-ups' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkFollowupsDto]),
    tslib_1.__metadata("design:returntype", Promise)
], FollowupsController.prototype, "bulk", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('activities.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create follow-up for a customer' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], FollowupsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('activities.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get follow-up by ID' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], FollowupsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('activities.edit', 'activities.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Update follow-up' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], FollowupsController.prototype, "update", null);
exports.FollowupsController = FollowupsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Follow-ups'),
    (0, common_1.Controller)('crm/followups'),
    tslib_1.__metadata("design:paramtypes", [followups_service_1.FollowupsService,
        permission_resolver_service_1.PermissionResolverService])
], FollowupsController);
