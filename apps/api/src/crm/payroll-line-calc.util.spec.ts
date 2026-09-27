import {
  applySalaryStructure,
  calcPayrollLineAmounts,
  countNotEmployedDays,
  minGrossForSalaryStructure,
  resolveBasicFromGross,
  roundMoney,
} from './payroll-line-calc.util';

describe('payroll-line-calc.util', () => {
  it('counts not-employed duty days (fixed) vs calendar days', () => {
    // Sep 2026: joined 15th → 1..14 outside. Fri/Sat weekend; 1 holiday on the 7th.
    const base = {
      from: '2026-09-01',
      to: '2026-09-30',
      joiningDate: '2026-09-15',
      weekendDays: [5, 6],
      holidays: new Set(['2026-09-07']),
    };
    // Sep 1–14: Fri 4, Sat 5, Fri 11, Sat 12 are weekend; 7th holiday → 14 - 4 - 1 = 9
    expect(countNotEmployedDays({ ...base, calendarMode: false })).toBe(9);
    expect(countNotEmployedDays({ ...base, calendarMode: true })).toBe(14);
    expect(
      countNotEmployedDays({
        ...base,
        joiningDate: '2026-01-01',
        lastWorkingDate: '2026-09-28',
        calendarMode: true,
      }),
    ).toBe(2);
    expect(
      countNotEmployedDays({ ...base, joiningDate: null, calendarMode: false }),
    ).toBe(0);
  });

  it('uses the employee rest-day check over the office weekend', () => {
    // Own off day Tue only: Sep 1 & 8 are rest, Fri/Sat become duty days, 7th is a holiday.
    const tuesday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay() === 2;
    expect(
      countNotEmployedDays({
        from: '2026-09-01',
        to: '2026-09-30',
        joiningDate: '2026-09-15',
        calendarMode: false,
        weekendDays: [5, 6],
        isRestDay: tuesday,
        holidays: new Set(['2026-09-07']),
      }),
    ).toBe(11);
  });

  it('pro-rata cut for not-employed days, capped at the pool', () => {
    const input = {
      basicBdt: 26000,
      allowancesBdt: 0,
      expectedWorkingDays: 26,
      latePenaltyFlatBdt: 0,
      absentDays: 0,
      notEmployedDays: 10,
      unpaidLeaveDays: 0,
      lateCount: 0,
      earlyLeaveCount: 0,
      overtimeMinutesByDay: [],
      incentiveBdt: 0,
      attendanceBonusBdt: 0,
      specialBonusBdt: 0,
      productPurchaseDeductionBdt: 0,
    };
    const r = calcPayrollLineAmounts(input, baseSettings);
    expect(r.notEmployedDeductionBdt).toBe(10000);
    expect(r.netBdt).toBe(16000);
    const capped = calcPayrollLineAmounts(
      { ...input, notEmployedDays: 40 },
      baseSettings,
    );
    expect(capped.notEmployedDeductionBdt).toBe(26000);
  });

  const baseSettings = {
    deductionBase: 'basic' as const,
    lateEveryDays: 3,
    lateDeductDays: 1,
    earlyLeaveEveryDays: 0,
    earlyLeaveDeductDays: 1,
    overtimeEnabled: false,
    overtimeGraceMinutes: 15,
    overtimeHoursPerDay: 8,
    overtimeMultiplier: 1.5,
  };

  it('resolves basic from gross × percent', () => {
    const r = resolveBasicFromGross({
      basicBdt: 9999,
      grossBdt: 20000,
      basicPercent: 50,
    });
    expect(r.basicBdt).toBe(10000);
    expect(r.contractualGrossBdt).toBe(20000);
  });

  it('keeps explicit basic when percent unset', () => {
    const r = resolveBasicFromGross({
      basicBdt: 5600,
      grossBdt: 0,
      basicPercent: null,
    });
    expect(r.basicBdt).toBe(5600);
  });

  it('day-rate absent cut from basic', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 2,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      baseSettings,
    );
    expect(r.dayRate).toBe(1000);
    expect(r.absentDeductionBdt).toBe(2000);
    expect(r.grossBdt).toBe(26000);
    expect(r.netBdt).toBe(24000);
  });

  it('cuts from gross pool when deductionBase=gross', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 20000,
        allowancesBdt: 6000,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 1,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 5000,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      { ...baseSettings, deductionBase: 'gross' },
    );
    // pool = 26000, dayRate = 1000; incentive not in cut base
    expect(r.deductionPoolBdt).toBe(26000);
    expect(r.absentDeductionBdt).toBe(1000);
    expect(r.grossBdt).toBe(31000); // 20k+6k+5k
    expect(r.netBdt).toBe(30000);
  });

  it('late chunk rule: every 3 late → 1 day', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 7,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      baseSettings,
    );
    // floor(7/3)=2 × 1 day × 1000
    expect(r.latePenaltyBdt).toBe(2000);
  });

  it('late flat per day overrides org chunks', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 100,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 7,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      baseSettings,
    );
    expect(r.latePenaltyBdt).toBe(700);
  });

  it('early leave deduct when configured', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 6,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      {
        ...baseSettings,
        earlyLeaveEveryDays: 3,
        earlyLeaveDeductDays: 1,
      },
    );
    // floor(6/3)=2 × 1000
    expect(r.earlyLeaveDeductionBdt).toBe(2000);
  });

  it('early leave off when everyDays=0', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 10,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      baseSettings,
    );
    expect(r.earlyLeaveDeductionBdt).toBe(0);
  });

  it('OT pay applies grace and multiplier', () => {
    // dayRate=1000, hourly=1000/8=125, ×1.5=187.5 per hour
    // days: 45 and 20 mins; grace 15 → billable 30+5=35 mins
    // pay = (35/60)*125*1.5 = 109.375 → 109.38
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [45, 20],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      {
        ...baseSettings,
        overtimeEnabled: true,
        overtimeGraceMinutes: 15,
        overtimeHoursPerDay: 8,
        overtimeMultiplier: 1.5,
      },
    );
    expect(r.overtimeMinutes).toBe(35);
    expect(r.overtimePayBdt).toBe(roundMoney((35 / 60) * 125 * 1.5));
    expect(r.grossBdt).toBe(roundMoney(26000 + r.overtimePayBdt));
  });

  it('OT disabled ignores minutes', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 0,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [120],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      baseSettings,
    );
    expect(r.overtimeMinutes).toBe(0);
    expect(r.overtimePayBdt).toBe(0);
  });

  it('PPC deducts from net without changing gross', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 26000,
        allowancesBdt: 4000,
        expectedWorkingDays: 26,
        latePenaltyFlatBdt: 0,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 2000,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 1500,
      },
      baseSettings,
    );
    expect(r.grossBdt).toBe(32000);
    expect(r.productPurchaseDeductionBdt).toBe(1500);
    expect(r.netBdt).toBe(30500);
  });

  it('combined scenario stays consistent', () => {
    const r = calcPayrollLineAmounts(
      {
        basicBdt: 20000,
        allowancesBdt: 6000,
        expectedWorkingDays: 22,
        latePenaltyFlatBdt: 0,
        absentDays: 1,
        unpaidLeaveDays: 0.5,
        lateCount: 3,
        earlyLeaveCount: 3,
        overtimeMinutesByDay: [75],
        incentiveBdt: 1000,
        attendanceBonusBdt: 500,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 800,
      },
      {
        deductionBase: 'gross',
        lateEveryDays: 3,
        lateDeductDays: 1,
        earlyLeaveEveryDays: 3,
        earlyLeaveDeductDays: 1,
        overtimeEnabled: true,
        overtimeGraceMinutes: 15,
        overtimeHoursPerDay: 8,
        overtimeMultiplier: 1.5,
      },
    );
    const pool = 26000;
    const dayRate = pool / 22;
    expect(r.dayRate).toBeCloseTo(dayRate);
    expect(r.absentDeductionBdt).toBe(roundMoney(dayRate * 1));
    expect(r.unpaidLeaveDeductionBdt).toBe(roundMoney(dayRate * 0.5));
    expect(r.latePenaltyBdt).toBe(roundMoney(dayRate * 1)); // 1 chunk
    expect(r.earlyLeaveDeductionBdt).toBe(roundMoney(dayRate * 1));
    expect(r.overtimeMinutes).toBe(60);
    expect(r.overtimePayBdt).toBe(
      roundMoney((60 / 60) * (dayRate / 8) * 1.5),
    );
    expect(r.deductionsBdt).toBe(
      roundMoney(
        r.absentDeductionBdt +
          r.unpaidLeaveDeductionBdt +
          r.latePenaltyBdt +
          r.earlyLeaveDeductionBdt +
          800,
      ),
    );
    expect(r.grossBdt).toBe(
      roundMoney(20000 + 6000 + 1000 + 500 + r.overtimePayBdt),
    );
    expect(r.netBdt).toBe(roundMoney(r.grossBdt - r.deductionsBdt));
  });
});

describe('salary structure', () => {
  const rule = {
    basicPercent: 50,
    items: [
      { allowanceTypeId: 'house', mode: 'percent_basic' as const, value: 10 },
      { allowanceTypeId: 'medical', mode: 'percent_gross' as const, value: 5 },
      { allowanceTypeId: 'lunch', mode: 'fixed' as const, value: 1000 },
    ],
    remainderAllowanceTypeId: 'other',
  };
  const amount = (b: ReturnType<typeof applySalaryStructure>, id: string) =>
    b.allowances.find((a) => a.allowanceTypeId === id)?.amountBdt;

  it('splits gross by rule and puts the rest in the remainder allowance', () => {
    const b = applySalaryStructure(30000, rule);
    expect(b.basicBdt).toBe(15000);
    expect(amount(b, 'house')).toBe(1500);
    expect(amount(b, 'medical')).toBe(1500);
    expect(amount(b, 'lunch')).toBe(1000);
    expect(amount(b, 'other')).toBe(11000);
    expect(b.basicBdt + b.allowancesTotalBdt).toBe(30000);
  });

  it('uses whole taka and always sums to gross on odd amounts', () => {
    for (const gross of [12345, 9999, 30001, 17777.6]) {
      const b = applySalaryStructure(gross, rule);
      const parts = [b.basicBdt, ...b.allowances.map((a) => a.amountBdt)];
      expect(parts.every((n) => Number.isInteger(n))).toBe(true);
      expect(parts.reduce((s, n) => s + n, 0)).toBe(Math.round(gross));
    }
  });

  it('flags gross too low for fixed parts', () => {
    const b = applySalaryStructure(1500, rule);
    expect(b.remainderBdt).toBeLessThan(0);
    expect(amount(b, 'other')).toBe(0);
  });

  it('finds the minimum gross and rejects impossible percent totals', () => {
    const min = minGrossForSalaryStructure(rule)!;
    expect(applySalaryStructure(min, rule).remainderBdt).toBeGreaterThanOrEqual(0);
    expect(applySalaryStructure(min - 1, rule).remainderBdt).toBeLessThan(0);
    expect(
      minGrossForSalaryStructure({
        ...rule,
        items: [{ allowanceTypeId: 'x', mode: 'percent_gross', value: 60 }],
      }),
    ).toBeNull();
    expect(minGrossForSalaryStructure({ ...rule, items: [] })).toBe(0);
  });
});
