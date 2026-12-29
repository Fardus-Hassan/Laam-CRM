"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUSTOMER_CREATED_LABEL = exports.CUSTOMER_UPDATED_LABEL = exports.FOLLOWUP_UPDATED_LABEL = exports.UNASSIGNED_LABEL = exports.ASSIGNED_LABEL = exports.STATUS_CHANGED_LABEL = exports.TAGS_UPDATED_LABEL = exports.NOTE_UPDATED_LABEL = void 0;
exports.parseCustomerActivities = parseCustomerActivities;
exports.appendCustomerActivity = appendCustomerActivity;
exports.describeTagChange = describeTagChange;
exports.appendNoteActivity = appendNoteActivity;
exports.appendTagActivity = appendTagActivity;
exports.appendStoredCustomerActivity = appendStoredCustomerActivity;
exports.NOTE_UPDATED_LABEL = 'Note updated';
exports.TAGS_UPDATED_LABEL = 'Tags updated';
exports.STATUS_CHANGED_LABEL = 'Status changed';
exports.ASSIGNED_LABEL = 'Assigned';
exports.UNASSIGNED_LABEL = 'Unassigned';
exports.FOLLOWUP_UPDATED_LABEL = 'Follow-up updated';
exports.CUSTOMER_UPDATED_LABEL = 'Customer updated';
exports.CUSTOMER_CREATED_LABEL = 'Customer created';
const ACTIVITY_CAP = 100;
function parseCustomerActivities(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .filter((item) => Boolean(item) && typeof item === 'object')
        .map((item, index) => ({
        id: typeof item.id === 'string' ? item.id : `act-${index}`,
        label: typeof item.label === 'string' ? item.label : 'Activity',
        description: typeof item.description === 'string' ? item.description : undefined,
        timestamp: typeof item.timestamp === 'string' ? item.timestamp : new Date().toISOString(),
        actorName: typeof item.actorName === 'string' ? item.actorName : undefined,
    }));
}
function appendCustomerActivity(existing, entry) {
    const next = {
        id: entry.id ?? `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        label: entry.label,
        description: entry.description,
        timestamp: entry.timestamp ?? new Date().toISOString(),
        actorName: entry.actorName,
    };
    return [...existing, next].slice(-ACTIVITY_CAP);
}
function tagCountMap(tags) {
    const counts = new Map();
    for (const tag of tags) {
        const key = tag.toLowerCase();
        const current = counts.get(key);
        if (current)
            current.count += 1;
        else
            counts.set(key, { label: tag, count: 1 });
    }
    return counts;
}
function describeTagChange(prev, next) {
    const prevCounts = tagCountMap(prev);
    const nextCounts = tagCountMap(next);
    const added = [];
    const removed = [];
    for (const [key, nextEntry] of nextCounts) {
        const extra = nextEntry.count - (prevCounts.get(key)?.count ?? 0);
        for (let i = 0; i < extra; i += 1)
            added.push(nextEntry.label);
    }
    for (const [key, prevEntry] of prevCounts) {
        const missing = prevEntry.count - (nextCounts.get(key)?.count ?? 0);
        for (let i = 0; i < missing; i += 1)
            removed.push(prevEntry.label);
    }
    const parts = [];
    if (added.length)
        parts.push(`Added ${added.join(', ')}`);
    if (removed.length)
        parts.push(`Removed ${removed.join(', ')}`);
    if (parts.length)
        return parts.join(' · ');
    return next.length ? next.join(', ') : 'Cleared tags';
}
function appendNoteActivity(existing, note, actor) {
    return appendCustomerActivity(existing, {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        label: exports.NOTE_UPDATED_LABEL,
        description: note?.trim() || undefined,
        actorName: actor?.name,
    });
}
function appendTagActivity(existing, prev, next, actor) {
    return appendCustomerActivity(existing, {
        id: `tags-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        label: exports.TAGS_UPDATED_LABEL,
        description: describeTagChange(prev, next),
        actorName: actor?.name,
    });
}
async function appendStoredCustomerActivity(db, organizationId, customerId, entry) {
    const row = await db.customer.findFirst({
        where: { id: customerId, organizationId },
        select: { activities: true },
    });
    if (!row)
        return;
    const next = appendCustomerActivity(parseCustomerActivities(row.activities), entry);
    await db.customer.update({
        where: { id: customerId },
        data: { activities: next },
    });
}
