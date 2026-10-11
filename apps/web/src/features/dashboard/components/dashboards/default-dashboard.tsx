'use client';

import * as React from 'react';
import type { DashboardResponse } from '@laam/types';

import { KpiStatGrid } from '@/components/dashboard/kpi-stat-card';
import { ContentPanel } from '@/components/layout/content-panel';
import { LowStockBanner } from '@/features/dashboard/components/low-stock-banner';
import { DashboardLayoutBody } from '@/features/dashboard/components/dashboard-layout-body';
import { DistrictSalesMap } from '@/features/dashboard/components/district-sales-map';
import { DashboardWidget } from '@/features/dashboard/hooks/use-dashboard-widget';
import { DASHBOARD_GRID_LG_12 } from '@/features/dashboard/lib/dashboard-grid';

type DefaultDashboardViewProps = {
  data: Extract<DashboardResponse, { kind: 'default' }>['data'];
};

export function DefaultDashboardView({ data }: DefaultDashboardViewProps) {
  const slots = React.useMemo(
    () => ({
      kpis: (
        <DashboardWidget widget="kpis">
          <KpiStatGrid metrics={data.kpis} className="2xl:grid-cols-3" />
        </DashboardWidget>
      ),
      'welcome-panel': (
        <ContentPanel className="min-h-[40vh] flex-1">
          <h3 className="text-base font-semibold">Welcome to Laam CRM</h3>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Your workspace is ready. Use the sidebar to open the tools your role can access.
          </p>
        </ContentPanel>
      ),
    }),
    [data],
  );

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <LowStockBanner />
      <div>
        <h2 className="text-lg font-semibold">{data.title}</h2>
        {data.subtitle ? (
          <p className="text-sm text-muted-foreground">{data.subtitle}</p>
        ) : null}
      </div>
      <DistrictSalesMap />
      <DashboardLayoutBody
        template="default"
        slots={slots}
        gridClassName={DASHBOARD_GRID_LG_12}
      />
    </div>
  );
}
