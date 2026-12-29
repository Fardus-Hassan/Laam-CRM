"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PipelineController = exports.DealsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const fixtures = tslib_1.__importStar(require("./data/crm-fixtures"));
let DealsController = class DealsController {
    list(stage, search, page = '1', pageSize = '50') {
        return fixtures.listDeals({
            stage: stage,
            search,
            page: Number(page),
            pageSize: Number(pageSize),
        });
    }
    get(id) {
        const deal = fixtures.getDeal(id);
        if (!deal)
            throw new common_1.NotFoundException('Deal not found');
        return deal;
    }
    create(_body) {
        throw new common_1.NotImplementedException('Deal create is not implemented yet');
    }
    update(_id, _body) {
        throw new common_1.NotImplementedException('Deal update is not implemented yet');
    }
    remove(_id) {
        throw new common_1.NotImplementedException('Deal delete is not implemented yet');
    }
};
exports.DealsController = DealsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('deals.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List deals' }),
    tslib_1.__param(0, (0, common_1.Query)('stage')),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], DealsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('deals.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get deal by ID' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], DealsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('deals.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create deal (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], DealsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('deals.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Update deal (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], DealsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('deals.delete'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete deal (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], DealsController.prototype, "remove", null);
exports.DealsController = DealsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Deals'),
    (0, common_1.Controller)('crm/deals')
], DealsController);
let PipelineController = class PipelineController {
    get() {
        return fixtures.getPipeline();
    }
};
exports.PipelineController = PipelineController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('pipeline.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get pipeline board data' }),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", []),
    tslib_1.__metadata("design:returntype", void 0)
], PipelineController.prototype, "get", null);
exports.PipelineController = PipelineController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Pipeline'),
    (0, common_1.Controller)('crm/pipeline')
], PipelineController);
