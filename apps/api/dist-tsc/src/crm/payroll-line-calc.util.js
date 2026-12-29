"use strict";
/**
 * Pure payroll line math — shared by generate engine + unit tests.
 * Day-rate deductions exclude incentive; OT is an earning added to gross.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.salaryStructurePercentShare = exports.minGrossForSalaryStructure = exports.applySalaryStructure = void 0;
exports.roundMoney = roundMoney;
exports.resolveBasicFromGross = resolveBasicFromGross;
exports.countNotEmployedDays = countNotEmployedDays;
exports.calcPayItems = calcPayItems;
exports.withPayItems = withPayItems;
exports.calcPayrollLineAmounts = calcPayrollLineAmounts;
function roundMoney(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}
function resolveBasicFromGross(input) {
    const contractualGrossBdt = typeof input.grossBdt === 'number' && Number.isFinite(input.grossBdt)
        ? Math.max(0, input.grossBdt)
        : 0;
    const basicPercent = typeof input.basicPercent === 'number' && Number.isFinite(input.basicPercent)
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
var types_1 = require("@laam/types");
Object.defineProperty(exports, "applySalaryStructure", { enumerable: true, get: function () { return types_1.applySalaryStructure; } });
Object.defineProperty(exports, "minGrossForSalaryStructure", { enumerable: true, get: function () { return types_1.minGrossForSalaryStructure; } });
Object.defineProperty(exports, "salaryStructurePercentShare", { enumerable: true, get: function () { return types_1.salaryStructurePercentShare; } });
/**
 * Days in [from, to] outside the employment window. Calendar mode counts every
 * day (day rate = pool / days in month); fixed mode counts only duty days
 * (not weekend, not org holiday), matching how absent days are counted.
 */
function countNotEmployedDays(input) {
    const joining = input.joiningDate?.trim() || null;
    const last = input.lastWorkingDate?.trim() || null;
    if (!joining && !last)
        return 0;
    let count = 0;
    const cursor = new Date(`${input.from}T00:00:00.000Z`);
    const end = new Date(`${input.to}T00:00:00.000Z`);
    while (cursor <= end) {
        const ymd = cursor.toISOString().slice(0, 10);
        const outside = (joining != null && ymd < joining) || (last != null && ymd > last);
        if (outside) {
            const rest = input.isRestDay
                ? input.isRestDay(ymd)
                : (input.weekendDays ?? []).includes(cursor.getUTCDay());
            const dutyDay = !rest && !input.holidays.has(ymd);
            if (input.calendarMode || dutyDay)
                count += 1;
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return count;
}
/**
 * Org pay items for one line. Earnings go first so a deduction gated on total
 * earnings (revenue stamp at Tk 400) sees them. Zero amounts are dropped.
 */
function calcPayItems(input) {
    const amountFor = (rule, earningsBdt) => {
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
    const out = [];
    let earningsBdt = input.earningsBeforeItemsBdt;
    for (const kind of ['earning', 'deduction']) {
        for (const rule of input.rules.filter((r) => r.kind === kind)) {
            const amountBdt = roundMoney(Math.max(0, amountFor(rule, earningsBdt)));
            if (amountBdt <= 0)
                continue;
            out.push({ typeId: rule.typeId, name: rule.name, kind, amountBdt });
            if (kind === 'earning')
                earningsBdt += amountBdt;
        }
    }
    return out;
}
/** Folds pay items into a calculated line. */
function withPayItems(base, items) {
    const sum = (kind) => roundMoney(items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amountBdt, 0));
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
function calcPayrollLineAmounts(input, settings) {
    const deductionPoolBdt = settings.deductionBase === 'gross'
        ? roundMoney(input.basicBdt + input.allowancesBdt)
        : input.basicBdt;
    const dayRate = input.expectedWorkingDays > 0
        ? deductionPoolBdt / input.expectedWorkingDays
        : 0;
    const lwpBasis = settings.lwpDeductionBase ?? settings.deductionBase;
    const lwpPoolBdt = lwpBasis === 'gross'
        ? roundMoney(input.basicBdt + input.allowancesBdt)
        : input.basicBdt;
    const lwpDayRate = input.expectedWorkingDays > 0
        ? lwpPoolBdt / input.expectedWorkingDays
        : 0;
    const absentDeductionBdt = roundMoney(dayRate * input.absentDays);
    const notEmployedDeductionBdt = Math.min(deductionPoolBdt, roundMoney(dayRate * Math.max(0, input.notEmployedDays ?? 0)));
    const unpaidLeaveDeductionBdt = roundMoney(lwpDayRate * input.unpaidLeaveDays);
    let latePenaltyBdt = 0;
    if (input.latePenaltyFlatBdt > 0) {
        latePenaltyBdt = roundMoney(input.lateCount * input.latePenaltyFlatBdt);
    }
    else {
        const lateChunks = settings.lateEveryDays > 0
            ? Math.floor(input.lateCount / settings.lateEveryDays)
            : 0;
        const latePayDays = lateChunks * (settings.lateDeductDays || 0);
        latePenaltyBdt = roundMoney(dayRate * latePayDays);
    }
    const earlyLeaveChunks = settings.earlyLeaveEveryDays > 0
        ? Math.floor(input.earlyLeaveCount / settings.earlyLeaveEveryDays)
        : 0;
    const earlyLeavePayDays = earlyLeaveChunks * (settings.earlyLeaveDeductDays || 0);
    const earlyLeaveDeductionBdt = roundMoney(dayRate * earlyLeavePayDays);
    let overtimeMinutes = 0;
    if (settings.overtimeEnabled) {
        for (const mins of input.overtimeMinutesByDay) {
            overtimeMinutes += Math.max(0, mins - settings.overtimeGraceMinutes);
        }
    }
    const overtimePayBdt = settings.overtimeEnabled && overtimeMinutes > 0
        ? roundMoney((overtimeMinutes / 60) *
            (dayRate / settings.overtimeHoursPerDay) *
            settings.overtimeMultiplier)
        : 0;
    const productPurchaseDeductionBdt = roundMoney(input.productPurchaseDeductionBdt);
    const deductionsBdt = roundMoney(absentDeductionBdt +
        notEmployedDeductionBdt +
        unpaidLeaveDeductionBdt +
        latePenaltyBdt +
        earlyLeaveDeductionBdt +
        productPurchaseDeductionBdt);
    const grossBdt = roundMoney(input.basicBdt +
        input.allowancesBdt +
        input.incentiveBdt +
        input.attendanceBonusBdt +
        input.specialBonusBdt +
        overtimePayBdt);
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
