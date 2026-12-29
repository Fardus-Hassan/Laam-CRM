"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAgentKey = normalizeAgentKey;
exports.pickOpsRowForAssignment = pickOpsRowForAssignment;
exports.assignmentMatchKeys = assignmentMatchKeys;
exports.orderMatchKeys = orderMatchKeys;
exports.computeReturnRatioPct = computeReturnRatioPct;
exports.applyReturnRatioCap = applyReturnRatioCap;
exports.statusListOrDefault = statusListOrDefault;
exports.passesStatusFilters = passesStatusFilters;
exports.splitActionPayableCount = splitActionPayableCount;
exports.parseStatusFromActivity = parseStatusFromActivity;
exports.countRecoveries = countRecoveries;
exports.matchIncentiveSlab = matchIncentiveSlab;
exports.evaluateMiss = evaluateMiss;
exports.resolveIncentiveWarning = resolveIncentiveWarning;
exports.nextHrStatus = nextHrStatus;
function normalizeAgentKey(value) {
    return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}
/** Pick the ops row that belongs to this assignment (ID first, then safe name fallback). */
function pickOpsRowForAssignment(rows, assignment) {
    const byAssignment = rows.find((row) => row.assignmentId === assignment.id);
    if (byAssignment)
        return byAssignment;
    const userId = assignment.userId?.trim();
    if (userId) {
        const byUser = rows.find((row) => row.userId === userId);
        if (byUser)
            return byUser;
    }
    const nameKey = normalizeAgentKey(assignment.agentName);
    if (!nameKey)
        return undefined;
    const nameMatches = rows.filter((row) => normalizeAgentKey(row.agentName) === nameKey);
    if (nameMatches.length === 1)
        return nameMatches[0];
    // Ambiguous same-name rows: only take an unattached legacy row.
    return nameMatches.find((row) => !row.assignmentId && !row.userId);
}
function assignmentMatchKeys(input) {
    const keys = [];
    const userId = input.userId?.trim();
    if (userId)
        keys.push(`u:${userId}`);
    const name = normalizeAgentKey(input.agentName);
    if (name)
        keys.push(`n:${name}`);
    return keys;
}
function orderMatchKeys(input) {
    return assignmentMatchKeys({
        userId: input.assignedUserId,
        agentName: input.assignedAgentName ?? '',
    });
}
function computeReturnRatioPct(input) {
    const denom = input.delivered + input.returned;
    if (denom <= 0)
        return 0;
    return Math.round((input.returned / denom) * 10000) / 100;
}
/**
 * PDF quality gate: when personal return ratio exceeds plan max, zero incentive.
 */
function applyReturnRatioCap(input) {
    const max = input.maxAgentReturnRatioPct;
    if (max == null || !Number.isFinite(max)) {
        return { incentiveBdt: input.incentiveBdt, capped: false };
    }
    if (input.returnRatioPct > max) {
        return { incentiveBdt: 0, capped: true };
    }
    return { incentiveBdt: input.incentiveBdt, capped: false };
}
/** Prefer configured statuses; empty array means “use defaults”, not “match nothing”. */
function statusListOrDefault(configured, defaults) {
    if (!configured?.length)
        return defaults.map((s) => s.toLowerCase());
    return configured.map((s) => s.toLowerCase());
}
/** Payable counts honor include + exclude status lists. */
function passesStatusFilters(status, input) {
    const st = status.toLowerCase();
    if (input.exclude.has(st))
        return 'none';
    if (input.include?.length && !input.include.includes(st))
        return 'action';
    return 'payable';
}
/**
 * Split order rows into action vs payable counts using separate predicates.
 */
function splitActionPayableCount(items, predicateForAction, predicateForPayable) {
    let actionValue = 0;
    let payableValue = 0;
    for (const item of items) {
        if (predicateForAction(item))
            actionValue += 1;
        if (predicateForPayable(item))
            payableValue += 1;
    }
    return { actionValue, payableValue };
}
/**
 * Parse status from CRM activity rows.
 * Real status changes write `type: confirmed|cancelled|note` and
 * `description: "prev → next"` (sometimes with a · suffix).
 * Legacy / bulk rows may use `type: status` with a bare status slug.
 */
function parseStatusFromActivity(ev) {
    const type = (ev.type ?? '').trim().toLowerCase();
    if (type === 'confirmed' || type === 'cancelled')
        return type;
    if (type === 'canceled')
        return 'cancelled';
    const raw = (ev.description ?? '').trim().toLowerCase();
    if (!raw)
        return null;
    const arrow = raw.match(/→\s*([a-z0-9_]+)/);
    if (arrow?.[1])
        return arrow[1];
    // Bare slug (e.g. type=status, description=hold_followup)
    if (/^[a-z0-9_]+$/.test(raw))
        return raw;
    return null;
}
/**
 * Count recoveries: order reached a success status in-period after having been
 * in an incomplete/recovery-from status (earlier activity or tag).
 */
function countRecoveries(input) {
    const success = new Set(input.successStatuses.map((s) => s.toLowerCase()));
    const exclude = new Set((input.excludeStatuses ?? []).map((s) => s.toLowerCase()));
    const from = new Set(input.recoveryFromStatuses.map((s) => s.toLowerCase()));
    const byOrder = new Map();
    for (const a of input.activities) {
        const list = byOrder.get(a.orderId) ?? [];
        list.push(a);
        byOrder.set(a.orderId, list);
    }
    let count = 0;
    for (const orderId of input.orderIds) {
        const events = (byOrder.get(orderId) ?? []).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        const tag = input.orderTagsById?.get(orderId)?.toLowerCase() ?? '';
        const taggedRecovery = tag.includes('recovery') || tag.includes('incomplete');
        let sawIncomplete = taggedRecovery;
        let recoveredInPeriod = false;
        for (const ev of events) {
            const status = parseStatusFromActivity(ev);
            if (!status)
                continue;
            if (from.has(status))
                sawIncomplete = true;
            const inPeriod = ev.createdAt >= input.periodStart && ev.createdAt <= input.periodEnd;
            if (inPeriod && sawIncomplete) {
                if (input.relaxSuccessFilter) {
                    if (!from.has(status) &&
                        !exclude.has(status) &&
                        status.length > 0) {
                        recoveredInPeriod = true;
                        break;
                    }
                }
                else if (success.has(status)) {
                    recoveredInPeriod = true;
                    break;
                }
            }
        }
        if (recoveredInPeriod)
            count += 1;
    }
    return count;
}
function matchIncentiveSlab(slabs, actual, direction, _prorataAboveTop = true) {
    if (!slabs.length)
        return { slab: null, incentiveBdt: 0, prorataApplied: false };
    if (direction === 'lower') {
        const eligible = slabs
            .filter((s) => actual <= s.monthlyTarget)
            .sort((a, b) => a.monthlyTarget - b.monthlyTarget);
        const slab = eligible[0] ?? null;
        return { slab, incentiveBdt: slab?.incentiveBdt ?? 0, prorataApplied: false };
    }
    const sorted = [...slabs].sort((a, b) => a.monthlyTarget - b.monthlyTarget);
    const qualifying = sorted.filter((s) => actual >= s.monthlyTarget);
    if (!qualifying.length) {
        return { slab: null, incentiveBdt: 0, prorataApplied: false };
    }
    // Last crossed slab — extras pay at that slab's per-order rate.
    const best = qualifying[qualifying.length - 1];
    if (actual > best.monthlyTarget && best.monthlyTarget > 0) {
        const incentiveBdt = Math.round((best.incentiveBdt * actual) / best.monthlyTarget);
        return { slab: best, incentiveBdt, prorataApplied: true };
    }
    return { slab: best, incentiveBdt: best.incentiveBdt, prorataApplied: false };
}
/** True when agent missed the entry threshold for the period. */
function evaluateMiss(direction, actual, slabs, opts) {
    if (opts?.manualMissing)
        return true;
    if (!slabs.length)
        return false;
    const match = matchIncentiveSlab(slabs, actual, direction, false);
    if (direction === 'higher') {
        const entry = Math.min(...slabs.map((s) => s.monthlyTarget));
        return actual < entry || match.slab === null;
    }
    return match.slab === null;
}
function resolveIncentiveWarning(input) {
    if (input.hrStatus === 'terminated')
        return 'terminated';
    if (input.manualMissing)
        return 'manual_missing';
    if (input.returnCapped)
        return 'above_return_cap';
    if (input.consecutiveMissMonths >= 2 || input.hrStatus === 'final_warning')
        return 'final_warning';
    if (input.entryDailyTarget != null &&
        input.dailyAverage != null &&
        input.dailyAverage < input.entryDailyTarget) {
        return 'below_daily_entry';
    }
    const missed = evaluateMiss(input.direction, input.actual, input.slabs);
    if (!missed)
        return 'none';
    return input.direction === 'lower' ? 'above_return_cap' : 'below_target';
}
function nextHrStatus(current, missedThisMonth) {
    if (current === 'terminated') {
        return { hrStatus: 'terminated', consecutiveMissMonths: 99 };
    }
    if (!missedThisMonth) {
        return { hrStatus: 'active', consecutiveMissMonths: 0 };
    }
    if (current === 'active' || current === 'warning') {
        const nextMiss = current === 'active' ? 1 : 2;
        if (nextMiss >= 2)
            return { hrStatus: 'final_warning', consecutiveMissMonths: 2 };
        return { hrStatus: 'warning', consecutiveMissMonths: 1 };
    }
    // final_warning + another miss → terminated
    return { hrStatus: 'terminated', consecutiveMissMonths: 3 };
}
