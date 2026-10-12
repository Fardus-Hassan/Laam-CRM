import type {
  MetaAdsDashboard,
  MetaAdsLevel,
  MetaAdsRealSales,
  MetaAdsList,
  MetaAdsSettings,
  MetaAdsSummary,
  MetaAdsFx,
  MetaAdsSyncRequest,
  MetaAdsSyncResult,
  MetaAdsTestResult,
  UpdateMetaAdsSettings,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/meta-ads';

export const metaAdsApi = {
  getSettings: () => apiRequest<MetaAdsSettings>(`${base}/settings`),
  saveSettings: (payload: UpdateMetaAdsSettings) =>
    apiRequest<MetaAdsSettings>(`${base}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  test: () =>
    apiRequest<MetaAdsTestResult>(`${base}/test`, { method: 'POST' }),
  getFx: () => apiRequest<MetaAdsFx>(`${base}/fx`),
  saveFx: (usdToBdt: number | null) =>
    apiRequest<MetaAdsFx>(`${base}/fx`, {
      method: 'PUT',
      body: JSON.stringify({ usdToBdt }),
    }),
  sync: (payload: MetaAdsSyncRequest = {}) =>
    apiRequest<MetaAdsSyncResult>(`${base}/sync`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dashboard: (query: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    adAccountIds?: string[];
    status?: string;
    locations?: string[];
    cprOp?: 'gte' | 'eq' | 'lte';
    cpr?: number;
  }) => {
    const params = new URLSearchParams({
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
    });
    if (query.adAccountIds?.length) params.set('adAccountIds', query.adAccountIds.join(','));
    if (query.status) params.set('status', query.status);
    if (query.locations?.length) params.set('locations', query.locations.join(','));
    if (query.cprOp && query.cpr != null) {
      params.set('cprOp', query.cprOp);
      params.set('cpr', String(query.cpr));
    }
    return apiRequest<MetaAdsDashboard>(`${base}/dashboard?${params}`);
  },
  realSales: (query: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    adAccountIds?: string[];
    status?: string;
    districts?: string[];
    cprOp?: 'gte' | 'eq' | 'lte';
    cpr?: number;
  }) => {
    const params = new URLSearchParams({
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
    });
    if (query.adAccountIds?.length) params.set('adAccountIds', query.adAccountIds.join(','));
    if (query.status) params.set('status', query.status);
    if (query.districts?.length) params.set('districts', query.districts.join(','));
    if (query.cprOp && query.cpr != null) {
      params.set('cprOp', query.cprOp);
      params.set('cpr', String(query.cpr));
    }
    return apiRequest<MetaAdsRealSales>(`${base}/real-sales?${params}`);
  },
  summary: (from: string, to: string) =>
    apiRequest<MetaAdsSummary>(
      `${base}/summary?${new URLSearchParams({ from, to })}`,
    ),
  rows: (query: {
    level: MetaAdsLevel;
    from: string;
    to: string;
    q?: string;
    status?: string;
    adAccountId?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const params = new URLSearchParams({
      level: query.level,
      from: query.from,
      to: query.to,
    });
    if (query.q) params.set('q', query.q);
    if (query.status) params.set('status', query.status);
    if (query.adAccountId) params.set('adAccountId', query.adAccountId);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    return apiRequest<MetaAdsList>(`${base}/rows?${params}`);
  },
};
