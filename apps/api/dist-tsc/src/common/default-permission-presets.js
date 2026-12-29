"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dashboardTemplateForSystemRole = dashboardTemplateForSystemRole;
const ROLE_DASHBOARD_TEMPLATE = {
    org_admin: 'executive',
    ceo: 'executive',
    team_leader: 'team_leader',
    sales_manager: 'sales_head',
    sales_rep: 'agent',
    marketing_head: 'marketing',
    support_agent: 'support',
    finance: 'finance',
    viewer: 'default',
};
/** Internal auth mapping only — not shown as tenant-facing default roles. */
function dashboardTemplateForSystemRole(role) {
    if (role === 'super_admin') {
        return 'platform';
    }
    return ROLE_DASHBOARD_TEMPLATE[role];
}
