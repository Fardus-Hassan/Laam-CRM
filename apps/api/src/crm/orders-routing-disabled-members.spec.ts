import { excludeDisabledMembers } from './orders.service';

describe('excludeDisabledMembers', () => {
  const pool = [
    { id: 'a', name: 'Alif' },
    { id: 'b', name: 'Bina' },
    { id: 'c', name: 'Cara' },
  ];

  it('keeps everyone when nobody is turned off', () => {
    expect(excludeDisabledMembers(pool, undefined)).toEqual(pool);
    expect(excludeDisabledMembers(pool, [])).toEqual(pool);
  });

  it('drops members turned off on Assignment routing', () => {
    expect(excludeDisabledMembers(pool, ['b']).map((m) => m.id)).toEqual(['a', 'c']);
  });

  it('returns an empty pool when every member is off', () => {
    expect(excludeDisabledMembers(pool, ['a', 'b', 'c'])).toEqual([]);
  });
});
