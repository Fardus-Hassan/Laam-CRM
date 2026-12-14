'use client';

import * as React from 'react';
import { inventoryOpsSummarySchema, type InventoryOpsSummary } from '@laam/types';

import { env } from '@/config/env';
import { inventoryApi } from '@/features/inventory/api/inventory-api';

const EMPTY: InventoryOpsSummary = {
  date: new Date().toISOString().slice(0, 10),
  courierOutToday: 0,
  returnInToday: 0,
  pendingReturnedOrders: 0,
  pendingApprovals: 0,
  lowStockCount: 0,
  fgOnHandQty: 0,
  fgOnHandValue: 0,
  rmPmCriticalCount: 0,
  expiringLotsCount: 0,
  productionInToday: 0,
  pendingPurchases: 0,
  pendingPurchaseReturns: 0,
  pendingAdjustments: 0,
  purchaseSpendThisMonth: 0,
  reconciliationBalanced: true,
  reconciliationDifference: 0,
  overdueApprovals: 0,
  flowTrend: [],
};

export function useInventoryOpsSummary() {
  const [data, setData] = React.useState<InventoryOpsSummary>(EMPTY);
  const [loading, setLoading] = React.useState(env.useApi);
  const [showSample, setShowSample] = React.useState(!env.useApi);

  React.useEffect(() => {
    if (!env.useApi) {
      setLoading(false);
      void inventoryApi.getOpsSummary().then((payload) => {
        const parsed = inventoryOpsSummarySchema.safeParse(payload);
        if (parsed.success) {
          setData(parsed.data);
          setShowSample(true);
        }
      });
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    void inventoryApi
      .getOpsSummary()
      .then((payload) => {
        if (controller.signal.aborted) return;
        const parsed = inventoryOpsSummarySchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad inventory ops summary');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY);
          setShowSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { data, loading, showSample };
}
