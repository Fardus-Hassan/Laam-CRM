import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  DashboardLayout,
  DashboardLayoutResponse,
  DashboardTemplate,
  UpdateDashboardLayoutPayload,
  UserRole,
} from '@laam/types';
import {
  ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
  ROLE_DASHBOARD_TEMPLATE,
  catalogForTemplate,
  dashboardTemplateSchema,
  defaultLayoutForTemplate,
  mergeDashboardLayout,
  updateDashboardLayoutPayloadSchema,
  userRoleSchema,
} from '@laam/types';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

type SavedLayout = {
  widgets: DashboardLayout['widgets'];
  updatedAt?: string;
  /** 2 = saved after the default-visible change. Missing means an older default. */
  layoutVersion?: number;
};

type OrgSettingsJson = Record<string, unknown> & {
  dashboardLayouts?: Partial<Record<DashboardTemplate, SavedLayout>>;
  /** @deprecated system UserRole keys */
  dashboardLayoutsByRole?: Partial<Record<string, SavedLayout>>;
  /** Preferred: org_admin | CustomRole.id */
  dashboardLayoutsByRoleId?: Record<string, SavedLayout>;
};

type ResolvedScope = {
  layoutKey?: string;
  template: DashboardTemplate;
  roleId?: string;
  /** Legacy echo when layoutKey is a known UserRole */
  role?: UserRole;
};

function asSettings(value: unknown): OrgSettingsJson {
  if (!value || typeof value !== 'object') return {};
  return value as OrgSettingsJson;
}

function normalizeDashboardTemplate(value: unknown): DashboardTemplate | undefined {
  const parsed = dashboardTemplateSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

@Injectable()
export class DashboardLayoutService {
  constructor(private readonly prisma: PrismaService) {}

  requireOrg(organizationId: string | null | undefined): asserts organizationId is string {
    if (!organizationId) {
      throw new BadRequestException('Organization required');
    }
  }

  async getLayout(
    organizationId: string,
    query: { roleId?: string; role?: string; template?: string },
  ): Promise<DashboardLayoutResponse> {
    const scope = await this.resolveScope(organizationId, query);
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const settings = asSettings(org.settings);
    const saved = this.readSaved(settings, scope);

    const layout = mergeDashboardLayout(scope.template, saved?.widgets, {
      updatedAt: saved?.updatedAt,
      migrateLegacy: (saved?.layoutVersion ?? 0) < 2,
    });

    if (!saved?.widgets?.length) {
      layout.source = 'default';
      delete layout.updatedAt;
    }

    return {
      ...layout,
      catalog: catalogForTemplate(scope.template),
      roleId: scope.roleId,
      role: scope.role,
    };
  }

  async updateLayout(
    organizationId: string,
    body: unknown,
  ): Promise<DashboardLayoutResponse> {
    const payload = updateDashboardLayoutPayloadSchema.parse(
      body,
    ) as UpdateDashboardLayoutPayload;
    const scope = await this.resolveScope(organizationId, payload);

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const allowed = new Set(catalogForTemplate(scope.template).map((item) => item.id));
    if (!payload.widgets.some((item) => allowed.has(item.id))) {
      throw new BadRequestException(
        'Layout must include at least one widget from this dashboard catalog',
      );
    }

    const updatedAt = new Date().toISOString();
    const merged = mergeDashboardLayout(scope.template, payload.widgets, {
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

    const nextSettings: OrgSettingsJson = {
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
      data: { settings: nextSettings as Prisma.InputJsonValue },
    });

    return {
      ...merged,
      catalog: catalogForTemplate(scope.template),
      roleId: scope.roleId,
      role: scope.role,
    };
  }

  async resetLayout(
    organizationId: string,
    query: { roleId?: string; role?: string; template?: string },
  ): Promise<DashboardLayoutResponse> {
    const scope = await this.resolveScope(organizationId, query);

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const current = asSettings(org.settings);
    const nextByRoleId = { ...(current.dashboardLayoutsByRoleId ?? {}) };
    const nextByRole = { ...(current.dashboardLayoutsByRole ?? {}) };
    const nextByTemplate = { ...(current.dashboardLayouts ?? {}) };

    if (scope.layoutKey) {
      delete nextByRoleId[scope.layoutKey];
      delete nextByRole[scope.layoutKey];
    }
    delete nextByTemplate[scope.template];

    const nextSettings: OrgSettingsJson = {
      ...current,
      dashboardLayoutsByRoleId:
        Object.keys(nextByRoleId).length > 0 ? nextByRoleId : undefined,
      dashboardLayoutsByRole:
        Object.keys(nextByRole).length > 0 ? nextByRole : undefined,
      dashboardLayouts:
        Object.keys(nextByTemplate).length > 0 ? nextByTemplate : undefined,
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
      data: { settings: nextSettings as Prisma.InputJsonValue },
    });

    const layout = defaultLayoutForTemplate(scope.template);
    return {
      ...layout,
      catalog: catalogForTemplate(scope.template),
      roleId: scope.roleId,
      role: scope.role,
    };
  }

  private readSaved(
    settings: OrgSettingsJson,
    scope: ResolvedScope,
  ): SavedLayout | undefined {
    if (scope.layoutKey) {
      const byId = settings.dashboardLayoutsByRoleId?.[scope.layoutKey];
      if (byId?.widgets?.length) return byId;
      const legacy = settings.dashboardLayoutsByRole?.[scope.layoutKey];
      if (legacy?.widgets?.length) return legacy;
    }
    return settings.dashboardLayouts?.[scope.template];
  }

  private async resolveScope(
    organizationId: string,
    input: {
      roleId?: string | null;
      role?: string | null;
      template?: string | null;
    },
  ): Promise<ResolvedScope> {
    const roleId = input.roleId?.trim() || undefined;
    const legacyRole = input.role?.trim() || undefined;

    if (roleId === ORG_ADMIN_DASHBOARD_LAYOUT_KEY || legacyRole === 'org_admin') {
      return {
        layoutKey: ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
        roleId: ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
        role: 'org_admin',
        template: ROLE_DASHBOARD_TEMPLATE.org_admin,
      };
    }

    if (roleId) {
      const custom = await this.prisma.customRole.findFirst({
        where: { id: roleId, organizationId },
        select: { id: true, dashboardTemplate: true },
      });
      if (!custom) {
        throw new NotFoundException('Role not found');
      }
      return {
        layoutKey: custom.id,
        roleId: custom.id,
        template:
          normalizeDashboardTemplate(custom.dashboardTemplate) ?? 'default',
      };
    }

    if (legacyRole) {
      const roleParsed = userRoleSchema.safeParse(legacyRole);
      if (!roleParsed.success) {
        throw new BadRequestException(`Invalid role: ${legacyRole}`);
      }
      return {
        layoutKey: roleParsed.data,
        roleId: roleParsed.data,
        role: roleParsed.data,
        template: ROLE_DASHBOARD_TEMPLATE[roleParsed.data],
      };
    }

    const templateParsed = dashboardTemplateSchema.safeParse(
      input.template ?? 'default',
    );
    if (!templateParsed.success) {
      throw new BadRequestException(`Invalid dashboard template: ${input.template}`);
    }
    return { template: templateParsed.data };
  }
}
