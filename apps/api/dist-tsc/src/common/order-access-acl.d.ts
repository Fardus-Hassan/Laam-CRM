import type { OrderAccessAcl } from '@laam/types';
export declare const UNRESTRICTED_ORDER_ACCESS: OrderAccessAcl;
export declare function normalizeOrderAccess(input?: {
    restricted?: boolean;
    allowedSlugs?: string[] | null;
    assignedOnly?: boolean | null;
} | null): OrderAccessAcl;
export declare function orderAccessFromRoleRow(row: {
    restrictOrderAccess?: boolean | null;
    allowedOrderAccessSlugs?: string[] | null;
    orderAssignedOnly?: boolean | null;
} | null | undefined): OrderAccessAcl;
export declare function canAccessOrderSlug(acl: OrderAccessAcl | null | undefined, slug: string | null | undefined): boolean;
export declare function assignedToUserWhere(userId: string): Record<string, unknown>;
/**
 * True when the agent is looking up a specific order/customer
 * (phone, order #, name, etc.) rather than browsing a queue.
 * Lookup may surface orders not assigned to them.
 */
export declare function isOrderLookupSearch(search?: string | null): boolean;
/** Prisma order filters for a role's ACL (status allow-list + assigned only). */
export declare function orderAccessWhere(acl: OrderAccessAcl, userId: string, opts?: {
    /**
     * When false, skip the assigned-only filter (phone history / payments that
     * should still honor status ACL). Default true.
     */
    enforceAssigned?: boolean;
}): Record<string, unknown>[];
/**
 * Status ACL + optional "assigned to me only" for one concrete order row.
 *
 * Queues use enforceAssigned=true (default). Opening / working an order found
 * via search uses enforceAssigned=false so agents can help any matching order
 * within their allowed statuses.
 */
export declare function canAccessOrder(acl: OrderAccessAcl | null | undefined, userId: string, order: {
    status: string;
    assignedUserId?: string | null;
    logisticAssignedUserId?: string | null;
}, opts?: {
    enforceAssigned?: boolean;
}): boolean;
//# sourceMappingURL=order-access-acl.d.ts.map