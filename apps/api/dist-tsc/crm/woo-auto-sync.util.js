"use strict";
/** Background Woo REST pull — safety net for missed / failed webhooks. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.WOO_AUTO_SYNC_MAX_PAGES = exports.WOO_RECONCILE_INTERVAL_MS = exports.WOO_SYNC_LOOKBACK_MS = exports.WOO_FAST_SYNC_MAX_PAGES = exports.WOO_FAST_SYNC_LOOKBACK_MS = exports.WOO_AUTO_SYNC_LEASE_MS = exports.WOO_AUTO_SYNC_TICK_MS = void 0;
exports.wooAutoSyncConfig = wooAutoSyncConfig;
exports.wooAutoSyncProgress = wooAutoSyncProgress;
exports.wooFastWindowStart = wooFastWindowStart;
exports.wooReconcileWindowStart = wooReconcileWindowStart;
exports.wooReconcileHourStart = wooReconcileHourStart;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
exports.WOO_AUTO_SYNC_TICK_MS = MINUTE_MS;
/** A crashed replica's claim expires after this; longer than any healthy run. */
exports.WOO_AUTO_SYNC_LEASE_MS = 15 * MINUTE_MS;
/** Quick pull: recent changes, retried for two hours so one miss is not final. */
exports.WOO_FAST_SYNC_LOOKBACK_MS = 2 * 60 * MINUTE_MS;
/** A busy two hours still fits; newest orders stay on the first pages. */
exports.WOO_FAST_SYNC_MAX_PAGES = 6;
/** Full reconcile of the same span as the manual Sync button. */
exports.WOO_SYNC_LOOKBACK_MS = 3 * DAY_MS;
exports.WOO_RECONCILE_INTERVAL_MS = 60 * MINUTE_MS;
/** Background reconcile may page deeper than the 5-minute pull. */
exports.WOO_AUTO_SYNC_MAX_PAGES = 20;
/**
 * LAAM_WOO_AUTO_SYNC=0|false disables; LAAM_WOO_AUTO_SYNC_MINUTES (2–60, default 5).
 * Always off under jest.
 */
function wooAutoSyncConfig(env = process.env) {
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
function wooAutoSyncProgress(input) {
    const { startedAt, previous, truncated, resumeFrom } = input;
    if (!truncated || !resumeFrom)
        return startedAt;
    if (resumeFrom >= startedAt)
        return startedAt;
    if (previous && resumeFrom <= previous)
        return startedAt;
    return resumeFrom;
}
/** Recent-change window for the 5-minute pull. */
function wooFastWindowStart(now = Date.now()) {
    return new Date(now - exports.WOO_FAST_SYNC_LOOKBACK_MS);
}
/** 3-day window for the hourly reconcile and the manual button. */
function wooReconcileWindowStart(now = Date.now()) {
    return new Date(now - exports.WOO_SYNC_LOOKBACK_MS);
}
/**
 * Start of the current clock hour. The first successful auto run in this hour
 * is the 3-day reconcile. Stored on `lastAutoSyncAt`, so no extra column.
 */
function wooReconcileHourStart(now = Date.now()) {
    return new Date(Math.floor(now / exports.WOO_RECONCILE_INTERVAL_MS) * exports.WOO_RECONCILE_INTERVAL_MS);
}
