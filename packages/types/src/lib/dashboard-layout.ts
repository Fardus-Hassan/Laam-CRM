import { z } from 'zod';

import {
  dashboardTemplateSchema,
  type DashboardTemplate,
} from './dashboard-template.js';
import { userRoleSchema } from './roles.js';
import {
  ALL_DASHBOARD_TEMPLATES,
  AGENT_DEFAULT_VISIBLE_IDS,
  DEFAULT_DASHBOARD_VISIBLE_IDS,
  LIVE_DASHBOARD_WIDGETS,
  LIVE_DASHBOARD_WIDGET_ORDER,
} from './dashboard-live-catalog.js';

export {
  AGENT_DEFAULT_VISIBLE_IDS,
  DEFAULT_DASHBOARD_VISIBLE_IDS,
  ALL_DASHBOARD_TEMPLATES,
  LIVE_DASHBOARD_WIDGETS,
  LIVE_DASHBOARD_WIDGET_ORDER,
};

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
  'hr',
  'hr_self',
  'leave',
  'leave_self',
  'payroll',
  'payroll_self',
  'setup',
  'courier',
  'inventory',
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
    layoutVersion: z.number().int().optional(),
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
    layoutVersion: z.number().int().optional(),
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
    layoutVersion: z.number().int().optional(),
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
 * Live order charts are the only widgets on the CRM dashboard.
 */
export const DASHBOARD_WIDGET_CATALOG: readonly DashboardWidgetDef[] =
  LIVE_DASHBOARD_WIDGETS.map((item) =>
    def({
      id: item.id,
      label: item.label,
      description: item.description,
      kind: item.kind,
      permissionKey:
        'permissionKey' in item && item.permissionKey
          ? item.permissionKey
          : null,
      templates: [
        ...('templates' in item && item.templates?.length
          ? item.templates
          : ALL_DASHBOARD_TEMPLATES),
      ],
      defaultVisible: DEFAULT_DASHBOARD_VISIBLE_IDS.has(item.id),
      defaultW: item.defaultW,
    }),
  );

/** Default widget order — same live strip for every role template. */
export const DEFAULT_DASHBOARD_LAYOUT_ORDER: Record<
  DashboardTemplate,
  readonly string[]
> = {
  platform: LIVE_DASHBOARD_WIDGET_ORDER,
  executive: LIVE_DASHBOARD_WIDGET_ORDER,
  sales_head: LIVE_DASHBOARD_WIDGET_ORDER,
  team_leader: LIVE_DASHBOARD_WIDGET_ORDER,
  agent: LIVE_DASHBOARD_WIDGET_ORDER,
  marketing: LIVE_DASHBOARD_WIDGET_ORDER,
  support: LIVE_DASHBOARD_WIDGET_ORDER,
  finance: LIVE_DASHBOARD_WIDGET_ORDER,
  default: LIVE_DASHBOARD_WIDGET_ORDER,
};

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
  options?: { updatedAt?: string; migrateLegacy?: boolean },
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
    let w = item.w ?? defItem.defaultW;
    // Inventory KPIs are four-per-row (w=3); charts stay half-width (w=6).
    // Remap older 1/3 / uneven saves so the live dashboard matches the new grid.
    if (item.id.startsWith('inventory-')) {
      const isChart =
        defItem.kind === 'chart' ||
        item.id === 'inventory-low-stock' ||
        item.id === 'inventory-flow-trend';
      if (isChart) {
        if (w !== 12 && w !== 6) w = 6;
      } else if (w !== 12 && w !== 3) {
        w = 3;
      }
    }
    merged.push({
      id: item.id,
      visible: item.visible,
      w: Math.min(12, Math.max(1, w)),
    });
  }

  // Saved layout used only retired widget ids — treat as default live layout.
  if (!merged.length) {
    return {
      ...defaults,
      source: 'default',
      updatedAt: options?.updatedAt,
    };
  }

  // Unversioned saves that still match an old default (every card on, or the
  // previous agent set) pick up the new default. Versioned saves are kept.
  if (options?.migrateLegacy) {
    const visibleIds = merged.filter((item) => item.visible).map((item) => item.id);
    const noneHidden = merged.every((item) => item.visible);
    const legacyAgent =
      template === 'agent' &&
      visibleIds.length === AGENT_DEFAULT_VISIBLE_IDS.size &&
      visibleIds.every((id) => AGENT_DEFAULT_VISIBLE_IDS.has(id));
    if (noneHidden || legacyAgent) {
      return {
        ...defaults,
        source: 'default',
        updatedAt: options.updatedAt,
      };
    }
  }

  for (const item of defaults.widgets) {
    if (seen.has(item.id)) continue;
    merged.push(item);
  }

  return {
    template,
    source: 'custom',
    widgets: sortInventoryLayoutBlock(merged),
    updatedAt: options?.updatedAt,
  };
}

/** Keep inventory cards as one block in catalog order (four-per-row stats). */
function sortInventoryLayoutBlock(
  widgets: DashboardLayoutItem[],
): DashboardLayoutItem[] {
  const inventoryIds = LIVE_DASHBOARD_WIDGET_ORDER.filter((id) =>
    id.startsWith('inventory-'),
  );
  const inventorySet = new Set(inventoryIds);
  const byId = new Map(
    widgets.filter((item) => inventorySet.has(item.id)).map((item) => [item.id, item]),
  );
  if (byId.size < 2) return widgets;

  const firstIdx = widgets.findIndex((item) => inventorySet.has(item.id));
  if (firstIdx < 0) return widgets;

  const without = widgets.filter((item) => !inventorySet.has(item.id));
  const ordered = inventoryIds
    .map((id) => byId.get(id))
    .filter((item): item is DashboardLayoutItem => Boolean(item));
  return [...without.slice(0, firstIdx), ...ordered, ...without.slice(firstIdx)];
}

/** Visible widgets in layout order (for renderers). */
export function visibleLayoutItems(
  layout: DashboardLayout,
): DashboardLayoutItem[] {
  return layout.widgets.filter((item) => item.visible);
}
