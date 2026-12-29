export type IncentiveSlabLike = {
    id: string;
    label?: string | null;
    monthlyTarget: number;
    incentiveBdt: number;
};
export declare function normalizeAgentKey(value: string | null | undefined): string;
/** Pick the ops row that belongs to this assignment (ID first, then safe name fallback). */
export declare function pickOpsRowForAssignment<T extends {
    assignmentId?: string | null;
    userId?: string | null;
    agentName: string;
}>(rows: T[], assignment: {
    id: string;
    userId?: string | null;
    agentName: string;
}): T | undefined;
export declare function assignmentMatchKeys(input: {
    userId?: string | null;
    agentName: string;
}): string[];
export declare function orderMatchKeys(input: {
    assignedUserId?: string | null;
    assignedAgentName?: string | null;
}): string[];
export declare function computeReturnRatioPct(input: {
    delivered: number;
    returned: number;
}): number;
/**
 * PDF quality gate: when personal return ratio exceeds plan max, zero incentive.
 */
export declare function applyReturnRatioCap(input: {
    incentiveBdt: number;
    returnRatioPct: number;
    maxAgentReturnRatioPct?: number | null;
}): {
    incentiveBdt: number;
    capped: boolean;
};
export type StatusActivityLike = {
    orderId: string;
    description: string | null;
    createdAt: Date;
    /** OrderActivity.type — confirmed/cancelled/status/note */
    type?: string | null;
};
/** Prefer configured statuses; empty array means “use defaults”, not “match nothing”. */
export declare function statusListOrDefault(configured: string[] | undefined | null, defaults: string[]): string[];
/** Payable counts honor include + exclude status lists. */
export declare function passesStatusFilters(status: string, input: {
    exclude: Set<string>;
    include?: string[] | null;
}): 'action' | 'payable' | 'none';
/**
 * Split order rows into action vs payable counts using separate predicates.
 */
export declare function splitActionPayableCount<T>(items: T[], predicateForAction: (item: T) => boolean, predicateForPayable: (item: T) => boolean): {
    actionValue: number;
    payableValue: number;
};
/**
 * Parse status from CRM activity rows.
 * Real status changes write `type: confirmed|cancelled|note` and
 * `description: "prev → next"` (sometimes with a · suffix).
 * Legacy / bulk rows may use `type: status` with a bare status slug.
 */
export declare function parseStatusFromActivity(ev: {
    type?: string | null;
    description?: string | null;
}): string | null;
/**
 * Count recoveries: order reached a success status in-period after having been
 * in an incomplete/recovery-from status (earlier activity or tag).
 */
export declare function countRecoveries(input: {
    orderIds: string[];
    activities: StatusActivityLike[];
    successStatuses: string[];
    recoveryFromStatuses: string[];
    periodStart: Date;
    periodEnd: Date;
    orderTagsById?: Map<string, string | null | undefined>;
    /** When true, any forward status after incomplete in-period counts (action KPI). */
    relaxSuccessFilter?: boolean;
    excludeStatuses?: string[];
}): number;
export declare function matchIncentiveSlab(slabs: IncentiveSlabLike[], actual: number, direction: 'higher' | 'lower', _prorataAboveTop?: boolean): {
    slab: IncentiveSlabLike | null;
    incentiveBdt: number;
    prorataApplied: boolean;
};
/** True when agent missed the entry threshold for the period. */
export declare function evaluateMiss(direction: 'higher' | 'lower', actual: number, slabs: IncentiveSlabLike[], opts?: {
    manualMissing?: boolean;
}): boolean;
export declare function resolveIncentiveWarning(input: {
    direction: 'higher' | 'lower';
    actual: number;
    slabs: IncentiveSlabLike[];
    consecutiveMissMonths: number;
    manualMissing?: boolean;
    hrStatus?: 'active' | 'warning' | 'final_warning' | 'terminated';
    entryDailyTarget?: number | null;
    dailyAverage?: number | null;
    returnCapped?: boolean;
}): 'none' | 'below_target' | 'below_daily_entry' | 'above_return_cap' | 'manual_missing' | 'final_warning' | 'terminated';
export declare function nextHrStatus(current: 'active' | 'warning' | 'final_warning' | 'terminated', missedThisMonth: boolean): {
    hrStatus: 'active' | 'warning' | 'final_warning' | 'terminated';
    consecutiveMissMonths: number;
};
//# sourceMappingURL=incentive-calc.d.ts.map