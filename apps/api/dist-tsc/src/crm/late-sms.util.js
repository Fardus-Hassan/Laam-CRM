"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_LATE_SMS_MESSAGE = void 0;
exports.formatTaka = formatTaka;
exports.lateCutAmounts = lateCutAmounts;
exports.latePolicyLine = latePolicyLine;
exports.buildLateSms = buildLateSms;
const types_1 = require("@laam/types");
Object.defineProperty(exports, "DEFAULT_LATE_SMS_MESSAGE", { enumerable: true, get: function () { return types_1.DEFAULT_LATE_SMS_MESSAGE; } });
const payroll_line_calc_util_1 = require("./payroll-line-calc.util");
const sms_service_1 = require("./sms.service");
function formatTaka(amount) {
    const rounded = (0, payroll_line_calc_util_1.roundMoney)(amount);
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}
/** Same late-cut math payroll uses. `thisLateBdt` is what this new late day added. */
function lateCutAmounts(input) {
    const settings = {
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
    const penalty = (lateCount) => (0, payroll_line_calc_util_1.calcPayrollLineAmounts)({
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
    }, settings).latePenaltyBdt;
    const totalBdt = penalty(Math.max(0, input.lateCount));
    const previousBdt = penalty(Math.max(0, input.lateCount - 1));
    return { totalBdt, thisLateBdt: (0, payroll_line_calc_util_1.roundMoney)(totalBdt - previousBdt) };
}
function latePolicyLine(input) {
    if (input.flatPerLateBdt > 0) {
        return `Each late day cuts Tk ${formatTaka(input.flatPerLateBdt)} from salary.`;
    }
    if (input.lateEveryDays <= 0 || input.lateDeductDays <= 0) {
        return 'Late days do not cut salary under the current policy.';
    }
    const days = input.lateDeductDays === 1 ? '1 day' : `${input.lateDeductDays} days`;
    return `Every ${input.lateEveryDays} late days, ${days} of ${input.deductionBase} salary is cut.`;
}
function buildLateSms(input) {
    const template = input.template.trim() || types_1.DEFAULT_LATE_SMS_MESSAGE;
    const body = (0, sms_service_1.renderMessageTemplate)(template, {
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
