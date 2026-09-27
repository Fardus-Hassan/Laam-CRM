import { groupPreferences, preferenceDay, preferenceOn } from './roster-preference.util';

// 2026-10-02 is a Friday, 2026-10-03 Saturday, 2026-10-06 Tuesday.
const ctx = { weekendDays: [5, 6], fallbackStart: '10:00', fallbackEnd: '19:00' };
const morning = {
  id: 's1',
  name: 'Morning',
  code: 'morning',
  startTime: '09:00',
  endTime: '17:00',
  color: null,
};

describe('preferenceOn', () => {
  const rows = [{ effectiveFrom: '2026-10-01' }, { effectiveFrom: '2026-10-10' }];

  it('picks the latest row that has started', () => {
    expect(preferenceOn(rows, '2026-09-30')).toBeNull();
    expect(preferenceOn(rows, '2026-10-01')).toBe(rows[0]);
    expect(preferenceOn(rows, '2026-10-09')).toBe(rows[0]);
    expect(preferenceOn(rows, '2026-10-10')).toBe(rows[1]);
  });
});

describe('preferenceDay', () => {
  it('no pick or an empty pick keeps office rules', () => {
    expect(preferenceDay(null, '2026-10-06', ctx)).toBeNull();
    expect(preferenceDay({ offDays: [], shiftTemplate: null }, '2026-10-06', ctx)).toBeNull();
  });

  it('shift only: shift hours on working days, office weekend untouched', () => {
    const pref = { offDays: [], shiftTemplate: morning };
    expect(preferenceDay(pref, '2026-10-06', ctx)).toEqual({
      isOff: false,
      startTime: '09:00',
      endTime: '17:00',
      shift: morning,
    });
    expect(preferenceDay(pref, '2026-10-02', ctx)).toBeNull();
  });

  it('own off days replace the office weekend', () => {
    const pref = { offDays: [2], shiftTemplate: null };
    expect(preferenceDay(pref, '2026-10-06', ctx)).toEqual({ isOff: true });
    // Friday is now a working day with office hours.
    expect(preferenceDay(pref, '2026-10-02', ctx)).toEqual({
      isOff: false,
      startTime: '10:00',
      endTime: '19:00',
      shift: null,
    });
  });

  it('shift + off days together', () => {
    const pref = { offDays: [2, 3], shiftTemplate: morning };
    expect(preferenceDay(pref, '2026-10-06', ctx)).toEqual({ isOff: true });
    expect(preferenceDay(pref, '2026-10-03', ctx)).toMatchObject({
      isOff: false,
      startTime: '09:00',
    });
  });
});

describe('groupPreferences', () => {
  it('groups per employee sorted by start date', () => {
    const grouped = groupPreferences([
      { employeeId: 'a', effectiveFrom: '2026-10-05' },
      { employeeId: 'b', effectiveFrom: '2026-10-01' },
      { employeeId: 'a', effectiveFrom: '2026-10-01' },
    ]);
    expect(grouped.get('a')!.map((r) => r.effectiveFrom)).toEqual(['2026-10-01', '2026-10-05']);
    expect(grouped.get('b')).toHaveLength(1);
  });
});
