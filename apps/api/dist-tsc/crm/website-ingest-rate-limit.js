"use strict";
/**
 * Lightweight sliding-window rate limiter for public website ingest.
 * In-process (per API instance). Edge/CDN rate limits can stack on top.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.websiteIngestByStoreLimiter = exports.websiteIngestInvalidTokenByIpLimiter = exports.websiteIngestFloodByIpLimiter = exports.SlidingWindowRateLimiter = void 0;
class SlidingWindowRateLimiter {
    constructor(
    /** Max requests in window. */
    limit, 
    /** Window length ms. */
    windowMs) {
        this.limit = limit;
        this.windowMs = windowMs;
        this.windows = new Map();
        this.lastSweep = Date.now();
    }
    check(key, now = Date.now()) {
        this.maybeSweep(now);
        const cutoff = now - this.windowMs;
        let state = this.windows.get(key);
        if (!state) {
            state = { hits: [] };
            this.windows.set(key, state);
        }
        state.hits = state.hits.filter((t) => t > cutoff);
        if (state.hits.length >= this.limit) {
            const oldest = state.hits[0] ?? now;
            const resetMs = oldest + this.windowMs - now;
            return {
                allowed: false,
                remaining: 0,
                resetMs: Math.max(0, resetMs),
                retryAfterSec: Math.max(1, Math.ceil(Math.max(0, resetMs) / 1000)),
            };
        }
        state.hits.push(now);
        return {
            allowed: true,
            remaining: Math.max(0, this.limit - state.hits.length),
            resetMs: this.windowMs,
        };
    }
    /** True when `key` is at the limit — does not record a hit. */
    isLimited(key, now = Date.now()) {
        const state = this.windows.get(key);
        if (!state)
            return false;
        const cutoff = now - this.windowMs;
        return state.hits.filter((t) => t > cutoff).length >= this.limit;
    }
    /** Test helper */
    reset() {
        this.windows.clear();
    }
    maybeSweep(now) {
        // Avoid unbounded growth if keys go idle
        if (now - this.lastSweep < this.windowMs)
            return;
        this.lastSweep = now;
        const cutoff = now - this.windowMs * 2;
        for (const [key, state] of this.windows) {
            state.hits = state.hits.filter((t) => t > cutoff);
            if (!state.hits.length)
                this.windows.delete(key);
        }
    }
}
exports.SlidingWindowRateLimiter = SlidingWindowRateLimiter;
/**
 * Pre-auth flood guard per remote IP. Generous: one Woo host sends every
 * shopper's webhooks (checkout drafts update often during a sale).
 */
exports.websiteIngestFloodByIpLimiter = new SlidingWindowRateLimiter(600, 60_000);
/** Wrong tokens per IP — token guessing is cut off long before it can succeed. */
exports.websiteIngestInvalidTokenByIpLimiter = new SlidingWindowRateLimiter(20, 10 * 60_000);
/** Per authenticated store. Above this Woo gets 429; auto-sync recovers anything dropped. */
exports.websiteIngestByStoreLimiter = new SlidingWindowRateLimiter(600, 60_000);
