'use client';

import type { DashboardResponse } from '@laam/types';

import { MarketingHeadDashboardView } from '@/features/dashboard/components/dashboards/marketing-head-dashboard';
import { CeoDashboardView } from '@/features/dashboard/components/dashboards/ceo-dashboard';
import { TeamLeaderDashboardView } from '@/features/dashboard/components/dashboards/team-leader-dashboard';
import { SuperAdminDashboardView } from '@/features/dashboard/components/dashboards/super-admin-dashboard';
import { AgentDashboardView } from '@/features/dashboard/components/dashboards/agent-dashboard';
import { DefaultDashboardView } from '@/features/dashboard/components/dashboards/default-dashboard';
import { SalesHeadDashboardView } from '@/features/dashboard/components/dashboards/sales-head-dashboard';

export function DashboardByKind({ data }: { data: DashboardResponse }) {
  if (data.kind === 'sales_head') {
    return <SalesHeadDashboardView data={data.data} />;
  }
  if (data.kind === 'agent') {
    return <AgentDashboardView data={data.data} />;
  }
  if (data.kind === 'marketing_head') {
    return <MarketingHeadDashboardView data={data.data} />;
  }
  if (data.kind === 'ceo') {
    return <CeoDashboardView data={data.data} />;
  }
  if (data.kind === 'team_leader') {
    return <TeamLeaderDashboardView data={data.data} />;
  }
  if (data.kind === 'super_admin') {
    return <SuperAdminDashboardView data={data.data} />;
  }
  return <DefaultDashboardView data={data.data} />;
}
