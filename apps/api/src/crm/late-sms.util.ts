import { DEFAULT_LATE_SMS_MESSAGE } from '@laam/types';

import {
  calcPayrollLineAmounts,
  roundMoney,
  type PayrollLineCalcSettings,
} from './payroll-line-calc.util';
import { renderMessageTemplate } from './sms.service';

export { DEFAULT_LATE_SMS_MESSAGE };

export function formatTaka(amount: number): string {
  const rounded = roundMoney(amount);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/** Same late-cut math payroll uses. `thisLateBdt` is what this new late day added. */
export function lateCutAmounts(input: {
  lateCount: number;
  basicBdt: number;
  allowancesBdt: number;
  expectedWorkingDays: number;
  latePenaltyFlatBdt: number;
  settings: Pick<
    PayrollLineCalcSettings,
    'deductionBase' | 'lateEveryDays' | 'lateDeductDays'
  >;
}): { totalBdt: number; thisLateBdt: number } {
  const settings: PayrollLineCalcSettings = {
    deductionBase: input.settings.deductionBase,
    lateEveryDays: input.settings.lateEveryDays,
    lateDeductDays: input.settings.lateDeductDays,
    earlyLeaveEveryDays: 0,
    earlyLeaveDeductDays: 0,
    overtimeEnabled: false,
    overtimeGraceMinutes: 0,
    overtimeHoursPerDay: 8,
    overtimeMultiplier: 1,
  };
  const penalty = (lateCount: number) =>
    calcPayrollLineAmounts(
      {
        basicBdt: input.basicBdt,
        allowancesBdt: input.allowancesBdt,
        expectedWorkingDays: input.expectedWorkingDays,
        latePenaltyFlatBdt: input.latePenaltyFlatBdt,
        absentDays: 0,
        unpaidLeaveDays: 0,
        lateCount,
        earlyLeaveCount: 0,
        overtimeMinutesByDay: [],
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        productPurchaseDeductionBdt: 0,
      },
      settings,
    ).latePenaltyBdt;
  const totalBdt = penalty(Math.max(0, input.lateCount));
  const previousBdt = penalty(Math.max(0, input.lateCount - 1));
  return { totalBdt, thisLateBdt: roundMoney(totalBdt - previousBdt) };
}

export function latePolicyLine(input: {
  lateEveryDays: number;
  lateDeductDays: number;
  deductionBase: 'basic' | 'gross';
  flatPerLateBdt: number;
}): string {
  if (input.flatPerLateBdt > 0) {
    return `Each late day cuts Tk ${formatTaka(input.flatPerLateBdt)} from salary.`;
  }
  if (input.lateEveryDays <= 0 || input.lateDeductDays <= 0) {
    return 'Late days do not cut salary under the current policy.';
  }
  const days =
    input.lateDeductDays === 1 ? '1 day' : `${input.lateDeductDays} days`;
  return `Every ${input.lateEveryDays} late days, ${days} of ${input.deductionBase} salary is cut.`;
}

export function buildLateSms(input: {
  template: string;
  employeeName: string;
  /** Employee code (e.g. EMP-1007); empty when HR has not set one. */
  employeeId: string;
  date: string;
  lateMinutes: number;
  lateCount: number;
  policyLine: string;
  deductedBdt: number;
  thisLateBdt: number;
  hasSalary: boolean;
  cutApplies: boolean;
}): string {
  const template = input.template.trim() || DEFAULT_LATE_SMS_MESSAGE;
  const body = renderMessageTemplate(template, {
    employee_name: input.employeeName,
    employee_id: input.employeeId,
    date: input.date,
    late_minutes: String(input.lateMinutes),
    late_count: String(input.lateCount),
    policy_line: input.policyLine,
    deducted_amount: formatTaka(input.deductedBdt),
    this_deduction: formatTaka(input.thisLateBdt),
  })
    // An employee without a code would otherwise get "Rina ()".
    .replace(/\s*\(\s*\)/g, '')
    .trim();
  if (!input.hasSalary && input.cutApplies) {
    return `${body} Salary is not set yet, so the taka amount will be applied on payroll.`;
  }
  return body;
}
