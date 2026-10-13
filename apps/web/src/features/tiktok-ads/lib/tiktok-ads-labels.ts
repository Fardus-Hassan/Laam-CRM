const OBJECTIVES: Record<string, string> = {
  PRODUCT_SALES: 'Sales',
  WEB_CONVERSIONS: 'Conversions',
  TRAFFIC: 'Traffic',
  REACH: 'Reach',
  VIDEO_VIEWS: 'Video views',
  ENGAGEMENT: 'Engagement',
  LEAD_GENERATION: 'Leads',
  APP_PROMOTION: 'App',
};

export function tiktokObjectiveLabel(value: string): string {
  return OBJECTIVES[value] ?? value.replaceAll('_', ' ').toLowerCase();
}

export function tiktokObjectiveOptions(values: string[]): Array<{ value: string; label: string }> {
  return values.map((value) => ({ value, label: tiktokObjectiveLabel(value) }));
}
