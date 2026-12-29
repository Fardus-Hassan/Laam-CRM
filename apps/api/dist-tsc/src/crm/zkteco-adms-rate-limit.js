"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.admsByIpLimiter = exports.admsBySerialLimiter = void 0;
/**
 * Rate limits for public ZKTeco ADMS /iclock endpoints.
 * Keep device-friendly: callers should still return HTTP 200 when limited.
 */
const website_ingest_rate_limit_1 = require("./website-ingest-rate-limit");
/** ~180 req / min per device serial (normal push + heartbeats). */
exports.admsBySerialLimiter = new website_ingest_rate_limit_1.SlidingWindowRateLimiter(180, 60_000);
/** ~240 req / min per remote IP (multi-device NAT). */
exports.admsByIpLimiter = new website_ingest_rate_limit_1.SlidingWindowRateLimiter(240, 60_000);
