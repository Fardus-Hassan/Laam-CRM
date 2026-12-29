"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomersController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const order_access_acl_1 = require("../common/order-access-acl");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const customer_list_query_util_1 = require("./customer-list-query.util");
const customers_service_1 = require("./customers.service");
class CreateCustomerDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== '' && v != null),
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "altMobile", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "area", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateCustomerDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "source", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateCustomerDto.prototype, "assignedAgentName", void 0);
class UpdateCustomerDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== '' && v != null),
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "altMobile", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "area", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateCustomerDto.prototype, "tags", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "source", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], UpdateCustomerDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateCustomerDto.prototype, "hasFollowUp", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateCustomerDto.prototype, "followUpDue", void 0);
class BulkCustomersDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkCustomersDto.prototype, "customerIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkCustomersDto.prototype, "note", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    tslib_1.__metadata("design:type", String)
], BulkCustomersDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkCustomersDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkCustomersDto.prototype, "assignedAgentNames", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkCustomersDto.prototype, "assignedUserIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkCustomersDto.prototype, "followUpDue", void 0);
let CustomersController = class CustomersController {
    constructor(customers, permissions) {
        this.customers = customers;
        this.permissions = permissions;
    }
    async customerListScope(user) {
        const access = await this.permissions.resolveCustomerAccessForUserId(user.userId);
        return {
            assignedOnly: access.assignedOnly,
            userId: user.userId,
            userName: user.name,
        };
    }
    async list(user, query) {
        this.customers.requireOrg(user.organizationId);
        const part = query.part;
        const scope = await this.customerListScope(user);
        return this.customers.list(user.organizationId, {
            ...(0, customer_list_query_util_1.parseCustomerListQuery)(query),
            ...(part === 'rows' || part === 'summary' ? { part } : {}),
        }, scope);
    }
    async agentSummary(user, query) {
        this.customers.requireOrg(user.organizationId);
        const scope = await this.customerListScope(user);
        return this.customers.agentSummary(user.organizationId, (0, customer_list_query_util_1.parseCustomerListQuery)(query), scope);
    }
    async export(user, res, query) {
        this.customers.requireOrg(user.organizationId);
        const scope = await this.customerListScope(user);
        const csv = await this.customers.exportCsv(user.organizationId, {
            ...(0, customer_list_query_util_1.parseCustomerListQuery)(query),
            page: 1,
            pageSize: 5000,
        }, scope);
        res.setHeader('Content-Disposition', `attachment; filename="customers-export-${Date.now()}.csv"`);
        res.send(csv);
    }
    backfill(user) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.backfillFromOrders(user.organizationId);
    }
    duplicates(user) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.findDuplicates(user.organizationId);
    }
    merge(user, body) {
        this.customers.requireOrg(user.organizationId);
        if (!body?.primaryId || !Array.isArray(body.duplicateIds)) {
            throw new common_1.BadRequestException('primaryId and duplicateIds are required');
        }
        return this.customers.merge(user.organizationId, body.primaryId, body.duplicateIds);
    }
    bulk(user, body) {
        this.customers.requireOrg(user.organizationId);
        return this.customers.bulkAction(user.organizationId, body, (0, actor_util_1.actorFromUser)(user));
    }
    async timeline(user, id, cursor, limit) {
        this.customers.requireOrg(user.organizationId);
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        const scope = await this.customerListScope(user);
        const includeTickets = await this.permissions.userHasPermission(user.userId, 'support.view');
        const parsedLimit = limit ? Number(limit) : 5;
        return this.customers.listTimeline(user.organizationId, id, {
            cursor: cursor?.trim() || undefined,
            limit: Number.isFinite(parsedLimit) ? parsedLimit : 5,
        }, (0, order_access_acl_1.orderAccessWhere)(acl, user.userId), scope, includeTickets);
    }
    async get(user, id) {
        this.customers.requireOrg(user.organizationId);
        const scope = await this.customerListScope(user);
        return this.customers.get(user.organizationId, id, scope);
    }
    create(user, body) {
        this.customers.requireOrg(user.organizationId);
        const payload = { ...body };
        return this.customers.create(user.organizationId, payload, (0, actor_util_1.actorFromUser)(user));
    }
    update(user, id, body) {
        this.customers.requireOrg(user.organizationId);
        const payload = { ...body };
        return this.customers.update(user.organizationId, id, payload, (0, actor_util_1.actorFromUser)(user));
    }
};
exports.CustomersController = CustomersController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List customers' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CustomersController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/agent-summary'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Per-agent breakdown (status and tags) of the customers the list filters select',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CustomersController.prototype, "agentSummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('export'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Export filtered customers as CSV' }),
    (0, common_1.Header)('Content-Type', 'text/csv; charset=utf-8'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Res)()),
    tslib_1.__param(2, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CustomersController.prototype, "export", null);
tslib_1.__decorate([
    (0, common_1.Post)('backfill'),
    (0, decorators_1.RequirePermissions)('companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Backfill customers from existing orders' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "backfill", null);
tslib_1.__decorate([
    (0, common_1.Get)('duplicates'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Find duplicate customer groups' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "duplicates", null);
tslib_1.__decorate([
    (0, common_1.Post)('merge'),
    (0, decorators_1.RequirePermissions)('companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Merge duplicate customers into a primary profile' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "merge", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk update customers' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkCustomersDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "bulk", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/timeline'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Paged customer timeline, newest first' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('cursor')),
    tslib_1.__param(3, (0, common_1.Query)('limit')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], CustomersController.prototype, "timeline", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get customer by id or number' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], CustomersController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('companies.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create customer' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateCustomerDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Update customer' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateCustomerDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CustomersController.prototype, "update", null);
exports.CustomersController = CustomersController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Customers'),
    (0, common_1.Controller)('crm/customers'),
    tslib_1.__metadata("design:paramtypes", [customers_service_1.CustomersService,
        permission_resolver_service_1.PermissionResolverService])
], CustomersController);
