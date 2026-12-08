import type { OrderNavStatusCounts, OrderStatusType } from '@laam/types';

import { getFollowUpDueCount } from '@/features/orders/data/mock-orders';
const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';

let liveCounts: OrderNavStatusCounts | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export const ORDER_STATUS_COUNTS_CHANGED = 'laam:order-status-counts-changed';
/** Ask navigation to re-fetch sidebar order counts from the API. */
export const ORDER_NAV_COUNTS_REFRESH = 'laam:order-nav-counts-refresh';

export function getLiveOrderNavCounts(): OrderNavStatusCounts | null {
  return liveCounts;
}

export function setLiveOrderNavCounts(counts: OrderNavStatusCounts): void {
  liveCounts = counts;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ORDER_STATUS_COUNTS_CHANGED));
  }
}

/**
 * Debounced refresh of sidebar order badges after mutations
 * (status change, create, delete, bulk actions).
 */
export function requestOrderNavCountsRefresh(delayMs = 350): void {
  if (typeof window === 'undefined') return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    window.dispatchEvent(new Event(ORDER_NAV_COUNTS_REFRESH));
  }, delayMs);
}

/** Live API counts when hydrated; otherwise 0 in API mode (no fake demo badges). */
export function getStatusCount(slug: OrderStatusType | string): number {
  if (liveCounts) {
    return liveCounts.byStatus[slug] ?? 0;
  }
  return 0;
}

/** Open Incomplete leads for one reason (page visit, checkout, …). */
export function getIncompleteReasonCount(reason: string): number {
  if (!liveCounts?.byIncompleteReason) return 0;
  return liveCounts.byIncompleteReason[reason] ?? 0;
}

/** Courier-status badge. Key is `provider:slug` (pathao:on_hold). */
export function getCourierStatusCount(provider: string, slug: string): number {
  if (!liveCounts?.byCourier) return 0;
  return liveCounts.byCourier[`${provider}:${slug}`] ?? 0;
}

export function getFollowupsDueBadgeCount(): number {
  if (liveCounts) return liveCounts.followupsDue;
  if (!useHttpApi) return getFollowUpDueCount();
  return 0;
}