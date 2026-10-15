'use client';

import type { SuperAdminDashboard } from '@laam/types';

import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type SuperAdminDashboardViewProps = {
  data: SuperAdminDashboard;
};

export function SuperAdminDashboardView({ data }: SuperAdminDashboardViewProps) {
  return (
    <DashboardPageShell title={data.title} subtitle={data.subtitle} />
  );
}
