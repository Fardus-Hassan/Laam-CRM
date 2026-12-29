"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MOCK_DEFAULT_DASHBOARD = void 0;
exports.getMockDashboardForRole = getMockDashboardForRole;
const agent_mock_1 = require("./agent.mock");
const ceo_mock_1 = require("./ceo.mock");
const team_leader_mock_1 = require("./team-leader.mock");
const super_admin_mock_1 = require("./super-admin.mock");
const marketing_head_mock_1 = require("./marketing-head.mock");
const sales_head_mock_1 = require("./sales-head.mock");
exports.MOCK_DEFAULT_DASHBOARD = {
    kind: 'default',
    data: {
        role: 'viewer',
        title: 'Dashboard',
        subtitle: 'Overview of your CRM workspace',
        kpis: [
            { id: 'pipeline', label: 'Pipeline value', value: '৳ 12.4L' },
            { id: 'deals', label: 'Open deals', value: 28 },
            { id: 'leads', label: 'New leads', value: 14 },
        ],
    },
};
function getMockDashboardForRole(role) {
    if (role === 'sales_manager' || role === 'org_admin') {
        return {
            kind: 'sales_head',
            data: { ...sales_head_mock_1.MOCK_SALES_HEAD_DASHBOARD, role: role },
        };
    }
    if (role === 'super_admin') {
        return {
            kind: 'super_admin',
            data: { ...super_admin_mock_1.MOCK_SUPER_ADMIN_DASHBOARD, role: 'super_admin' },
        };
    }
    if (role === 'sales_rep') {
        return {
            kind: 'agent',
            data: { ...agent_mock_1.MOCK_AGENT_DASHBOARD, role: 'sales_rep' },
        };
    }
    if (role === 'marketing_head') {
        return {
            kind: 'marketing_head',
            data: { ...marketing_head_mock_1.MOCK_MARKETING_HEAD_DASHBOARD, role: 'marketing_head' },
        };
    }
    if (role === 'ceo') {
        return {
            kind: 'ceo',
            data: { ...ceo_mock_1.MOCK_CEO_DASHBOARD, role: 'ceo' },
        };
    }
    if (role === 'team_leader') {
        return {
            kind: 'team_leader',
            data: { ...team_leader_mock_1.MOCK_TEAM_LEADER_DASHBOARD, role: 'team_leader' },
        };
    }
    return {
        kind: 'default',
        data: {
            ...exports.MOCK_DEFAULT_DASHBOARD.data,
            role: role,
        },
    };
}
