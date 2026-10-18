import type {
  CreateStaffProductPurchasePayload,
  ListStaffProductPurchasesQuery,
  StaffProductPurchase,
  StaffProductPurchaseListResult,
  StaffPurchaseQueue,
  UpdateStaffProductPurchasePayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { coercePagedResult } from '@/lib/api/paged-result';

const base = '/crm/payroll/staff-purchases';

function toQuery(params: ListStaffProductPurchasesQuery): string {
  const q = new URLSearchParams();
  if (params.yearMonth) q.set('yearMonth', params.yearMonth);
  if (params.employeeId) q.set('employeeId', params.employeeId);
  if (params.status) q.set('status', params.status);
  if (params.q?.trim()) q.set('q', params.q.trim());
  if (params.page != null) q.set('page', String(params.page));
  if (params.pageSize != null) q.set('pageSize', String(params.pageSize));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const staffPurchasesApi = {
  queue: (init?: RequestInit) =>
    apiRequest<StaffPurchaseQueue>(`${base}/queue`, init),
  list: (query: ListStaffProductPurchasesQuery = {}) =>
    apiRequest<StaffProductPurchase[] | StaffProductPurchaseListResult>(
      `${base}${toQuery(query)}`,
    ),
  listPaged: async (query: ListStaffProductPurchasesQuery) => {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const result = await staffPurchasesApi.list({
      ...query,
      page,
      pageSize,
    });
    return coercePagedResult(result, page, pageSize);
  },
  get: (id: string) =>
    apiRequest<StaffProductPurchase>(`${base}/${encodeURIComponent(id)}`),
  create: (payload: CreateStaffProductPurchasePayload) =>
    apiRequest<StaffProductPurchase>(base, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: UpdateStaffProductPurchasePayload) =>
    apiRequest<StaffProductPurchase>(`${base}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  approve: (id: string) =>
    apiRequest<StaffProductPurchase>(
      `${base}/${encodeURIComponent(id)}/approve`,
      { method: 'PATCH' },
    ),
  cancel: (id: string) =>
    apiRequest<StaffProductPurchase>(
      `${base}/${encodeURIComponent(id)}/cancel`,
      { method: 'PATCH' },
    ),
};
