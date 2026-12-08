import type { DateRange } from 'react-day-picker';

import {
  resolvePresetToRange,
  type DateRangePresetId,
} from '@/lib/date-range';

/** Built-in date for a card, used until someone changes that card's filter. */
const WIDGET_DEFAULT_DATE_PRESET: Record<string, DateRangePresetId> = {
  'order-trend': 'last_30',
  'order-status': 'today',
  'order-source': 'today',
  'order-courier': 'last_30',
  'order-courier-outcome': 'last_30',
  'order-outcome': 'last_30',
  'incomplete-orders': 'last_30',
  'incomplete-dash-summary': 'today',
  'incomplete-dash-trend': 'last_30',
  'incomplete-dash-conversion': 'today',
  'incomplete-dash-statuses': 'today',
  'incomplete-dash-websites': 'today',
  'order-repeat': 'today',
  'order-agents': 'last_30',
  'district-map': 'today',
  'hr-attendance-status': 'today',
  'hr-attendance-trend': 'this_month',
  'hr-requests-overview': 'this_month',
  'me-month-pulse': 'this_month',
  'me-attendance-trend': 'this_month',
};

export function widgetDefaultDatePreset(
  widgetId: string | null | undefined,
): DateRangePresetId | null {
  if (!widgetId) return null;
  return WIDGET_DEFAULT_DATE_PRESET[widgetId] ?? null;
}

export function widgetDefaultDateRange(
  widgetId: string | null | undefined,
): DateRange | null {
  const preset = widgetDefaultDatePreset(widgetId);
  if (!preset) return null;
  return resolvePresetToRange(preset) ?? null;
}
