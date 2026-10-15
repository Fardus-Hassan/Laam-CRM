'use client';

import type { AgentDashboard } from '@laam/types';

import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type AgentDashboardViewProps = {
  data: AgentDashboard;
};

export function AgentDashboardView({ data }: AgentDashboardViewProps) {
  return (
    <DashboardPageShell title={data.title} subtitle={data.subtitle} />
  );
}
