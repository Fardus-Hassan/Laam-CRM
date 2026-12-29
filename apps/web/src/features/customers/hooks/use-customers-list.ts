'use client';

import type { CustomerListQuery, CustomerListResponse } from '@laam/types';

import { customersApi } from '@/features/customers/api/customers-api';
import { customerListCache } from '@/features/customers/data/customer-query-cache';
import { useSplitList } from '@/lib/use-ttl-list';

type CustomerListPart = CustomerListQuery & { part?: 'rows' | 'summary' };

export function useCustomersList(query: CustomerListQuery, listVersion = 0) {
  return useSplitList({
    query,
    version: listVersion,
    cache: customerListCache,
    errorMessage: 'Failed to load customers.',
    fetchRows: (q) => customersApi.listCustomers({ ...q, part: 'rows' } as CustomerListPart),
    fetchSummary: (q) =>
      customersApi.listCustomers({ ...q, part: 'summary' } as CustomerListPart),
    merge: (rows, summary): CustomerListResponse => ({
      ...rows,
      total: summary.total || rows.total,
      summary: summary.summary,
      segments: summary.segments,
      statuses: summary.statuses,
      purchaseSegments: summary.purchaseSegments,
      tags: summary.tags ?? [],
    }),
  });
}
