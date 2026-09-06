import { z } from 'zod';

import {
  DASHBOARD_WIDGET_PERMISSIONS,
  dashboardTemplateSchema,
  type DashboardTemplate,
} from './dashboard-template.js';
import { userRoleSchema } from './roles.js';

/** Coarse widget UI kind — used by catalog / editor, not by data APIs. */
export const dashboardWidgetKindSchema = z.enum([
  'kpi',
  'chart',
  'table',
  'card',
  'list',
  'feed',
]);
export type DashboardWidgetKind = z.infer<typeof dashboardWidgetKindSchema>;

/**
 * Permission gate key from DASHBOARD_WIDGET_PERMISSIONS.
 * `null` = only requires dashboard.view (section still ACL'd by page).
 */
export const dashboardWidgetPermissionKeySchema = z.enum([
  'kpis',
  'revenue',
  'orders',
  'leads',
  'team',
  'marketing',
  'platform',
]);
export type DashboardWidgetPermissionKey = z.infer<
  typeof dashboardWidgetPermissionKeySchema
>;

export const dashboardWidgetDefSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  kind: dashboardWidgetKindSchema,
  /** Maps to DASHBOARD_WIDGET_PERMISSIONS; null = ungated beyond dashboard.view. */
  permissionKey: dashboardWidgetPermissionKeySchema.nullable(),
  templates: z.array(dashboardTemplateSchema).min(1),
  defaultVisible: z.boolean(),
  /** 12-col desktop width hint (editor + future grid). */
  defaultW: z.number().int().min(1).max(12),
});
export type DashboardWidgetDef = z.infer<typeof dashboardWidgetDefSchema>;

export const dashboardLayoutItemSchema = z.object({
  id: z.string().min(1),
  visible: z.boolean(),
  w: z.number().int().min(1).max(12).optional(),
});
export type DashboardLayoutItem = z.infer<typeof dashboardLayoutItemSchema>;

export const dashboardLayoutSchema = z.object({
  template: dashboardTemplateSchema,
  widgets: z.array(dashboardLayoutItemSchema),
  source: z.enum(['default', 'custom']),
  updatedAt: z.string().datetime().optional(),
});
export type DashboardLayout = z.infer<typeof dashboardLayoutSchema>;

/**
 * Stable layout key for the tenant Org Admin (not a CustomRole row).
 * Custom org roles use their CustomRole.id as the layout key.
 */
export const ORG_ADMIN_DASHBOARD_LAYOUT_KEY = 'org_admin' as const;

export const updateDashboardLayoutPayloadSchema = z
  .object({
    /**
     * Preferred: `org_admin` or a CustomRole id from Roles & Permissions.
     */
    roleId: z.string().min(1).optional(),
    /** @deprecated Prefer roleId — system UserRole key (legacy). */
    role: userRoleSchema.optional(),
    template: dashboardTemplateSchema.optional(),
    widgets: z.array(dashboardLayoutItemSchema).min(1),
  })
  .refine((value) => Boolean(value.roleId || value.role || value.template), {
    message: 'roleId, role, or template is required',
  });
export type UpdateDashboardLayoutPayload = z.infer<
  typeof updateDashboardLayoutPayloadSchema
>;

export const dashboardLayoutResponseSchema = dashboardLayoutSchema.extend({
  catalog: z.array(dashboardWidgetDefSchema),
  /** org_admin or CustomRole id */
  roleId: z.string().min(1).optional(),
  /** @deprecated Prefer roleId */
  role: userRoleSchema.optional(),
});
export type DashboardLayoutResponse = z.infer<typeof dashboardLayoutResponseSchema>;

/** Org.settings.dashboardLayouts bag (per template) — legacy. */
export const orgDashboardLayoutsSettingsSchema = z.record(
  dashboardTemplateSchema,
  z.object({
    widgets: z.array(dashboardLayoutItemSchema),
    updatedAt: z.string().datetime().optional(),
  }),
);
export type OrgDashboardLayoutsSettings = z.infer<
  typeof orgDashboardLayoutsSettingsSchema
>;

/** @deprecated Prefer dashboardLayoutsByRoleId */
export const orgDashboardLayoutsByRoleSchema = z.record(
  userRoleSchema,
  z.object({
    widgets: z.array(dashboardLayoutItemSchema),
    updatedAt: z.string().datetime().optional(),
  }),
);
export type OrgDashboardLayoutsByRole = z.infer<
  typeof orgDashboardLayoutsByRoleSchema
>;

/** Org.settings.dashboardLayoutsByRoleId — Org Admin + custom roles. */
export const orgDashboardLayoutsByRoleIdSchema = z.record(
  z.string().min(1),
  z.object({
    widgets: z.array(dashboardLayoutItemSchema),
    updatedAt: z.string().datetime().optional(),
  }),
);
export type OrgDashboardLayoutsByRoleId = z.infer<
  typeof orgDashboardLayoutsByRoleIdSchema
>;

function def(
  partial: DashboardWidgetDef,
): DashboardWidgetDef {
  return dashboardWidgetDefSchema.parse(partial);
}

/**
 * Canonical widget catalog. Layouts reference these ids per template.
 * Add new widgets here before exposing them in the admin editor.
 */
export const DASHBOARD_WIDGET_CATALOG: readonly DashboardWidgetDef[] = [
  // —— Agent ——
  def({
    id: 'kpis',
    label: 'KPI strip',
    kind: 'kpi',
    permissionKey: 'kpis',
    templates: ['agent', 'sales_head', 'executive', 'team_leader', 'marketing', 'default', 'support', 'finance'],
    defaultVisible: true,
    defaultW: 12,
  }),
  def({
    id: 'my-orders',
    label: 'My orders',
    kind: 'table',
    permissionKey: 'orders',
    templates: ['agent'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'score-board',
    label: 'Score board',
    kind: 'card',
    permissionKey: null,
    templates: ['agent', 'team_leader'],
    defaultVisible: true,
    defaultW: 3,
  }),
  def({
    id: 'incentive-summary',
    label: 'Incentive summary',
    kind: 'card',
    permissionKey: null,
    templates: ['agent', 'team_leader'],
    defaultVisible: true,
    defaultW: 3,
  }),
  def({
    id: 'order-status',
    label: 'Order status',
    kind: 'chart',
    permissionKey: 'orders',
    templates: ['agent', 'sales_head', 'team_leader', 'platform'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'orders-trend',
    label: 'Orders trend',
    kind: 'chart',
    permissionKey: 'orders',
    templates: ['agent'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'leaderboard',
    label: 'Leaderboard',
    kind: 'list',
    permissionKey: 'team',
    templates: ['agent'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'follow-ups',
    label: 'Follow-ups',
    kind: 'table',
    permissionKey: null,
    templates: ['agent'],
    defaultVisible: true,
    defaultW: 5,
  }),
  def({
    id: 'incentive-history',
    label: 'Incentive history',
    kind: 'table',
    permissionKey: null,
    templates: ['agent'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'notifications',
    label: 'Notifications',
    kind: 'feed',
    permissionKey: null,
    templates: ['agent', 'team_leader'],
    defaultVisible: true,
    defaultW: 3,
  }),

  // —— Sales head ——
  def({
    id: 'sales-trend',
    label: 'Sales trend',
    kind: 'chart',
    permissionKey: null,
    templates: ['sales_head', 'executive'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'revenue-target',
    label: 'Revenue target',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['sales_head'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'overall-performance',
    label: 'Overall performance',
    kind: 'card',
    permissionKey: null,
    templates: ['sales_head'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'team-performance',
    label: 'Team performance',
    kind: 'table',
    permissionKey: 'team',
    templates: ['sales_head', 'team_leader'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'top-agents',
    label: 'Top agents',
    kind: 'list',
    permissionKey: 'team',
    templates: ['sales_head', 'platform'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'department-targets',
    label: 'Department targets',
    kind: 'table',
    permissionKey: null,
    templates: ['sales_head'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'monthly-revenue',
    label: 'Monthly revenue',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['sales_head', 'platform'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'alerts',
    label: 'Alerts',
    kind: 'feed',
    permissionKey: null,
    templates: ['sales_head', 'executive'],
    defaultVisible: true,
    defaultW: 4,
  }),

  // —— Executive / CEO ——
  def({
    id: 'revenue-overview',
    label: 'Revenue overview',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'business-performance',
    label: 'Business performance',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'revenue-by-unit',
    label: 'Revenue by unit',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'department-performance',
    label: 'Department performance',
    kind: 'table',
    permissionKey: 'team',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'top-teams',
    label: 'Top teams',
    kind: 'table',
    permissionKey: 'team',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'market-overview',
    label: 'Market overview',
    kind: 'card',
    permissionKey: 'marketing',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'executive-kpis',
    label: 'Executive KPIs',
    kind: 'card',
    permissionKey: 'marketing',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'goal-achievement',
    label: 'Goal achievement',
    kind: 'chart',
    permissionKey: 'marketing',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'financial-overview',
    label: 'Financial overview',
    kind: 'card',
    permissionKey: 'marketing',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'footer-stats',
    label: 'Footer stats',
    kind: 'kpi',
    permissionKey: 'kpis',
    templates: ['executive'],
    defaultVisible: true,
    defaultW: 12,
  }),

  // —— Team leader ——
  def({
    id: 'agent-performance',
    label: 'Agent performance',
    kind: 'table',
    permissionKey: 'team',
    templates: ['team_leader'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'activities',
    label: 'Activities',
    kind: 'feed',
    permissionKey: 'team',
    templates: ['team_leader', 'marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'follow-up-overview',
    label: 'Follow-up overview',
    kind: 'chart',
    permissionKey: null,
    templates: ['team_leader'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'team-targets',
    label: 'Team targets',
    kind: 'card',
    permissionKey: null,
    templates: ['team_leader'],
    defaultVisible: true,
    defaultW: 4,
  }),

  // —— Marketing ——
  def({
    id: 'leads-trend',
    label: 'Leads trend',
    kind: 'chart',
    permissionKey: 'leads',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'leads-funnel',
    label: 'Leads funnel',
    kind: 'chart',
    permissionKey: 'leads',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'lead-sources',
    label: 'Lead sources',
    kind: 'chart',
    permissionKey: 'leads',
    templates: ['marketing', 'platform'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'campaigns',
    label: 'Campaigns',
    kind: 'table',
    permissionKey: 'marketing',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'channel-performance',
    label: 'Channel performance',
    kind: 'chart',
    permissionKey: 'marketing',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'budget',
    label: 'Budget',
    kind: 'chart',
    permissionKey: 'marketing',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'lead-quality',
    label: 'Lead quality',
    kind: 'card',
    permissionKey: 'leads',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'monthly-overview',
    label: 'Monthly overview',
    kind: 'chart',
    permissionKey: 'leads',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'insights',
    label: 'Insights',
    kind: 'card',
    permissionKey: 'leads',
    templates: ['marketing'],
    defaultVisible: true,
    defaultW: 4,
  }),

  // —— Platform / Super admin ——
  def({
    id: 'platform-kpis',
    label: 'Platform KPIs',
    kind: 'kpi',
    permissionKey: 'platform',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 12,
  }),
  def({
    id: 'sales-overview',
    label: 'Sales overview',
    kind: 'chart',
    permissionKey: 'revenue',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 8,
  }),
  def({
    id: 'role-distribution',
    label: 'Role distribution',
    kind: 'chart',
    permissionKey: 'platform',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 4,
  }),
  def({
    id: 'recent-users',
    label: 'Recent users',
    kind: 'table',
    permissionKey: 'platform',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'system-health',
    label: 'System health',
    kind: 'card',
    permissionKey: 'platform',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'recent-activities',
    label: 'Recent activities',
    kind: 'feed',
    permissionKey: null,
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 6,
  }),
  def({
    id: 'storage-usage',
    label: 'Storage usage',
    kind: 'chart',
    permissionKey: 'platform',
    templates: ['platform'],
    defaultVisible: true,
    defaultW: 6,
  }),

  // —— Default / support / finance ——
  def({
    id: 'welcome-panel',
    label: 'Welcome panel',
    kind: 'card',
    permissionKey: null,
    templates: ['default', 'support', 'finance'],
    defaultVisible: true,
    defaultW: 12,
  }),
];

/** Resolve permission string for a catalog permission key. */
export function permissionForDashboardWidget(
  key: DashboardWidgetPermissionKey | null,
): (typeof DASHBOARD_WIDGET_PERMISSIONS)[DashboardWidgetPermissionKey] | 'dashboard.view' {
  if (!key) return 'dashboard.view';
  return DASHBOARD_WIDGET_PERMISSIONS[key];
}

export function catalogForTemplate(
  template: DashboardTemplate,
): DashboardWidgetDef[] {
  return DASHBOARD_WIDGET_CATALOG.filter((item) =>
    item.templates.includes(template),
  );
}

export function getWidgetDef(
  template: DashboardTemplate,
  id: string,
): DashboardWidgetDef | undefined {
  return catalogForTemplate(template).find((item) => item.id === id);
}

/**
 * Default widget order per template — matches current role dashboard UI.
 * Unknown / missing catalog ids are skipped at merge time.
 */
export const DEFAULT_DASHBOARD_LAYOUT_ORDER: Record<
  DashboardTemplate,
  readonly string[]
> = {
  agent: [
    'kpis',
    'my-orders',
    'score-board',
    'incentive-summary',
    'order-status',
    'orders-trend',
    'leaderboard',
    'follow-ups',
    'incentive-history',
    'notifications',
  ],
  sales_head: [
    'kpis',
    'sales-trend',
    'revenue-target',
    'overall-performance',
    'team-performance',
    'top-agents',
    'order-status',
    'department-targets',
    'monthly-revenue',
    'alerts',
  ],
  executive: [
    'kpis',
    'revenue-overview',
    'business-performance',
    'revenue-by-unit',
    'department-performance',
    'sales-trend',
    'top-teams',
    'market-overview',
    'executive-kpis',
    'goal-achievement',
    'financial-overview',
    'alerts',
    'footer-stats',
  ],
  team_leader: [
    'kpis',
    'team-performance',
    'score-board',
    'incentive-summary',
    'agent-performance',
    'activities',
    'order-status',
    'follow-up-overview',
    'team-targets',
    'notifications',
  ],
  marketing: [
    'kpis',
    'leads-trend',
    'leads-funnel',
    'lead-sources',
    'campaigns',
    'channel-performance',
    'budget',
    'lead-quality',
    'monthly-overview',
    'activities',
    'insights',
  ],
  platform: [
    'platform-kpis',
    'sales-overview',
    'order-status',
    'role-distribution',
    'monthly-revenue',
    'recent-users',
    'system-health',
    'top-agents',
    'recent-activities',
    'lead-sources',
    'storage-usage',
  ],
  default: ['kpis', 'welcome-panel'],
  support: ['kpis', 'welcome-panel'],
  finance: ['kpis', 'welcome-panel'],
};

export function defaultLayoutForTemplate(
  template: DashboardTemplate,
): DashboardLayout {
  const byId = new Map(
    catalogForTemplate(template).map((item) => [item.id, item]),
  );
  const widgets: DashboardLayoutItem[] = [];
  const seen = new Set<string>();

  for (const id of DEFAULT_DASHBOARD_LAYOUT_ORDER[template]) {
    const item = byId.get(id);
    if (!item || seen.has(id)) continue;
    seen.add(id);
    widgets.push({
      id: item.id,
      visible: item.defaultVisible,
      w: item.defaultW,
    });
  }

  // Append any catalog widgets missing from the explicit order (forward-compat).
  for (const item of byId.values()) {
    if (seen.has(item.id)) continue;
    widgets.push({
      id: item.id,
      visible: item.defaultVisible,
      w: item.defaultW,
    });
  }

  return {
    template,
    source: 'default',
    widgets,
  };
}

/**
 * Merge org-saved layout with catalog defaults.
 * - Drops unknown ids
 * - Dedupes by id (first wins from saved order)
 * - Appends new catalog widgets missing from saved
 * - Clamps `w` to 1–12
 */
export function mergeDashboardLayout(
  template: DashboardTemplate,
  saved: DashboardLayoutItem[] | null | undefined,
  options?: { updatedAt?: string },
): DashboardLayout {
  const catalog = catalogForTemplate(template);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const defaults = defaultLayoutForTemplate(template);

  if (!saved?.length) {
    return {
      ...defaults,
      source: 'default',
      updatedAt: options?.updatedAt,
    };
  }

  const seen = new Set<string>();
  const merged: DashboardLayoutItem[] = [];

  for (const item of saved) {
    const defItem = byId.get(item.id);
    if (!defItem || seen.has(item.id)) continue;
    seen.add(item.id);
    const w = item.w ?? defItem.defaultW;
    merged.push({
      id: item.id,
      visible: item.visible,
      w: Math.min(12, Math.max(1, w)),
    });
  }

  for (const item of defaults.widgets) {
    if (seen.has(item.id)) continue;
    merged.push(item);
  }

  return {
    template,
    source: 'custom',
    widgets: merged,
    updatedAt: options?.updatedAt,
  };
}

/** Visible widgets in layout order (for renderers). */
export function visibleLayoutItems(
  layout: DashboardLayout,
): DashboardLayoutItem[] {
  return layout.widgets.filter((item) => item.visible);
}
