"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierIntegrationsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const carrybee_courier_service_1 = require("./carrybee-courier.service");
const bdcourier_service_1 = require("./bdcourier.service");
const courier_integrations_service_1 = require("./courier-integrations.service");
const pathao_courier_service_1 = require("./pathao-courier.service");
class UpsertPathaoDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertPathaoDto.prototype, "enabled", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['sandbox', 'live']),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "environment", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpsertPathaoDto.prototype, "storeId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "clientId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "clientSecret", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "username", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "password", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertPathaoDto.prototype, "baseUrl", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(60),
    (0, class_validator_1.Max)(3600),
    tslib_1.__metadata("design:type", Number)
], UpsertPathaoDto.prototype, "syncIntervalSec", void 0);
class UpsertCarrybeeDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertCarrybeeDto.prototype, "enabled", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['sandbox', 'live']),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "environment", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpsertCarrybeeDto.prototype, "storeId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "clientId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "clientSecret", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "clientContext", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "baseUrl", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(60),
    (0, class_validator_1.Max)(3600),
    tslib_1.__metadata("design:type", Number)
], UpsertCarrybeeDto.prototype, "syncIntervalSec", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertCarrybeeDto.prototype, "webhookHandshakeValue", void 0);
class UpsertBdCourierDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertBdCourierDto.prototype, "enabled", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertBdCourierDto.prototype, "apiKey", void 0);
class UpsertStatusMapDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertStatusMapDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertStatusMapDto.prototype, "provider", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertStatusMapDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertStatusMapDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpsertStatusMapDto.prototype, "crmStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertStatusMapDto.prototype, "isTerminal", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    tslib_1.__metadata("design:type", Number)
], UpsertStatusMapDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpsertStatusMapDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['sidebar', 'nested_tab', 'filter_only', 'sidebar_and_tab']),
    tslib_1.__metadata("design:type", String)
], UpsertStatusMapDto.prototype, "displayMode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpsertStatusMapDto.prototype, "parentSlug", void 0);
let CourierIntegrationsController = class CourierIntegrationsController {
    constructor(integrations, pathao, carrybee, bdcourier) {
        this.integrations = integrations;
        this.pathao = pathao;
        this.carrybee = carrybee;
        this.bdcourier = bdcourier;
    }
    getPathao(user) {
        return this.integrations.getPathaoPublic(user.organizationId);
    }
    upsertPathao(user, body) {
        return this.integrations.upsertPathao(user.organizationId, body);
    }
    disconnectPathao(user) {
        return this.integrations.disconnectPathao(user.organizationId);
    }
    testPathao(user) {
        return this.pathao.testConnection(user.organizationId);
    }
    rotatePathaoWebhook(user) {
        return this.integrations.rotateWebhook(user.organizationId, 'pathao');
    }
    revealPathaoWebhookSecret(user) {
        return this.integrations.revealWebhookSecret(user.organizationId, 'pathao');
    }
    listStores(user) {
        return this.pathao.listStores(user.organizationId);
    }
    listStatusMaps(user) {
        return this.integrations.listStatusMaps(user.organizationId, 'pathao');
    }
    upsertStatusMap(user, body) {
        return this.integrations.upsertStatusMap(user.organizationId, body);
    }
    patchStatusMap(user, id, body) {
        return this.integrations.upsertStatusMap(user.organizationId, { ...body, id });
    }
    getCarrybee(user) {
        return this.integrations.getCarrybeePublic(user.organizationId);
    }
    upsertCarrybee(user, body) {
        return this.integrations.upsertCarrybee(user.organizationId, body);
    }
    disconnectCarrybee(user) {
        return this.integrations.disconnectCarrybee(user.organizationId);
    }
    testCarrybee(user) {
        return this.carrybee.testConnection(user.organizationId);
    }
    rotateCarrybeeWebhook(user) {
        return this.integrations.rotateWebhook(user.organizationId, 'carrybee');
    }
    revealCarrybeeWebhookSecret(user) {
        return this.integrations.revealWebhookSecret(user.organizationId, 'carrybee');
    }
    listCarrybeeStores(user) {
        return this.carrybee.listStores(user.organizationId);
    }
    listCarrybeeStatusMaps(user) {
        return this.integrations.listStatusMaps(user.organizationId, 'carrybee');
    }
    upsertCarrybeeStatusMap(user, body) {
        return this.integrations.upsertStatusMap(user.organizationId, {
            ...body,
            provider: 'carrybee',
        });
    }
    patchCarrybeeStatusMap(user, id, body) {
        return this.integrations.upsertStatusMap(user.organizationId, {
            ...body,
            provider: 'carrybee',
            id,
        });
    }
    getBdCourier(user) {
        return this.integrations.getBdCourierPublic(user.organizationId);
    }
    upsertBdCourier(user, body) {
        return this.integrations.upsertBdCourier(user.organizationId, body);
    }
    disconnectBdCourier(user) {
        return this.integrations.disconnectBdCourier(user.organizationId);
    }
    testBdCourier(user) {
        return this.bdcourier.testConnection(user.organizationId);
    }
    getBdCourierPlan(user) {
        return this.bdcourier.getMyPlan(user.organizationId);
    }
};
exports.CourierIntegrationsController = CourierIntegrationsController;
tslib_1.__decorate([
    (0, common_1.Get)('pathao'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Get Pathao integration settings for current org' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "getPathao", null);
tslib_1.__decorate([
    (0, common_1.Put)('pathao'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create/update Pathao credentials (org settings)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertPathaoDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "upsertPathao", null);
tslib_1.__decorate([
    (0, common_1.Delete)('pathao'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disable Pathao and clear credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "disconnectPathao", null);
tslib_1.__decorate([
    (0, common_1.Post)('pathao/test'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Test Pathao connection with saved credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "testPathao", null);
tslib_1.__decorate([
    (0, common_1.Post)('pathao/rotate-webhook'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create or rotate Pathao webhook URL and secret (secret shown once)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "rotatePathaoWebhook", null);
tslib_1.__decorate([
    (0, common_1.Post)('pathao/reveal-webhook-secret'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Reveal the saved Pathao webhook secret for copy (GET stays masked)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "revealPathaoWebhookSecret", null);
tslib_1.__decorate([
    (0, common_1.Get)('pathao/stores'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'List Pathao stores using org credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "listStores", null);
tslib_1.__decorate([
    (0, common_1.Get)('pathao/status-maps'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.view', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "listStatusMaps", null);
tslib_1.__decorate([
    (0, common_1.Put)('pathao/status-maps'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertStatusMapDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "upsertStatusMap", null);
tslib_1.__decorate([
    (0, common_1.Patch)('pathao/status-maps/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpsertStatusMapDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "patchStatusMap", null);
tslib_1.__decorate([
    (0, common_1.Get)('carrybee'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Get Carrybee integration settings for current org' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "getCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Put)('carrybee'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create/update Carrybee credentials (org settings)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertCarrybeeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "upsertCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Delete)('carrybee'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disable Carrybee and clear credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "disconnectCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Post)('carrybee/test'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Test Carrybee connection with saved credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "testCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Post)('carrybee/rotate-webhook'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create or rotate Carrybee webhook URL and secret (secret shown once)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "rotateCarrybeeWebhook", null);
tslib_1.__decorate([
    (0, common_1.Post)('carrybee/reveal-webhook-secret'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Reveal the saved Carrybee webhook secret for copy (GET stays masked)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "revealCarrybeeWebhookSecret", null);
tslib_1.__decorate([
    (0, common_1.Get)('carrybee/stores'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'List Carrybee stores using org credentials' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "listCarrybeeStores", null);
tslib_1.__decorate([
    (0, common_1.Get)('carrybee/status-maps'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.view', 'orders.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "listCarrybeeStatusMaps", null);
tslib_1.__decorate([
    (0, common_1.Put)('carrybee/status-maps'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertStatusMapDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "upsertCarrybeeStatusMap", null);
tslib_1.__decorate([
    (0, common_1.Patch)('carrybee/status-maps/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpsertStatusMapDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "patchCarrybeeStatusMap", null);
tslib_1.__decorate([
    (0, common_1.Get)('bdcourier'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Get BD Courier (phone history) settings for current org' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "getBdCourier", null);
tslib_1.__decorate([
    (0, common_1.Put)('bdcourier'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create/update BD Courier API key (org settings)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertBdCourierDto]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "upsertBdCourier", null);
tslib_1.__decorate([
    (0, common_1.Delete)('bdcourier'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disable BD Courier and clear API key' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "disconnectBdCourier", null);
tslib_1.__decorate([
    (0, common_1.Post)('bdcourier/test'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Test BD Courier connection with saved API key' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "testBdCourier", null);
tslib_1.__decorate([
    (0, common_1.Get)('bdcourier/plan'),
    (0, decorators_1.RequirePermissions)('settings.view', 'settings.manage', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Fetch BD Courier subscription / API plan for current org' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], CourierIntegrationsController.prototype, "getBdCourierPlan", null);
exports.CourierIntegrationsController = CourierIntegrationsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Courier integrations'),
    (0, common_1.Controller)('crm/settings/couriers'),
    tslib_1.__metadata("design:paramtypes", [courier_integrations_service_1.CourierIntegrationsService,
        pathao_courier_service_1.PathaoCourierService,
        carrybee_courier_service_1.CarrybeeCourierService,
        bdcourier_service_1.BdCourierService])
], CourierIntegrationsController);
