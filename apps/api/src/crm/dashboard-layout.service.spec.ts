import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';

import { DashboardLayoutService } from './dashboard-layout.service';

jest.mock('@laam/types', () => ({
  ORG_ADMIN_DASHBOARD_LAYOUT_KEY: 'org_admin',
  userRoleSchema: {
    safeParse: (value: string) => {
      const allowed = new Set(['org_admin', 'ceo', 'sales_rep', 'sales_manager']);
      if (!allowed.has(value)) return { success: false };
      return { success: true, data: value };
    },
  },
  dashboardTemplateSchema: {
    safeParse: (value: string) => {
      const allowed = new Set(['agent', 'sales_head', 'executive', 'default']);
      if (!allowed.has(value)) return { success: false };
      return { success: true, data: value };
    },
  },
  ROLE_DASHBOARD_TEMPLATE: {
    org_admin: 'executive',
    ceo: 'executive',
    sales_rep: 'agent',
    sales_manager: 'sales_head',
  },
  updateDashboardLayoutPayloadSchema: {
    parse: (body: unknown) => body,
  },
  catalogForTemplate: (template: string) => {
    if (template === 'agent') {
      return [
        { id: 'kpis', label: 'KPI', defaultW: 12, defaultVisible: true },
        { id: 'my-orders', label: 'Orders', defaultW: 6, defaultVisible: true },
        { id: 'notifications', label: 'Notifications', defaultW: 3, defaultVisible: true },
      ];
    }
    return [{ id: 'kpis', label: 'KPI', defaultW: 12, defaultVisible: true }];
  },
  defaultLayoutForTemplate: (template: string) => ({
    template,
    source: 'default',
    widgets: [
      { id: 'kpis', visible: true, w: 12 },
      { id: 'my-orders', visible: true, w: 6 },
      { id: 'notifications', visible: true, w: 3 },
    ],
  }),
  mergeDashboardLayout: (
    template: string,
    saved: Array<{ id: string; visible: boolean; w?: number }> | null | undefined,
    options?: { updatedAt?: string },
  ) => {
    if (!saved?.length) {
      return {
        template,
        source: 'default',
        widgets: [
          { id: 'kpis', visible: true, w: 12 },
          { id: 'my-orders', visible: true, w: 6 },
          { id: 'notifications', visible: true, w: 3 },
        ],
        updatedAt: options?.updatedAt,
      };
    }
    return {
      template,
      source: 'custom',
      widgets: saved.map((item) => ({
        id: item.id,
        visible: item.visible,
        w: item.w ?? 12,
      })),
      updatedAt: options?.updatedAt,
    };
  },
}));

describe('DashboardLayoutService', () => {
  const organizationId = 'org_1';
  const customRoleId = 'role-agent-1';

  function mockPrisma(settings: unknown, customRole?: { id: string; dashboardTemplate: string | null }) {
    return {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ settings }),
        update: jest.fn().mockResolvedValue({}),
      },
      customRole: {
        findFirst: jest.fn().mockResolvedValue(customRole ?? null),
      },
    };
  }

  it('getLayout for org_admin returns default when unset', async () => {
    const prisma = mockPrisma({});
    const service = new DashboardLayoutService(prisma as never);
    const result = await service.getLayout(organizationId, {
      roleId: 'org_admin',
    });
    expect(result.source).toBe('default');
    expect(result.roleId).toBe('org_admin');
    expect(result.template).toBe('executive');
  });

  it('updateLayout persists by custom role id', async () => {
    const prisma = mockPrisma(
      {},
      { id: customRoleId, dashboardTemplate: 'agent' },
    );
    const service = new DashboardLayoutService(prisma as never);
    const result = await service.updateLayout(organizationId, {
      roleId: customRoleId,
      widgets: [
        { id: 'kpis', visible: false },
        { id: 'notifications', visible: true },
      ],
    });
    expect(result.source).toBe('custom');
    expect(result.roleId).toBe(customRoleId);
    expect(result.template).toBe('agent');
    const data = prisma.organization.update.mock.calls[0][0].data;
    expect(data.settings.dashboardLayoutsByRoleId[customRoleId]).toBeTruthy();
  });

  it('rejects unknown custom role id', async () => {
    const prisma = mockPrisma({});
    const service = new DashboardLayoutService(prisma as never);
    await expect(
      service.getLayout(organizationId, { roleId: 'missing-role' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects invalid legacy role', async () => {
    const prisma = mockPrisma({});
    const service = new DashboardLayoutService(prisma as never);
    await expect(
      service.getLayout(organizationId, { role: 'nope' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
