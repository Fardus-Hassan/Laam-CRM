"use strict";
/** Delayed SMS schedule. All calendar math is Bangladesh time (no DST, UTC+6). */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SMS_FOLLOWUP_SEND_CAP = exports.SMS_FOLLOWUP_TICK_MS = exports.SMS_FOLLOWUP_CATCHUP_DAYS = exports.SMS_FOLLOWUP_TIMEZONE = void 0;
exports.smsFollowupEnabled = smsFollowupEnabled;
exports.dhakaStamp = dhakaStamp;
exports.addCalendarDays = addCalendarDays;
exports.dhakaDayStartUtc = dhakaDayStartUtc;
exports.followupEntryWindow = followupEntryWindow;
exports.followupShouldSend = followupShouldSend;
exports.SMS_FOLLOWUP_TIMEZONE = 'Asia/Dhaka';
/** A run that misses the send hour still goes out the next day, then stops. */
exports.SMS_FOLLOWUP_CATCHUP_DAYS = 1;
exports.SMS_FOLLOWUP_TICK_MS = 15 * 60_000;
/** How many texts one rule may send in a single pass, so the API stays responsive. */
exports.SMS_FOLLOWUP_SEND_CAP = 100;
const DHAKA_OFFSET_MS = 6 * 60 * 60_000;
function smsFollowupEnabled(env = process.env) {
    const flag = (env['LAAM_SMS_FOLLOWUP'] ?? '').trim().toLowerCase();
    return env['NODE_ENV'] !== 'test' && flag !== '0' && flag !== 'false';
}
function dhakaStamp(now) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: exports.SMS_FOLLOWUP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(now);
    const read = (type) => parts.find((part) => part.type === type)?.value ?? '';
    const hour = Number(read('hour'));
    return {
        date: `${read('year')}-${read('month')}-${read('day')}`,
        hour: hour === 24 ? 0 : hour,
    };
}
/** Add calendar days to a YYYY-MM-DD date. */
function addCalendarDays(ymd, days) {
    const [year, month, day] = ymd.split('-').map(Number);
    const next = new Date(Date.UTC(year, month - 1, day + days));
    const y = next.getUTCFullYear();
    const m = String(next.getUTCMonth() + 1).padStart(2, '0');
    const d = String(next.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
/** 00:00 in Dhaka, as a UTC instant. */
function dhakaDayStartUtc(ymd) {
    const [year, month, day] = ymd.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - DHAKA_OFFSET_MS);
}
/**
 * Status-entry instants that are due today or still inside the one-day catch-up.
 * `end` is exclusive.
 */
function followupEntryWindow(now, daysAfter) {
    const today = dhakaStamp(now).date;
    const dueTodayEntry = addCalendarDays(today, -daysAfter);
    const oldestEntry = addCalendarDays(dueTodayEntry, -exports.SMS_FOLLOWUP_CATCHUP_DAYS);
    return {
        start: dhakaDayStartUtc(oldestEntry),
        end: dhakaDayStartUtc(addCalendarDays(dueTodayEntry, 1)),
    };
}
/** True when this status entry should be texted at `now`. */
function followupShouldSend(input) {
    const entered = dhakaStamp(input.statusEnteredAt).date;
    const due = addCalendarDays(entered, input.daysAfter);
    const nowStamp = dhakaStamp(input.now);
    if (due === nowStamp.date)
        return nowStamp.hour >= input.sendHour;
    const yesterday = addCalendarDays(nowStamp.date, -1);
    return due === yesterday;
}
