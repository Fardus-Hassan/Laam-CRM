'use client';

import type { OrderListQuery, OrderListRowResponse } from '@laam/types';

import { ordersApi } from '@/features/orders/api/orders-api';
import { orderListCache } from '@/features/orders/data/order-query-cache';
import { useSplitList } from '@/lib/use-ttl-list';

export type OrderRowsListQuery = OrderListQuery;

type OrderListPart = OrderListQuery & { part?: 'rows' | 'summary' };

export function useOrderRowsList(
  query: OrderRowsListQuery,
  version = 0,
  liveVersion = 0,
) {
  return useSplitList({
    query,
    version,
    liveVersion,
    cache: orderListCache,
    errorMessage: 'Failed to load orders.',
    fetchRows: (q) => ordersApi.listOrderRows({ ...q, part: 'rows' } as OrderListPart),
    fetchSummary: (q) =>
      ordersApi.listOrderRows({ ...q, part: 'summary' } as OrderListPart),
    merge: (rows, summary): OrderListRowResponse => ({
      ...rows,
      total: summary.total,
      summary: summary.summary,
    }),
  });
}
