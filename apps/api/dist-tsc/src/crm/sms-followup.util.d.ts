/** Delayed SMS schedule. All calendar math is Bangladesh time (no DST, UTC+6). */
export declare const SMS_FOLLOWUP_TIMEZONE = "Asia/Dhaka";
/** A run that misses the send hour still goes out the next day, then stops. */
export declare const SMS_FOLLOWUP_CATCHUP_DAYS = 1;
export declare const SMS_FOLLOWUP_TICK_MS: number;
/** How many texts one rule may send in a single pass, so the API stays responsive. */
export declare const SMS_FOLLOWUP_SEND_CAP = 100;
export type DhakaStamp = {
    date: string;
    hour: number;
};
export declare function smsFollowupEnabled(env?: NodeJS.ProcessEnv): boolean;
export declare function dhakaStamp(now: Date): DhakaStamp;
/** Add calendar days to a YYYY-MM-DD date. */
export declare function addCalendarDays(ymd: string, days: number): string;
/** 00:00 in Dhaka, as a UTC instant. */
export declare function dhakaDayStartUtc(ymd: string): Date;
/**
 * Status-entry instants that are due today or still inside the one-day catch-up.
 * `end` is exclusive.
 */
export declare function followupEntryWindow(now: Date, daysAfter: number): {
    start: Date;
    end: Date;
};
/** True when this status entry should be texted at `now`. */
export declare function followupShouldSend(input: {
    statusEnteredAt: Date;
    daysAfter: number;
    sendHour: number;
    now: Date;
}): boolean;
//# sourceMappingURL=sms-followup.util.d.ts.map