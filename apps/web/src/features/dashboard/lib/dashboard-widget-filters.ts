/** Which live widgets honor per-card website / date overrides. */
export type DashboardWidgetFilterCaps = {
  date?: boolean;
  website?: boolean;
};

const DATE_AND_WEBSITE: DashboardWidgetFilterCaps = {
  date: true,
  website: true,
};

const WEBSITE_ONLY: DashboardWidgetFilterCaps = { website: true };

const WIDGET_FILTER_CAPS: Record<string, DashboardWidgetFilterCaps> = {
  'agent-me': WEBSITE_ONLY,
  'agent-compare': DATE_AND_WEBSITE,
  // Month KPI leaderboard — same period as My KPI (no custom date strip).
  'order-trend': DATE_AND_WEBSITE,
  'order-status': DATE_AND_WEBSITE,
  'order-source': DATE_AND_WEBSITE,
  'order-courier': DATE_AND_WEBSITE,
  'order-courier-outcome': DATE_AND_WEBSITE,
  'order-unbooked': DATE_AND_WEBSITE,
  'order-book-fail': DATE_AND_WEBSITE,
  'order-products': DATE_AND_WEBSITE,
  'order-payment': DATE_AND_WEBSITE,
  'order-cod': DATE_AND_WEBSITE,
  'order-outcome': DATE_AND_WEBSITE,
  'order-aging': DATE_AND_WEBSITE,
  'incomplete-orders': DATE_AND_WEBSITE,
  'incomplete-dash-summary': DATE_AND_WEBSITE,
  'incomplete-dash-trend': DATE_AND_WEBSITE,
  'incomplete-dash-conversion': DATE_AND_WEBSITE,
  'incomplete-dash-statuses': DATE_AND_WEBSITE,
  'incomplete-dash-websites': DATE_AND_WEBSITE,
  'followup-queue': WEBSITE_ONLY,
  'next-calls': WEBSITE_ONLY,
  'today-outcome': WEBSITE_ONLY,
  'pending-aging': WEBSITE_ONLY,
  'hold-leftover': WEBSITE_ONLY,
  'book-fail-retry': WEBSITE_ONLY,
  'order-hold': DATE_AND_WEBSITE,
  'order-repeat': DATE_AND_WEBSITE,
  'order-unassigned': DATE_AND_WEBSITE,
  'order-agents': DATE_AND_WEBSITE,
  'district-top': DATE_AND_WEBSITE,
  'district-map': DATE_AND_WEBSITE,
  'hr-attendance-status': { date: true },
  'hr-attendance-trend': { date: true },
  'hr-requests-overview': { date: true },
  'me-month-pulse': { date: true },
  'me-attendance-trend': { date: true },
};

export function widgetFilterCaps(
  widgetId: string | null | undefined,
): DashboardWidgetFilterCaps | null {
  if (!widgetId) return null;
  return WIDGET_FILTER_CAPS[widgetId] ?? null;
}
