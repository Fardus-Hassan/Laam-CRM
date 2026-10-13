import type {
  GoogleAdsDashboard,
  GoogleAdsLevel,
  GoogleAdsList,
  GoogleAdsRealSales,
  GoogleAdsSettings,
  GoogleAdsSyncRequest,
  GoogleAdsSyncResult,
  GoogleAdsTestResult,
  UpdateGoogleAdsSettings,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/google-ads';

export const googleAdsApi = {
  getSettings: () => apiRequest<GoogleAdsSettings>(`${base}/settings`),
  saveSettings: (payload: UpdateGoogleAdsSettings) =>
    apiRequest<GoogleAdsSettings>(`${base}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  test: () => apiRequest<GoogleAdsTestResult>(`${base}/test`, { method: 'POST' }),
  sync: (payload: GoogleAdsSyncRequest = {}) =>
    apiRequest<GoogleAdsSyncResult>(`${base}/sync`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dashboard: (query: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    customerIds?: string[];
    status?: string;
    objectives?: string[];
    cprOp?: 'gte' | 'eq' | 'lte';
    cpr?: number;
  }) => {
    const params = new URLSearchParams({
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
    });
    if (query.customerIds?.length) params.set('customerIds', query.customerIds.join(','));
    if (query.status) params.set('status', query.status);
    if (query.objectives?.length) params.set('objectives', query.objectives.join(','));
    if (query.cprOp && query.cpr != null) {
      params.set('cprOp', query.cprOp);
      params.set('cpr', String(query.cpr));
    }
    return apiRequest<GoogleAdsDashboard>(`${base}/dashboard?${params}`);
  },
  rows: (query: {
    level: GoogleAdsLevel;
    from: string;
    to: string;
    compareFrom?: string;
    compareTo?: string;
    q?: string;
    status?: string;
    customerIds?: string[];
    objectives?: string[];
    cprOp?: 'gte' | 'eq' | 'lte';
    cpr?: number;
    page?: number;
    pageSize?: number;
    sort?: string;
    order?: 'asc' | 'desc';
  }) => {
    const params = new URLSearchParams({ level: query.level, from: query.from, to: query.to });
    if (query.compareFrom && query.compareTo) {
      params.set('compareFrom', query.compareFrom);
      params.set('compareTo', query.compareTo);
    }
    if (query.q) params.set('q', query.q);
    if (query.status) params.set('status', query.status);
    if (query.customerIds?.length) params.set('customerIds', query.customerIds.join(','));
    if (query.objectives?.length) params.set('objectives', query.objectives.join(','));
    if (query.cprOp && query.cpr != null) {
      params.set('cprOp', query.cprOp);
      params.set('cpr', String(query.cpr));
    }
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sort) params.set('sort', query.sort);
    if (query.order) params.set('order', query.order);
    return apiRequest<GoogleAdsList>(`${base}/rows?${params}`);
  },
  realSales: (query: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    customerIds?: string[];
    status?: string;
    districts?: string[];
    objectives?: string[];
    cprOp?: 'gte' | 'eq' | 'lte';
    cpr?: number;
  }) => {
    const params = new URLSearchParams({
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
    });
    if (query.customerIds?.length) params.set('customerIds', query.customerIds.join(','));
    if (query.status) params.set('status', query.status);
    if (query.districts?.length) params.set('districts', query.districts.join(','));
    if (query.objectives?.length) params.set('objectives', query.objectives.join(','));
    if (query.cprOp && query.cpr != null) {
      params.set('cprOp', query.cprOp);
      params.set('cpr', String(query.cpr));
    }
    return apiRequest<GoogleAdsRealSales>(`${base}/real-sales?${params}`);
  },
};
