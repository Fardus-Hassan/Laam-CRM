export const META_GENDER_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unknown', label: 'Unknown' },
];

export const META_AGE_OPTIONS = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'].map(
  (value) => ({ value, label: value }),
);

const OBJECTIVE_LABELS: Record<string, string> = {
  OUTCOME_AWARENESS: 'Awareness',
  OUTCOME_TRAFFIC: 'Traffic',
  OUTCOME_ENGAGEMENT: 'Engagement',
  OUTCOME_LEADS: 'Leads',
  OUTCOME_APP_PROMOTION: 'App promotion',
  OUTCOME_SALES: 'Sales',
  BRAND_AWARENESS: 'Brand awareness',
  REACH: 'Reach',
  LINK_CLICKS: 'Link clicks',
  POST_ENGAGEMENT: 'Post engagement',
  PAGE_LIKES: 'Page likes',
  EVENT_RESPONSES: 'Event responses',
  MESSAGES: 'Messages',
  CONVERSIONS: 'Conversions',
  CATALOG_SALES: 'Catalog sales',
  STORE_VISITS: 'Store visits',
  VIDEO_VIEWS: 'Video views',
  LEAD_GENERATION: 'Lead generation',
  APP_INSTALLS: 'App installs',
};

export function metaObjectiveLabel(value: string): string {
  return (
    OBJECTIVE_LABELS[value] ??
    value
      .toLowerCase()
      .split('_')
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
      .join(' ')
  );
}

export function metaObjectiveOptions(values: string[]) {
  return values.map((value) => ({ value, label: metaObjectiveLabel(value) }));
}
