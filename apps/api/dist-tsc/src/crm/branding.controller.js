"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrandingController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const branding_service_1 = require("./branding.service");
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
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    tslib_1.__metadata("design:type", Object)
], UpdateBrandingDto.prototype, "sidebarNavLayout", void 0);
class UploadLogoDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['light', 'dark', 'favicon']),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UploadLogoDto.prototype, "variant", void 0);
let BrandingController = class BrandingController {
    constructor(branding) {
        this.branding = branding;
    }
    getPublic(slug) {
        return this.branding.getPublicBySlug(slug);
    }
    getPublicPlatform() {
        return this.branding.getPlatformBrand();
    }
    getMine(user) {
        if (!user.organizationId) {
            return this.branding.getPlatformBrand();
        }
        return this.branding.getForOrganization(user.organizationId);
    }
    update(user, body) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return this.branding.updateBranding(user.organizationId, {
            colors: body.colors,
            logos: body.logos,
            sidebarNavOrder: body.sidebarNavOrder,
            sidebarNavLayout: body.sidebarNavLayout,
        });
    }
    uploadLogo(user, body, file) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
        return this.branding.uploadLogo(user.organizationId, body.variant, file);
    }
};
exports.BrandingController = BrandingController;
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('public/tenants/:slug/branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Public tenant brand for login screens' }),
    tslib_1.__param(0, (0, common_1.Param)('slug')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], BrandingController.prototype, "getPublic", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('public/platform/branding'),
    (0, swagger_1.ApiOperation)({ summary: 'Public Laam platform brand for localhost login' }),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", []),
    tslib_1.__metadata("design:returntype", void 0)
], BrandingController.prototype, "getPublicPlatform", null);
tslib_1.__decorate([
    (0, common_1.Get)('crm/settings/branding'),
    (0, decorators_1.RequirePermissions)('brand.view', 'brand.manage', 'dashboard.view', 'orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Org branding + sidebar layout (any staff with dashboard/orders can read layout; manage still needs brand.manage)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], BrandingController.prototype, "getMine", null);
tslib_1.__decorate([
    (0, common_1.Patch)('crm/settings/branding'),
    (0, decorators_1.RequirePermissions)('brand.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpdateBrandingDto]),
    tslib_1.__metadata("design:returntype", void 0)
], BrandingController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Post)('crm/settings/branding/logo'),
    (0, decorators_1.RequirePermissions)('brand.manage'),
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
    tslib_1.__metadata("design:returntype", void 0)
], BrandingController.prototype, "uploadLogo", null);
exports.BrandingController = BrandingController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Branding'),
    (0, common_1.Controller)(),
    tslib_1.__metadata("design:paramtypes", [branding_service_1.BrandingService])
], BrandingController);
