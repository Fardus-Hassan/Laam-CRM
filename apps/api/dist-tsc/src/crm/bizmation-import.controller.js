"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BizmationImportController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const bizmation_import_service_1 = require("./bizmation-import.service");
class SaveBizmationConfigDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['auto', 'manual']),
    tslib_1.__metadata("design:type", String)
], SaveBizmationConfigDto.prototype, "mode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], SaveBizmationConfigDto.prototype, "fieldMap", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], SaveBizmationConfigDto.prototype, "statusMap", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], SaveBizmationConfigDto.prototype, "productMap", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], SaveBizmationConfigDto.prototype, "accessToken", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], SaveBizmationConfigDto.prototype, "apiToken", void 0);
class DiscoverProductsQueryDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], DiscoverProductsQueryDto.prototype, "jobId", void 0);
class StartBizmationJobDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], StartBizmationJobDto.prototype, "fromId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], StartBizmationJobDto.prototype, "toId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['auto', 'manual']),
    tslib_1.__metadata("design:type", String)
], StartBizmationJobDto.prototype, "mode", void 0);
class MergeBizmationDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], MergeBizmationDto.prototype, "ids", void 0);
class StagedQueryDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], StagedQueryDto.prototype, "page", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(2000),
    tslib_1.__metadata("design:type", Number)
], StagedQueryDto.prototype, "pageSize", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['all', 'staged', 'unmapped', 'imported', 'skipped', 'failed', 'missing']),
    tslib_1.__metadata("design:type", String)
], StagedQueryDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['all', 'leftovers']),
    tslib_1.__metadata("design:type", String)
], StagedQueryDto.prototype, "inbox", void 0);
let BizmationImportController = class BizmationImportController {
    constructor(imports) {
        this.imports = imports;
    }
    org(user) {
        if (!user.organizationId) {
            throw new Error('Organization required');
        }
        return user.organizationId;
    }
    getConfig(user) {
        return this.imports.getConfig(this.org(user));
    }
    saveConfig(user, body) {
        return this.imports.saveConfig(this.org(user), body);
    }
    discoverProducts(user, query) {
        return this.imports.discoverProducts(this.org(user), query.jobId);
    }
    listReview(user, query) {
        return this.imports.listReview(this.org(user), query.page, query.pageSize, query.status, query.inbox);
    }
    clearReview(user) {
        return this.imports.clearReview(this.org(user));
    }
    listJobs(user) {
        return this.imports.listJobs(this.org(user));
    }
    startJob(user, body) {
        return this.imports.startJob(this.org(user), body);
    }
    getJob(user, id) {
        return this.imports.getJob(this.org(user), id);
    }
    stopJob(user, id) {
        return this.imports.stopJob(this.org(user), id);
    }
    listStaged(user, id, query) {
        return this.imports.listStaged(this.org(user), id, query.page, query.pageSize, query.status, query.inbox);
    }
    merge(user, body) {
        return this.imports.mergeSelected(this.org(user), body.ids ?? []);
    }
};
exports.BizmationImportController = BizmationImportController;
tslib_1.__decorate([
    (0, common_1.Get)('config'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "getConfig", null);
tslib_1.__decorate([
    (0, common_1.Put)('config'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SaveBizmationConfigDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "saveConfig", null);
tslib_1.__decorate([
    (0, common_1.Get)('products'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, DiscoverProductsQueryDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "discoverProducts", null);
tslib_1.__decorate([
    (0, common_1.Get)('staged'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, StagedQueryDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "listReview", null);
tslib_1.__decorate([
    (0, common_1.Delete)('staged'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "clearReview", null);
tslib_1.__decorate([
    (0, common_1.Get)('jobs'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "listJobs", null);
tslib_1.__decorate([
    (0, common_1.Post)('jobs'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, StartBizmationJobDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "startJob", null);
tslib_1.__decorate([
    (0, common_1.Get)('jobs/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "getJob", null);
tslib_1.__decorate([
    (0, common_1.Post)('jobs/:id/stop'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "stopJob", null);
tslib_1.__decorate([
    (0, common_1.Get)('jobs/:id/staged'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, StagedQueryDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "listStaged", null);
tslib_1.__decorate([
    (0, common_1.Post)('merge'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, MergeBizmationDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BizmationImportController.prototype, "merge", null);
exports.BizmationImportController = BizmationImportController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/bizmation-import'),
    tslib_1.__metadata("design:paramtypes", [bizmation_import_service_1.BizmationImportService])
], BizmationImportController);
