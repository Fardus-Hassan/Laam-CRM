import { DEFAULT_LATE_SMS_MESSAGE } from '@laam/types';
import { type PayrollLineCalcSettings } from './payroll-line-calc.util';
export { DEFAULT_LATE_SMS_MESSAGE };
export declare function formatTaka(amount: number): string;
/** Same late-cut math payroll uses. `thisLateBdt` is what this new late day added. */
export declare function lateCutAmounts(input: {
    lateCount: number;
    basicBdt: number;
    allowancesBdt: number;
    expectedWorkingDays: number;
    latePenaltyFlatBdt: number;
    settings: Pick<PayrollLineCalcSettings, 'deductionBase' | 'lateEveryDays' | 'lateDeductDays'>;
}): {
    totalBdt: number;
    thisLateBdt: number;
};
export declare function latePolicyLine(input: {
    lateEveryDays: number;
    lateDeductDays: number;
    deductionBase: 'basic' | 'gross';
    flatPerLateBdt: number;
}): string;
export declare function buildLateSms(input: {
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
}): string;
//# sourceMappingURL=late-sms.util.d.ts.map