import { lateCutAmounts, latePolicyLine, buildLateSms } from './late-sms.util';

const settings = {
  deductionBase: 'basic' as const,
  lateEveryDays: 3,
  lateDeductDays: 1,
};

describe('late SMS amounts', () => {
  const salary = {
    basicBdt: 26000,
    allowancesBdt: 0,
    expectedWorkingDays: 26,
    latePenaltyFlatBdt: 0,
    settings,
  };

  it('cuts nothing before the policy threshold', () => {
    expect(lateCutAmounts({ ...salary, lateCount: 2 })).toEqual({
      totalBdt: 0,
      thisLateBdt: 0,
    });
  });

  it('cuts one pay-day on the 3rd late and keeps that total on the 4th', () => {
    expect(lateCutAmounts({ ...salary, lateCount: 3 })).toEqual({
      totalBdt: 1000,
      thisLateBdt: 1000,
    });
    expect(lateCutAmounts({ ...salary, lateCount: 4 })).toEqual({
      totalBdt: 1000,
      thisLateBdt: 0,
    });
  });

  it('uses a flat taka amount per late day when the employee has one', () => {
    expect(
      lateCutAmounts({
        ...salary,
        latePenaltyFlatBdt: 50,
        lateCount: 2,
      }),
    ).toEqual({ totalBdt: 100, thisLateBdt: 50 });
  });
});

describe('late SMS text', () => {
  it('describes the org rule', () => {
    expect(latePolicyLine({ ...settings, flatPerLateBdt: 0 })).toBe(
      'Every 3 late days, 1 day of basic salary is cut.',
    );
    expect(
      latePolicyLine({ ...settings, flatPerLateBdt: 50, lateEveryDays: 3, lateDeductDays: 1 }),
    ).toContain('Tk 50');
  });

  it('fills the amount and warns when salary is missing but a cut is due', () => {
    const text = buildLateSms({
      template: 'Late {late_count}. Cut Tk {deducted_amount}.',
      employeeName: 'Rina',
      employeeId: 'EMP-7',
      date: '2026-10-24',
      lateMinutes: 20,
      lateCount: 3,
      policyLine: 'Every 3 late days, 1 day of basic salary is cut.',
      deductedBdt: 0,
      thisLateBdt: 0,
      hasSalary: false,
      cutApplies: true,
    });
    expect(text).toContain('Late 3. Cut Tk 0.');
    expect(text).toContain('Salary is not set yet');
  });

  it('shows the employee id next to the name, and drops empty brackets', () => {
    const base = {
      template: '{employee_name} ({employee_id}), late {late_count}.',
      employeeName: 'Rina',
      date: '2026-10-24',
      lateMinutes: 20,
      lateCount: 1,
      policyLine: '',
      deductedBdt: 0,
      thisLateBdt: 0,
      hasSalary: true,
      cutApplies: false,
    };
    expect(buildLateSms({ ...base, employeeId: 'EMP-7' })).toBe('Rina (EMP-7), late 1.');
    expect(buildLateSms({ ...base, employeeId: '' })).toBe('Rina, late 1.');
  });
});
