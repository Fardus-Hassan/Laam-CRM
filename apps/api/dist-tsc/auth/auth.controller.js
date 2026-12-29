"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const tenant_util_1 = require("../common/tenant.util");
const auth_service_1 = require("./auth.service");
function clientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    if (Array.isArray(forwarded) && forwarded[0]) {
        return forwarded[0].split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
}
class LoginDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], LoginDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], LoginDto.prototype, "password", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], LoginDto.prototype, "deviceId", void 0);
class ForgotPasswordDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], ForgotPasswordDto.prototype, "email", void 0);
class ResendOtpDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsUUID)(),
    tslib_1.__metadata("design:type", String)
], ResendOtpDto.prototype, "challengeId", void 0);
class ForgotPasswordVerifyCodeDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], ForgotPasswordVerifyCodeDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ForgotPasswordVerifyCodeDto.prototype, "code", void 0);
class ForgotPasswordResetDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ForgotPasswordResetDto.prototype, "resetToken", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    tslib_1.__metadata("design:type", String)
], ForgotPasswordResetDto.prototype, "newPassword", void 0);
class ResetPasswordDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], ResetPasswordDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ResetPasswordDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    tslib_1.__metadata("design:type", String)
], ResetPasswordDto.prototype, "newPassword", void 0);
class LoginVerifyDeviceDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], LoginVerifyDeviceDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], LoginVerifyDeviceDto.prototype, "deviceId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], LoginVerifyDeviceDto.prototype, "code", void 0);
class ChangePasswordDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ChangePasswordDto.prototype, "currentPassword", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    tslib_1.__metadata("design:type", String)
], ChangePasswordDto.prototype, "newPassword", void 0);
class ConfirmChangePasswordDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ConfirmChangePasswordDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    tslib_1.__metadata("design:type", String)
], ConfirmChangePasswordDto.prototype, "newPassword", void 0);
class VerifyDeviceDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], VerifyDeviceDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], VerifyDeviceDto.prototype, "code", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], VerifyDeviceDto.prototype, "deviceId", void 0);
let AuthController = class AuthController {
    constructor(auth) {
        this.auth = auth;
    }
    login(body, req) {
        const tenantSlug = (0, tenant_util_1.resolveTenantSlugFromRequest)(req);
        return this.auth.login(body.email, body.password, tenantSlug, body.deviceId, {
            ip: clientIp(req),
            userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        });
    }
    loginVerifyDevice(body, req) {
        const tenantSlug = (0, tenant_util_1.resolveTenantSlugFromRequest)(req);
        return this.auth.loginVerifyDevice(body.email, body.deviceId, body.code, tenantSlug, {
            ip: clientIp(req),
            userAgent: typeof req.headers['user-agent'] === 'string'
                ? req.headers['user-agent']
                : undefined,
        });
    }
    logout() {
        return { message: 'Logged out' };
    }
    session(user) {
        return this.auth.getSession(user.userId);
    }
    forgotPassword(body, req) {
        const tenantSlug = (0, tenant_util_1.resolveTenantSlugFromRequest)(req);
        return this.auth.forgotPassword(body.email, tenantSlug);
    }
    resendForgotPassword(body) {
        return this.auth.resendOtp(body.challengeId);
    }
    verifyForgotPasswordCode(body) {
        return this.auth.verifyForgotPasswordCode(body.email, body.code);
    }
    resetPasswordWithToken(body) {
        return this.auth.resetPasswordWithToken(body.resetToken, body.newPassword);
    }
    resendOtp(body) {
        return this.auth.resendOtp(body.challengeId);
    }
    /** @deprecated Use verify-code + reset flow */
    resetPassword(body) {
        return this.auth.resetPassword(body.email, body.code, body.newPassword);
    }
    changePassword(user, body) {
        return this.auth.changePassword(user.userId, body.currentPassword, body.newPassword);
    }
    confirmChangePassword(user, body) {
        return this.auth.confirmChangePassword(user.userId, body.code, body.newPassword);
    }
    verifyDevice(user, body) {
        return this.auth.verifyDevice(user.userId, body.deviceId, body.code, body.email);
    }
    requestDeviceOtp(user) {
        return this.auth.requestDeviceOtp(user.userId);
    }
    otpCopy(token) {
        return this.auth.resolveOtpCopyToken(token);
    }
    otpInbox(user) {
        if (!user.organizationId) {
            return [];
        }
        return this.auth.listOtpInbox(user.organizationId);
    }
};
exports.AuthController = AuthController;
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('login'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [LoginDto, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('login/verify-device'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [LoginVerifyDeviceDto, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "loginVerifyDevice", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('logout'),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", []),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "logout", null);
tslib_1.__decorate([
    (0, common_1.Get)('session'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "session", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('forgot-password'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ForgotPasswordDto, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "forgotPassword", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('forgot-password/resend'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ResendOtpDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "resendForgotPassword", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('forgot-password/verify-code'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ForgotPasswordVerifyCodeDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "verifyForgotPasswordCode", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('forgot-password/reset'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ForgotPasswordResetDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "resetPasswordWithToken", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('otp/resend'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ResendOtpDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "resendOtp", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('forgot-password/verify'),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [ResetPasswordDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "resetPassword", null);
tslib_1.__decorate([
    (0, common_1.Post)('change-password'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ChangePasswordDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "changePassword", null);
tslib_1.__decorate([
    (0, common_1.Post)('change-password/confirm'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ConfirmChangePasswordDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "confirmChangePassword", null);
tslib_1.__decorate([
    (0, common_1.Post)('verify-device'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, VerifyDeviceDto]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "verifyDevice", null);
tslib_1.__decorate([
    (0, common_1.Post)('verify-device/request'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "requestDeviceOtp", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('otp-copy'),
    tslib_1.__param(0, (0, common_1.Query)('token')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "otpCopy", null);
tslib_1.__decorate([
    (0, common_1.Get)('otp-inbox'),
    (0, decorators_1.RequirePermissions)('security.otp_inbox'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AuthController.prototype, "otpInbox", null);
exports.AuthController = AuthController = tslib_1.__decorate([
    (0, common_1.Controller)('auth'),
    tslib_1.__metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
