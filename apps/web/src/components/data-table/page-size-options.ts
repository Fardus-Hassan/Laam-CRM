/**
 * Shared CRM table page-size choices.
 * Custom input allows up to {@link CRM_MAX_PAGE_SIZE}.
 * Keep in sync with apps/api/src/common/pagination.ts.
 */
export const CRM_MAX_PAGE_SIZE = 2_000;

/** Preset chips in the Rows dropdown (custom can go up to the max). */
export const CRM_PAGE_SIZE_OPTIONS = [
  5, 10, 25, 31, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 2000,
] as const;

export type CrmPageSizeOption = (typeof CRM_PAGE_SIZE_OPTIONS)[number];

/** Clamp a user/API page size into the safe 1–CRM_MAX_PAGE_SIZE range. */
export function clampCrmPageSize(value: number, fallback = 10): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(CRM_MAX_PAGE_SIZE, Math.max(1, Math.floor(value)));
}

/** Parse free-text page size (from custom input). Returns null if invalid. */
export function parseCrmPageSizeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 1) return null;
  return clampCrmPageSize(n);
}
