'use client';

import * as React from 'react';
import type { InventoryProductListItem } from '@laam/types';

import { env } from '@/config/env';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { MOCK_INVENTORY_PRODUCTS } from '@/features/inventory/data/mock-inventory';

export type LowStockSku = {
  id: string;
  name: string;
  sku: string;
  stock: number;
  reorderLevel: number;
  stockStatus: 'low_stock' | 'out_of_stock';
};

type Snapshot = {
  count: number;
  items: LowStockSku[];
  showSample: boolean;
};

function toSku(row: InventoryProductListItem): LowStockSku | null {
  if (row.stockStatus !== 'low_stock' && row.stockStatus !== 'out_of_stock') {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    stock: row.stock,
    reorderLevel: row.reorderLevel,
    stockStatus: row.stockStatus,
  };
}

function mergeItems(
  low: InventoryProductListItem[],
  out: InventoryProductListItem[],
): LowStockSku[] {
  const seen = new Set<string>();
  const rows: LowStockSku[] = [];
  for (const row of [...out, ...low]) {
    const sku = toSku(row);
    if (!sku || seen.has(sku.id)) continue;
    seen.add(sku.id);
    rows.push(sku);
  }
  return rows
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name))
    .slice(0, 5);
}

function sampleSkus(): LowStockSku[] {
  return mergeItems(
    MOCK_INVENTORY_PRODUCTS.filter((row) => row.stockStatus === 'low_stock'),
    MOCK_INVENTORY_PRODUCTS.filter((row) => row.stockStatus === 'out_of_stock'),
  );
}

let snapshot: Snapshot | null = null;
let inflight: Promise<Snapshot> | null = null;

function loadSnapshot(): Promise<Snapshot> {
  if (snapshot) return Promise.resolve(snapshot);
  if (inflight) return inflight;

  if (env.dashboardSample) {
    const sample = sampleSkus();
    snapshot = { count: Math.max(sample.length, 3), items: sample, showSample: true };
    return Promise.resolve(snapshot);
  }

  // Match Products page (sellable FG only) — RM/PM low stock belongs on Store.
  inflight = Promise.all([
    inventoryApi.listProducts({
      page: 1,
      pageSize: 8,
      filter: 'low_stock',
      catalog: 'sellable',
    }),
    inventoryApi.listProducts({
      page: 1,
      pageSize: 8,
      filter: 'out_of_stock',
      catalog: 'sellable',
    }),
  ])
    .then(([low, out]) => {
      const count =
        Number(low.summary.lowStockCount ?? 0) +
        Number(low.summary.outOfStockCount ?? 0);
      const items = mergeItems(low.items, out.items);
      snapshot = { count, items, showSample: false };
      return snapshot;
    })
    .catch(() => {
      snapshot = { count: 0, items: [], showSample: false };
      return snapshot;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function useLowStockAlert() {
  const [state, setState] = React.useState<Snapshot>(() => {
    if (snapshot) return snapshot;
    if (env.dashboardSample) {
      const sample = sampleSkus();
      return { count: Math.max(sample.length, 3), items: sample, showSample: true };
    }
    return { count: 0, items: [], showSample: false };
  });
  const [loading, setLoading] = React.useState(!env.dashboardSample && !snapshot);

  React.useEffect(() => {
    let cancelled = false;
    if (!snapshot && !env.dashboardSample) setLoading(true);
    loadSnapshot().then((next) => {
      if (!cancelled) {
        setState(next);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { ...state, loading };
}
