"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNRESTRICTED_ORDER_ACCESS = void 0;
exports.normalizeOrderAccess = normalizeOrderAccess;
exports.orderAccessFromRoleRow = orderAccessFromRoleRow;
exports.canAccessOrderSlug = canAccessOrderSlug;
exports.assignedToUserWhere = assignedToUserWhere;
exports.isOrderLookupSearch = isOrderLookupSearch;
exports.orderAccessWhere = orderAccessWhere;
exports.canAccessOrder = canAccessOrder;
exports.UNRESTRICTED_ORDER_ACCESS = {
    restricted: false,
    allowedSlugs: [],
    assignedOnly: false,
};
function normalizeOrderAccess(input) {
    const assignedOnly = Boolean(input?.assignedOnly);
    if (!input || !input.restricted) {
        return { ...exports.UNRESTRICTED_ORDER_ACCESS, assignedOnly };
    }
    const allowedSlugs = [
        ...new Set((input.allowedSlugs ?? [])
            .map((s) => String(s).trim())
            .filter(Boolean)),
    ];
    // Keep Call confirm ↔ Pending in sync when saving ACL
    if (allowedSlugs.includes('pendings') && !allowedSlugs.includes('pending')) {
        allowedSlugs.push('pending');
    }
    if (allowedSlugs.includes('pending') && !allowedSlugs.includes('pendings')) {
        allowedSlugs.push('pendings');
    }
    return { restricted: true, allowedSlugs, assignedOnly };
}
function orderAccessFromRoleRow(row) {
    return normalizeOrderAccess({
        restricted: Boolean(row?.restrictOrderAccess),
        allowedSlugs: row?.allowedOrderAccessSlugs ?? [],
        assignedOnly: Boolean(row?.orderAssignedOnly),
    });
}
function canAccessOrderSlug(acl, slug) {
    if (!slug)
        return true;
    if (!acl || !acl.restricted)
        return true;
    if (acl.allowedSlugs.includes(slug))
        return true;
    // Call confirm queue (pendings) ↔ Pending status
    if (slug === 'pending' && acl.allowedSlugs.includes('pendings'))
        return true;
    if (slug === 'pendings' && acl.allowedSlugs.includes('pending'))
        return true;
    return false;
}
function assignedToUserWhere(userId) {
    return {
        OR: [{ assignedUserId: userId }, { logisticAssignedUserId: userId }],
    };
}
/**
 * True when the agent is looking up a specific order/customer
 * (phone, order #, name, etc.) rather than browsing a queue.
 * Lookup may surface orders not assigned to them.
 */
function isOrderLookupSearch(search) {
    const q = search?.trim() ?? '';
    if (!q)
        return false;
    if (/^ord[-_]?\w+/i.test(q))
        return true;
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 4)
        return true;
    return q.length >= 3;
}
/** Prisma order filters for a role's ACL (status allow-list + assigned only). */
function orderAccessWhere(acl, userId, opts) {
    const filters = [];
    if (acl.restricted) {
        filters.push({
            status: { in: acl.allowedSlugs.length ? acl.allowedSlugs : ['__none__'] },
        });
    }
    const enforceAssigned = opts?.enforceAssigned !== false;
    if (acl.assignedOnly && enforceAssigned) {
        filters.push(assignedToUserWhere(userId));
    }
    return filters;
}
/**
 * Status ACL + optional "assigned to me only" for one concrete order row.
 *
 * Queues use enforceAssigned=true (default). Opening / working an order found
 * via search uses enforceAssigned=false so agents can help any matching order
 * within their allowed statuses.
 */
function canAccessOrder(acl, userId, order, opts) {
    if (!canAccessOrderSlug(acl, order.status))
        return false;
    const enforceAssigned = opts?.enforceAssigned !== false;
    if (!enforceAssigned || !acl?.assignedOnly)
        return true;
    return (order.assignedUserId === userId || order.logisticAssignedUserId === userId);
}
