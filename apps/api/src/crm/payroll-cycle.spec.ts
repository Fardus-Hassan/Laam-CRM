import { payrollPeriodBounds, payrollYearMonthForDate } from '@laam/types';

describe('payroll pay cycle', () => {
  it('keeps the calendar month when the cycle starts on the 1st', () => {
    expect(payrollPeriodBounds('2026-02', 1)).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      days: 28,
    });
    expect(payrollYearMonthForDate('2026-10-31', 1)).toBe('2026-10');
  });

  it('runs 26th to 25th, named after the end month', () => {
    expect(payrollPeriodBounds('2026-10', 26)).toEqual({
      from: '2026-09-26',
      to: '2026-10-25',
      days: 30,
    });
    expect(payrollPeriodBounds('2026-03', 26)).toEqual({
      from: '2026-02-26',
      to: '2026-03-25',
      days: 28,
    });
  });

  it('rolls over the year', () => {
    expect(payrollPeriodBounds('2027-01', 26)).toEqual({
      from: '2026-12-26',
      to: '2027-01-25',
      days: 31,
    });
    expect(payrollYearMonthForDate('2026-12-26', 26)).toBe('2027-01');
    expect(payrollYearMonthForDate('2026-12-25', 26)).toBe('2026-12');
  });

  it('clamps start days outside 1 to 28', () => {
    expect(payrollPeriodBounds('2026-10', 31)).toEqual(payrollPeriodBounds('2026-10', 28));
    expect(payrollPeriodBounds('2026-10', 0)).toEqual(payrollPeriodBounds('2026-10', 1));
  });
});
