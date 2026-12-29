import type { UserRole } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { RbacService } from './rbac.service';
declare class CreateUserDto {
    name: string;
    email: string;
    systemRole?: UserRole;
    customRoleId?: string;
    permissionGrants?: string[];
    permissionDenies?: string[];
}
declare class UpdateUserDto {
    name?: string;
    systemRole?: UserRole;
    customRoleId?: string;
    permissionGrants?: string[];
    permissionDenies?: string[];
    teamId?: string | null;
    dialerAgentEmail?: string | null;
}
declare class UpdateUserStatusDto {
    status: 'active' | 'suspended';
}
declare class BulkUsersDto {
    userIds: string[];
    action: 'suspend' | 'activate' | 'delete' | 'set_role';
    customRoleId?: string;
}
declare class CreateTeamDto {
    name: string;
    leaderUserId: string;
    memberUserIds?: string[];
}
declare class UpdateTeamDto {
    name?: string;
    leaderUserId?: string;
    memberUserIds?: string[];
}
declare class CreateRoleDto {
    name: string;
    description?: string;
    permissions: string[];
    dashboardTemplate?: string;
    orderAccess?: {
        restricted?: boolean;
        allowedSlugs?: string[];
        assignedOnly?: boolean;
    };
    customerAccess?: {
        assignedOnly?: boolean;
    };
}
declare class UpdateRoleDto {
    name?: string;
    description?: string;
    permissions?: string[];
    dashboardTemplate?: string | null;
    orderAccess?: {
        restricted?: boolean;
        allowedSlugs?: string[];
        assignedOnly?: boolean;
    };
    customerAccess?: {
        assignedOnly?: boolean;
    };
}
declare class CreatePresetDto {
    name: string;
    description?: string;
    permissions: string[];
    dashboardTemplate?: string;
}
declare class UpdatePresetDto {
    name?: string;
    description?: string;
    permissions?: string[];
    dashboardTemplate?: string | null;
}
export declare class RbacController {
    private readonly rbac;
    constructor(rbac: RbacService);
    listUsers(user: AuthUserPayload, q?: string, status?: string, offset?: string, limit?: string): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).TenantUser[];
        hasMore: boolean;
        nextOffset?: number;
    }> | Promise<{
        id: string;
        organizationId: string;
        name: string;
        email: string;
        systemRole: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
        permissionGrants: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        permissionDenies: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        status: "suspended" | "invited" | "active";
        phone?: string | undefined;
        customRoleId?: string | undefined;
        lastSeenAt?: string | undefined;
        orderDistributionPercent?: number | undefined;
        teamId?: string | undefined;
        dialerAgentEmail?: string | null | undefined;
        invitedByUserId?: string | undefined;
        invitedBy?: {
            id: string;
            name: string;
            email?: string | undefined;
        } | null | undefined;
    }[]>;
    createUser(user: AuthUserPayload, body: CreateUserDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        email: string;
        systemRole: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
        permissionGrants: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        permissionDenies: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        status: "suspended" | "invited" | "active";
        phone?: string | undefined;
        customRoleId?: string | undefined;
        lastSeenAt?: string | undefined;
        orderDistributionPercent?: number | undefined;
        teamId?: string | undefined;
        dialerAgentEmail?: string | null | undefined;
        invitedByUserId?: string | undefined;
        invitedBy?: {
            id: string;
            name: string;
            email?: string | undefined;
        } | null | undefined;
    }>;
    resendInvite(user: AuthUserPayload, id: string): Promise<{
        id: string;
        organizationId: string;
        name: string;
        email: string;
        systemRole: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
        permissionGrants: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        permissionDenies: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        status: "suspended" | "invited" | "active";
        phone?: string | undefined;
        customRoleId?: string | undefined;
        lastSeenAt?: string | undefined;
        orderDistributionPercent?: number | undefined;
        teamId?: string | undefined;
        dialerAgentEmail?: string | null | undefined;
        invitedByUserId?: string | undefined;
        invitedBy?: {
            id: string;
            name: string;
            email?: string | undefined;
        } | null | undefined;
    }>;
    bulkUsers(user: AuthUserPayload, body: BulkUsersDto): Promise<{
        processed: number;
    }>;
    updateUser(user: AuthUserPayload, id: string, body: UpdateUserDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        email: string;
        systemRole: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
        permissionGrants: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        permissionDenies: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        status: "suspended" | "invited" | "active";
        phone?: string | undefined;
        customRoleId?: string | undefined;
        lastSeenAt?: string | undefined;
        orderDistributionPercent?: number | undefined;
        teamId?: string | undefined;
        dialerAgentEmail?: string | null | undefined;
        invitedByUserId?: string | undefined;
        invitedBy?: {
            id: string;
            name: string;
            email?: string | undefined;
        } | null | undefined;
    }>;
    updateUserStatus(user: AuthUserPayload, id: string, body: UpdateUserStatusDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        email: string;
        systemRole: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer";
        permissionGrants: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        permissionDenies: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        status: "suspended" | "invited" | "active";
        phone?: string | undefined;
        customRoleId?: string | undefined;
        lastSeenAt?: string | undefined;
        orderDistributionPercent?: number | undefined;
        teamId?: string | undefined;
        dialerAgentEmail?: string | null | undefined;
        invitedByUserId?: string | undefined;
        invitedBy?: {
            id: string;
            name: string;
            email?: string | undefined;
        } | null | undefined;
    }>;
    deleteUser(user: AuthUserPayload, id: string): Promise<{
        deleted: boolean;
    }>;
    listRoles(user: AuthUserPayload): Promise<{
        id: string;
        organizationId: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        orderAccess: {
            restricted: boolean;
            allowedSlugs: string[];
            assignedOnly?: boolean | undefined;
        };
        customerAccess: {
            assignedOnly: boolean;
        };
        isSystem: boolean;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }[]>;
    createRole(user: AuthUserPayload, body: CreateRoleDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        orderAccess: {
            restricted: boolean;
            allowedSlugs: string[];
            assignedOnly?: boolean | undefined;
        };
        customerAccess: {
            assignedOnly: boolean;
        };
        isSystem: boolean;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    updateRole(user: AuthUserPayload, id: string, body: UpdateRoleDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        orderAccess: {
            restricted: boolean;
            allowedSlugs: string[];
            assignedOnly?: boolean | undefined;
        };
        customerAccess: {
            assignedOnly: boolean;
        };
        isSystem: boolean;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    deleteRole(user: AuthUserPayload, id: string): Promise<{
        deleted: boolean;
    }>;
    listPresets(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        organizationId?: string | undefined;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        isSystem?: boolean | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }[]>;
    createPreset(user: AuthUserPayload, body: CreatePresetDto): Promise<{
        id: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        organizationId?: string | undefined;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        isSystem?: boolean | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    updatePreset(user: AuthUserPayload, id: string, body: UpdatePresetDto): Promise<{
        id: string;
        name: string;
        permissions: ("security.otp_inbox" | "dashboard.view" | "dashboard.widget.revenue" | "dashboard.widget.orders" | "dashboard.widget.leads" | "dashboard.widget.team" | "dashboard.widget.marketing" | "dashboard.widget.platform" | "contacts.view" | "contacts.create" | "contacts.edit" | "contacts.delete" | "companies.view" | "companies.create" | "companies.edit" | "companies.delete" | "leads.view" | "leads.create" | "leads.edit" | "leads.assign" | "leads.convert" | "leads.export" | "deals.view" | "deals.create" | "deals.edit" | "deals.delete" | "pipeline.view" | "orders.view" | "orders.create" | "orders.confirm" | "orders.cancel" | "orders.assign" | "orders.export" | "campaigns.view" | "campaigns.create" | "campaigns.edit" | "campaigns.manage_budget" | "incentive.view" | "incentive.manage" | "attendance.self" | "attendance.view" | "attendance.manage" | "leave.self" | "leave.view" | "leave.manage" | "payroll.self" | "payroll.view" | "payroll.manage" | "tasks.view" | "tasks.create" | "tasks.edit" | "tasks.assign" | "activities.view" | "activities.create" | "activities.edit" | "inventory.view" | "inventory.create" | "inventory.edit" | "inventory.adjust" | "inventory.delete" | "inventory.purchase" | "inventory.approve" | "inventory.export" | "inventory.warehouses" | "inventory.mixer" | "accounting.view" | "accounting.create" | "accounting.edit" | "accounting.export" | "accounting.manage" | "reports.view" | "reports.export" | "users.view" | "users.invite" | "users.manage" | "roles.view" | "roles.manage" | "settings.view" | "settings.manage" | "brand.view" | "brand.manage" | "billing.view" | "billing.manage" | "security.view" | "security.manage" | "courier.view" | "courier.manage" | "support.view" | "support.create" | "support.manage" | "coupons.view" | "coupons.manage" | "recycle.view" | "recycle.manage" | "knowledge.view" | "knowledge.manage" | "notifications.view" | "notifications.failed_login" | "notifications.system" | "notifications.low_stock" | "notifications.overdue_followup" | "notifications.courier_update" | "notifications.ticket" | "notifications.payment_due" | "notifications.attendance" | "alerts.manage" | "platform.view" | "platform.manage" | "permissions.manage")[];
        organizationId?: string | undefined;
        description?: string | undefined;
        dashboardTemplate?: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support" | undefined;
        isSystem?: boolean | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    deletePreset(user: AuthUserPayload, id: string): Promise<{
        deleted: boolean;
    }>;
    listTeams(user: AuthUserPayload): Promise<{
        id: string;
        organizationId: string;
        name: string;
        leaderUserId: string;
        memberUserIds: string[];
        createdAt: string;
    }[]>;
    createTeam(user: AuthUserPayload, body: CreateTeamDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        leaderUserId: string;
        memberUserIds: string[];
        createdAt: string;
    }>;
    updateTeam(user: AuthUserPayload, id: string, body: UpdateTeamDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        leaderUserId: string;
        memberUserIds: string[];
        createdAt: string;
    }>;
    deleteTeam(user: AuthUserPayload, id: string): Promise<{
        deleted: boolean;
    }>;
}
export {};
//# sourceMappingURL=rbac.controller.d.ts.map