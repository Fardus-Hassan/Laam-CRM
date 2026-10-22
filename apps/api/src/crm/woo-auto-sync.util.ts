/** Background Woo REST pull — safety net for missed / failed webhooks. */

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const WOO_AUTO_SYNC_TICK_MS = MINUTE_MS;
/** A crashed replica's claim expires after this; longer than any healthy run. */
export const WOO_AUTO_SYNC_LEASE_MS = 15 * MINUTE_MS;
/** Quick pull: recent changes, retried for two hours so one miss is not final. */
export const WOO_FAST_SYNC_LOOKBACK_MS = 2 * 60 * MINUTE_MS;
/** A busy two hours still fits; newest orders stay on the first pages. */
export const WOO_FAST_SYNC_MAX_PAGES = 6;
/** Full reconcile of the same span as the manual Sync button. */
export const WOO_SYNC_LOOKBACK_MS = 3 * DAY_MS;
export const WOO_RECONCILE_INTERVAL_MS = 60 * MINUTE_MS;
/** Background reconcile may page deeper than the 5-minute pull. */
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

/** Recent-change window for the 5-minute pull. */
export function wooFastWindowStart(now = Date.now()): Date {
  return new Date(now - WOO_FAST_SYNC_LOOKBACK_MS);
}

/** 3-day window for the hourly reconcile and the manual button. */
export function wooReconcileWindowStart(now = Date.now()): Date {
  return new Date(now - WOO_SYNC_LOOKBACK_MS);
}

/**
 * Start of the current clock hour. The first successful auto run in this hour
 * is the 3-day reconcile. Stored on `lastAutoSyncAt`, so no extra column.
 */
export function wooReconcileHourStart(now = Date.now()): Date {
  return new Date(Math.floor(now / WOO_RECONCILE_INTERVAL_MS) * WOO_RECONCILE_INTERVAL_MS);
}
