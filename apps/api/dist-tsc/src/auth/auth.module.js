"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const jwt_1 = require("@nestjs/jwt");
const passport_1 = require("@nestjs/passport");
const email_module_1 = require("../email/email.module");
const guards_1 = require("../common/guards");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const notifications_service_1 = require("../crm/notifications.service");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const jwt_strategy_1 = require("./jwt.strategy");
const otp_service_1 = require("./otp.service");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = tslib_1.__decorate([
    (0, common_1.Module)({
        imports: [
            email_module_1.EmailModule,
            passport_1.PassportModule.register({ defaultStrategy: 'jwt' }),
            jwt_1.JwtModule.register({
                secret: process.env['JWT_SECRET'] ?? 'laam-dev-jwt-secret-change-me',
                signOptions: { expiresIn: '7d' },
            }),
        ],
        controllers: [auth_controller_1.AuthController],
        providers: [
            auth_service_1.AuthService,
            otp_service_1.OtpService,
            jwt_strategy_1.JwtStrategy,
            permission_resolver_service_1.PermissionResolverService,
            notifications_service_1.NotificationsService,
            { provide: core_1.APP_GUARD, useClass: guards_1.JwtAuthGuard },
            { provide: core_1.APP_GUARD, useClass: guards_1.RolesGuard },
            { provide: core_1.APP_GUARD, useClass: guards_1.PermissionsGuard },
        ],
        exports: [auth_service_1.AuthService, otp_service_1.OtpService, permission_resolver_service_1.PermissionResolverService, notifications_service_1.NotificationsService],
    })
], AuthModule);
