const OBJECTIVES: Record<string, string> = {
  SEARCH: 'Search',
  DISPLAY: 'Display',
  SHOPPING: 'Shopping',
  VIDEO: 'Video',
  PERFORMANCE_MAX: 'Performance Max',
  DEMAND_GEN: 'Demand Gen',
  MULTI_CHANNEL: 'App',
  LOCAL: 'Local',
  SMART: 'Smart',
};

export function googleObjectiveLabel(value: string): string {
  return OBJECTIVES[value] ?? value.replaceAll('_', ' ').toLowerCase();
}

export function googleObjectiveOptions(values: string[]): Array<{ value: string; label: string }> {
  return values.map((value) => ({ value, label: googleObjectiveLabel(value) }));
}
