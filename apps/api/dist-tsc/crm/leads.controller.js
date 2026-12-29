"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const leads_service_1 = require("./leads.service");
class BulkLeadsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkLeadsDto.prototype, "leadIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkLeadsDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkLeadsDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkLeadsDto.prototype, "note", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkLeadsDto.prototype, "followUpDue", void 0);
let LeadsController = class LeadsController {
    constructor(leads, permissions) {
        this.leads = leads;
        this.permissions = permissions;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    async assertAny(userId, required) {
        const ok = await this.permissions.userHasPermission(userId, required, 'any');
        if (!ok) {
            throw new common_1.ForbiddenException('Insufficient permissions');
        }
    }
    /** Assign needs leads.assign; other field changes need leads.edit. */
    async assertLeadMutationAccess(userId, body) {
        const assigning = body.assignedAgentName !== undefined;
        const editingOther = body.status !== undefined ||
            body.notes !== undefined ||
            body.note !== undefined ||
            body.tags !== undefined ||
            body.followUpDue !== undefined ||
            body.address !== undefined ||
            body.lineItems !== undefined;
        if (assigning) {
            await this.assertAny(userId, ['leads.assign']);
        }
        if (editingOther || !assigning) {
            await this.assertAny(userId, ['leads.edit']);
        }
    }
    list(user, status, source, agent, search, page = '1', pageSize = '20') {
        this.leads.requireOrg(user.organizationId);
        return this.leads.list(user.organizationId, {
            status: status,
            source: source,
            agent,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
        });
    }
    pipeline(user, source, agent) {
        this.leads.requireOrg(user.organizationId);
        return this.leads.getPipelineStats(user.organizationId, {
            source: source,
            agent,
        });
    }
    async bulk(user, body) {
        this.leads.requireOrg(user.organizationId);
        await this.assertLeadMutationAccess(user.userId, body);
        return this.leads.bulkAction(user.organizationId, body, this.actor(user));
    }
    convertPrefill(user, id) {
        this.leads.requireOrg(user.organizationId);
        return this.leads.getConvertPrefill(user.organizationId, id);
    }
    get(user, id) {
        this.leads.requireOrg(user.organizationId);
        return this.leads.getByIdOrNumber(user.organizationId, id);
    }
    create(user, body) {
        this.leads.requireOrg(user.organizationId);
        return this.leads.create(user.organizationId, body, this.actor(user));
    }
    async update(user, id, body) {
        this.leads.requireOrg(user.organizationId);
        await this.assertLeadMutationAccess(user.userId, body);
        return this.leads.update(user.organizationId, id, {
            ...body,
            lineItems: body.lineItems?.map((item, index) => ({
                id: `li-${id}-${index + 1}`,
                productName: item.productName,
                sku: item.sku,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                lineTotal: item.quantity * item.unitPrice,
            })),
        }, this.actor(user));
    }
    async remove(user, id) {
        this.leads.requireOrg(user.organizationId);
        await this.leads.update(user.organizationId, id, { status: 'lost' }, this.actor(user));
    }
};
exports.LeadsController = LeadsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('leads.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List leads' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('source')),
    tslib_1.__param(3, (0, common_1.Query)('agent')),
    tslib_1.__param(4, (0, common_1.Query)('search')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeadsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)('pipeline'),
    (0, decorators_1.RequirePermissions)('leads.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Lead pipeline stats' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('source')),
    tslib_1.__param(2, (0, common_1.Query)('agent')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeadsController.prototype, "pipeline", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('leads.edit', 'leads.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk update leads' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkLeadsDto]),
    tslib_1.__metadata("design:returntype", Promise)
], LeadsController.prototype, "bulk", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/convert-prefill'),
    (0, decorators_1.RequirePermissions)('leads.convert', 'orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Prefill data to convert lead into an order' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeadsController.prototype, "convertPrefill", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('leads.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get lead by ID or lead number' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeadsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('leads.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create lead' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeadsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('leads.edit', 'leads.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Update lead' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], LeadsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('leads.edit'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete lead (soft: mark lost)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], LeadsController.prototype, "remove", null);
exports.LeadsController = LeadsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Leads'),
    (0, common_1.Controller)('crm/leads'),
    tslib_1.__metadata("design:paramtypes", [leads_service_1.LeadsService,
        permission_resolver_service_1.PermissionResolverService])
], LeadsController);
