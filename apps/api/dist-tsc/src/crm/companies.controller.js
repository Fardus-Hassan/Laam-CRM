"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompaniesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const fixtures = tslib_1.__importStar(require("./data/crm-fixtures"));
let CompaniesController = class CompaniesController {
    list(status, search, page = '1', pageSize = '20') {
        return fixtures.listCompanies({
            status: status,
            search,
            page: Number(page),
            pageSize: Number(pageSize),
        });
    }
    get(id) {
        const company = fixtures.getCompany(id);
        if (!company)
            throw new common_1.NotFoundException('Customer not found');
        return company;
    }
    create(_body) {
        throw new common_1.NotImplementedException('Customer create is not implemented yet');
    }
    update(_id, _body) {
        throw new common_1.NotImplementedException('Customer update is not implemented yet');
    }
    remove(_id) {
        throw new common_1.NotImplementedException('Customer delete is not implemented yet');
    }
};
exports.CompaniesController = CompaniesController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List customers' }),
    tslib_1.__param(0, (0, common_1.Query)('status')),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CompaniesController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('companies.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get customer by ID' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], CompaniesController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('companies.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create customer (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CompaniesController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('companies.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Update customer (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CompaniesController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('companies.delete'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete customer (not implemented)' }),
    tslib_1.__param(0, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], CompaniesController.prototype, "remove", null);
exports.CompaniesController = CompaniesController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Companies'),
    (0, common_1.Controller)('crm/companies')
], CompaniesController);
