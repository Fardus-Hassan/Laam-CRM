'use client';

import * as React from 'react';
import type { DashboardResponse, DashboardTemplate } from '@laam/types';

import { useAuth } from '@/features/auth/hooks/use-auth';
import {
  fetchDashboard,
  getDashboardFallback,
} from '@/features/dashboard/api/dashboard-api';
import { DashboardByKind } from '@/features/dashboard/components/dashboard-by-kind';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { DashboardLayoutProvider } from '@/features/dashboard/providers/dashboard-layout-provider';
import { resolveLayoutRoleId } from '@/features/dashboard/api/dashboard-layout-api';
import {
  getDashboardRoleForTemplate,
  resolveDashboardTemplate,
} from '@/features/dashboard/config/dashboard-templates';

import { DashboardSkeleton } from '@/features/dashboard/components/dashboard-skeleton';

type RoleDashboardProps = {
  initialData?: DashboardResponse;
};

export function RoleDashboard({ initialData }: RoleDashboardProps) {
  const { user, status, permissions } = useAuth();
  const { isoRange } = useDashboardDate();
  const [data, setData] = React.useState<DashboardResponse | null>(
    initialData ?? null,
  );
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const template: DashboardTemplate | null = user
    ? resolveDashboardTemplate(user, permissions)
    : null;
  const userId = user?.id ?? null;
  const layoutRoleId = user ? resolveLayoutRoleId(user) : undefined;
  const from = isoRange?.from;
  const to = isoRange?.to;

  React.useEffect(() => {
    if (!userId || !template) {
      return;
    }

    const dashboardRole = getDashboardRoleForTemplate(template);
    const query = from && to ? { from, to } : undefined;

    setData((prev) => prev ?? getDashboardFallback(dashboardRole, query));
    setLoadError(null);

    const controller = new AbortController();

    void fetchDashboard(dashboardRole, query, { signal: controller.signal })
      .then((next) => {
        if (!controller.signal.aborted) {
          setData(next);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error ? error.message : 'Failed to load dashboard',
        );
      });

    return () => {
      controller.abort();
    };
  }, [userId, template, from, to]);

  if (status === 'loading' && !data) {
    return <DashboardSkeleton />;
  }

  if (!data || !template) {
    return <DashboardSkeleton />;
  }

  return (
    <DashboardLayoutProvider template={template} roleId={layoutRoleId}>
      <DashboardByKind data={data} />
      {loadError ? (
        <p className="px-4 pb-3 text-xs text-muted-foreground">
          Live dashboard sync delayed — showing cached view.
        </p>
      ) : null}
    </DashboardLayoutProvider>
  );
}
