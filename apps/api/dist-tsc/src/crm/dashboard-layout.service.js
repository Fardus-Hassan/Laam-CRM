"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardLayoutService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
function asSettings(value) {
    if (!value || typeof value !== 'object')
        return {};
    return value;
}
function normalizeDashboardTemplate(value) {
    const parsed = types_1.dashboardTemplateSchema.safeParse(value);
    return parsed.success ? parsed.data : undefined;
}
let DashboardLayoutService = class DashboardLayoutService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
    }
    async getLayout(organizationId, query) {
        const scope = await this.resolveScope(organizationId, query);
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { settings: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const settings = asSettings(org.settings);
        const saved = this.readSaved(settings, scope);
        const layout = (0, types_1.mergeDashboardLayout)(scope.template, saved?.widgets, {
            updatedAt: saved?.updatedAt,
            migrateLegacy: (saved?.layoutVersion ?? 0) < 2,
        });
        if (!saved?.widgets?.length) {
            layout.source = 'default';
            delete layout.updatedAt;
        }
        return {
            ...layout,
            catalog: (0, types_1.catalogForTemplate)(scope.template),
            roleId: scope.roleId,
            role: scope.role,
        };
    }
    async updateLayout(organizationId, body) {
        const payload = types_1.updateDashboardLayoutPayloadSchema.parse(body);
        const scope = await this.resolveScope(organizationId, payload);
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { settings: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const allowed = new Set((0, types_1.catalogForTemplate)(scope.template).map((item) => item.id));
        if (!payload.widgets.some((item) => allowed.has(item.id))) {
            throw new common_1.BadRequestException('Layout must include at least one widget from this dashboard catalog');
        }
        const updatedAt = new Date().toISOString();
        const merged = (0, types_1.mergeDashboardLayout)(scope.template, payload.widgets, {
            updatedAt,
        });
        merged.source = 'custom';
        const current = asSettings(org.settings);
        const nextByRoleId = { ...(current.dashboardLayoutsByRoleId ?? {}) };
        if (scope.layoutKey) {
            nextByRoleId[scope.layoutKey] = {
                widgets: merged.widgets,
                updatedAt,
                layoutVersion: 2,
            };
        }
        const nextSettings = {
            ...current,
            dashboardLayoutsByRoleId: nextByRoleId,
            // Template bag kept for clients without roleId (fallback only).
            dashboardLayouts: {
                ...(current.dashboardLayouts ?? {}),
                [scope.template]: {
                    widgets: merged.widgets,
                    updatedAt,
                    layoutVersion: 2,
                },
            },
        };
        await this.prisma.organization.update({
            where: { id: organizationId },
            data: { settings: nextSettings },
        });
        return {
            ...merged,
            catalog: (0, types_1.catalogForTemplate)(scope.template),
            roleId: scope.roleId,
            role: scope.role,
        };
    }
    async resetLayout(organizationId, query) {
        const scope = await this.resolveScope(organizationId, query);
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { settings: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const current = asSettings(org.settings);
        const nextByRoleId = { ...(current.dashboardLayoutsByRoleId ?? {}) };
        const nextByRole = { ...(current.dashboardLayoutsByRole ?? {}) };
        const nextByTemplate = { ...(current.dashboardLayouts ?? {}) };
        if (scope.layoutKey) {
            delete nextByRoleId[scope.layoutKey];
            delete nextByRole[scope.layoutKey];
        }
        delete nextByTemplate[scope.template];
        const nextSettings = {
            ...current,
            dashboardLayoutsByRoleId: Object.keys(nextByRoleId).length > 0 ? nextByRoleId : undefined,
            dashboardLayoutsByRole: Object.keys(nextByRole).length > 0 ? nextByRole : undefined,
            dashboardLayouts: Object.keys(nextByTemplate).length > 0 ? nextByTemplate : undefined,
        };
        if (!nextSettings.dashboardLayoutsByRoleId) {
            delete nextSettings.dashboardLayoutsByRoleId;
        }
        if (!nextSettings.dashboardLayoutsByRole) {
            delete nextSettings.dashboardLayoutsByRole;
        }
        if (!nextSettings.dashboardLayouts) {
            delete nextSettings.dashboardLayouts;
        }
        await this.prisma.organization.update({
            where: { id: organizationId },
            data: { settings: nextSettings },
        });
        const layout = (0, types_1.defaultLayoutForTemplate)(scope.template);
        return {
            ...layout,
            catalog: (0, types_1.catalogForTemplate)(scope.template),
            roleId: scope.roleId,
            role: scope.role,
        };
    }
    readSaved(settings, scope) {
        if (scope.layoutKey) {
            const byId = settings.dashboardLayoutsByRoleId?.[scope.layoutKey];
            if (byId?.widgets?.length)
                return byId;
            const legacy = settings.dashboardLayoutsByRole?.[scope.layoutKey];
            if (legacy?.widgets?.length)
                return legacy;
        }
        return settings.dashboardLayouts?.[scope.template];
    }
    async resolveScope(organizationId, input) {
        const roleId = input.roleId?.trim() || undefined;
        const legacyRole = input.role?.trim() || undefined;
        if (roleId === types_1.ORG_ADMIN_DASHBOARD_LAYOUT_KEY || legacyRole === 'org_admin') {
            return {
                layoutKey: types_1.ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
                roleId: types_1.ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
                role: 'org_admin',
                template: types_1.ROLE_DASHBOARD_TEMPLATE.org_admin,
            };
        }
        if (roleId) {
            const custom = await this.prisma.customRole.findFirst({
                where: { id: roleId, organizationId },
                select: { id: true, dashboardTemplate: true },
            });
            if (!custom) {
                throw new common_1.NotFoundException('Role not found');
            }
            return {
                layoutKey: custom.id,
                roleId: custom.id,
                template: normalizeDashboardTemplate(custom.dashboardTemplate) ?? 'default',
            };
        }
        if (legacyRole) {
            const roleParsed = types_1.userRoleSchema.safeParse(legacyRole);
            if (!roleParsed.success) {
                throw new common_1.BadRequestException(`Invalid role: ${legacyRole}`);
            }
            return {
                layoutKey: roleParsed.data,
                roleId: roleParsed.data,
                role: roleParsed.data,
                template: types_1.ROLE_DASHBOARD_TEMPLATE[roleParsed.data],
            };
        }
        const templateParsed = types_1.dashboardTemplateSchema.safeParse(input.template ?? 'default');
        if (!templateParsed.success) {
            throw new common_1.BadRequestException(`Invalid dashboard template: ${input.template}`);
        }
        return { template: templateParsed.data };
    }
};
exports.DashboardLayoutService = DashboardLayoutService;
exports.DashboardLayoutService = DashboardLayoutService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DashboardLayoutService);
