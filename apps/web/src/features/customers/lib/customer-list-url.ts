import {
  emptyCustomerFilters,
  type CustomerFilterValues,
} from '@/features/customers/components/customer-list/customer-filter-panel';
import { readUrlFieldsOnto, type UrlField } from '@/lib/url-filters';

export const CUSTOMER_URL_FIELDS: UrlField[] = [
  { key: 'district', kind: 'string' },
  { key: 'employee', kind: 'string' },
  { key: 'product', kind: 'string' },
  { key: 'productExclude', kind: 'boolean' },
  { key: 'createdFrom', kind: 'string' },
  { key: 'createdTo', kind: 'string' },
  { key: 'orderDateFrom', kind: 'string' },
  { key: 'orderDateTo', kind: 'string' },
  { key: 'lastOrderFrom', kind: 'string' },
  { key: 'lastOrderTo', kind: 'string' },
  { key: 'noOrderFrom', kind: 'string' },
  { key: 'noOrderTo', kind: 'string' },
  { key: 'followupFrom', kind: 'string' },
  { key: 'followupTo', kind: 'string' },
  { key: 'followupStatus', kind: 'string' },
  { key: 'deliveredFrom', kind: 'string' },
  { key: 'deliveredTo', kind: 'string' },
  { key: 'orderCount', kind: 'string' },
  { key: 'orderCountOp', kind: 'string', omit: 'gte' },
  { key: 'deliveredCount', kind: 'string' },
  { key: 'deliveredCountOp', kind: 'string', omit: 'gte' },
  { key: 'orderStatuses', kind: 'string' },
  { key: 'orderStatusesExclude', kind: 'boolean' },
  { key: 'orderSources', kind: 'string' },
  { key: 'orderSourcesExclude', kind: 'boolean' },
  { key: 'customerTag', kind: 'string' },
  { key: 'amountMin', kind: 'string' },
  { key: 'amountMax', kind: 'string' },
  { key: 'courierScoreMin', kind: 'string' },
];

export function customerFiltersFromParams(params: URLSearchParams): CustomerFilterValues {
  return readUrlFieldsOnto(
    params,
    CUSTOMER_URL_FIELDS,
    emptyCustomerFilters() as Record<string, unknown>,
  ) as CustomerFilterValues;
}
