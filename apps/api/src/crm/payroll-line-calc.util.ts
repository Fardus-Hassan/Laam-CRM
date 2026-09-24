/**
 * Pure payroll line math — shared by generate engine + unit tests.
 * Day-rate deductions exclude incentive; OT is an earning added to gross.
 */

export type PayrollLineCalcSettings = {
  deductionBase: 'basic' | 'gross';
  lateEveryDays: number;
  lateDeductDays: number;
  earlyLeaveEveryDays: number;
  earlyLeaveDeductDays: number;
  overtimeEnabled: boolean;
  overtimeGraceMinutes: number;
  overtimeHoursPerDay: number;
  overtimeMultiplier: number;
};

export type PayrollLineCalcInput = {
  basicBdt: number;
  allowancesBdt: number;
  expectedWorkingDays: number;
  /** Flat per late day; when > 0 overrides org late chunks */
  latePenaltyFlatBdt: number;
  absentDays: number;
  unpaidLeaveDays: number;
  lateCount: number;
  earlyLeaveCount: number;
  /** Per-day overtime minutes before grace (from attendance rows) */
  overtimeMinutesByDay: number[];
  incentiveBdt: number;
  attendanceBonusBdt: number;
  specialBonusBdt: number;
  productPurchaseDeductionBdt: number;
};

export type PayrollLineCalcResult = {
  dayRate: number;
  deductionPoolBdt: number;
  absentDeductionBdt: number;
  unpaidLeaveDeductionBdt: number;
  latePenaltyBdt: number;
  earlyLeaveDeductionBdt: number;
  overtimeMinutes: number;
  overtimePayBdt: number;
  productPurchaseDeductionBdt: number;
  deductionsBdt: number;
  grossBdt: number;
  netBdt: number;
};

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function resolveBasicFromGross(input: {
  basicBdt: number;
  grossBdt?: number | null;
  basicPercent?: number | null;
}): { basicBdt: number; contractualGrossBdt: number } {
  const contractualGrossBdt =
    typeof input.grossBdt === 'number' && Number.isFinite(input.grossBdt)
      ? Math.max(0, input.grossBdt)
      : 0;
  const basicPercent =
    typeof input.basicPercent === 'number' && Number.isFinite(input.basicPercent)
      ? input.basicPercent
      : null;
  if (contractualGrossBdt > 0 && basicPercent != null) {
    return {
      basicBdt: roundMoney((contractualGrossBdt * basicPercent) / 100),
      contractualGrossBdt,
    };
  }
  return {
    basicBdt: Math.max(0, input.basicBdt),
    contractualGrossBdt,
  };
}

export function calcPayrollLineAmounts(
  input: PayrollLineCalcInput,
  settings: PayrollLineCalcSettings,
): PayrollLineCalcResult {
  const deductionPoolBdt =
    settings.deductionBase === 'gross'
      ? roundMoney(input.basicBdt + input.allowancesBdt)
      : input.basicBdt;
  const dayRate =
    input.expectedWorkingDays > 0
      ? deductionPoolBdt / input.expectedWorkingDays
      : 0;

  const absentDeductionBdt = roundMoney(dayRate * input.absentDays);
  const unpaidLeaveDeductionBdt = roundMoney(dayRate * input.unpaidLeaveDays);

  let latePenaltyBdt = 0;
  if (input.latePenaltyFlatBdt > 0) {
    latePenaltyBdt = roundMoney(input.lateCount * input.latePenaltyFlatBdt);
  } else {
    const lateChunks =
      settings.lateEveryDays > 0
        ? Math.floor(input.lateCount / settings.lateEveryDays)
        : 0;
    const latePayDays = lateChunks * (settings.lateDeductDays || 0);
    latePenaltyBdt = roundMoney(dayRate * latePayDays);
  }

  const earlyLeaveChunks =
    settings.earlyLeaveEveryDays > 0
      ? Math.floor(input.earlyLeaveCount / settings.earlyLeaveEveryDays)
      : 0;
  const earlyLeavePayDays =
    earlyLeaveChunks * (settings.earlyLeaveDeductDays || 0);
  const earlyLeaveDeductionBdt = roundMoney(dayRate * earlyLeavePayDays);

  let overtimeMinutes = 0;
  if (settings.overtimeEnabled) {
    for (const mins of input.overtimeMinutesByDay) {
      overtimeMinutes += Math.max(0, mins - settings.overtimeGraceMinutes);
    }
  }
  const overtimePayBdt =
    settings.overtimeEnabled && overtimeMinutes > 0
      ? roundMoney(
          (overtimeMinutes / 60) *
            (dayRate / settings.overtimeHoursPerDay) *
            settings.overtimeMultiplier,
        )
      : 0;

  const productPurchaseDeductionBdt = roundMoney(
    input.productPurchaseDeductionBdt,
  );
  const deductionsBdt = roundMoney(
    absentDeductionBdt +
      unpaidLeaveDeductionBdt +
      latePenaltyBdt +
      earlyLeaveDeductionBdt +
      productPurchaseDeductionBdt,
  );
  const grossBdt = roundMoney(
    input.basicBdt +
      input.allowancesBdt +
      input.incentiveBdt +
      input.attendanceBonusBdt +
      input.specialBonusBdt +
      overtimePayBdt,
  );
  const netBdt = roundMoney(grossBdt - deductionsBdt);

  return {
    dayRate,
    deductionPoolBdt,
    absentDeductionBdt,
    unpaidLeaveDeductionBdt,
    latePenaltyBdt,
    earlyLeaveDeductionBdt,
    overtimeMinutes,
    overtimePayBdt,
    productPurchaseDeductionBdt,
    deductionsBdt,
    grossBdt,
    netBdt,
  };
}
