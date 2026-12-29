"use strict";
/**
 * Calendar-day bounds in a business time zone, independent of the server's TZ.
 * A "day" filter of 2026-09-30 in Asia/Dhaka must mean 00:00–23:59:59.999 Dhaka
 * time even when the API process runs in UTC.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BUSINESS_TIME_ZONE = void 0;
exports.isValidTimeZone = isValidTimeZone;
exports.resolveBusinessTimeZone = resolveBusinessTimeZone;
exports.zonedYmd = zonedYmd;
exports.zonedStartOfDay = zonedStartOfDay;
exports.zonedEndOfDay = zonedEndOfDay;
exports.parseClock = parseClock;
exports.zonedAtClock = zonedAtClock;
exports.addDays = addDays;
exports.parseCalendarDay = parseCalendarDay;
exports.resolveZonedDateFilter = resolveZonedDateFilter;
exports.dailyClockWindows = dailyClockWindows;
exports.applyClockToRange = applyClockToRange;
exports.DEFAULT_BUSINESS_TIME_ZONE = 'Asia/Dhaka';
const formatterCache = new Map();
function formatter(timeZone) {
    let f = formatterCache.get(timeZone);
    if (!f) {
        f = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
        formatterCache.set(timeZone, f);
    }
    return f;
}
function isValidTimeZone(timeZone) {
    if (!timeZone?.trim())
        return false;
    try {
        formatter(timeZone.trim());
        return true;
    }
    catch {
        return false;
    }
}
/** Requested zone if valid, else `LAAM_BUSINESS_TIMEZONE`, else Asia/Dhaka. */
function resolveBusinessTimeZone(requested) {
    if (isValidTimeZone(requested))
        return requested.trim();
    const fromEnv = process.env['LAAM_BUSINESS_TIMEZONE'];
    return isValidTimeZone(fromEnv) ? fromEnv.trim() : exports.DEFAULT_BUSINESS_TIME_ZONE;
}
function wallClockParts(instant, timeZone) {
    const parts = formatter(timeZone).formatToParts(new Date(instant));
    const get = (type) => Number(parts.find((p) => p.type === type)?.value);
    return {
        y: get('year'),
        m: get('month'),
        d: get('day'),
        h: get('hour'),
        min: get('minute'),
        s: get('second'),
    };
}
/** Zone offset (ms) at `instant`: local wall clock minus UTC. */
function offsetMs(instant, timeZone) {
    const p = wallClockParts(instant, timeZone);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    const wholeSecond = instant - (((instant % 1000) + 1000) % 1000);
    return asUtc - wholeSecond;
}
/** Calendar date of `instant` in `timeZone`. */
function zonedYmd(instant, timeZone) {
    const p = wallClockParts(instant.getTime(), timeZone);
    return { y: p.y, m: p.m, d: p.d };
}
/** UTC instant of local midnight starting this calendar day. */
function zonedStartOfDay(day, timeZone) {
    const guess = Date.UTC(day.y, day.m - 1, day.d);
    let t = guess - offsetMs(guess, timeZone);
    t = guess - offsetMs(t, timeZone);
    return new Date(t);
}
/** Last millisecond of this calendar day in `timeZone`. */
function zonedEndOfDay(day, timeZone) {
    return new Date(zonedStartOfDay(addDays(day, 1), timeZone).getTime() - 1);
}
/** `HH:mm` in 24-hour form. Rejects 12-hour text and seconds. */
function parseClock(raw) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw?.trim() ?? '');
    if (!match)
        return undefined;
    return { h: Number(match[1]), m: Number(match[2]) };
}
/** UTC instant of a wall-clock time on this calendar day. */
function zonedAtClock(day, timeZone, hour, minute, second = 0, ms = 0) {
    const whole = Date.UTC(day.y, day.m - 1, day.d, hour, minute, second);
    let t = whole - offsetMs(whole, timeZone);
    t = whole - offsetMs(t, timeZone);
    return new Date(t + ms);
}
function addDays(day, days) {
    const t = new Date(Date.UTC(day.y, day.m - 1, day.d + days));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
/**
 * `YYYY-MM-DD` is taken as a calendar day as-is; a full ISO timestamp is
 * mapped to its calendar day in `timeZone`.
 */
function parseCalendarDay(raw, timeZone) {
    const text = raw?.trim();
    if (!text)
        return undefined;
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (plain) {
        const day = { y: Number(plain[1]), m: Number(plain[2]), d: Number(plain[3]) };
        const check = new Date(Date.UTC(day.y, day.m - 1, day.d));
        return check.getUTCMonth() + 1 === day.m && check.getUTCDate() === day.d ? day : undefined;
    }
    const instant = new Date(text);
    return Number.isNaN(instant.getTime()) ? undefined : zonedYmd(instant, timeZone);
}
/**
 * Order-list style date filter: explicit from/to days win, else a named preset
 * relative to "today" in the business time zone.
 */
function resolveZonedDateFilter(opts, now = new Date()) {
    const tz = resolveBusinessTimeZone(opts.timeZone);
    const fromDay = parseCalendarDay(opts.dateFrom, tz);
    const toDay = parseCalendarDay(opts.dateTo, tz);
    if (fromDay || toDay) {
        return {
            ...(fromDay ? { gte: zonedStartOfDay(fromDay, tz) } : {}),
            ...(toDay ? { lte: zonedEndOfDay(toDay, tz) } : {}),
        };
    }
    const today = zonedYmd(now, tz);
    const span = (from, to) => ({
        gte: zonedStartOfDay(from, tz),
        lte: zonedEndOfDay(to, tz),
    });
    switch (opts.dateRange) {
        case 'today':
            return span(today, today);
        case 'yesterday': {
            const y = addDays(today, -1);
            return span(y, y);
        }
        case 'last_7':
            return span(addDays(today, -6), today);
        case 'last_30':
            return span(addDays(today, -29), today);
        case 'this_month':
            return span({ ...today, d: 1 }, today);
        case 'last_month': {
            const firstThis = { ...today, d: 1 };
            const lastPrev = addDays(firstThis, -1);
            return span({ ...lastPrev, d: 1 }, lastPrev);
        }
        case 'this_year':
            return span({ y: today.y, m: 1, d: 1 }, today);
        case 'last_year':
            return span({ y: today.y - 1, m: 1, d: 1 }, { y: today.y - 1, m: 12, d: 31 });
        default:
            return undefined;
    }
}
/**
 * Custom range only: one continuous span from the start day's clock
 * through the end day's clock. 22 Nov 22:00 → 23 Nov 17:00 is a single window.
 * The end minute is included through :59.999. Presets stay full calendar days.
 */
const MAX_DAILY_CLOCK_DAYS = 92;
/**
 * One window per calendar day. End minute 00 includes that whole hour
 * (10:00–17:00 keeps 17:00–17:59). A later minute stops at that minute.
 */
function dailyClockWindows(fromIso, toIso, timeFrom, timeTo, timeZone) {
    const tz = resolveBusinessTimeZone(timeZone);
    const fromDay = parseCalendarDay(fromIso, tz);
    const toDay = parseCalendarDay(toIso, tz);
    const start = parseClock(timeFrom);
    const end = parseClock(timeTo);
    if (!fromDay || !toDay || !start || !end || fromIso > toIso) {
        throw new Error('Choose a valid hourly range');
    }
    const startMin = start.h * 60 + start.m;
    const endMin = end.m === 0 ? end.h * 60 + 59 : end.h * 60 + end.m;
    if (startMin > endMin)
        throw new Error('End time is before the start time');
    const windows = [];
    let day = fromDay;
    for (let guard = 0; guard < MAX_DAILY_CLOCK_DAYS; guard += 1) {
        const iso = `${day.y}-${String(day.m).padStart(2, '0')}-${String(day.d).padStart(2, '0')}`;
        if (iso > toIso)
            break;
        windows.push({
            gte: zonedAtClock(day, tz, start.h, start.m, 0, 0),
            lte: end.m === 0
                ? zonedAtClock(day, tz, end.h, 59, 59, 999)
                : zonedAtClock(day, tz, end.h, end.m, 59, 999),
        });
        if (iso === toIso)
            return windows;
        day = addDays(day, 1);
    }
    throw new Error(`Hourly view can cover at most ${MAX_DAILY_CLOCK_DAYS} days`);
}
function applyClockToRange(range, opts) {
    if (!range || opts.dateRange !== 'custom')
        return range;
    const from = parseClock(opts.timeFrom);
    const to = parseClock(opts.timeTo);
    if (!from && !to)
        return range;
    const tz = resolveBusinessTimeZone(opts.timeZone);
    const startDay = range.gte ? zonedYmd(range.gte, tz) : undefined;
    const endDay = range.lte ? zonedYmd(range.lte, tz) : undefined;
    return {
        ...(startDay
            ? {
                gte: from
                    ? zonedAtClock(startDay, tz, from.h, from.m, 0, 0)
                    : range.gte,
            }
            : {}),
        ...(endDay
            ? {
                lte: to ? zonedAtClock(endDay, tz, to.h, to.m, 59, 999) : range.lte,
            }
            : {}),
    };
}
