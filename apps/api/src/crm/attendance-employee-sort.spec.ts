import { compareEmployeeIds } from './attendance.service';

const emp = (employeeCode: string | null, devicePin: string, name = 'A') => ({
  employeeCode,
  devicePin,
  name,
});

describe('compareEmployeeIds', () => {
  it('sorts Employee IDs naturally with blanks last', () => {
    const rows = [
      emp('EMP-10', '5'),
      emp(null, '2'),
      emp('EMP-2', '9'),
      emp('emp-1', '7'),
      emp('  ', '1'),
    ];
    rows.sort((a, b) => compareEmployeeIds(a, b));
    expect(rows.map((r) => r.employeeCode ?? `pin:${r.devicePin}`)).toEqual([
      'emp-1',
      'EMP-2',
      'EMP-10',
      '  ',
      'pin:2',
    ]);
  });

  it('reverses IDs on desc but keeps blanks last', () => {
    const rows = [emp('2', '1'), emp(null, '3'), emp('10', '2')];
    rows.sort((a, b) => compareEmployeeIds(a, b, 'desc'));
    expect(rows.map((r) => r.employeeCode)).toEqual(['10', '2', null]);
  });
});
