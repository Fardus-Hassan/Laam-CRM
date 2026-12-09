import type {
  BulkDeleteIncompleteResult,
  IncompleteReport,
  IncompleteSyncResult,
  IncompleteSyncStatus,
} from '@laam/types';

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';

export type IncompleteOrdersApi = {
  getReport: (
    from: string,
    to: string,
    clock?: { timeFrom?: string; timeTo?: string },
  ) => Promise<IncompleteReport>;
  getSyncStatus: () => Promise<IncompleteSyncStatus>;
  syncFromWoo: () => Promise<IncompleteSyncResult>;
  bulkDelete: (ids: string[]) => Promise<BulkDeleteIncompleteResult>;
};

function createHttpIncompleteOrdersApi(): IncompleteOrdersApi {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const { apiRequest } = await import('@/lib/api/client');
    const { crmEndpoints } = await import('@/lib/api/endpoints');
    return apiRequest<T>(`${crmEndpoints.orders}/incomplete/${path}`, init);
  }

  return {
    getReport(from, to, clock) {
      const params = new URLSearchParams({ from, to });
      if (clock?.timeFrom && clock.timeTo) {
        params.set('timeFrom', clock.timeFrom);
        params.set('timeTo', clock.timeTo);
      }
      return request<IncompleteReport>(`report?${params}`);
    },
    getSyncStatus() {
      return request<IncompleteSyncStatus>('sync');
    },
    syncFromWoo() {
      return request<IncompleteSyncResult>('sync', { method: 'POST' });
    },
    bulkDelete(ids) {
      return request<BulkDeleteIncompleteResult>('bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
    },
  };
}

/** Offline demo: derived from the in-memory mock order store. */
function createMockIncompleteOrdersApi(): IncompleteOrdersApi {
  return {
    async getReport(from, to) {
      const { mockOrderStore } = await import('@/features/orders/data/mock-orders');
      const rows = mockOrderStore.filter((order) => order.status === 'incomplete');
      const byReason = new Map<string, number>();
      for (const row of rows) {
        const reason = row.incompleteReason ?? 'other';
        byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
      }
      return {
        from,
        to,
        total: rows.length,
        recovered: 0,
        selfCompleted: 0,
        stillIncomplete: rows.length,
        cancelled: 0,
        deleted: 0,
        recoveryRate: 0,
        byReason: [...byReason.entries()].map(([reason, total]) => ({
          reason,
          total,
          recovered: 0,
          selfCompleted: 0,
          stillIncomplete: total,
        })),
      };
    },
    async getSyncStatus() {
      return { syncableStores: 0, storesMissingKeys: 0 };
    },
    async syncFromWoo() {
      throw new Error('Sync from Woo needs the live API.');
    },
    async bulkDelete(ids) {
      const store = await import('@/features/orders/data/mock-orders');
      let deleted = 0;
      const skipped: BulkDeleteIncompleteResult['skipped'] = [];
      for (const id of ids) {
        const index = store.mockOrderStore.findIndex((order) => order.id === id);
        if (index < 0 || store.mockOrderStore[index]?.status !== 'incomplete') {
          skipped.push({ id, reason: 'Not an Incomplete order' });
          continue;
        }
        store.mockOrderStore.splice(index, 1);
        deleted += 1;
      }
      return { deleted, skipped };
    },
  };
}

export const incompleteOrdersApi: IncompleteOrdersApi = useHttpApi
  ? createHttpIncompleteOrdersApi()
  : createMockIncompleteOrdersApi();
