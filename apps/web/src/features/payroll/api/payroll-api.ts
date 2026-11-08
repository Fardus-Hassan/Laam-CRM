import type {
  AddLoanCashRepaymentPayload,
  CreateEmployeeLoanPayload,
  EmployeeLoan,
  ListPayrollActivitiesQuery,
  PayItemImportResult,
  PayrollActivityListResult,
  UpdateEmployeeLoanPayload,
  CreatePayrollAllowanceTypePayload,
  CreatePayrollPayItemTypePayload,
  EmployeeSalaryProfile,
  PayrollPayItemEntry,
  PayrollPayItemType,
  SavePayrollPayItemEntriesPayload,
  UpdatePayrollPayItemTypePayload,
  GeneratePayrollPeriodPayload,
  ListPayrollLinesQuery,
  ListPayrollProfilesQuery,
  PayrollAllowanceType,
  PayrollLine,
  PayrollLineListResult,
  PayrollOrgSettings,
  PayrollPeriod,
  PayrollPeriodSnapshot,
  PayrollProfileListResult,
  SalaryStructure,
  SalaryStructurePayload,
  SaveSalaryStructureResult,
  UpdatePayrollAllowanceTypePayload,
  UpdatePayrollOrgSettingsPayload,
  UpsertEmployeeSalaryProfilePayload,
} from '@laam/types';

import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { coercePagedResult } from '@/lib/api/paged-result';
import { getStoredAccessToken } from '@/lib/auth-token';
import { getTenantSlugFromHost } from '@/lib/tenant';

const base = '/crm/payroll';

async function downloadFile(path: string, filename: string, label: string): Promise<void> {
  const headers = new Headers();
  const token = getStoredAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const tenant = getTenantSlugFromHost();
  if (tenant) headers.set('X-Tenant-Slug', tenant);
  const res = await fetch(`${env.apiUrl}${path}`, { headers, credentials: 'include' });
  if (!res.ok) {
    let message = `${label} download failed (${res.status})`;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (body.message) {
        message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
      }
    } catch {
      /* non-JSON error body */
    }
    throw new Error(message);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function profilesQuery(params: ListPayrollProfilesQuery = {}): string {
  const q = new URLSearchParams();
  if (params.employeeId) q.set('employeeId', params.employeeId);
  if (params.q?.trim()) q.set('q', params.q.trim());
  if (params.page != null) q.set('page', String(params.page));
  if (params.pageSize != null) q.set('pageSize', String(params.pageSize));
  if (params.sortBy) q.set('sortBy', params.sortBy);
  if (params.sortDesc != null) q.set('sortDesc', String(params.sortDesc));
  const s = q.toString();
  return s ? `?${s}` : '';
}

function periodLinesQuery(params: ListPayrollLinesQuery): string {
  const q = new URLSearchParams();
  if (params.q?.trim()) q.set('q', params.q.trim());
  if (params.page != null) q.set('page', String(params.page));
  if (params.pageSize != null) q.set('pageSize', String(params.pageSize));
  if (params.sortBy) q.set('sortBy', params.sortBy);
  if (params.sortDesc != null) q.set('sortDesc', String(params.sortDesc));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const payrollApi = {
  getSettings: () => apiRequest<PayrollOrgSettings>(`${base}/settings`),
  getSalaryStructure: () => apiRequest<SalaryStructure>(`${base}/salary-structure`),
  saveSalaryStructure: (payload: SalaryStructurePayload) =>
    apiRequest<SaveSalaryStructureResult>(`${base}/salary-structure`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateSettings: (payload: UpdatePayrollOrgSettingsPayload) =>
    apiRequest<PayrollOrgSettings>(`${base}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listAllowanceTypes: () =>
    apiRequest<PayrollAllowanceType[]>(`${base}/allowance-types`),
  createAllowanceType: (payload: CreatePayrollAllowanceTypePayload) =>
    apiRequest<PayrollAllowanceType>(`${base}/allowance-types`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAllowanceType: (
    id: string,
    payload: UpdatePayrollAllowanceTypePayload,
  ) =>
    apiRequest<PayrollAllowanceType>(
      `${base}/allowance-types/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  deactivateAllowanceType: (id: string) =>
    apiRequest<{ ok: boolean }>(
      `${base}/allowance-types/${encodeURIComponent(id)}/deactivate`,
      { method: 'PATCH' },
    ),
  listProfiles: (query: ListPayrollProfilesQuery = {}) =>
    apiRequest<EmployeeSalaryProfile[] | PayrollProfileListResult>(
      `${base}/profiles${profilesQuery(query)}`,
    ),
  listProfilesPaged: async (query: ListPayrollProfilesQuery = {}) => {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const result = await payrollApi.listProfiles({ ...query, page, pageSize });
    return coercePagedResult(result, page, pageSize);
  },
  upsertProfile: (payload: UpsertEmployeeSalaryProfilePayload) =>
    apiRequest<EmployeeSalaryProfile>(`${base}/profiles`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProfile: (id: string) =>
    apiRequest<{ ok: true }>(
      `${base}/profiles/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  listPeriods: () => apiRequest<PayrollPeriod[]>(`${base}/periods`),
  currentPeriod: (init?: RequestInit) =>
    apiRequest<PayrollPeriodSnapshot>(`${base}/periods/current`, init),
  getPeriod: (yearMonth: string) =>
    apiRequest<PayrollPeriod>(
      `${base}/periods/${encodeURIComponent(yearMonth)}`,
    ),
  listPeriodLines: (
    yearMonth: string,
    query: Omit<ListPayrollLinesQuery, 'yearMonth'> = {},
  ) =>
    apiRequest<PayrollLine[] | PayrollLineListResult>(
      `${base}/periods/${encodeURIComponent(yearMonth)}/lines${periodLinesQuery({
        yearMonth,
        ...query,
      })}`,
    ),
  listPeriodLinesPaged: async (
    yearMonth: string,
    query: Omit<ListPayrollLinesQuery, 'yearMonth'> = {},
  ) => {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const result = await payrollApi.listPeriodLines(yearMonth, {
      ...query,
      page,
      pageSize,
    });
    return coercePagedResult(result, page, pageSize);
  },
  generate: (payload: GeneratePayrollPeriodPayload) =>
    apiRequest<PayrollPeriod>(`${base}/periods/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approve: (yearMonth: string) =>
    apiRequest<PayrollPeriod>(
      `${base}/periods/${encodeURIComponent(yearMonth)}/approve`,
      { method: 'PATCH' },
    ),
  markPaid: (yearMonth: string) =>
    apiRequest<PayrollPeriod>(
      `${base}/periods/${encodeURIComponent(yearMonth)}/paid`,
      { method: 'PATCH' },
    ),
  myPayslips: () => apiRequest<PayrollLine[]>(`${base}/me/payslips`),
  async fetchExportCsv(yearMonth: string): Promise<string> {
    const headers = new Headers({ Accept: 'text/csv' });
    const token = getStoredAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenant = getTenantSlugFromHost();
    if (tenant) headers.set('X-Tenant-Slug', tenant);
    const res = await fetch(
      `${env.apiUrl}${base}/periods/${encodeURIComponent(yearMonth)}/export`,
      { headers, credentials: 'include' },
    );
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    return res.text();
  },
  listPayItemTypes: () =>
    apiRequest<PayrollPayItemType[]>(`${base}/pay-item-types`),
  createPayItemType: (payload: CreatePayrollPayItemTypePayload) =>
    apiRequest<PayrollPayItemType>(`${base}/pay-item-types`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePayItemType: (id: string, payload: UpdatePayrollPayItemTypePayload) =>
    apiRequest<PayrollPayItemType>(
      `${base}/pay-item-types/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),
  listPayItemEntries: (yearMonth: string) =>
    apiRequest<PayrollPayItemEntry[]>(
      `${base}/pay-items/entries?yearMonth=${encodeURIComponent(yearMonth)}`,
    ),
  savePayItemEntries: (payload: SavePayrollPayItemEntriesPayload) =>
    apiRequest<{ saved: number; removed: number; needsRegenerate: boolean }>(
      `${base}/pay-items/entries`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  downloadSalarySheet: (yearMonth: string) =>
    downloadFile(
      `${base}/periods/${encodeURIComponent(yearMonth)}/salary-sheet.xlsx`,
      `salary-sheet-${yearMonth}.xlsx`,
      'Salary sheet',
    ),
  downloadPaymentAdvice: (yearMonth: string) =>
    downloadFile(
      `${base}/periods/${encodeURIComponent(yearMonth)}/payment-advice.xlsx`,
      `payment-advice-${yearMonth}.xlsx`,
      'Payment file',
    ),
  downloadPayItemTemplate: (yearMonth: string) =>
    downloadFile(
      `${base}/pay-items/template.xlsx?yearMonth=${encodeURIComponent(yearMonth)}`,
      `monthly-amounts-${yearMonth}.xlsx`,
      'Template',
    ),
  importPayItems: (yearMonth: string, file: File, dryRun: boolean) => {
    const body = new FormData();
    body.append('file', file);
    const q = new URLSearchParams({ yearMonth, dryRun: dryRun ? '1' : '0' });
    return apiRequest<PayItemImportResult>(`${base}/pay-items/import?${q}`, {
      method: 'POST',
      body,
      json: false,
    });
  },
  listActivities: (query: Partial<ListPayrollActivitiesQuery> = {}) => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value != null && value !== '') q.set(key, String(value));
    }
    const s = q.toString();
    return apiRequest<PayrollActivityListResult>(`${base}/activities${s ? `?${s}` : ''}`);
  },
  listLoans: (status: 'active' | 'closed' | 'cancelled' | 'all' = 'all') =>
    apiRequest<EmployeeLoan[]>(`${base}/loans?status=${status}`),
  createLoan: (payload: CreateEmployeeLoanPayload) =>
    apiRequest<EmployeeLoan>(`${base}/loans`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLoan: (id: string, payload: UpdateEmployeeLoanPayload) =>
    apiRequest<EmployeeLoan>(`${base}/loans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  addLoanRepayment: (id: string, payload: AddLoanCashRepaymentPayload) =>
    apiRequest<EmployeeLoan>(`${base}/loans/${encodeURIComponent(id)}/repayments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  async exportCsv(yearMonth: string): Promise<void> {
    const csv = await payrollApi.fetchExportCsv(yearMonth);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${yearMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
