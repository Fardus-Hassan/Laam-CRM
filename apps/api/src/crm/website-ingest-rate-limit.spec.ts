import { SlidingWindowRateLimiter } from './website-ingest-rate-limit';

describe('SlidingWindowRateLimiter', () => {
  it('blocks after the limit and frees the slot when the window passes', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000);
    expect(limiter.check('k', 0).allowed).toBe(true);
    expect(limiter.check('k', 10).allowed).toBe(true);
    expect(limiter.check('k', 20).allowed).toBe(false);
    expect(limiter.check('k', 1_011).allowed).toBe(true);
  });

  it('isLimited reports without recording a hit', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000);
    expect(limiter.isLimited('ip', 0)).toBe(false);
    limiter.check('ip', 0);
    expect(limiter.isLimited('ip', 5)).toBe(false);
    expect(limiter.isLimited('ip', 5)).toBe(false);
    limiter.check('ip', 10);
    expect(limiter.isLimited('ip', 20)).toBe(true);
    expect(limiter.isLimited('ip', 1_011)).toBe(false);
  });
});
