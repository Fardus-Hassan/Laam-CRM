"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../auth/auth.module");
const email_module_1 = require("../email/email.module");
const platform_module_1 = require("../platform/platform.module");
const prisma_module_1 = require("../prisma/prisma.module");
const tenant_middleware_1 = require("../common/tenant.middleware");
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const crm_module_1 = require("../crm/crm.module");
let AppModule = class AppModule {
    configure(consumer) {
        consumer.apply(tenant_middleware_1.TenantMiddleware).forRoutes('*');
    }
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = tslib_1.__decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, email_module_1.EmailModule, auth_module_1.AuthModule, platform_module_1.PlatformModule, crm_module_1.CrmModule],
        controllers: [app_controller_1.AppController],
        providers: [app_service_1.AppService],
    })
], AppModule);
