import type { OrderStatusType } from '@laam/types';

import {
  EMPTY_FILTERS,
  type OrderFilterValues,
} from '@/features/orders/components/order-list/order-filter-panel';
import {
  readUrlFieldsOnto,
  type UrlField,
} from '@/lib/url-filters';

/** `status` is reserved for the queue. The All Orders status filter uses `orderStatus`. */
export const ORDER_URL_FIELDS: UrlField[] = [
  { key: 'orderStatus', kind: 'string' },
  { key: 'reason', kind: 'string' },
  { key: 'source', kind: 'string' },
  { key: 'employee', kind: 'string' },
  { key: 'district', kind: 'string' },
  { key: 'excludeDistrict', kind: 'boolean' },
  { key: 'excludeStatus', kind: 'boolean' },
  { key: 'excludeSource', kind: 'boolean' },
  { key: 'excludeCourier', kind: 'boolean' },
  { key: 'websiteStoreIds', kind: 'csv' },
  { key: 'utmProperty', kind: 'string' },
  { key: 'utmValue', kind: 'string' },
  { key: 'recoveredFromIncomplete', kind: 'boolean' },
  { key: 'paymentStatus', kind: 'string' },
  { key: 'courier', kind: 'string' },
  { key: 'courierStatusSlug', kind: 'string' },
  { key: 'product', kind: 'string' },
  { key: 'productId', kind: 'string' },
  { key: 'amountMin', kind: 'number' },
  { key: 'amountMax', kind: 'number' },
  { key: 'pathaoCity', kind: 'string' },
  { key: 'pathaoZone', kind: 'string' },
  { key: 'noteStatus', kind: 'string' },
  { key: 'dateRange', kind: 'string', omit: 'all_time' },
  { key: 'dateFrom', kind: 'string' },
  { key: 'dateTo', kind: 'string' },
  { key: 'createdTimeFrom', kind: 'string' },
  { key: 'createdTimeTo', kind: 'string' },
  { key: 'courierDateRange', kind: 'string', omit: 'all_time' },
  { key: 'courierDateFrom', kind: 'string' },
  { key: 'courierDateTo', kind: 'string' },
  { key: 'courierTimeFrom', kind: 'string' },
  { key: 'courierTimeTo', kind: 'string' },
  { key: 'staleHours', kind: 'number' },
  { key: 'repeatCustomer', kind: 'boolean' },
  { key: 'outcome', kind: 'string' },
  { key: 'courierSubmitFailed', kind: 'boolean' },
];

export const ORDER_URL_DEFAULTS: Record<string, unknown> = {
  ...EMPTY_FILTERS,
  orderStatus: undefined,
  reason: undefined,
};

export function orderFiltersFromParams(params: URLSearchParams): {
  filters: OrderFilterValues;
  reason?: string;
} {
  const parsed = readUrlFieldsOnto(params, ORDER_URL_FIELDS, ORDER_URL_DEFAULTS);
  const { orderStatus, reason, ...rest } = parsed;
  return {
    filters: {
      ...(rest as OrderFilterValues),
      status: (orderStatus as OrderStatusType | undefined) || undefined,
      dateRange: (rest.dateRange as OrderFilterValues['dateRange']) || 'all_time',
      courierDateRange:
        (rest.courierDateRange as OrderFilterValues['courierDateRange']) || 'all_time',
    },
    reason: typeof reason === 'string' ? reason : undefined,
  };
}

export function orderFiltersToUrlValues(
  filters: OrderFilterValues,
  reason?: string,
): Record<string, unknown> {
  return {
    ...filters,
    orderStatus: filters.status,
    reason,
  };
}
