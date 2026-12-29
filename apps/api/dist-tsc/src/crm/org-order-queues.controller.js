"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgOrderQueuesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const org_order_queues_service_1 = require("./org-order-queues.service");
class UpsertOrderQueueDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertOrderQueueDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.Matches)(/^[a-z][a-z0-9_]*$/),
    tslib_1.__metadata("design:type", String)
], UpsertOrderQueueDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertOrderQueueDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertOrderQueueDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    tslib_1.__metadata("design:type", Number)
], UpsertOrderQueueDto.prototype, "sidebarOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderQueueDto.prototype, "showInNav", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpsertOrderQueueDto.prototype, "defaultChildSlug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertOrderQueueDto.prototype, "followUpDue", void 0);
class RenameQueueDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], RenameQueueDto.prototype, "label", void 0);
class QueueNavDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], QueueNavDto.prototype, "showInNav", void 0);
let OrgOrderQueuesController = class OrgOrderQueuesController {
    constructor(queues) {
        this.queues = queues;
    }
    list(user, includeInactive) {
        this.queues.requireOrg(user.organizationId);
        if (includeInactive === '1' || includeInactive === 'true') {
            return this.queues.listForSettings(user.organizationId);
        }
        return this.queues.list(user.organizationId);
    }
    upsert(user, body) {
        this.queues.requireOrg(user.organizationId);
        return this.queues.upsert(user.organizationId, body);
    }
    rename(user, id, body) {
        this.queues.requireOrg(user.organizationId);
        return this.queues.rename(user.organizationId, id, body.label);
    }
    setNav(user, id, body) {
        this.queues.requireOrg(user.organizationId);
        return this.queues.setNavVisibility(user.organizationId, id, body.showInNav);
    }
    deactivate(user, id) {
        this.queues.requireOrg(user.organizationId);
        return this.queues.deactivate(user.organizationId, id);
    }
};
exports.OrgOrderQueuesController = OrgOrderQueuesController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('includeInactive')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderQueuesController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertOrderQueueDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderQueuesController.prototype, "upsert", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/label'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, RenameQueueDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderQueuesController.prototype, "rename", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id/nav'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, QueueNavDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderQueuesController.prototype, "setNav", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrgOrderQueuesController.prototype, "deactivate", null);
exports.OrgOrderQueuesController = OrgOrderQueuesController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/settings/order-queues'),
    tslib_1.__metadata("design:paramtypes", [org_order_queues_service_1.OrgOrderQueuesService])
], OrgOrderQueuesController);
