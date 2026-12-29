import type {
  CreateCustomerPayload,
  CustomerDetail,
  CustomerDuplicatesResponse,
  CustomerTimelineResponse,
  CustomerAgentSummary,
  CustomerListQuery,
  CustomerListResponse,
  CustomerStatus,
  MergeCustomersPayload,
  SendCustomerSmsPayload,
  SendSmsResult,
} from '@laam/types';

import {
  bulkUpdateMockCustomers,
  filterMockCustomers,
  findDuplicatePhones,
  getMockCustomerById,
  mergeCustomers,
  updateMockCustomer,
  upsertMockCustomerFromImport,
} from '@/features/customers/data/mock-customers';
import type { ReportBrand, TableExportFormat } from '@/lib/export-csv';

export type CustomersExportOptions = {
  format?: TableExportFormat;
  brand?: ReportBrand;
};

export type CustomersApi = {
  listCustomers: (query: CustomerListQuery) => Promise<CustomerListResponse>;
  getAgentSummary: (query: CustomerListQuery) => Promise<CustomerAgentSummary>;
  exportCustomers: (
    query: CustomerListQuery,
    options?: CustomersExportOptions,
  ) => Promise<void>;
  getCustomer: (id: string) => Promise<CustomerDetail | null>;
  getCustomerTimeline: (
    id: string,
    query?: { cursor?: string; limit?: number },
  ) => Promise<CustomerTimelineResponse>;
  createCustomer: (payload: CreateCustomerPayload) => Promise<CustomerDetail>;
  updateCustomer: (
    id: string,
    patch: {
      notes?: string;
      tags?: string[];
      status?: CustomerStatus;
      hasFollowUp?: boolean;
      followUpDue?: string;
      assignedAgentName?: string;
      name?: string;
      phone?: string;
      email?: string;
      district?: string;
      area?: string;
      address?: string;
    },
  ) => Promise<CustomerDetail>;
  bulkAction: (payload: {
    customerIds: string[];
    note?: string;
    status?: CustomerStatus;
    assignedAgentName?: string;
    /** Equal-split assign across selected members (round-robin by list order). */
    assignedAgentNames?: string[];
    assignedUserIds?: string[];
    followUpDue?: string;
  }) => Promise<{ successCount: number; failedCount: number; message?: string }>;
  backfillFromOrders: () => Promise<{ created: number; linked: number }>;
  findDuplicates: () => Promise<CustomerDuplicatesResponse>;
  mergeCustomers: (payload: MergeCustomersPayload) => Promise<CustomerDetail>;
  sendSms: (id: string, payload: SendCustomerSmsPayload) => Promise<SendSmsResult>;
};

function buildCustomerQueryParams(query: CustomerListQuery): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | boolean | undefined) => {
    if (value === undefined || value === '') return;
    params.set(key, String(value));
  };
  set('segment', query.segment);
  set('status', query.status);
  set('search', query.search);
  set('district', query.district);
  set('employee', query.employee);
  set('product', query.product);
  set('productExclude', query.productExclude);
  set('createdFrom', query.createdFrom);
  set('createdTo', query.createdTo);
  set('orderDateFrom', query.orderDateFrom);
  set('orderDateTo', query.orderDateTo);
  set('lastOrderFrom', query.lastOrderFrom);
  set('lastOrderTo', query.lastOrderTo);
  set('noOrderFrom', query.noOrderFrom);
  set('noOrderTo', query.noOrderTo);
  set('followupFrom', query.followupFrom);
  set('followupTo', query.followupTo);
  set('followupStatus', query.followupStatus);
  set('part', (query as CustomerListQuery & { part?: string }).part);
  set('deliveredFrom', query.deliveredFrom);
  set('deliveredTo', query.deliveredTo);
  set('orderCount', query.orderCount);
  set('orderCountOp', query.orderCountOp);
  set('deliveredCount', query.deliveredCount);
  set('deliveredCountOp', query.deliveredCountOp);
  set('orderStatuses', query.orderStatuses);
  set('orderStatusesExclude', query.orderStatusesExclude);
  set('orderSources', query.orderSources);
  set('orderSourcesExclude', query.orderSourcesExclude);
  set('customerTag', query.customerTag);
  set('amountMin', query.amountMin);
  set('amountMax', query.amountMax);
  set('courierScoreMin', query.courierScoreMin);
  set('page', query.page);
  set('pageSize', query.pageSize);
  return params;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createMockCustomersApi(): CustomersApi {
  return {
    async listCustomers(query) {
      await delay(120);
      return filterMockCustomers(query);
    },
    async getAgentSummary() {
      throw new Error('Agent summary needs live data (API mode).');
    },
    async exportCustomers(query, options) {
      await delay(80);
      const data = filterMockCustomers({ ...query, page: 1, pageSize: 5000 });
      const header = 'Customer ID,Name,Phone,Orders,Status\n';
      const body = data.items
        .map((row) =>
          [row.customerNumber, `"${row.name}"`, row.phone, row.orderCount, row.status].join(','),
        )
        .join('\n');
      const { downloadCsvText } = await import('@/lib/export-csv');
      const name = `customers-export-${Date.now()}`;
      const csv = header + body;
      const brand = options?.brand ?? {
        brandName: 'Customers',
        title: 'Customer export',
      };
      if (options?.format) {
        downloadCsvText(name, csv, options.format, brand);
        return;
      }
      downloadCsvText(name, csv, 'csv', brand);
      downloadCsvText(name, csv, 'excel', brand);
      downloadCsvText(name, csv, 'pdf', brand);
    },
    async getCustomer(id) {
      await delay(80);
      return getMockCustomerById(id) ?? null;
    },
    async getCustomerTimeline(id, query) {
      await delay(40);
      const customer = getMockCustomerById(id);
      if (!customer) throw new Error('Customer not found');
      const limit = query?.limit ?? 5;
      const sorted = [...customer.activities].sort((a, b) => {
        const delta = +new Date(b.timestamp) - +new Date(a.timestamp);
        return delta !== 0 ? delta : b.id.localeCompare(a.id);
      });
      let start = 0;
      if (query?.cursor) {
        const index = sorted.findIndex((item) => `${item.timestamp}|${item.id}` === query.cursor);
        start = index >= 0 ? index + 1 : 0;
      }
      const items = sorted.slice(start, start + limit);
      const last = items[items.length - 1];
      const hasMore = start + items.length < sorted.length;
      return {
        items,
        nextCursor: hasMore && last ? `${last.timestamp}|${last.id}` : null,
      };
    },
    async createCustomer(payload) {
      await delay(120);
      return upsertMockCustomerFromImport({
        name: payload.name,
        phone: payload.phone,
        email: payload.email || undefined,
        address: payload.address,
        district: payload.district,
        notes: payload.notes,
      });
    },
    async updateCustomer(id, patch) {
      await delay(100);
      const updated = updateMockCustomer(id, patch);
      if (!updated) throw new Error('Customer not found');
      return updated;
    },
    async bulkAction(payload) {
      await delay(150);
      const result = bulkUpdateMockCustomers(payload);
      return {
        ...result,
        message: `Updated ${result.successCount} customer(s)`,
      };
    },
    async backfillFromOrders() {
      await delay(80);
      return { created: 0, linked: 0 };
    },
    async findDuplicates() {
      await delay(80);
      return {
        groups: findDuplicatePhones().map((g) => ({
          phone: g.phone,
          phoneNormalized: g.phone.replace(/\D/g, ''),
          customers: g.customers,
        })),
      };
    },
    async mergeCustomers(payload) {
      await delay(120);
      const result = mergeCustomers(payload.primaryId, payload.duplicateIds);
      if (!result) throw new Error('Merge failed');
      return result;
    },
    async sendSms() {
      throw new Error('SMS sends through the gateway when the API is on');
    },
  };
}

export function createHttpCustomersApi(): CustomersApi {
  return {
    async listCustomers(query) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = buildCustomerQueryParams(query);
      const suffix = params.toString() ? `?${params.toString()}` : '';
      return apiRequest<CustomerListResponse>(`${crmEndpoints.customers}${suffix}`);
    },
    async getAgentSummary(query) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = buildCustomerQueryParams({ ...query, page: 1, pageSize: 20 });
      params.delete('page');
      params.delete('pageSize');
      const suffix = params.toString() ? `?${params.toString()}` : '';
      return apiRequest<CustomerAgentSummary>(
        `${crmEndpoints.customers}/meta/agent-summary${suffix}`,
      );
    },
    async exportCustomers(query, options) {
      const { env } = await import('@/config/env');
      const { getStoredAccessToken } = await import('@/lib/auth-token');
      const { getTenantSlugFromHost } = await import('@/lib/tenant');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = buildCustomerQueryParams({ ...query, page: 1, pageSize: 5000 });
      params.delete('page');
      params.delete('pageSize');
      const url = `${env.apiUrl}${crmEndpoints.customers}/export?${params.toString()}`;
      const token = getStoredAccessToken();
      const tenantSlug = getTenantSlugFromHost();
      const res = await fetch(url, {
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {}),
        },
      });
      if (!res.ok) throw new Error('Export failed');
      const csv = await res.text();
      const { downloadCsvText } = await import('@/lib/export-csv');
      const name = `customers-export-${Date.now()}`;
      const brand = options?.brand ?? {
        brandName: 'Customers',
        title: 'Customer export',
      };
      if (options?.format) {
        downloadCsvText(name, csv, options.format, brand);
        return;
      }
      downloadCsvText(name, csv, 'csv', brand);
      downloadCsvText(name, csv, 'excel', brand);
      downloadCsvText(name, csv, 'pdf', brand);
    },
    async getCustomer(id) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      try {
        return await apiRequest<CustomerDetail>(`${crmEndpoints.customers}/${id}`);
      } catch {
        return null;
      }
    },
    async getCustomerTimeline(id, query) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams();
      params.set('limit', String(query?.limit ?? 5));
      if (query?.cursor) params.set('cursor', query.cursor);
      return apiRequest<CustomerTimelineResponse>(
        `${crmEndpoints.customers}/${encodeURIComponent(id)}/timeline?${params.toString()}`,
      );
    },
    async createCustomer(payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<CustomerDetail>(crmEndpoints.customers, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async updateCustomer(id, patch) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<CustomerDetail>(`${crmEndpoints.customers}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },
    async bulkAction(payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<{ successCount: number; failedCount: number; message?: string }>(
        `${crmEndpoints.customers}/bulk`,
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    async backfillFromOrders() {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<{ created: number; linked: number }>(`${crmEndpoints.customers}/backfill`, {
        method: 'POST',
      });
    },
    async findDuplicates() {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<CustomerDuplicatesResponse>(`${crmEndpoints.customers}/duplicates`);
    },
    async mergeCustomers(payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<CustomerDetail>(`${crmEndpoints.customers}/merge`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async sendSms(id, payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<SendSmsResult>(`${crmEndpoints.customers}/${encodeURIComponent(id)}/sms`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };
}

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';

export const customersApi = useHttpApi ? createHttpCustomersApi() : createMockCustomersApi();
