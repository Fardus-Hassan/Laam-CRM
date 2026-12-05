import type {
  RecycleBinItem,
  RecycleListQuery,
  RecycleListResponse,
} from '@laam/types';

import {
  listRecycleItems,
  purgeItem,
  restoreItem,
} from '@/features/recycle-bin/data/mock-recycle-bin';
import { apiRequest } from '@/lib/api/client';

export type RecycleBinApi = {
  list: (query?: RecycleListQuery) => Promise<RecycleListResponse>;
  restore: (id: string) => Promise<void>;
  purge: (id: string) => Promise<void>;
  bulkRestore: (ids: string[]) => Promise<{ restored: number; failed: number }>;
  bulkPurge: (ids: string[]) => Promise<{ purged: number; failed: number }>;
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function paginateMock(
  items: RecycleBinItem[],
  query?: RecycleListQuery,
): RecycleListResponse {
  const page = Math.max(1, query?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query?.pageSize ?? 20));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

export function createMockRecycleBinApi(): RecycleBinApi {
  return {
    async list(query) {
      await delay(80);
      return paginateMock(listRecycleItems(query), query);
    },
    async restore(id) {
      await delay(100);
      restoreItem(id);
    },
    async purge(id) {
      await delay(100);
      purgeItem(id);
    },
    async bulkRestore(ids) {
      await delay(100);
      let restored = 0;
      for (const id of ids) {
        try {
          restoreItem(id);
          restored += 1;
        } catch {
          /* skip */
        }
      }
      return { restored, failed: ids.length - restored };
    },
    async bulkPurge(ids) {
      await delay(100);
      let purged = 0;
      for (const id of ids) {
        try {
          purgeItem(id);
          purged += 1;
        } catch {
          /* skip */
        }
      }
      return { purged, failed: ids.length - purged };
    },
  };
}

export function createHttpRecycleBinApi(): RecycleBinApi {
  return {
    list: (query) => {
      const params = new URLSearchParams();
      if (query?.entityType) params.set('entityType', query.entityType);
      if (query?.search) params.set('search', query.search);
      if (query?.page) params.set('page', String(query.page));
      if (query?.pageSize) params.set('pageSize', String(query.pageSize));
      const qs = params.toString();
      return apiRequest(`/crm/recycle-bin${qs ? `?${qs}` : ''}`);
    },
    restore: (id) =>
      apiRequest(`/crm/recycle-bin/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
      }),
    purge: (id) =>
      apiRequest(`/crm/recycle-bin/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    bulkRestore: (ids) =>
      apiRequest(`/crm/recycle-bin/bulk-restore`, {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    bulkPurge: (ids) =>
      apiRequest(`/crm/recycle-bin/bulk-purge`, {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  };
}

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';
export const recycleBinApi = useHttpApi
  ? createHttpRecycleBinApi()
  : createMockRecycleBinApi();
