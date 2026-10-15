'use client';

import type { DashboardResponse } from '@laam/types';

import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type DefaultDashboardViewProps = {
  data: Extract<DashboardResponse, { kind: 'default' }>['data'];
};

export function DefaultDashboardView({ data }: DefaultDashboardViewProps) {
  return (
    <DashboardPageShell title={data.title} subtitle={data.subtitle} />
  );
}
