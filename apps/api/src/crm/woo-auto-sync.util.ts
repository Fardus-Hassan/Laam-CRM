/** Background Woo REST pull — safety net for missed / failed webhooks. */

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const WOO_AUTO_SYNC_TICK_MS = MINUTE_MS;
/** A crashed replica's claim expires after this; longer than any healthy run. */
export const WOO_AUTO_SYNC_LEASE_MS = 15 * MINUTE_MS;
/** Re-read this much before the last successful run (clock skew, slow Woo saves). */
export const WOO_AUTO_SYNC_OVERLAP_MS = 10 * MINUTE_MS;
export const WOO_AUTO_SYNC_MIN_LOOKBACK_MS = 30 * MINUTE_MS;
/** First run for a store (never synced): covers a deploy / outage window. */
export const WOO_AUTO_SYNC_FIRST_LOOKBACK_MS = DAY_MS;
export const WOO_AUTO_SYNC_MAX_LOOKBACK_MS = 3 * DAY_MS;
/** Background runs may page deeper than the manual button (bigger catch-up windows). */
export const WOO_AUTO_SYNC_MAX_PAGES = 20;

export type WooAutoSyncConfig = { enabled: boolean; intervalMinutes: number };

/**
 * LAAM_WOO_AUTO_SYNC=0|false disables; LAAM_WOO_AUTO_SYNC_MINUTES (2–60, default 5).
 * Always off under jest.
 */
export function wooAutoSyncConfig(env: NodeJS.ProcessEnv = process.env): WooAutoSyncConfig {
  const flag = (env['LAAM_WOO_AUTO_SYNC'] ?? '').trim().toLowerCase();
  const enabled = env['NODE_ENV'] !== 'test' && flag !== '0' && flag !== 'false';
  const minutes = Number.parseInt(env['LAAM_WOO_AUTO_SYNC_MINUTES'] ?? '', 10);
  const intervalMinutes = Number.isFinite(minutes) ? Math.min(60, Math.max(2, minutes)) : 5;
  return { enabled, intervalMinutes };
}

/**
 * What to store as `lastAutoSyncAt` after a successful run. A run that hit the page
 * cap resumes from its cursor (oldest-first read) so the backlog is not skipped;
 * a cursor that does not move past the previous progress falls back to `startedAt`
 * so a stuck store can never loop forever.
 */
export function wooAutoSyncProgress(input: {
  startedAt: Date;
  previous: Date | null;
  truncated: boolean;
  resumeFrom?: Date;
}): Date {
  const { startedAt, previous, truncated, resumeFrom } = input;
  if (!truncated || !resumeFrom) return startedAt;
  if (resumeFrom >= startedAt) return startedAt;
  if (previous && resumeFrom <= previous) return startedAt;
  return resumeFrom;
}

/** `modified_after` for the next run: since last success (with overlap), bounded. */
export function wooAutoSyncWindowStart(lastSuccess: Date | null, now = Date.now()): Date {
  if (!lastSuccess) return new Date(now - WOO_AUTO_SYNC_FIRST_LOOKBACK_MS);
  const start = lastSuccess.getTime() - WOO_AUTO_SYNC_OVERLAP_MS;
  const bounded = Math.min(
    now - WOO_AUTO_SYNC_MIN_LOOKBACK_MS,
    Math.max(now - WOO_AUTO_SYNC_MAX_LOOKBACK_MS, start),
  );
  return new Date(bounded);
}
