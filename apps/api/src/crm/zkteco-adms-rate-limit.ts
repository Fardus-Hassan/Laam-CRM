/**
 * Rate limits for public ZKTeco ADMS /iclock endpoints.
 * Keep device-friendly: callers should still return HTTP 200 when limited.
 */
import { SlidingWindowRateLimiter } from './website-ingest-rate-limit';

/** ~180 req / min per device serial (normal push + heartbeats). */
export const admsBySerialLimiter = new SlidingWindowRateLimiter(180, 60_000);

/** ~240 req / min per remote IP (multi-device NAT). */
export const admsByIpLimiter = new SlidingWindowRateLimiter(240, 60_000);
