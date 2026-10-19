/** Dashboard is a summary: few preview rows, then open the real page. */
export const DASHBOARD_PREVIEW_ROWS = 5;

export function previewRows<T>(
  rows: readonly T[],
  limit = DASHBOARD_PREVIEW_ROWS,
): T[] {
  return rows.slice(0, limit);
}

export function dashboardMoreLabel(
  total: number,
  shown: number,
  openLabel: string,
): string {
  if (total > shown) return `View all ${total}`;
  return openLabel;
}
