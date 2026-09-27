import {
  countLeaveWorkingDays,
  countLeaveWorkingDaysByYear,
  daysByYearFromJson,
  daysByYearToJson,
  leaveDayPartsConflict,
  sumDaysByYear,
} from './leave.util';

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
