import {
  countLeaveWorkingDays,
  countSelectedWorkingDaysByYear,
  normalizeSelectedDates,
  proratedYearEntitlement,
  countLeaveWorkingDaysByYear,
  daysByYearFromJson,
  daysByYearToJson,
  leaveDayPartsConflict,
  listLeaveWorkingDates,
  lwpDateSet,
  normalizeWithoutPayDays,
  paidDaysByYear,
  paidLeaveDays,
  sumDaysByYear,
} from './leave.util';

describe('proratedYearEntitlement', () => {
  it('floors a November joiner to whole days', () => {
    expect(proratedYearEntitlement(10, '2026-11-15', 2026)).toBe(1);
    expect(proratedYearEntitlement(14, '2026-11-01', 2026)).toBe(2);
  });

  it('gives the full year when they joined earlier', () => {
    expect(proratedYearEntitlement(10, '2024-03-01', 2026)).toBe(10);
    expect(proratedYearEntitlement(18, null, 2026)).toBe(18);
  });
});

describe('countLeaveWorkingDays', () => {
  it('excludes Fri/Sat weekends by default BD policy', () => {
    // 2026-09-10 Thu … 2026-09-14 Mon → Thu,Sun,Mon = 3 (Fri Sat off)
    const days = countLeaveWorkingDays('2026-09-10', '2026-09-14', [5, 6], []);
    expect(days).toBe(3);
  });

  it('excludes holidays', () => {
    const days = countLeaveWorkingDays(
      '2026-09-10',
      '2026-09-14',
      [5, 6],
      ['2026-09-13'],
    );
    expect(days).toBe(2);
  });

  it('counts a settings holiday only when the roster board shows a shift', () => {
    const days = countLeaveWorkingDays(
      '2026-09-11',
      '2026-09-12',
      [5, 6],
      ['2026-09-12'],
      ['2026-09-12'],
    );
    expect(days).toBe(1);
  });

  it('keeps a settings holiday closed when the roster board has no shift', () => {
    const days = countLeaveWorkingDays(
      '2026-09-12',
      '2026-09-12',
      [5, 6],
      ['2026-09-12'],
    );
    expect(days).toBe(0);
  });

  it('uses a per-date rest check (employee roster / own off days)', () => {
    // Own off day Mon only: Thu, Fri, Sat, Sun count; Mon 14th doesn't → 4
    const days = countLeaveWorkingDays(
      '2026-09-10',
      '2026-09-14',
      (date) => date === '2026-09-14',
      [],
    );
    expect(days).toBe(4);
  });
});

describe('leaveDayPartsConflict', () => {
  it('allows AM + PM on the same day', () => {
    expect(leaveDayPartsConflict('am', 'pm')).toBe(false);
    expect(leaveDayPartsConflict('pm', 'am')).toBe(false);
  });

  it('blocks full against anything and same half-day', () => {
    expect(leaveDayPartsConflict('full', 'am')).toBe(true);
    expect(leaveDayPartsConflict('pm', 'full')).toBe(true);
    expect(leaveDayPartsConflict('am', 'am')).toBe(true);
    expect(leaveDayPartsConflict('full', 'full')).toBe(true);
  });
});

describe('countLeaveWorkingDaysByYear', () => {
  it('splits Dec→Jan across calendar years', () => {
    // 2025-12-28 Sun … 2026-01-01 Thu; Fri/Sat off →
    // 2025: Sun28 Mon29 Tue30 Wed31 = 4; 2026: Thu Jan1 = 1
    const byYear = countLeaveWorkingDaysByYear(
      '2025-12-28',
      '2026-01-01',
      [5, 6],
      [],
    );
    expect(byYear.get(2025)).toBe(4);
    expect(byYear.get(2026)).toBe(1);
    expect(countLeaveWorkingDays('2025-12-28', '2026-01-01', [5, 6], [])).toBe(5);
  });
});

describe('daysByYear JSON freeze', () => {
  it('round-trips Map ↔ JSON for revoke integrity', () => {
    const map = new Map<number, number>([
      [2025, 4],
      [2026, 1],
    ]);
    const json = daysByYearToJson(map);
    expect(json).toEqual({ '2025': 4, '2026': 1 });
    expect(sumDaysByYear(daysByYearFromJson(json)!)).toBe(5);
    expect(daysByYearFromJson(null)).toBeNull();
    expect(daysByYearFromJson({})).toBeNull();
  });
});

describe('normalizeWithoutPayDays', () => {
  it('accepts 0.5 steps and rejects bad values', () => {
    expect(normalizeWithoutPayDays(0)).toBe(0);
    expect(normalizeWithoutPayDays(1.5)).toBe(1.5);
    expect(normalizeWithoutPayDays(2)).toBe(2);
    expect(normalizeWithoutPayDays(1.25)).toBeNull();
    expect(normalizeWithoutPayDays(-1)).toBeNull();
    expect(normalizeWithoutPayDays('x')).toBeNull();
  });
});

describe('paidLeaveDays', () => {
  it('5 total − 3 LWP → 2 charged', () => {
    expect(paidLeaveDays(5, 3)).toBe(2);
    expect(paidLeaveDays(5, 0)).toBe(5);
    expect(paidLeaveDays(5, 8)).toBe(0);
    expect(paidLeaveDays(2.5, 0.5)).toBe(2);
  });
});

describe('paidDaysByYear', () => {
  it('charges only paid days to leave balance (5 total, 3 without pay → 2)', () => {
    const byYear = new Map<number, number>([[2026, 5]]);
    const paid = paidDaysByYear(byYear, 3);
    expect(sumDaysByYear(paid)).toBe(2);
    expect(paid.get(2026)).toBe(2);
  });

  it('all without pay → nothing charged to leave type', () => {
    const byYear = new Map<number, number>([[2026, 5]]);
    expect(sumDaysByYear(paidDaysByYear(byYear, 5))).toBe(0);
    expect(sumDaysByYear(paidDaysByYear(byYear, 8))).toBe(0);
  });

  it('carves unpaid from later year first across Dec–Jan', () => {
    const byYear = new Map<number, number>([
      [2025, 4],
      [2026, 1],
    ]);
    const paid = paidDaysByYear(byYear, 2);
    expect(paid.get(2026)).toBeUndefined();
    expect(paid.get(2025)).toBe(3);
    expect(sumDaysByYear(paid)).toBe(3);
  });

  it('supports half-day LWP', () => {
    const byYear = new Map<number, number>([[2026, 2]]);
    expect(sumDaysByYear(paidDaysByYear(byYear, 0.5))).toBe(1.5);
  });
});

describe('countSelectedWorkingDaysByYear', () => {
  it('counts only the picked dates and skips Friday and Saturday', () => {
    expect(normalizeSelectedDates(['2026-12-12', '2026-12-10', '2026-12-10'])).toEqual([
      '2026-12-10',
      '2026-12-12',
    ]);
    const byYear = countSelectedWorkingDaysByYear(
      ['2026-12-10', '2026-12-11', '2026-12-14'],
      [5, 6],
      [],
    );
    // Thu 10 and Mon 14; Fri 11 is weekend
    expect(byYear.get(2026)).toBe(2);
  });
});

describe('lwpDateSet', () => {
  it('marks last working days as LWP', () => {
    const dates = listLeaveWorkingDates(
      '2026-09-10',
      '2026-09-14',
      [5, 6],
      [],
    );
    // Thu,Sun,Mon
    expect(dates).toEqual(['2026-09-10', '2026-09-13', '2026-09-14']);
    const lwp = lwpDateSet(dates, 2);
    expect([...lwp].sort()).toEqual(['2026-09-13', '2026-09-14']);
  });
});
