import type { DashboardTemplate } from '@laam/types';

/** Layout editor presets — 12-col row: 3 / 2 / 1 widgets. */
export const DASHBOARD_WIDTH_PRESETS = [
  { w: 4, label: '1/3', title: 'Three per row' },
  { w: 6, label: '1/2', title: 'Two per row' },
  { w: 12, label: 'Full', title: 'One per row' },
] as const;

export type DashboardWidthPreset = (typeof DASHBOARD_WIDTH_PRESETS)[number]['w'];

/** Full class strings so Tailwind can see every span. */
const COL_SPAN: Record<number, string> = {
  1: 'lg:col-span-1',
  2: 'lg:col-span-2',
  3: 'lg:col-span-3',
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  8: 'lg:col-span-8',
  9: 'lg:col-span-9',
  10: 'lg:col-span-10',
  11: 'lg:col-span-11',
  12: 'lg:col-span-12',
};

export function clampDashboardWidth(w?: number): number {
  if (w == null || Number.isNaN(w)) return 12;
  return Math.min(12, Math.max(1, Math.round(w)));
}

export function activeWidthPreset(w?: number): DashboardWidthPreset {
  const width = clampDashboardWidth(w);
  if (width <= 4) return 4;
  if (width <= 8) return 6;
  return 12;
}

export function spanClassForWidget(
  _template: DashboardTemplate,
  _widgetId: string,
  w = 12,
): string {
  return COL_SPAN[clampDashboardWidth(w)] ?? 'lg:col-span-12';
}
