/**
 * Rate limits for public ZKTeco ADMS /iclock endpoints.
 * Keep device-friendly: callers should still return HTTP 200 when limited.
 */
import { SlidingWindowRateLimiter } from './website-ingest-rate-limit';
/** ~180 req / min per device serial (normal push + heartbeats). */
export declare const admsBySerialLimiter: SlidingWindowRateLimiter;
/** ~240 req / min per remote IP (multi-device NAT). */
export declare const admsByIpLimiter: SlidingWindowRateLimiter;
//# sourceMappingURL=zkteco-adms-rate-limit.d.ts.map