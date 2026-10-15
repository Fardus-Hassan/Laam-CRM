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
    .slice(0, 8);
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

  inflight = Promise.all([
    inventoryApi.listProducts({ page: 1, pageSize: 8, filter: 'low_stock' }),
    inventoryApi.listProducts({ page: 1, pageSize: 8, filter: 'out_of_stock' }),
  ])
    .then(([low, out]) => {
      const count =
        Number(low.summary.lowStockCount ?? 0) +
        Number(low.summary.outOfStockCount ?? 0);
      const items = mergeItems(low.items, out.items);
      if (env.useApi && count === 0 && env.isDev) {
        const sample = sampleSkus();
        snapshot = { count: sample.length, items: sample, showSample: true };
      } else {
        snapshot = { count, items, showSample: false };
      }
      return snapshot;
    })
    .catch(() => {
      if (env.useApi && !env.isDev) {
        snapshot = { count: 0, items: [], showSample: false };
        return snapshot;
      }
      const sample = sampleSkus();
      snapshot = {
        count: sample.length,
        items: sample,
        showSample: Boolean(env.useApi),
      };
      return snapshot;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function useLowStockAlert() {
  const [state, setState] = React.useState<Snapshot>(
    snapshot ?? { count: 0, items: [], showSample: false },
  );

  React.useEffect(() => {
    let cancelled = false;
    loadSnapshot().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
