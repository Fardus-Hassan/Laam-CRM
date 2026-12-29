import { JwtService } from '@nestjs/jwt';
import type { AuthSession, OtpChallengeResponse } from '@laam/types';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { NotificationsService } from '../crm/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { OtpService } from './otp.service';
export type LoginSuccess = AuthSession & {
    accessToken: string;
};
export type LoginDeviceOtpRequired = {
    requiresDeviceOtp: true;
    challengeId: string;
    email: string;
} & OtpChallengeResponse;
export type LoginResult = LoginSuccess | LoginDeviceOtpRequired;
export declare class AuthService {
    private readonly prisma;
    private readonly jwt;
    private readonly otp;
    private readonly permissionResolver;
    private readonly notifications;
    private readonly logger;
    constructor(prisma: PrismaService, jwt: JwtService, otp: OtpService, permissionResolver: PermissionResolverService, notifications: NotificationsService);
    private emitSafe;
    login(email: string, password: string, tenantSlug: string | null, deviceId: string, meta?: {
        ip?: string;
        userAgent?: string;
    }): Promise<LoginResult>;
    loginVerifyDevice(email: string, deviceId: string, code: string, tenantSlug: string | null, meta?: {
        ip?: string;
        userAgent?: string;
    }): Promise<LoginSuccess>;
    getSession(userId: string): Promise<AuthSession | null>;
    forgotPassword(email: string, tenantSlug: string | null): Promise<{
        message: string;
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        devOtp?: string | undefined;
        found: true;
    }>;
    verifyForgotPasswordCode(email: string, code: string): Promise<{
        resetToken: string;
        message: string;
    }>;
    resetPasswordWithToken(resetToken: string, newPassword: string): Promise<{
        message: string;
    }>;
    resendOtp(challengeId: string): Promise<{
        message: string;
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        devOtp?: string | undefined;
    }>;
    resetPassword(email: string, code: string, newPassword: string): Promise<{
        message: string;
    }>;
    changePassword(userId: string, currentPassword: string, newPassword: string): Promise<{
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        message: string;
        devOtp?: string | undefined;
        requiresOtp: true;
    }>;
    confirmChangePassword(userId: string, code: string, newPassword: string): Promise<{
        message: string;
    }>;
    verifyDevice(userId: string, deviceId: string, code: string, email: string): Promise<{
        message: string;
    }>;
    requestDeviceOtp(userId: string): Promise<{
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        message: string;
        devOtp?: string | undefined;
    }>;
    listOtpInbox(organizationId: string): Promise<{
        id: string;
        email: string;
        userName: string | null;
        purpose: "forgot_password" | "change_password" | "new_device" | "tenant_invite";
        delivery: "email" | "admin_inbox";
        relayCode: string | null;
        expiresAt: string;
        resendAfter: string;
        attempts: number;
        createdAt: string;
    }[]>;
    resolveOtpCopyToken(token: string): {
        code: string;
        email: string | null;
    };
    signToken(user: {
        id: string;
        email: string;
        systemRole: string;
        organizationId: string | null;
    }): string;
    private recordLoginAudit;
    private issueLoginSession;
    private toOtpChallengeResponse;
    private deliveryMessage;
    /**
     * If linked employee last working day has passed, deactivate + suspend and
     * return true so callers reject the session / login.
     */
    private enforcePastLastWorkingDay;
    private findUserWithOrg;
    private findUserWithOrgById;
    private assertLoginContext;
    private skipsNewDeviceOtp;
    private otpDeliveryForUser;
    private toSession;
}
//# sourceMappingURL=auth.service.d.ts.map