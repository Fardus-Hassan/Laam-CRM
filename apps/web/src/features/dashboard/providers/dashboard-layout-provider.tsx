'use client';

import * as React from 'react';
import type {
  DashboardLayout,
  DashboardLayoutItem,
  DashboardLayoutResponse,
  DashboardTemplate,
} from '@laam/types';
import {
  catalogForTemplate,
  defaultLayoutForTemplate,
  getWidgetDef,
  mergeDashboardLayout,
} from '@laam/types';

import { env } from '@/config/env';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { fetchDashboardLayout } from '@/features/dashboard/api/dashboard-layout-api';
import {
  readDashboardLayoutCache,
  writeDashboardLayoutCache,
} from '@/features/dashboard/data/dashboard-layout-cache';
import { useDashboardWidget } from '@/features/dashboard/hooks/use-dashboard-widget';

type DashboardLayoutContextValue = {
  template: DashboardTemplate;
  layout: DashboardLayout;
  catalog: DashboardLayoutResponse['catalog'];
  loading: boolean;
  ready: boolean;
  canRender: (widgetId: string) => boolean;
  isVisible: (widgetId: string) => boolean;
};

const DashboardLayoutContext =
  React.createContext<DashboardLayoutContextValue | null>(null);

type ProviderProps = {
  template: DashboardTemplate;
  /** org_admin or CustomRole id */
  roleId?: string;
  draftWidgets?: DashboardLayoutItem[] | null;
  children: React.ReactNode;
};

function readCachedLayout(
  orgId: string | null | undefined,
  roleId: string | undefined,
  template: DashboardTemplate,
): DashboardLayout | null {
  const cached = readDashboardLayoutCache(orgId, {
    roleId,
    template: roleId ? undefined : template,
  });
  if (!cached?.widgets?.length) return null;
  return mergeDashboardLayout(template, cached.widgets, {
    updatedAt: cached.updatedAt,
  });
}

export function DashboardLayoutProvider({
  template,
  roleId,
  draftWidgets,
  children,
}: ProviderProps) {
  const { user } = useAuth();
  const orgId = user?.organizationId ?? null;
  const { canWidget } = useDashboardWidget();
  const effectiveTemplate = template;
  const usingDraft = draftWidgets != null;

  const [fetchedLayout, setFetchedLayout] = React.useState<DashboardLayout | null>(
    null,
  );
  const [catalog, setCatalog] = React.useState(() =>
    catalogForTemplate(effectiveTemplate),
  );
  const [loading, setLoading] = React.useState(!usingDraft);
  const [hydrated, setHydrated] = React.useState(usingDraft);

  React.useLayoutEffect(() => {
    if (usingDraft) {
      setHydrated(true);
      setLoading(false);
      return;
    }
    const cached = readCachedLayout(orgId, roleId, effectiveTemplate);
    if (cached) {
      setFetchedLayout((prev) => prev ?? cached);
      setCatalog(catalogForTemplate(effectiveTemplate));
      setLoading(false);
      setHydrated(true);
    } else if (orgId) {
      setHydrated(true);
    } else {
      setHydrated(false);
    }
  }, [orgId, roleId, effectiveTemplate, usingDraft]);

  React.useEffect(() => {
    if (usingDraft) return;

    let cancelled = false;

    void fetchDashboardLayout({
      roleId,
      template: roleId ? undefined : effectiveTemplate,
    })
      .then((response) => {
        if (cancelled) return;
        const next = mergeDashboardLayout(
          effectiveTemplate,
          response.widgets,
          { updatedAt: response.updatedAt },
        );
        setFetchedLayout(next);
        setCatalog(catalogForTemplate(effectiveTemplate));
        writeDashboardLayoutCache(orgId, {
          template: next.template,
          widgets: next.widgets,
          source: next.source,
          updatedAt: next.updatedAt,
          roleId: response.roleId ?? roleId,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setFetchedLayout(
          (prev) => prev ?? defaultLayoutForTemplate(effectiveTemplate),
        );
        setCatalog(catalogForTemplate(effectiveTemplate));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveTemplate, roleId, usingDraft, orgId]);

  const baseLayout: DashboardLayout = usingDraft
    ? {
        template: effectiveTemplate,
        source: 'custom',
        widgets: draftWidgets,
      }
    : (fetchedLayout ?? defaultLayoutForTemplate(effectiveTemplate));

  /** Local sample mode: show every catalog widget so dummy cards are visible. */
  const layout: DashboardLayout = React.useMemo(() => {
    if (!env.dashboardSample || usingDraft) return baseLayout;
    return {
      ...baseLayout,
      widgets: baseLayout.widgets.map((widget) => ({
        ...widget,
        visible: true,
      })),
    };
  }, [baseLayout, usingDraft]);

  const ready =
    usingDraft || (hydrated && (fetchedLayout != null || !loading));

  const isVisible = React.useCallback(
    (widgetId: string) => {
      if (env.dashboardSample && !usingDraft) return true;
      const item = layout.widgets.find((widget) => widget.id === widgetId);
      if (!item) return true;
      return item.visible;
    },
    [layout.widgets, usingDraft],
  );

  const canRender = React.useCallback(
    (widgetId: string) => {
      if (!isVisible(widgetId)) return false;
      const def = getWidgetDef(effectiveTemplate, widgetId);
      if (!def) return true;
      if (!def.permissionKey) return true;
      return canWidget(def.permissionKey);
    },
    [canWidget, effectiveTemplate, isVisible],
  );

  const value = React.useMemo(
    () => ({
      template: effectiveTemplate,
      layout,
      catalog,
      loading,
      ready,
      canRender,
      isVisible,
    }),
    [effectiveTemplate, layout, catalog, loading, ready, canRender, isVisible],
  );

  return (
    <DashboardLayoutContext.Provider value={value}>
      {children}
    </DashboardLayoutContext.Provider>
  );
}

export function useDashboardLayoutContext(): DashboardLayoutContextValue {
  const ctx = React.useContext(DashboardLayoutContext);
  if (!ctx) {
    throw new Error(
      'useDashboardLayoutContext must be used within DashboardLayoutProvider',
    );
  }
  return ctx;
}

export function useDashboardLayoutGate(template: DashboardTemplate) {
  const ctx = React.useContext(DashboardLayoutContext);
  const fallback = React.useMemo(
    () => ({
      canRender: (_id: string) => true,
      isVisible: (_id: string) => true,
      template,
      ready: true,
    }),
    [template],
  );
  if (ctx && ctx.template === template) {
    return {
      canRender: ctx.canRender,
      isVisible: ctx.isVisible,
      template,
      ready: ctx.ready,
    };
  }
  return fallback;
}

export function useDashboardLayoutOrder(template: DashboardTemplate) {
  const ctx = React.useContext(DashboardLayoutContext);
  if (ctx && ctx.template === template) {
    if (!ctx.ready) return [];
    return ctx.layout.widgets.filter((item) => ctx.canRender(item.id));
  }
  return defaultLayoutForTemplate(template).widgets.filter((item) => item.visible);
}
