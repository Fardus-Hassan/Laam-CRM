import type { DashboardTemplate } from '@laam/types';

/** Layout editor presets — 12-col row: 4 / 3 / 2 / 1 widgets. */
export const DASHBOARD_WIDTH_PRESETS = [
  { w: 3, label: '1/4', title: 'Four per row' },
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

export function activeWidthPreset(w?: number): DashboardWidthPreset | null {
  return snapDashboardWidth(w);
}

function snapDashboardWidth(w?: number): DashboardWidthPreset {
  const width = clampDashboardWidth(w);
  if (width <= 3) return 3;
  if (width <= 4) return 4;
  if (width <= 8) return 6;
  return 12;
}

/**
 * 1/4, 1/3, 1/2, and full are the widths the layout editor offers, but older
 * saves used 5 or 7. Those look like a half and still leave an empty strip.
 * Snap to the preset, then give any leftover columns on the row to the
 * cards already sitting there so the row reaches the right edge.
 */
export function filledRowSpans(
  items: readonly { id: string; w?: number }[],
): Map<string, number> {
  const spans = new Map<string, number>();
  let row: { id: string; span: number }[] = [];
  let used = 0;

  const commit = (fill: boolean) => {
    if (!row.length) return;
    if (fill) {
      let leftover = 12 - used;
      let index = 0;
      while (leftover > 0) {
        row[index % row.length].span += 1;
        leftover -= 1;
        index += 1;
      }
    }
    for (const cell of row) spans.set(cell.id, Math.min(12, cell.span));
    row = [];
    used = 0;
  };

  for (const item of items) {
    const span = snapDashboardWidth(item.w);
    if (used > 0 && used + span > 12) commit(true);
    row.push({ id: item.id, span });
    used += span;
    if (used >= 12) commit(false);
  }
  commit(true);
  return spans;
}

export function spanClassForWidget(
  _template: DashboardTemplate,
  _widgetId: string,
  w = 12,
): string {
  return COL_SPAN[clampDashboardWidth(w)] ?? 'lg:col-span-12';
}
