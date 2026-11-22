/**
 * Pure payroll line math — shared by generate engine + unit tests.
 * Day-rate deductions exclude incentive; OT is an earning added to gross.
 */

export type PayrollLineCalcSettings = {
  deductionBase: 'basic' | 'gross';
  /** Day-rate basis for unpaid leave / LWP (defaults to deductionBase). */
  lwpDeductionBase?: 'basic' | 'gross';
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
  /** Duty days before joining / after last working date (pro-rata). */
  notEmployedDays?: number;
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
  notEmployedDeductionBdt: number;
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

export {
  applySalaryStructure,
  minGrossForSalaryStructure,
  salaryStructurePercentShare,
  type SalaryStructureBreakdown,
  type SalaryStructureItemRule,
  type SalaryStructureRule,
} from '@laam/types';


/**
 * Days in [from, to] outside the employment window. Calendar mode counts every
 * day (day rate = pool / days in month); fixed mode counts only duty days
 * (not weekend, not org holiday), matching how absent days are counted.
 */
export function countNotEmployedDays(input: {
  from: string;
  to: string;
  joiningDate?: string | null;
  lastWorkingDate?: string | null;
  calendarMode: boolean;
  /** Per-employee rest day check; falls back to `weekendDays` (UTC weekday). */
  isRestDay?: (ymd: string) => boolean;
  weekendDays?: number[];
  holidays: Set<string>;
}): number {
  const joining = input.joiningDate?.trim() || null;
  const last = input.lastWorkingDate?.trim() || null;
  if (!joining && !last) return 0;
  let count = 0;
  const cursor = new Date(`${input.from}T00:00:00.000Z`);
  const end = new Date(`${input.to}T00:00:00.000Z`);
  while (cursor <= end) {
    const ymd = cursor.toISOString().slice(0, 10);
    const outside =
      (joining != null && ymd < joining) || (last != null && ymd > last);
    if (outside) {
      const rest = input.isRestDay
        ? input.isRestDay(ymd)
        : (input.weekendDays ?? []).includes(cursor.getUTCDay());
      const dutyDay = !rest && !input.holidays.has(ymd);
      if (input.calendarMode || dutyDay) count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export type PayItemRule = {
  typeId: string;
  name: string;
  kind: 'earning' | 'deduction';
  calcMode: 'manual' | 'percent_basic' | 'percent_gross' | 'fixed';
  value: number;
  minEarningsBdt: number;
};

export type PayItemAmount = {
  typeId: string;
  name: string;
  kind: 'earning' | 'deduction';
  amountBdt: number;
};

/**
 * Org pay items for one line. Earnings go first so a deduction gated on total
 * earnings (revenue stamp at Tk 400) sees them. Zero amounts are dropped.
 */
export function calcPayItems(input: {
  rules: PayItemRule[];
  /** HR-entered amounts for manual items, by type id */
  manualBdt: Record<string, number>;
  basicBdt: number;
  allowancesBdt: number;
  /** Line gross before any pay item (salary + incentive + bonuses + OT) */
  earningsBeforeItemsBdt: number;
}): PayItemAmount[] {
  const amountFor = (rule: PayItemRule, earningsBdt: number): number => {
    switch (rule.calcMode) {
      case 'manual':
        return input.manualBdt[rule.typeId] ?? 0;
      case 'percent_basic':
        return (input.basicBdt * rule.value) / 100;
      case 'percent_gross':
        return ((input.basicBdt + input.allowancesBdt) * rule.value) / 100;
      case 'fixed':
        return rule.minEarningsBdt <= 0 || earningsBdt >= rule.minEarningsBdt
          ? rule.value
          : 0;
    }
  };
  const out: PayItemAmount[] = [];
  let earningsBdt = input.earningsBeforeItemsBdt;
  for (const kind of ['earning', 'deduction'] as const) {
    for (const rule of input.rules.filter((r) => r.kind === kind)) {
      const amountBdt = roundMoney(Math.max(0, amountFor(rule, earningsBdt)));
      if (amountBdt <= 0) continue;
      out.push({ typeId: rule.typeId, name: rule.name, kind, amountBdt });
      if (kind === 'earning') earningsBdt += amountBdt;
    }
  }
  return out;
}

/** Folds pay items into a calculated line. */
export function withPayItems(
  base: PayrollLineCalcResult,
  items: PayItemAmount[],
): PayrollLineCalcResult & { otherEarningsBdt: number; otherDeductionsBdt: number } {
  const sum = (kind: PayItemAmount['kind']) =>
    roundMoney(items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amountBdt, 0));
  const otherEarningsBdt = sum('earning');
  const otherDeductionsBdt = sum('deduction');
  const grossBdt = roundMoney(base.grossBdt + otherEarningsBdt);
  const deductionsBdt = roundMoney(base.deductionsBdt + otherDeductionsBdt);
  return {
    ...base,
    otherEarningsBdt,
    otherDeductionsBdt,
    grossBdt,
    deductionsBdt,
    netBdt: roundMoney(grossBdt - deductionsBdt),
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
  const lwpBasis = settings.lwpDeductionBase ?? settings.deductionBase;
  const lwpPoolBdt =
    lwpBasis === 'gross'
      ? roundMoney(input.basicBdt + input.allowancesBdt)
      : input.basicBdt;
  const lwpDayRate =
    input.expectedWorkingDays > 0
      ? lwpPoolBdt / input.expectedWorkingDays
      : 0;

  const absentDeductionBdt = roundMoney(dayRate * input.absentDays);
  const notEmployedDeductionBdt = Math.min(
    deductionPoolBdt,
    roundMoney(dayRate * Math.max(0, input.notEmployedDays ?? 0)),
  );
  const unpaidLeaveDeductionBdt = roundMoney(
    lwpDayRate * input.unpaidLeaveDays,
  );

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
      notEmployedDeductionBdt +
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
    notEmployedDeductionBdt,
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
