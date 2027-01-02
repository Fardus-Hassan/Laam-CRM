import { apiRequest } from '@/lib/api/client';

export type BizmationProductMapEntry = {
  productId: string;
  variantId?: string | null;
};

export type BizmationImportConfig = {
  mode: 'auto' | 'manual';
  fieldMap: Record<string, string>;
  statusMap: Record<string, string>;
  productMap: Record<string, BizmationProductMapEntry>;
  hasCredentials: boolean;
  accessTokenMasked: string | null;
  apiTokenMasked: string | null;
};

export type BizmationCustomerSyncJob = {
  id: string;
  status: string;
  total: number;
  processed: number;
  updatedCount: number;
  unchangedCount: number;
  notFoundCount: number;
  failedCount: number;
  skippedCount: number;
  lastError: string | null;
  createdAt?: string;
  finishedAt?: string | null;
};

export type BizmationImportJob = {
  id: string;
  fromId: number;
  toId: number;
  mode: string;
  status: string;
  nextId: number;
  processed: number;
  total: number;
  fetchedCount: number;
  missingCount: number;
  failedCount: number;
  importedCount: number;
  skippedCount: number;
  missingIds: number[];
  lastError: string | null;
  createdAt?: string;
  finishedAt?: string | null;
};

export type BizmationStagedItem = {
  id: string;
  bizOrderId: number;
  status: string;
  preview: {
    orderNo?: string;
    customerName?: string;
    customerPhone?: string;
    statusFrom?: string;
    statusTo?: string;
    grandTotal?: number;
  } | null;
  error: string | null;
  crmOrderId?: string | null;
  crmOrderNumber?: string | null;
  crmOrderDeleted?: boolean;
  skipReason?:
    | 'already_in_laam'
    | 'already_in_recycle_bin'
    | 'already_in_laam_unresolved'
    | null;
};

export type BizmationStagedFilter =
  | 'all'
  | 'staged'
  | 'unmapped'
  | 'imported'
  | 'skipped'
  | 'failed'
  | 'missing';

export type BizmationDiscoveredProduct = {
  key: string;
  nameKey: string;
  bizProductId: number | null;
  bizVariationId: number | null;
  title: string;
  variation: string;
  sku: string;
  seenCount: number;
  mapped: BizmationProductMapEntry | null;
  suggested: BizmationProductMapEntry | null;
};

export type BizmationCatalogOption = {
  id: string;
  name: string;
  sku: string;
  variants: Array<{ id: string; label: string; sku: string }>;
};

export type BizmationDiscoverProductsResponse = {
  total: number;
  mappedCount: number;
  items: BizmationDiscoveredProduct[];
  catalog: BizmationCatalogOption[];
};

export const bizmationImportApi = {
  getConfig: () => apiRequest<BizmationImportConfig>('/crm/bizmation-import/config'),
  saveConfig: (
    body: Partial<BizmationImportConfig> & {
      accessToken?: string;
      apiToken?: string;
    },
  ) =>
    apiRequest<BizmationImportConfig>('/crm/bizmation-import/config', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  discoverProducts: (jobId?: string) =>
    apiRequest<BizmationDiscoverProductsResponse>(
      `/crm/bizmation-import/products${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`,
    ),
  getCustomerSync: () =>
    apiRequest<BizmationCustomerSyncJob | null>('/crm/bizmation-import/customer-sync'),
  startCustomerSync: () =>
    apiRequest<BizmationCustomerSyncJob>('/crm/bizmation-import/customer-sync', {
      method: 'POST',
    }),
  pauseCustomerSync: (id: string) =>
    apiRequest<BizmationCustomerSyncJob>(
      `/crm/bizmation-import/customer-sync/${encodeURIComponent(id)}/pause`,
      { method: 'POST' },
    ),
  listJobs: () => apiRequest<BizmationImportJob[]>('/crm/bizmation-import/jobs'),
  startJob: (body: { fromId: number; toId: number; mode: 'auto' | 'manual' }) =>
    apiRequest<BizmationImportJob>('/crm/bizmation-import/jobs', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getJob: (id: string) =>
    apiRequest<BizmationImportJob>(`/crm/bizmation-import/jobs/${id}`),
  stopJob: (id: string) =>
    apiRequest<BizmationImportJob>(`/crm/bizmation-import/jobs/${id}/stop`, {
      method: 'POST',
    }),
  listStaged: (
    page = 1,
    pageSize = 50,
    status: BizmationStagedFilter = 'all',
    inbox: 'all' | 'leftovers' = 'all',
  ) =>
    apiRequest<{
      total: number;
      unfilteredTotal?: number;
      page: number;
      pageSize: number;
      items: BizmationStagedItem[];
    }>(
      `/crm/bizmation-import/staged?page=${page}&pageSize=${pageSize}&status=${encodeURIComponent(status)}&inbox=${encodeURIComponent(inbox)}`,
    ),
  clearReview: () =>
    apiRequest<{ deleted: number }>('/crm/bizmation-import/staged', {
      method: 'DELETE',
    }),
  merge: (ids: string[]) =>
    apiRequest<{
      imported: number;
      updated: number;
      skipped: number;
      failed: number;
    }>(
      '/crm/bizmation-import/merge',
      { method: 'POST', body: JSON.stringify({ ids }) },
    ),
};
