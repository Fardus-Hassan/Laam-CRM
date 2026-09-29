/**
 * Lightweight sliding-window rate limiter for public website ingest.
 * In-process (per API instance). Edge/CDN rate limits can stack on top.
 */

export type RateLimitResult =
  | { allowed: true; remaining: number; resetMs: number }
  | { allowed: false; remaining: 0; resetMs: number; retryAfterSec: number };

type WindowState = {
  hits: number[];
};

export class SlidingWindowRateLimiter {
  private readonly windows = new Map<string, WindowState>();
  private lastSweep = Date.now();

  constructor(
    /** Max requests in window. */
    private readonly limit: number,
    /** Window length ms. */
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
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
  isLimited(key: string, now = Date.now()): boolean {
    const state = this.windows.get(key);
    if (!state) return false;
    const cutoff = now - this.windowMs;
    return state.hits.filter((t) => t > cutoff).length >= this.limit;
  }

  /** Test helper */
  reset() {
    this.windows.clear();
  }

  private maybeSweep(now: number) {
    // Avoid unbounded growth if keys go idle
    if (now - this.lastSweep < this.windowMs) return;
    this.lastSweep = now;
    const cutoff = now - this.windowMs * 2;
    for (const [key, state] of this.windows) {
      state.hits = state.hits.filter((t) => t > cutoff);
      if (!state.hits.length) this.windows.delete(key);
    }
  }
}

/**
 * Pre-auth flood guard per remote IP. Generous: one Woo host sends every
 * shopper's webhooks (checkout drafts update often during a sale).
 */
export const websiteIngestFloodByIpLimiter = new SlidingWindowRateLimiter(600, 60_000);

/** Wrong tokens per IP — token guessing is cut off long before it can succeed. */
export const websiteIngestInvalidTokenByIpLimiter = new SlidingWindowRateLimiter(20, 10 * 60_000);

/** Per authenticated store. Above this Woo gets 429; auto-sync recovers anything dropped. */
export const websiteIngestByStoreLimiter = new SlidingWindowRateLimiter(600, 60_000);
