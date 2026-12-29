import { type AuthUserPayload } from '../common/decorators';
import { BillingService } from '../crm/billing.service';
import { PlatformService } from './platform.service';
type CreateTenantBody = {
    name?: string;
    slug?: string;
    plan?: string;
    owner?: {
        name?: string;
        email?: string;
        phone?: string;
    };
    additionalAdmins?: {
        name?: string;
        email?: string;
    }[];
};
declare class AddTenantAdminDto {
    name: string;
    email: string;
}
export declare class PlatformController {
    private readonly platform;
    private readonly billing;
    constructor(platform: PlatformService, billing: BillingService);
    listBilling(user: AuthUserPayload): Promise<{
        tenantId: string;
        tenantName: string;
        plan: "Enterprise" | "Starter" | "Pro";
        status: "suspended" | "active" | "past_due";
        mrrBdt: number;
        outstandingBdt: number;
        lastPaymentDate?: string | undefined;
    }[]>;
    listTenants(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        slug: string;
        plan: "Enterprise" | "Starter" | "Pro";
        status: "suspended" | "active" | "onboarding";
        ownerUserId: string;
        createdAt: string;
        phone?: string | null | undefined;
        owner?: {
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
        } | null | undefined;
        ownerTempPassword?: string | null | undefined;
        admins?: {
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
        }[] | undefined;
    }[]>;
    getTenant(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        slug: string;
        plan: "Enterprise" | "Starter" | "Pro";
        status: "suspended" | "active" | "onboarding";
        ownerUserId: string;
        createdAt: string;
        phone?: string | null | undefined;
    } | null>;
    getTenantOwner(user: AuthUserPayload, id: string): Promise<{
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
    } | null>;
    createTenant(user: AuthUserPayload, body: CreateTenantBody): Promise<{
        tenant: {
            id: string;
            name: string;
            slug: string;
            plan: "Enterprise" | "Starter" | "Pro";
            status: "suspended" | "active" | "onboarding";
            ownerUserId: string;
            createdAt: string;
            phone?: string | null | undefined;
        };
        provision: {
            loginUrl: string;
            email: string;
            tempPassword: string;
            emailSent: boolean;
            emailWarning: string | undefined;
            additionalAdmins: {
                email: string;
                emailSent: boolean;
                emailWarning: string | undefined;
            }[];
        };
    }>;
    updateStatus(user: AuthUserPayload, id: string, body: {
        status: 'active' | 'suspended' | 'onboarding';
    }): Promise<{
        id: string;
        name: string;
        slug: string;
        plan: "Enterprise" | "Starter" | "Pro";
        status: "suspended" | "active" | "onboarding";
        ownerUserId: string;
        createdAt: string;
        phone?: string | null | undefined;
    }>;
    deleteTenant(user: AuthUserPayload, id: string): Promise<{
        deleted: true;
        id: string;
    }>;
    addAdmin(user: AuthUserPayload, id: string, body: AddTenantAdminDto): Promise<{
        userId: string;
        email: string;
        tempPassword: string;
        loginUrl: string;
        emailSent: boolean;
        emailWarning: string | undefined;
    }>;
    setAdminStatus(user: AuthUserPayload, id: string, userId: string, body: {
        status: 'active' | 'suspended';
    }): Promise<{
        userId: string;
        status: "suspended" | "active";
    }>;
}
export {};
//# sourceMappingURL=platform.controller.d.ts.map