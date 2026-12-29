/**
 * Lightweight sliding-window rate limiter for public website ingest.
 * In-process (per API instance). Edge/CDN rate limits can stack on top.
 */
export type RateLimitResult = {
    allowed: true;
    remaining: number;
    resetMs: number;
} | {
    allowed: false;
    remaining: 0;
    resetMs: number;
    retryAfterSec: number;
};
export declare class SlidingWindowRateLimiter {
    /** Max requests in window. */
    private readonly limit;
    /** Window length ms. */
    private readonly windowMs;
    private readonly windows;
    private lastSweep;
    constructor(
    /** Max requests in window. */
    limit: number, 
    /** Window length ms. */
    windowMs: number);
    check(key: string, now?: number): RateLimitResult;
    /** True when `key` is at the limit — does not record a hit. */
    isLimited(key: string, now?: number): boolean;
    /** Test helper */
    reset(): void;
    private maybeSweep;
}
/**
 * Pre-auth flood guard per remote IP. Generous: one Woo host sends every
 * shopper's webhooks (checkout drafts update often during a sale).
 */
export declare const websiteIngestFloodByIpLimiter: SlidingWindowRateLimiter;
/** Wrong tokens per IP — token guessing is cut off long before it can succeed. */
export declare const websiteIngestInvalidTokenByIpLimiter: SlidingWindowRateLimiter;
/** Per authenticated store. Above this Woo gets 429; auto-sync recovers anything dropped. */
export declare const websiteIngestByStoreLimiter: SlidingWindowRateLimiter;
//# sourceMappingURL=website-ingest-rate-limit.d.ts.map