"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isUnpaidLeaveType = isUnpaidLeaveType;
exports.resolveLeaveAllocations = resolveLeaveAllocations;
exports.synthesizeAllocationsFromLegacy = synthesizeAllocationsFromLegacy;
exports.estimateLwpCutBdt = estimateLwpCutBdt;
exports.allocationDaysByTypeYear = allocationDaysByTypeYear;
const leave_util_1 = require("./leave.util");
/** Unpaid leave type (LWP) — no balance charge; salary cut in payroll. */
function isUnpaidLeaveType(type) {
    if (!type.isPaid)
        return true;
    const code = (type.code ?? '').trim().toLowerCase();
    return code === 'lwp' || code === 'leave_without_pay' || code === 'without_pay';
}
/**
 * Normalize reviewer allocations so days sum to total.
 * - Empty → single row on primary type
 * - Merges duplicate type ids
 * - withoutPayDays = sum of unpaid-type days
 * - primaryLeaveTypeId = first paid allocation, else first row
 */
function resolveLeaveAllocations(input) {
    const total = (0, leave_util_1.quantizeLeaveDays)(Math.max(0, input.totalDays));
    if (total <= 0) {
        throw new Error('Leave total days must be positive');
    }
    const raw = input.allocations && input.allocations.length > 0
        ? input.allocations
        : [{ leaveTypeId: input.primaryLeaveTypeId, days: total }];
    const merged = new Map();
    for (const row of raw) {
        const id = row.leaveTypeId?.trim();
        if (!id)
            throw new Error('Each allocation needs a leave type');
        const days = (0, leave_util_1.quantizeLeaveDays)(Number(row.days));
        if (!Number.isFinite(days) || days < 0) {
            throw new Error('Allocation days must be a non-negative number');
        }
        if (days === 0)
            continue;
        merged.set(id, (0, leave_util_1.quantizeLeaveDays)((merged.get(id) ?? 0) + days));
    }
    if (merged.size === 0) {
        throw new Error('Add at least one leave type with days');
    }
    const allocations = [];
    let sortOrder = 0;
    let withoutPayDays = 0;
    let paidDays = 0;
    for (const [leaveTypeId, days] of merged) {
        const type = input.typesById.get(leaveTypeId);
        if (!type)
            throw new Error('Unknown leave type in allocation');
        const unpaid = isUnpaidLeaveType(type);
        if (unpaid)
            withoutPayDays = (0, leave_util_1.quantizeLeaveDays)(withoutPayDays + days);
        else
            paidDays = (0, leave_util_1.quantizeLeaveDays)(paidDays + days);
        allocations.push({
            leaveTypeId,
            leaveTypeName: type.name,
            leaveTypeCode: type.code,
            isPaid: !unpaid,
            days,
            sortOrder: sortOrder++,
        });
    }
    const sum = (0, leave_util_1.quantizeLeaveDays)(allocations.reduce((acc, row) => acc + row.days, 0));
    if (sum !== total) {
        throw new Error(`Allocation days (${sum}) must equal leave total (${total})`);
    }
    const primaryPaid = allocations.find((a) => a.isPaid);
    const primaryLeaveTypeId = primaryPaid?.leaveTypeId ??
        allocations[0]?.leaveTypeId ??
        input.primaryLeaveTypeId;
    return {
        allocations,
        primaryLeaveTypeId,
        withoutPayDays,
        paidDays,
    };
}
/** Build display allocations from legacy leaveTypeId + withoutPayDays. */
function synthesizeAllocationsFromLegacy(input) {
    const total = (0, leave_util_1.quantizeLeaveDays)(Math.max(0, input.totalDays));
    const typeUnpaid = isUnpaidLeaveType({
        isPaid: input.leaveTypeIsPaid,
        code: input.leaveTypeCode,
    });
    if (typeUnpaid || total <= 0) {
        return [
            {
                leaveTypeId: input.leaveTypeId,
                leaveTypeName: input.leaveTypeName,
                leaveTypeCode: input.leaveTypeCode,
                isPaid: false,
                days: total,
                sortOrder: 0,
            },
        ];
    }
    const unpaid = (0, leave_util_1.quantizeLeaveDays)(Math.min(total, Math.max(0, input.withoutPayDays ?? 0)));
    const paid = (0, leave_util_1.quantizeLeaveDays)(total - unpaid);
    const rows = [];
    if (paid > 0) {
        rows.push({
            leaveTypeId: input.leaveTypeId,
            leaveTypeName: input.leaveTypeName,
            leaveTypeCode: input.leaveTypeCode,
            isPaid: true,
            days: paid,
            sortOrder: 0,
        });
    }
    if (unpaid > 0) {
        const lwp = input.lwpType;
        rows.push({
            leaveTypeId: lwp?.id ?? input.leaveTypeId,
            leaveTypeName: lwp?.name ?? 'Leave Without Pay',
            leaveTypeCode: lwp?.code ?? 'lwp',
            isPaid: false,
            days: unpaid,
            sortOrder: rows.length,
        });
    }
    return rows;
}
/** Estimate salary cut for unpaid days (BDT). */
function estimateLwpCutBdt(input) {
    const unpaid = Math.max(0, input.unpaidDays);
    if (unpaid <= 0 || input.expectedWorkingDays <= 0)
        return 0;
    const pool = input.basis === 'gross'
        ? Math.max(0, input.basicBdt) + Math.max(0, input.allowancesBdt)
        : Math.max(0, input.basicBdt);
    const dayRate = pool / input.expectedWorkingDays;
    return Math.round(dayRate * unpaid);
}
/**
 * Walk working dates in order and assign them to allocations (sortOrder).
 * Half-day requests pass a single date; days may be 0.5.
 * Returns per leaveTypeId → year → days for balance charging (paid only).
 */
function allocationDaysByTypeYear(input) {
    const paidByTypeYear = new Map();
    const unpaidDates = new Set();
    const dayWeight = input.dayPart === 'full' ? 1 : 0.5;
    let dateIndex = 0;
    let dateRemain = dayWeight;
    const addPaid = (leaveTypeId, ymd, amount) => {
        const year = Number(ymd.slice(0, 4));
        const byYear = paidByTypeYear.get(leaveTypeId) ?? new Map();
        byYear.set(year, (0, leave_util_1.quantizeLeaveDays)((byYear.get(year) ?? 0) + amount));
        paidByTypeYear.set(leaveTypeId, byYear);
    };
    for (const alloc of input.allocations) {
        let remain = (0, leave_util_1.quantizeLeaveDays)(alloc.days);
        while (remain > 0 && dateIndex < input.workingDates.length) {
            const ymd = input.workingDates[dateIndex];
            const take = (0, leave_util_1.quantizeLeaveDays)(Math.min(remain, dateRemain));
            if (take <= 0)
                break;
            if (alloc.isPaid)
                addPaid(alloc.leaveTypeId, ymd, take);
            else
                unpaidDates.add(ymd);
            remain = (0, leave_util_1.quantizeLeaveDays)(remain - take);
            dateRemain = (0, leave_util_1.quantizeLeaveDays)(dateRemain - take);
            if (dateRemain <= 0) {
                dateIndex += 1;
                dateRemain = dayWeight;
            }
        }
    }
    return { paidByTypeYear, unpaidDates };
}
