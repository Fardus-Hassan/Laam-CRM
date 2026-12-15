import type { InventoryOpsSummary } from '@laam/types';

/** Local dashboard sample — inventory KPI tiles when DASHBOARD_SAMPLE is on. */
export function sampleInventoryOpsSummary(): InventoryOpsSummary {
  const date = new Date().toISOString().slice(0, 10);
  const flowTrend = Array.from({ length: 14 }, (_, index) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (13 - index));
    return {
      date: d.toISOString().slice(0, 10),
      courierOut: 20 + (index % 5) * 3,
      returnIn: 2 + (index % 3),
      productionIn: index % 4 === 0 ? 12 : 0,
    };
  });
  return {
    date,
    courierOutToday: 42,
    returnInToday: 7,
    pendingReturnedOrders: 41,
    pendingApprovals: 5,
    lowStockCount: 3,
    fgOnHandQty: 1280,
    fgOnHandValue: 384000,
    rmPmCriticalCount: 4,
    expiringLotsCount: 6,
    productionInToday: 48,
    pendingPurchases: 2,
    pendingPurchaseReturns: 1,
    pendingAdjustments: 2,
    purchaseSpendThisMonth: 125000,
    reconciliationBalanced: true,
    reconciliationDifference: 0,
    overdueApprovals: 1,
    flowTrend,
  };
}
