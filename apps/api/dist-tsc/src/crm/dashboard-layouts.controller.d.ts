import { type AuthUserPayload } from '../common/decorators';
import { DashboardLayoutService } from './dashboard-layout.service';
export declare class DashboardLayoutsController {
    private readonly layouts;
    constructor(layouts: DashboardLayoutService);
    getLayout(user: AuthUserPayload, roleId?: string, role?: string, template?: string): Promise<{
        template: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support";
        widgets: {
            id: string;
            visible: boolean;
            w?: number | undefined;
        }[];
        source: "default" | "custom";
        catalog: {
            id: string;
            label: string;
            kind: "card" | "chart" | "list" | "kpi" | "table" | "feed";
            permissionKey: "hr" | "platform" | "marketing" | "team" | "orders" | "leads" | "courier" | "revenue" | "inventory" | "leave" | "kpis" | "hr_self" | "leave_self" | "payroll" | "payroll_self" | "setup" | null;
            templates: ("default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support")[];
            defaultVisible: boolean;
            defaultW: number;
            description?: string | undefined;
        }[];
        updatedAt?: string | undefined;
        roleId?: string | undefined;
        role?: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer" | undefined;
    }>;
    updateLayout(user: AuthUserPayload, body: unknown): Promise<{
        template: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support";
        widgets: {
            id: string;
            visible: boolean;
            w?: number | undefined;
        }[];
        source: "default" | "custom";
        catalog: {
            id: string;
            label: string;
            kind: "card" | "chart" | "list" | "kpi" | "table" | "feed";
            permissionKey: "hr" | "platform" | "marketing" | "team" | "orders" | "leads" | "courier" | "revenue" | "inventory" | "leave" | "kpis" | "hr_self" | "leave_self" | "payroll" | "payroll_self" | "setup" | null;
            templates: ("default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support")[];
            defaultVisible: boolean;
            defaultW: number;
            description?: string | undefined;
        }[];
        updatedAt?: string | undefined;
        roleId?: string | undefined;
        role?: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer" | undefined;
    }>;
    resetLayout(user: AuthUserPayload, roleId?: string, role?: string, template?: string): Promise<{
        template: "default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support";
        widgets: {
            id: string;
            visible: boolean;
            w?: number | undefined;
        }[];
        source: "default" | "custom";
        catalog: {
            id: string;
            label: string;
            kind: "card" | "chart" | "list" | "kpi" | "table" | "feed";
            permissionKey: "hr" | "platform" | "marketing" | "team" | "orders" | "leads" | "courier" | "revenue" | "inventory" | "leave" | "kpis" | "hr_self" | "leave_self" | "payroll" | "payroll_self" | "setup" | null;
            templates: ("default" | "team_leader" | "finance" | "platform" | "executive" | "sales_head" | "agent" | "marketing" | "support")[];
            defaultVisible: boolean;
            defaultW: number;
            description?: string | undefined;
        }[];
        updatedAt?: string | undefined;
        roleId?: string | undefined;
        role?: "super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer" | undefined;
    }>;
}
//# sourceMappingURL=dashboard-layouts.controller.d.ts.map