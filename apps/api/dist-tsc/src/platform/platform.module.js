"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformModule = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const email_module_1 = require("../email/email.module");
const auth_module_1 = require("../auth/auth.module");
const crm_module_1 = require("../crm/crm.module");
const platform_branding_controller_1 = require("./platform-branding.controller");
const platform_controller_1 = require("./platform.controller");
const platform_service_1 = require("./platform.service");
let PlatformModule = class PlatformModule {
};
exports.PlatformModule = PlatformModule;
exports.PlatformModule = PlatformModule = tslib_1.__decorate([
    (0, common_1.Module)({
        imports: [email_module_1.EmailModule, auth_module_1.AuthModule, crm_module_1.CrmModule],
        controllers: [platform_controller_1.PlatformController, platform_branding_controller_1.PlatformBrandingController],
        providers: [platform_service_1.PlatformService],
    })
], PlatformModule);
