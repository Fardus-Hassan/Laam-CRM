"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCustomerAccess = normalizeCustomerAccess;
exports.customerAccessFromRoleRow = customerAccessFromRoleRow;
exports.assignedCustomersWhere = assignedCustomersWhere;
const types_1 = require("@laam/types");
function normalizeCustomerAccess(input) {
    return {
        assignedOnly: Boolean(input?.assignedOnly),
    };
}
function customerAccessFromRoleRow(row) {
    if (!row)
        return { ...types_1.UNRESTRICTED_CUSTOMER_ACCESS };
    return normalizeCustomerAccess({
        assignedOnly: Boolean(row.customerAssignedOnly),
    });
}
/**
 * Prisma filter: customers assigned to this member (user id and/or display name).
 * Name match covers legacy rows before assignedUserId was stored.
 */
function assignedCustomersWhere(userId, userName) {
    const name = userName?.trim();
    if (name) {
        return {
            OR: [
                { assignedUserId: userId },
                { assignedAgentName: { equals: name, mode: 'insensitive' } },
            ],
        };
    }
    return { assignedUserId: userId };
}
