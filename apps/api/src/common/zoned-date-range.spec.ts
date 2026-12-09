import {
  applyClockToRange,
  dailyClockWindows,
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

  it('custom range runs from the start clock through the end clock', () => {
    const range = applyClockToRange(
      resolveZonedDateFilter({
        dateRange: 'custom',
        dateFrom: '2026-11-22',
        dateTo: '2026-11-23',
        timeZone: 'Asia/Dhaka',
      }),
      {
        dateRange: 'custom',
        timeFrom: '22:00',
        timeTo: '17:00',
        timeZone: 'Asia/Dhaka',
      },
    )!;
    expect(range.gte!.toISOString()).toBe('2026-11-22T16:00:00.000Z');
    expect(range.lte!.toISOString()).toBe('2026-11-23T11:00:59.999Z');
    const inside = (iso: string) => {
      const at = new Date(iso);
      return at >= range.gte! && at <= range.lte!;
    };
    expect(inside('2026-11-22T15:30:00.000Z')).toBe(false);
    expect(inside('2026-11-22T16:15:00.000Z')).toBe(true);
    expect(inside('2026-11-22T19:00:00.000Z')).toBe(true);
    expect(inside('2026-11-23T10:50:00.000Z')).toBe(true);
    expect(inside('2026-11-23T11:10:00.000Z')).toBe(false);
  });

  it('does not apply a clock to named presets', () => {
    const now = new Date('2026-09-29T19:00:00.000Z');
    const today = resolveZonedDateFilter(
      { dateRange: 'today', timeZone: 'Asia/Dhaka' },
      now,
    )!;
    expect(
      applyClockToRange(today, {
        dateRange: 'today',
        timeFrom: '22:00',
        timeTo: '17:00',
        timeZone: 'Asia/Dhaka',
      }),
    ).toEqual(today);
  });

  it('parses 24-hour clocks only', () => {
    expect(parseClock('12:00')).toEqual({ h: 12, m: 0 });
    expect(parseClock('17:05')).toEqual({ h: 17, m: 5 });
    expect(parseClock('12:00 PM')).toBeUndefined();
    expect(parseClock('24:00')).toBeUndefined();
  });

  it('repeats 10:00–17:00 on each Dhaka day, including the 5pm hour', () => {
    const windows = dailyClockWindows('2026-12-08', '2026-12-09', '10:00', '17:00', 'Asia/Dhaka');
    expect(windows).toHaveLength(2);
    expect(windows[0]!.gte.toISOString()).toBe('2026-12-08T04:00:00.000Z');
    expect(windows[0]!.lte.toISOString()).toBe('2026-12-08T11:59:59.999Z');
    expect(windows[1]!.gte.toISOString()).toBe('2026-12-09T04:00:00.000Z');
    expect(windows[1]!.lte.toISOString()).toBe('2026-12-09T11:59:59.999Z');
  });

  it('falls back to the business zone for unknown input', () => {
    expect(resolveBusinessTimeZone('Mars/Base')).toBe(
      process.env['LAAM_BUSINESS_TIMEZONE'] || 'Asia/Dhaka',
    );
    expect(resolveBusinessTimeZone('Europe/London')).toBe('Europe/London');
  });
});
