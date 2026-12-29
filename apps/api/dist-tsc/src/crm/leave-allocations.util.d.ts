export type LeaveTypeRef = {
    id: string;
    code: string;
    name: string;
    isPaid: boolean;
};
export type LeaveAllocationInput = {
    leaveTypeId: string;
    days: number;
};
export type LeaveAllocationResolved = {
    leaveTypeId: string;
    leaveTypeName: string;
    leaveTypeCode: string;
    isPaid: boolean;
    days: number;
    sortOrder: number;
};
/** Unpaid leave type (LWP) — no balance charge; salary cut in payroll. */
export declare function isUnpaidLeaveType(type: {
    isPaid: boolean;
    code?: string | null;
}): boolean;
/**
 * Normalize reviewer allocations so days sum to total.
 * - Empty → single row on primary type
 * - Merges duplicate type ids
 * - withoutPayDays = sum of unpaid-type days
 * - primaryLeaveTypeId = first paid allocation, else first row
 */
export declare function resolveLeaveAllocations(input: {
    totalDays: number;
    primaryLeaveTypeId: string;
    allocations?: LeaveAllocationInput[] | null;
    typesById: Map<string, LeaveTypeRef>;
}): {
    allocations: LeaveAllocationResolved[];
    primaryLeaveTypeId: string;
    withoutPayDays: number;
    paidDays: number;
};
/** Build display allocations from legacy leaveTypeId + withoutPayDays. */
export declare function synthesizeAllocationsFromLegacy(input: {
    totalDays: number;
    leaveTypeId: string;
    leaveTypeName: string;
    leaveTypeCode: string;
    leaveTypeIsPaid: boolean;
    withoutPayDays?: number | null;
    lwpType?: LeaveTypeRef | null;
}): LeaveAllocationResolved[];
/** Estimate salary cut for unpaid days (BDT). */
export declare function estimateLwpCutBdt(input: {
    unpaidDays: number;
    basicBdt: number;
    allowancesBdt: number;
    expectedWorkingDays: number;
    basis: 'basic' | 'gross';
}): number;
/**
 * Walk working dates in order and assign them to allocations (sortOrder).
 * Half-day requests pass a single date; days may be 0.5.
 * Returns per leaveTypeId → year → days for balance charging (paid only).
 */
export declare function allocationDaysByTypeYear(input: {
    workingDates: string[];
    dayPart: 'full' | 'am' | 'pm';
    allocations: Array<{
        leaveTypeId: string;
        days: number;
        isPaid: boolean;
    }>;
}): {
    paidByTypeYear: Map<string, Map<number, number>>;
    unpaidDates: Set<string>;
};
//# sourceMappingURL=leave-allocations.util.d.ts.map