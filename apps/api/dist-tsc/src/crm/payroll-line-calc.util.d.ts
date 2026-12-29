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
export declare function roundMoney(n: number): number;
export declare function resolveBasicFromGross(input: {
    basicBdt: number;
    grossBdt?: number | null;
    basicPercent?: number | null;
}): {
    basicBdt: number;
    contractualGrossBdt: number;
};
export { applySalaryStructure, minGrossForSalaryStructure, salaryStructurePercentShare, type SalaryStructureBreakdown, type SalaryStructureItemRule, type SalaryStructureRule, } from '@laam/types';
/**
 * Days in [from, to] outside the employment window. Calendar mode counts every
 * day (day rate = pool / days in month); fixed mode counts only duty days
 * (not weekend, not org holiday), matching how absent days are counted.
 */
export declare function countNotEmployedDays(input: {
    from: string;
    to: string;
    joiningDate?: string | null;
    lastWorkingDate?: string | null;
    calendarMode: boolean;
    /** Per-employee rest day check; falls back to `weekendDays` (UTC weekday). */
    isRestDay?: (ymd: string) => boolean;
    weekendDays?: number[];
    holidays: Set<string>;
}): number;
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
export declare function calcPayItems(input: {
    rules: PayItemRule[];
    /** HR-entered amounts for manual items, by type id */
    manualBdt: Record<string, number>;
    basicBdt: number;
    allowancesBdt: number;
    /** Line gross before any pay item (salary + incentive + bonuses + OT) */
    earningsBeforeItemsBdt: number;
}): PayItemAmount[];
/** Folds pay items into a calculated line. */
export declare function withPayItems(base: PayrollLineCalcResult, items: PayItemAmount[]): PayrollLineCalcResult & {
    otherEarningsBdt: number;
    otherDeductionsBdt: number;
};
export declare function calcPayrollLineAmounts(input: PayrollLineCalcInput, settings: PayrollLineCalcSettings): PayrollLineCalcResult;
//# sourceMappingURL=payroll-line-calc.util.d.ts.map