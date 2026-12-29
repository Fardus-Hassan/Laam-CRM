import type { Request } from 'express';
import { type AuthUserPayload } from '../common/decorators';
import { AuthService } from './auth.service';
declare class LoginDto {
    email: string;
    password: string;
    deviceId: string;
}
declare class ForgotPasswordDto {
    email: string;
}
declare class ResendOtpDto {
    challengeId: string;
}
declare class ForgotPasswordVerifyCodeDto {
    email: string;
    code: string;
}
declare class ForgotPasswordResetDto {
    resetToken: string;
    newPassword: string;
}
declare class ResetPasswordDto {
    email: string;
    code: string;
    newPassword: string;
}
declare class LoginVerifyDeviceDto {
    email: string;
    deviceId: string;
    code: string;
}
declare class ChangePasswordDto {
    currentPassword: string;
    newPassword: string;
}
declare class ConfirmChangePasswordDto {
    code: string;
    newPassword: string;
}
declare class VerifyDeviceDto {
    email: string;
    code: string;
    deviceId: string;
}
export declare class AuthController {
    private readonly auth;
    constructor(auth: AuthService);
    login(body: LoginDto, req: Request): Promise<import("./auth.service").LoginResult>;
    loginVerifyDevice(body: LoginVerifyDeviceDto, req: Request): Promise<import("./auth.service").LoginSuccess>;
    logout(): {
        message: string;
    };
    session(user: AuthUserPayload): Promise<{
        user: {
            id: string;
            name: string;
            email: string;
            role: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
            organizationId: string;
            avatarUrl?: string | undefined;
            customRoleId?: string | undefined;
            customRoleName?: string | undefined;
            dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
            permissionGrants?: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[] | undefined;
            permissionDenies?: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[] | undefined;
            permissions?: string[] | undefined;
            orderAccess?: {
                restricted: boolean;
                allowedSlugs: string[];
                assignedOnly?: boolean | undefined;
            } | undefined;
            customerAccess?: {
                assignedOnly: boolean;
            } | undefined;
        };
        organization: {
            id: string;
            name: string;
            plan: string;
            slug: string;
            branding?: {
                colors?: {
                    primary?: string | undefined;
                    primaryDark?: string | undefined;
                    accent?: string | undefined;
                    sidebarBgLight?: string | undefined;
                    sidebarBgDark?: string | undefined;
                    sidebarActiveBg?: string | undefined;
                    sidebarActiveFg?: string | undefined;
                    sidebarFg?: string | undefined;
                    surfaceLight?: string | undefined;
                    surfaceDark?: string | undefined;
                } | undefined;
                logos?: {
                    light?: string | undefined;
                    dark?: string | undefined;
                    favicon?: string | undefined;
                } | undefined;
                sidebarNavOrder?: {
                    groupIds: string[];
                    itemIdsByGroup: Record<string, string[]>;
                    childIdsByItem?: Record<string, string[]> | undefined;
                } | null | undefined;
                sidebarNavLayout?: {
                    version: 1;
                    sections: {
                        id: string;
                        label: string;
                    }[];
                    folders: {
                        id: string;
                        sectionId: string;
                        label: string;
                        iconFromId?: string | undefined;
                    }[];
                    childrenByFolderId: Record<string, string[]>;
                    hiddenIds: string[];
                    seededIds?: string[] | undefined;
                } | null | undefined;
            } | undefined;
        };
    } | null>;
    forgotPassword(body: ForgotPasswordDto, req: Request): Promise<{
        message: string;
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        devOtp?: string | undefined;
        found: true;
    }>;
    resendForgotPassword(body: ResendOtpDto): Promise<{
        message: string;
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        devOtp?: string | undefined;
    }>;
    verifyForgotPasswordCode(body: ForgotPasswordVerifyCodeDto): Promise<{
        resetToken: string;
        message: string;
    }>;
    resetPasswordWithToken(body: ForgotPasswordResetDto): Promise<{
        message: string;
    }>;
    resendOtp(body: ResendOtpDto): Promise<{
        message: string;
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        devOtp?: string | undefined;
    }>;
    /** @deprecated Use verify-code + reset flow */
    resetPassword(body: ResetPasswordDto): Promise<{
        message: string;
    }>;
    changePassword(user: AuthUserPayload, body: ChangePasswordDto): Promise<{
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        message: string;
        devOtp?: string | undefined;
        requiresOtp: true;
    }>;
    confirmChangePassword(user: AuthUserPayload, body: ConfirmChangePasswordDto): Promise<{
        message: string;
    }>;
    verifyDevice(user: AuthUserPayload, body: VerifyDeviceDto): Promise<{
        message: string;
    }>;
    requestDeviceOtp(user: AuthUserPayload): Promise<{
        challengeId: string;
        expiresAt: string;
        resendAfter: string;
        delivery: "email" | "admin_inbox";
        message: string;
        devOtp?: string | undefined;
    }>;
    otpCopy(token: string): {
        code: string;
        email: string | null;
    };
    otpInbox(user: AuthUserPayload): never[] | Promise<{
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
}
export {};
//# sourceMappingURL=auth.controller.d.ts.map