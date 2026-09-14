import type {
  CreatePayrollAllowanceTypePayload,
  EmployeeSalaryProfile,
  GeneratePayrollPeriodPayload,
  PayrollAllowanceType,
  PayrollLine,
  PayrollOrgSettings,
  PayrollPeriod,
  UpdatePayrollAllowanceTypePayload,
  UpdatePayrollOrgSettingsPayload,
  UpsertEmployeeSalaryProfilePayload,
} from '@laam/types';

import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { getStoredAccessToken } from '@/lib/auth-token';
import { getTenantSlugFromHost } from '@/lib/tenant';

const base = '/crm/payroll';

export const payrollApi = {
  getSettings: () => apiRequest<PayrollOrgSettings>(`${base}/settings`),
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
  listProfiles: () =>
    apiRequest<EmployeeSalaryProfile[]>(`${base}/profiles`),
  upsertProfile: (payload: UpsertEmployeeSalaryProfilePayload) =>
    apiRequest<EmployeeSalaryProfile>(`${base}/profiles`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  seedFromTemplate: () =>
    apiRequest<{ created: number }>(`${base}/profiles/seed-from-template`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  listPeriods: () => apiRequest<PayrollPeriod[]>(`${base}/periods`),
  getPeriod: (yearMonth: string) =>
    apiRequest<PayrollPeriod>(
      `${base}/periods/${encodeURIComponent(yearMonth)}`,
    ),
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
