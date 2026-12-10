import type {
  BulkApproveProfileRequestsResult,
  EmployeeProfileChangeQueue,
  EmployeeProfileChangeRequest,
  EmployeeSelfServiceSettings,
  MyProfileUpdateResult,
  MyRosterSelection,
  ReviewProfileChangeRequestPayload,
  SelfServiceMeOptions,
  UpdateEmployeeSelfServiceSettingsPayload,
  UpdateMyProfilePayload,
  UpdateMyRosterPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/hr/self-service';

export const selfServiceApi = {
  getSettings: () =>
    apiRequest<EmployeeSelfServiceSettings>(`${base}/settings`),
  saveSettings: (payload: UpdateEmployeeSelfServiceSettingsPayload) =>
    apiRequest<EmployeeSelfServiceSettings>(`${base}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  me: () =>
    apiRequest<{
      settings: EmployeeSelfServiceSettings;
      pending: EmployeeProfileChangeRequest | null;
      options: SelfServiceMeOptions;
    }>(`${base}/me`),
  myRequests: (params?: { page?: number; pageSize?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<{
      items: EmployeeProfileChangeRequest[];
      total: number;
      page: number;
      pageSize: number;
    }>(`${base}/me/requests${suffix}`);
  },
  updateMyProfile: (payload: UpdateMyProfilePayload) =>
    apiRequest<MyProfileUpdateResult>(`${base}/me/profile`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  myRoster: () => apiRequest<MyRosterSelection>(`${base}/me/roster`),
  updateMyRoster: (payload: UpdateMyRosterPayload) =>
    apiRequest<MyRosterSelection>(`${base}/me/roster`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  employeeRoster: (employeeId: string) =>
    apiRequest<MyRosterSelection>(
      `${base}/employees/${encodeURIComponent(employeeId)}/roster`,
    ),
  updateEmployeeRoster: (employeeId: string, payload: UpdateMyRosterPayload) =>
    apiRequest<MyRosterSelection>(
      `${base}/employees/${encodeURIComponent(employeeId)}/roster`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  uploadMyPhoto: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return apiRequest<MyProfileUpdateResult>(`${base}/me/photo`, {
      method: 'POST',
      body,
      json: false,
    });
  },
  cancelMyRequest: (id: string) =>
    apiRequest<EmployeeProfileChangeRequest>(
      `${base}/me/requests/${id}/cancel`,
      {
        method: 'POST',
      },
    ),
  profileQueue: (init?: RequestInit) =>
    apiRequest<EmployeeProfileChangeQueue>(`${base}/requests/queue`, init),
  listRequests: (params?: {
    status?: string;
    employeeId?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<{
      items: EmployeeProfileChangeRequest[];
      total: number;
      page: number;
      pageSize: number;
      pendingCount: number;
    }>(`${base}/requests${suffix}`);
  },
  approve: (id: string, payload?: ReviewProfileChangeRequestPayload) =>
    apiRequest<EmployeeProfileChangeRequest>(`${base}/requests/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
  bulkApprove: (ids: string[]) =>
    apiRequest<BulkApproveProfileRequestsResult>(
      `${base}/requests/bulk-approve`,
      {
        method: 'POST',
        body: JSON.stringify({ ids }),
      },
    ),
  reject: (id: string, payload?: ReviewProfileChangeRequestPayload) =>
    apiRequest<EmployeeProfileChangeRequest>(`${base}/requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
};
