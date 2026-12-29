"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformBrandingController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const branding_service_1 = require("../crm/branding.service");
const platform_service_1 = require("./platform.service");
class UpdateBrandingDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpdateBrandingDto.prototype, "colors", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpdateBrandingDto.prototype, "logos", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    tslib_1.__metadata("design:type", Object)
], UpdateBrandingDto.prototype, "sidebarNavOrder", void 0);
class UploadLogoDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['light', 'dark', 'favicon']),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UploadLogoDto.prototype, "variant", void 0);
let PlatformBrandingController = class PlatformBrandingController {
    constructor(platform, branding) {
        this.platform = platform;
        this.branding = branding;
    }
    async getPlatformBrand(user) {
        this.platform.assertSuperAdmin(user);
        return this.branding.getPlatformBrand();
    }
    async updatePlatformBrand(user, body) {
        this.platform.assertSuperAdmin(user);
        const organizationId = await this.branding.getPlatformOrganizationId();
        return this.branding.updateBranding(organizationId, {
            colors: body.colors,
            logos: body.logos,
            sidebarNavOrder: body.sidebarNavOrder,
        });
    }
    async uploadPlatformLogo(user, body, file) {
        this.platform.assertSuperAdmin(user);
        if (!file) {
            throw new common_1.BadRequestException('Logo file is required');
        }
        const organizationId = await this.branding.getPlatformOrganizationId();
        return this.branding.uploadLogo(organizationId, body.variant, file);
    }
    async getTenantBrand(user, id) {
        this.platform.assertSuperAdmin(user);
        await this.platform.getTenant(id);
        return this.branding.getForOrganization(id);
    }
    async updateTenantBrand(user, id, body) {
        this.platform.assertSuperAdmin(user);
        await this.platform.getTenant(id);
        return this.branding.updateBranding(id, {
            colors: body.colors,
            logos: body.logos,
            sidebarNavOrder: body.sidebarNavOrder,
        });
    }
    async uploadTenantLogo(user, id, body, file) {
        this.platform.assertSuperAdmin(user);
        await this.platform.getTenant(id);
        if (!file) {
            throw new common_1.BadRequestException('Logo file is required');
        }
        return this.branding.uploadLogo(id, body.variant, file);
    }
};
exports.PlatformBrandingController = PlatformBrandingController;
tslib_1.__decorate([
    (0, common_1.Get)('branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Get Laam platform brand' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "getPlatformBrand", null);
tslib_1.__decorate([
    (0, common_1.Patch)('branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Update Laam platform brand' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpdateBrandingDto]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "updatePlatformBrand", null);
tslib_1.__decorate([
    (0, common_1.Post)('branding/logo'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, swagger_1.ApiBody)({
        schema: {
            type: 'object',
            properties: {
                variant: { type: 'string', enum: ['light', 'dark', 'favicon'] },
                file: { type: 'string', format: 'binary' },
            },
            required: ['variant', 'file'],
        },
    }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 2 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__param(2, (0, common_1.UploadedFile)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UploadLogoDto, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "uploadPlatformLogo", null);
tslib_1.__decorate([
    (0, common_1.Get)('tenants/:id/branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Get tenant brand as platform admin' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "getTenantBrand", null);
tslib_1.__decorate([
    (0, common_1.Patch)('tenants/:id/branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Update tenant brand as platform admin' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateBrandingDto]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "updateTenantBrand", null);
tslib_1.__decorate([
    (0, common_1.Post)('tenants/:id/branding/logo'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, swagger_1.ApiBody)({
        schema: {
            type: 'object',
            properties: {
                variant: { type: 'string', enum: ['light', 'dark', 'favicon'] },
                file: { type: 'string', format: 'binary' },
            },
            required: ['variant', 'file'],
        },
    }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 2 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__param(3, (0, common_1.UploadedFile)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UploadLogoDto, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], PlatformBrandingController.prototype, "uploadTenantLogo", null);
exports.PlatformBrandingController = PlatformBrandingController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Platform branding'),
    (0, common_1.Controller)('platform'),
    (0, decorators_1.Roles)('super_admin'),
    tslib_1.__metadata("design:paramtypes", [platform_service_1.PlatformService,
        branding_service_1.BrandingService])
], PlatformBrandingController);
