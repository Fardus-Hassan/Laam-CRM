/** Bangladesh (UTC+6) — day boundaries for hold follow-up automation. */
export declare const BD_OFFSET_MS: number;
export declare const HOLD_SCAN_MS: number;
export declare const EOD_HOUR_DHAKA = 23;
/** Postgres advisory lock keys — unique to this job across API instances. */
export declare const HOLD_WORKFLOW_LOCK_CLASS = 88420124;
export declare const HOLD_WORKFLOW_LOCK_ID = 17;
/**
 * Max ids per Prisma `in: […]` clause. Postgres prepared statements cap bind
 * variables at 32767; stay well under that for headroom.
 */
export declare const HOLD_IN_CHUNK = 5000;
/** Split an array into fixed-size chunks (last chunk may be smaller). */
export declare function chunkArray<T>(items: readonly T[], size: number): T[][];
export declare function dhakaYmd(now?: Date): string;
export declare function dhakaHour(now?: Date): number;
/** Calendar YMD stored as UTC midnight (matches OrdersService.parseFollowUpDateOrThrow). */
export declare function utcDateOnlyFromYmd(ymd: string): Date;
export declare function addDaysToYmd(ymd: string, days: number): string;
/** Due = schedule on/before today's Dhaka calendar date (inclusive). */
export declare function isFollowUpDueOnOrBefore(scheduleUtcMidnight: Date, todayYmd: string): boolean;
export declare function shouldRunEodRevert(now: Date | undefined, lastEodYmd: string | null): boolean;
//# sourceMappingURL=order-hold-workflow.util.d.ts.map