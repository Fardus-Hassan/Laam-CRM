import type { DashboardTemplate } from '@laam/types';

/**
 * Tailwind span classes matching the current role dashboard grids (12-col @ 2xl).
 * Falls back to width-based spans when a widget is missing here.
 */
export const DASHBOARD_WIDGET_SPAN: Partial<
  Record<DashboardTemplate, Record<string, string>>
> = {
  agent: {
    kpis: 'col-span-full',
    'my-orders': 'lg:col-span-2 2xl:col-span-6',
    'score-board': 'lg:col-span-1 2xl:col-span-3',
    'incentive-summary': 'lg:col-span-1 2xl:col-span-3',
    'order-status': 'lg:col-span-1 2xl:col-span-4',
    'orders-trend': 'lg:col-span-1 2xl:col-span-4',
    leaderboard: 'lg:col-span-2 2xl:col-span-4',
    'follow-ups': 'lg:col-span-2 2xl:col-span-5',
    'incentive-history': 'lg:col-span-1 2xl:col-span-4',
    notifications: 'lg:col-span-1 2xl:col-span-3',
  },
  sales_head: {
    kpis: 'col-span-full',
    'sales-trend': 'lg:col-span-2 2xl:col-span-8',
    'revenue-target': 'lg:col-span-1 2xl:col-span-4',
    'overall-performance': 'lg:col-span-1 2xl:col-span-4',
    'team-performance': 'lg:col-span-2 2xl:col-span-8',
    'top-agents': 'lg:col-span-1 2xl:col-span-4',
    'order-status': 'lg:col-span-1 2xl:col-span-4',
    'department-targets': 'lg:col-span-1 2xl:col-span-4',
    'monthly-revenue': 'lg:col-span-1 2xl:col-span-4',
    alerts: 'lg:col-span-1 2xl:col-span-4',
  },
  executive: {
    kpis: 'col-span-full',
    'revenue-overview': 'xl:col-span-1 2xl:col-span-4',
    'business-performance': 'xl:col-span-1 2xl:col-span-4',
    'revenue-by-unit': 'xl:col-span-2 2xl:col-span-4',
    'department-performance': 'xl:col-span-1 2xl:col-span-4',
    'sales-trend': 'xl:col-span-1 2xl:col-span-4',
    'top-teams': 'xl:col-span-2 2xl:col-span-4',
    'market-overview': 'sm:col-span-1 2xl:col-span-2',
    'executive-kpis': 'sm:col-span-1 2xl:col-span-2',
    'goal-achievement': 'sm:col-span-1 2xl:col-span-3',
    'financial-overview': 'sm:col-span-1 2xl:col-span-2',
    alerts: 'sm:col-span-2 2xl:col-span-3',
    'footer-stats': 'col-span-full',
  },
  team_leader: {
    kpis: 'col-span-full',
    'team-performance': 'lg:col-span-2 2xl:col-span-6',
    'score-board': 'lg:col-span-1 2xl:col-span-3',
    'incentive-summary': 'lg:col-span-1 2xl:col-span-3',
    'agent-performance': 'lg:col-span-2 2xl:col-span-8',
    activities: 'lg:col-span-1 2xl:col-span-4',
    'order-status': 'lg:col-span-1 2xl:col-span-4',
    'follow-up-overview': 'lg:col-span-1 2xl:col-span-4',
    'team-targets': 'lg:col-span-1 2xl:col-span-4',
    notifications: 'lg:col-span-1 2xl:col-span-4',
  },
  marketing: {
    kpis: 'col-span-full',
    'leads-trend': 'lg:col-span-2 2xl:col-span-8',
    'leads-funnel': 'lg:col-span-1 2xl:col-span-4',
    'lead-sources': 'lg:col-span-1 2xl:col-span-4',
    campaigns: 'lg:col-span-2 2xl:col-span-8',
    'channel-performance': 'lg:col-span-1 2xl:col-span-4',
    budget: 'lg:col-span-1 2xl:col-span-4',
    'lead-quality': 'lg:col-span-1 2xl:col-span-4',
    'monthly-overview': 'lg:col-span-1 2xl:col-span-4',
    activities: 'lg:col-span-1 2xl:col-span-4',
    insights: 'lg:col-span-1 2xl:col-span-4',
  },
  platform: {
    'platform-kpis': 'col-span-full',
    'sales-overview': 'lg:col-span-2 2xl:col-span-6',
    'order-status': 'lg:col-span-1 2xl:col-span-3',
    'role-distribution': 'lg:col-span-1 2xl:col-span-3',
    'monthly-revenue': 'lg:col-span-1 2xl:col-span-4',
    'recent-users': 'lg:col-span-2 2xl:col-span-5',
    'system-health': 'lg:col-span-1 2xl:col-span-3',
    'top-agents': 'sm:col-span-2 2xl:col-span-4',
    'recent-activities': 'sm:col-span-2 2xl:col-span-3',
    'lead-sources': '2xl:col-span-3',
    'storage-usage': '2xl:col-span-2',
  },
  default: {
    kpis: 'col-span-full',
    'welcome-panel': 'col-span-full',
  },
  support: {
    kpis: 'col-span-full',
    'welcome-panel': 'col-span-full',
  },
  finance: {
    kpis: 'col-span-full',
    'welcome-panel': 'col-span-full',
  },
};

export function spanClassForWidget(
  template: DashboardTemplate,
  widgetId: string,
  w = 12,
): string {
  const mapped = DASHBOARD_WIDGET_SPAN[template]?.[widgetId];
  if (mapped) return mapped;
  if (w >= 12) return 'col-span-full';
  if (w >= 8) return 'lg:col-span-2 2xl:col-span-8';
  if (w >= 6) return 'lg:col-span-2 2xl:col-span-6';
  if (w >= 4) return 'lg:col-span-1 2xl:col-span-4';
  return 'lg:col-span-1 2xl:col-span-3';
}
