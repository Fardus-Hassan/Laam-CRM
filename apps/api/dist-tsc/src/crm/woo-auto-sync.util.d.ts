/** Background Woo REST pull — safety net for missed / failed webhooks. */
export declare const WOO_AUTO_SYNC_TICK_MS = 60000;
/** A crashed replica's claim expires after this; longer than any healthy run. */
export declare const WOO_AUTO_SYNC_LEASE_MS: number;
/** Quick pull: recent changes, retried for two hours so one miss is not final. */
export declare const WOO_FAST_SYNC_LOOKBACK_MS: number;
/** A busy two hours still fits; newest orders stay on the first pages. */
export declare const WOO_FAST_SYNC_MAX_PAGES = 6;
/** Full reconcile of the same span as the manual Sync button. */
export declare const WOO_SYNC_LOOKBACK_MS: number;
export declare const WOO_RECONCILE_INTERVAL_MS: number;
/** Background reconcile may page deeper than the 5-minute pull. */
export declare const WOO_AUTO_SYNC_MAX_PAGES = 20;
export type WooAutoSyncConfig = {
    enabled: boolean;
    intervalMinutes: number;
};
/**
 * LAAM_WOO_AUTO_SYNC=0|false disables; LAAM_WOO_AUTO_SYNC_MINUTES (2–60, default 5).
 * Always off under jest.
 */
export declare function wooAutoSyncConfig(env?: NodeJS.ProcessEnv): WooAutoSyncConfig;
/**
 * What to store as `lastAutoSyncAt` after a successful run. A run that hit the page
 * cap resumes from its cursor (oldest-first read) so the backlog is not skipped;
 * a cursor that does not move past the previous progress falls back to `startedAt`
 * so a stuck store can never loop forever.
 */
export declare function wooAutoSyncProgress(input: {
    startedAt: Date;
    previous: Date | null;
    truncated: boolean;
    resumeFrom?: Date;
}): Date;
/** Recent-change window for the 5-minute pull. */
export declare function wooFastWindowStart(now?: number): Date;
/** 3-day window for the hourly reconcile and the manual button. */
export declare function wooReconcileWindowStart(now?: number): Date;
/**
 * Start of the current clock hour. The first successful auto run in this hour
 * is the 3-day reconcile. Stored on `lastAutoSyncAt`, so no extra column.
 */
export declare function wooReconcileHourStart(now?: number): Date;
//# sourceMappingURL=woo-auto-sync.util.d.ts.map