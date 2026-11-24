import {
  buildTimeOfDayWindows,
  parseCalendarDay,
  parseClock,
  resolveBusinessTimeZone,
  resolveZonedDateFilter,
  zonedEndOfDay,
  zonedStartOfDay,
} from './zoned-date-range';

describe('zoned date range', () => {
  it('maps a Dhaka calendar day to 18:00Z previous day → 17:59:59.999Z', () => {
    const day = { y: 2026, m: 9, d: 30 };
    expect(zonedStartOfDay(day, 'Asia/Dhaka').toISOString()).toBe('2026-09-29T18:00:00.000Z');
    expect(zonedEndOfDay(day, 'Asia/Dhaka').toISOString()).toBe('2026-09-30T17:59:59.999Z');
  });

  it('includes a 02:00 Dhaka order in that day (the reported bug)', () => {
    const range = resolveZonedDateFilter({
      dateRange: 'custom',
      dateFrom: '2026-09-30',
      dateTo: '2026-09-30',
      timeZone: 'Asia/Dhaka',
    })!;
    const nightOrder = new Date('2026-09-29T20:00:00.000Z');
    expect(nightOrder >= range.gte! && nightOrder <= range.lte!).toBe(true);
    const nextMorning = new Date('2026-09-30T19:00:00.000Z');
    expect(nextMorning <= range.lte!).toBe(false);
  });

  it('handles DST zones', () => {
    const day = { y: 2026, m: 3, d: 8 };
    expect(zonedStartOfDay(day, 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(zonedEndOfDay(day, 'America/New_York').toISOString()).toBe('2026-03-09T03:59:59.999Z');
  });

  it('resolves presets against today in the zone, not the server', () => {
    // 2026-09-30 01:00 Dhaka = 2026-09-29 19:00 UTC
    const now = new Date('2026-09-29T19:00:00.000Z');
    const today = resolveZonedDateFilter({ dateRange: 'today', timeZone: 'Asia/Dhaka' }, now)!;
    expect(today.gte!.toISOString()).toBe('2026-09-29T18:00:00.000Z');
    const lastMonth = resolveZonedDateFilter({ dateRange: 'last_month', timeZone: 'Asia/Dhaka' }, now)!;
    expect(lastMonth.gte!.toISOString()).toBe('2026-07-31T18:00:00.000Z');
    expect(lastMonth.lte!.toISOString()).toBe('2026-08-31T17:59:59.999Z');
    expect(resolveZonedDateFilter({ dateRange: 'all_time' }, now)).toBeUndefined();
  });

  it('parses plain days, ISO timestamps and rejects junk', () => {
    expect(parseCalendarDay('2026-02-30', 'Asia/Dhaka')).toBeUndefined();
    expect(parseCalendarDay('nope', 'Asia/Dhaka')).toBeUndefined();
    expect(parseCalendarDay('2026-09-29T19:00:00.000Z', 'Asia/Dhaka')).toEqual({ y: 2026, m: 9, d: 30 });
  });

  it('keeps 12:00–17:00 Dhaka on every day of last 7', () => {
    const now = new Date('2026-09-29T19:00:00.000Z');
    const span = resolveZonedDateFilter(
      { dateRange: 'last_7', timeZone: 'Asia/Dhaka' },
      now,
    )!;
    const windows = buildTimeOfDayWindows({
      start: span.gte!,
      end: span.lte!,
      timeZone: 'Asia/Dhaka',
      from: { h: 12, m: 0 },
      to: { h: 17, m: 0 },
    });
    expect(windows).toHaveLength(7);
    const last = windows[6]!;
    expect(last.gte.toISOString()).toBe('2026-09-30T06:00:00.000Z');
    expect(last.lte.toISOString()).toBe('2026-09-30T11:00:59.999Z');
    const inside = (iso: string) => {
      const at = new Date(iso);
      return at >= last.gte && at <= last.lte;
    };
    expect(inside('2026-09-30T06:00:00.000Z')).toBe(true);
    expect(inside('2026-09-30T05:59:00.000Z')).toBe(false);
    expect(inside('2026-09-30T11:00:30.000Z')).toBe(true);
    expect(inside('2026-09-30T11:01:00.000Z')).toBe(false);
    expect(windows[0]!.gte.toISOString()).toBe('2026-09-24T06:00:00.000Z');
  });

  it('splits a clock range that crosses midnight', () => {
    const day = resolveZonedDateFilter({
      dateRange: 'custom',
      dateFrom: '2026-09-30',
      dateTo: '2026-09-30',
      timeZone: 'Asia/Dhaka',
    })!;
    const windows = buildTimeOfDayWindows({
      start: day.gte!,
      end: day.lte!,
      timeZone: 'Asia/Dhaka',
      from: { h: 22, m: 0 },
      to: { h: 2, m: 0 },
    });
    expect(windows).toHaveLength(2);
    const at = (iso: string) => {
      const instant = new Date(iso);
      return windows.some((window) => instant >= window.gte && instant <= window.lte);
    };
    expect(at('2026-09-29T19:30:00.000Z')).toBe(true);
    expect(at('2026-09-30T16:30:00.000Z')).toBe(true);
    expect(at('2026-09-30T09:00:00.000Z')).toBe(false);
  });

  it('parses 24-hour clocks only', () => {
    expect(parseClock('12:00')).toEqual({ h: 12, m: 0 });
    expect(parseClock('17:05')).toEqual({ h: 17, m: 5 });
    expect(parseClock('12:00 PM')).toBeUndefined();
    expect(parseClock('24:00')).toBeUndefined();
  });

  it('falls back to the business zone for unknown input', () => {
    expect(resolveBusinessTimeZone('Mars/Base')).toBe(
      process.env['LAAM_BUSINESS_TIMEZONE'] || 'Asia/Dhaka',
    );
    expect(resolveBusinessTimeZone('Europe/London')).toBe('Europe/London');
  });
});
