"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HOLD_IN_CHUNK = exports.HOLD_WORKFLOW_LOCK_ID = exports.HOLD_WORKFLOW_LOCK_CLASS = exports.EOD_HOUR_DHAKA = exports.HOLD_SCAN_MS = exports.BD_OFFSET_MS = void 0;
exports.chunkArray = chunkArray;
exports.dhakaYmd = dhakaYmd;
exports.dhakaHour = dhakaHour;
exports.utcDateOnlyFromYmd = utcDateOnlyFromYmd;
exports.addDaysToYmd = addDaysToYmd;
exports.isFollowUpDueOnOrBefore = isFollowUpDueOnOrBefore;
exports.shouldRunEodRevert = shouldRunEodRevert;
/** Bangladesh (UTC+6) — day boundaries for hold follow-up automation. */
exports.BD_OFFSET_MS = 6 * 60 * 60 * 1000;
exports.HOLD_SCAN_MS = 15 * 60 * 1000;
exports.EOD_HOUR_DHAKA = 23;
/** Postgres advisory lock keys — unique to this job across API instances. */
exports.HOLD_WORKFLOW_LOCK_CLASS = 88420124;
exports.HOLD_WORKFLOW_LOCK_ID = 17;
/**
 * Max ids per Prisma `in: […]` clause. Postgres prepared statements cap bind
 * variables at 32767; stay well under that for headroom.
 */
exports.HOLD_IN_CHUNK = 5_000;
/** Split an array into fixed-size chunks (last chunk may be smaller). */
function chunkArray(items, size) {
    const chunkSize = Math.max(1, Math.floor(size));
    if (items.length === 0)
        return [];
    const out = [];
    for (let i = 0; i < items.length; i += chunkSize) {
        out.push(items.slice(i, i + chunkSize));
    }
    return out;
}
function dhakaYmd(now = new Date()) {
    const d = new Date(now.getTime() + exports.BD_OFFSET_MS);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function dhakaHour(now = new Date()) {
    return new Date(now.getTime() + exports.BD_OFFSET_MS).getUTCHours();
}
/** Calendar YMD stored as UTC midnight (matches OrdersService.parseFollowUpDateOrThrow). */
function utcDateOnlyFromYmd(ymd) {
    const [y, m, d] = ymd.split('-').map((part) => Number.parseInt(part, 10));
    return new Date(Date.UTC(y, m - 1, d));
}
function addDaysToYmd(ymd, days) {
    const base = utcDateOnlyFromYmd(ymd);
    const next = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}
/** Due = schedule on/before today's Dhaka calendar date (inclusive). */
function isFollowUpDueOnOrBefore(scheduleUtcMidnight, todayYmd) {
    return scheduleUtcMidnight.getTime() <= utcDateOnlyFromYmd(todayYmd).getTime();
}
function shouldRunEodRevert(now = new Date(), lastEodYmd) {
    const ymd = dhakaYmd(now);
    return dhakaHour(now) >= exports.EOD_HOUR_DHAKA && lastEodYmd !== ymd;
}
